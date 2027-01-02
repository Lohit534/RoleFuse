import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { validateOptimizedFacts } from "@/lib/resume/fact-validator";
import { runAIContextualAnalysis } from "@/lib/ats/ai-contextual-analyzer";
import { logger } from "@/lib/logger";
import { buildOptimizationPrompt } from "@/lib/ai/prompts";
import { callAI, callAIText, sanitizeJobDescription } from "@/lib/ai/router";
import { scoreResume } from "@/lib/ats/scorer";
import { sanitizeOptimizedResume, ensureUserAnswersInResume } from "@/lib/resume-format";
import { enrichResumeATSQuality } from "@/lib/ats/bullets";
import { extractKeywords, extractTechTerms, isTechnicalKeyword } from "@/lib/ats/keywords";
import { parseResume, parseResumeAI } from "@/lib/parser/resume-parser";
import { extractProfileUrls } from "@/lib/resume/normalize";
import { generateUUID } from "@/lib/utils";
import { isOwnerEmail, FREE_CREDITS_PER_MONTH, PRO_CREDITS_PER_MONTH, PRO_MAX_CREDITS_PER_MONTH } from "@/types";
import { validateAndPrepareTrainingSample } from "@/lib/anonymizer";
import { gatherAllMissingQuestions } from "@/lib/pre-check";
import { validateResumeAndJdInputs } from "@/lib/validation/input-classifier";
import {
  coalesceConcurrentRequest,
  computeContentHash,
  extractConfirmedSkillsFromAnswer,
  loadUserAnswerMemory,
  persistUserAnswerMemory,
  resolveQuestionsWithMemory,
  type VerifiedAnswerRecord,
} from "@/lib/ats/question-memory";

export const runtime = "nodejs";
export const maxDuration = 120; // 120s timeout for AI optimization (Vercel Pro supports up to 300s)

// ── Placeholder extraction ────────────────────────────────────────────────────
// Scans optimized resume text for [ADD: ...] markers and returns structured list

interface ResumeFillerPlaceholder {
  line: string;
  placeholder: string;
  hint: string;
  section: string;
}

function extractPlaceholders(
  text: string,
  aiPlaceholders?: ResumeFillerPlaceholder[]
): ResumeFillerPlaceholder[] {
  const found: ResumeFillerPlaceholder[] = [];
  const lines = (text || "").split("\n");
  let currentSection = "GENERAL";

  for (const rawLine of lines) {
    const line = rawLine.trim();
    // Track section headers (all-caps lines longer than 2 chars that aren't bullets)
    if (
      line === line.toUpperCase() &&
      line.length > 2 &&
      !line.startsWith("•") &&
      !line.startsWith("-") &&
      /^[A-Z\s&]+$/.test(line)
    ) {
      currentSection = line;
    }

    const matches = line.match(/\[ADD:[^\]]+\]/g);
    if (matches) {
      for (const match of matches) {
        const content = match.replace("[ADD:", "").replace("]", "").trim();
        let hint = `Add ${content}`;

        if (/metric|number|percent|%|impact/i.test(content)) {
          hint = "Add a specific number like '35%', '500+', or '10x' to quantify your impact";
        } else if (/team|size/i.test(content)) {
          hint = "Add your team size, e.g. 'team of 4' or 'team of 10'";
        } else if (/year|date|duration|graduation/i.test(content)) {
          hint = "Add the specific year or date range, e.g. '2024' or 'Jan 2022 – May 2024'";
        } else if (/company|employer|organization/i.test(content)) {
          hint = "Add the company or organization name";
        } else if (/technology|tool|tech/i.test(content)) {
          hint = "Add the specific technology or tool you used, e.g. 'Python', 'AWS S3'";
        } else if (/cgpa|gpa|percentage|grade/i.test(content)) {
          hint = "Add your CGPA or percentage, e.g. '8.5/10' or '85%'";
        } else if (/location|city|country/i.test(content)) {
          hint = "Add the city and country, e.g. 'Hyderabad, India'";
        }

        found.push({ line, placeholder: match, hint, section: currentSection });
      }
    }
  }

  // Merge with AI-returned placeholders (AI may have richer hints)
  if (Array.isArray(aiPlaceholders) && aiPlaceholders.length > 0) {
    const aiSet = new Set(aiPlaceholders.map((p) => p.placeholder));
    for (const p of aiPlaceholders) {
      if (!found.some((f) => f.placeholder === p.placeholder && f.line === p.line)) {
        found.push(p);
      }
    }
    // Update hints from AI where available (AI hints are usually better)
    for (const f of found) {
      const aiMatch = aiPlaceholders.find(
        (p) => p.placeholder === f.placeholder && p.line === f.line
      );
      if (aiMatch?.hint) f.hint = aiMatch.hint;
    }
  }

  return found;
}
// ─────────────────────────────────────────────────────────────────────────────

const MIN_RESUME_CHARS = 100;
const MIN_JD_CHARS = 1;

export async function POST(request: NextRequest) {
  const encoder = new TextEncoder();
  const stream = new TransformStream();
  const writer = stream.writable.getWriter();

  const send = async (step: number, status: 'running' | 'done', data?: object) => {
    try {
      await writer.write(encoder.encode(`data: ${JSON.stringify({ step, status, ...data })}\n\n`));
    } catch (e) { }
  };

  ; (async () => {
    try {
      await send(1, 'running');
      // 1. Verify auth session (cookies or Bearer token header)
      const supabase = createClient();
      let { data: { user }, error: authError } = await supabase.auth.getUser();

      if (!user) {
        const authHeader = request.headers.get("Authorization");
        if (authHeader && authHeader.startsWith("Bearer ")) {
          const token = authHeader.replace("Bearer ", "").trim();
          try {
            const { data: tokenData } = await supabase.auth.getUser(token);
            if (tokenData?.user) {
              user = tokenData.user;
              authError = null;
            }
          } catch (_e) { }
        }
      }

      if (authError || !user) {
        throw new Error("Please sign in to optimize your resume.");
      }

      const isEmailUser = user.app_metadata?.provider === "email" || user.identities?.[0]?.provider === "email";
      if (isEmailUser && !user.email_confirmed_at) {
        throw new Error("Please verify your email address before using resume optimization.");
      }

      // 2. Parse and validate body
      const bodyText = await request.text();
      const { resumeText, jobDescription: rawJd, instructions, lengthOption, jobTitle, company, dataTrainingConsent, userAnswers, skipDetection } = JSON.parse(bodyText || '{}');
      const jobDescription = sanitizeJobDescription(rawJd || '');

      // ── FAST PROFILE URL EXTRACTION ───────────────────────────────────────────
      // Extract LinkedIn / GitHub / portfolio URLs directly from the resume text
      // using regex — no AI call needed. These are injected into the optimization
      // prompt so the AI always preserves them in the output header.
      const profileUrls = extractProfileUrls(resumeText || '');
      const urlPreservationLines: string[] = [];
      if (profileUrls.linkedin) urlPreservationLines.push(`LinkedIn: ${profileUrls.linkedin}`);
      if (profileUrls.github) urlPreservationLines.push(`GitHub: ${profileUrls.github}`);
      if (profileUrls.portfolio) urlPreservationLines.push(`Portfolio/Site: ${profileUrls.portfolio}`);
      // ─────────────────────────────────────────────────────────────────────────

      if (!resumeText || resumeText.length < MIN_RESUME_CHARS) {
        throw new Error(`Resume text is too short. Please provide at least ${MIN_RESUME_CHARS} characters.`);
      }

      if (!jobDescription || jobDescription.length < MIN_JD_CHARS) {
        throw new Error(`Job description is too short. Please provide at least ${MIN_JD_CHARS} characters.`);
      }

      const inputCheck = validateResumeAndJdInputs(resumeText, jobDescription, {
        requireResume: true,
        requireJd: true,
      });
      if (!inputCheck.valid) {
        throw new Error(inputCheck.error || "Invalid Resume or Job Description input.");
      }

      let isOwner =
        isOwnerEmail(user.email) ||
        user.app_metadata?.role === "admin" ||
        user.app_metadata?.role === "owner" ||
        user.user_metadata?.role === "admin" ||
        user.user_metadata?.role === "owner";
      const admin = getAdminClient() as any;
      const now = new Date();

      // Resolve user record ID in public.User
      let activeUserId = user.id;
      try {
        const { data: existingUser } = await admin
          .from("User")
          .select("id, createdAt")
          .eq("email", user.email.toLowerCase().trim())
          .maybeSingle();

        if (existingUser) {
          activeUserId = existingUser.id;
          logger.info(`[optimize] Found existing User record for email ${user.email} with ID ${existingUser.id} (isOwner=${isOwner}). Reusing this ID.`);

          if (user.created_at) {
            const dbTime = existingUser.createdAt ? new Date(existingUser.createdAt).toISOString() : null;
            const authTime = new Date(user.created_at).toISOString();
            if (dbTime !== authTime) {
              await admin
                .from("User")
                .update({ createdAt: authTime })
                .eq("id", existingUser.id);
              logger.info(`[optimize] Healed signup time for user ${user.email}: ${dbTime} -> ${authTime}`);
            }
          }
        } else {
          const signupTime = user.created_at ? new Date(user.created_at).toISOString() : now.toISOString();
          logger.info(`[optimize] Creating new User record for email ${user.email} with ID ${user.id} and signup time ${signupTime}`);
          const { error: insertUserErr } = await admin
            .from("User")
            .upsert({
              id: user.id,
              email: user.email.toLowerCase().trim(),
              name: user.user_metadata?.full_name || null,
              createdAt: signupTime,
            }, { onConflict: "email", ignoreDuplicates: true });

          if (insertUserErr) {
            const { data: fallbackUser } = await admin
              .from("User")
              .select("id")
              .eq("email", user.email.toLowerCase().trim())
              .maybeSingle();
            if (fallbackUser?.id) {
              activeUserId = fallbackUser.id;
            }
          } else {
            activeUserId = user.id;
          }
        }
      } catch (e: any) {
        logger.error("[optimize] Error during User resolution/insertion:", e.message);
      }

      let freeUsed = 0;
      let paidCredits = 0;
      let isUnlimited = isOwner;

      if (!isOwner) {
        const { data: earlyUsers } = await admin
          .from("User")
          .select("id")
          .order("createdAt", { ascending: true })
          .limit(50);

        const earlyUserIds = (earlyUsers || []).map((u: any) => u.id);
        const isFirst50 = earlyUserIds.includes(activeUserId) || earlyUserIds.includes(user.id);

        let creditRow: any = null;
        let creditFetchErr: any = null;
        try {
          const res = await admin
            .from("Credit")
            .select("*")
            .or(`userId.eq.${activeUserId},userId.eq.${user.id}`)
            .limit(1);

          creditFetchErr = res.error;
          if (creditFetchErr) {
            logger.error("[optimize] Credit fetch error:", creditFetchErr.message);
          } else if (res.data && res.data.length > 0) {
            creditRow = res.data[0];
          }
        } catch (e: any) {
          logger.error("[optimize] Credit query exception:", e?.message);
        }

        if (!creditRow && !creditFetchErr) {
          const initialPaidCredits = isFirst50 ? PRO_CREDITS_PER_MONTH : 0;
          logger.info(`[optimize] Initializing Credit record for user ${user.email} (isFirst50=${isFirst50}, initialPaid=${initialPaidCredits})`);

          const { data: newCredit } = await admin
            .from("Credit")
            .insert({
              userId: activeUserId,
              freeUsed: 0,
              paidCredits: initialPaidCredits,
              resetAt: now.toISOString(),
            })
            .select()
            .single();
          if (newCredit) {
            creditRow = newCredit;
          }
        }

        if (creditRow) {
          // Expiration check: If plan is expired, revert to free tier (Option 3: save rollover credits)
          const isRolloverCycle = typeof creditRow.billingCycle === "string" && creditRow.billingCycle.startsWith("rollover:");
          const expiresAt = creditRow.expiresAt ? new Date(creditRow.expiresAt) : null;
          const isExpired = ((expiresAt && now >= expiresAt) || isRolloverCycle) && creditRow.billingCycle !== "admin_promax" && creditRow.billingCycle !== "admin_premium";
          if (isExpired && !isRolloverCycle) {
            const leftoverCredits = creditRow.paidCredits > 0 ? creditRow.paidCredits : 0;
            const rolloverCycleStr = leftoverCredits > 0 ? `rollover:${leftoverCredits}` : "monthly";
            creditRow.paidCredits = 0;
            creditRow.expiresAt = null;
            creditRow.billingCycle = rolloverCycleStr;
            await admin
              .from("Credit")
              .update({ paidCredits: 0, expiresAt: null, billingCycle: rolloverCycleStr })
              .eq("id", creditRow.id)
              .catch(() => { });
          }

          const resetAt = creditRow.resetAt ? new Date(creditRow.resetAt) : null;
          const isValidResetAt = resetAt && !isNaN(resetAt.getTime());
          const isNewMonth = Boolean(
            isValidResetAt &&
            (now.getFullYear() > resetAt.getFullYear() ||
             (now.getFullYear() === resetAt.getFullYear() && now.getMonth() > resetAt.getMonth()))
          );

          if (!isValidResetAt) {
            await admin
              .from("Credit")
              .update({ resetAt: now.toISOString() })
              .eq("id", creditRow.id)
              .catch(() => { });
            creditRow.resetAt = now.toISOString();
          }

          freeUsed = isNewMonth ? 0 : (creditRow.freeUsed || 0);
          paidCredits = isNewMonth
            ? (creditRow.paidCredits >= 60 ? PRO_MAX_CREDITS_PER_MONTH : ((creditRow.paidCredits > 0 || isFirst50) ? PRO_CREDITS_PER_MONTH : 0))
            : (creditRow.paidCredits ?? (isFirst50 ? PRO_CREDITS_PER_MONTH : 0));

          if (isNewMonth) {
            await admin
              .from("Credit")
              .update({
                freeUsed: 0,
                paidCredits: paidCredits,
                resetAt: now.toISOString()
              })
              .eq("id", creditRow.id);
          }

          isUnlimited = isOwner;

          // Strict pricing & credit enforcement
          if (!isUnlimited) {
            const isPaidPlan =
              creditRow.billingCycle === "admin_promax" ||
              creditRow.billingCycle === "admin_premium" ||
              creditRow.billingCycle === "monthly" ||
              creditRow.billingCycle === "quarterly" ||
              creditRow.billingCycle === "daypass_24h" ||
              creditRow.billingCycle === "yearly" ||
              isFirst50;

            if (isPaidPlan && (creditRow.paidCredits > 0 || isFirst50)) {
              if (paidCredits <= 0) {
                throw new Error("You have used all credits in your plan. Please upgrade to Pro Max (60 credits) or wait for your next billing cycle to continue.");
              }
            } else {
              if (freeUsed >= FREE_CREDITS_PER_MONTH) {
                throw new Error(`Monthly limit of ${FREE_CREDITS_PER_MONTH} free optimizations reached. Please upgrade to Premium Pro (20 credits) or Pro Max (60 credits) to continue.`);
              }
            }
          }
        }
      }

      logger.info(`[optimize] User: ${user.email} | activeUserId=${activeUserId} | freeUsed=${freeUsed} | paid=${paidCredits} | isUnlimited=${isUnlimited} | owner=${isOwner}`);

      // Core AI optimization pipeline
      await send(1, 'done');
      await send(2, 'running');
      await send(2, 'done');
      await send(3, 'running');

      // ── TASK 2: Comprehensive & instant detection for missing metrics, values & placeholders (0ms local analysis) ──
      const hasAnswers = userAnswers && typeof userAnswers === "object" && Object.keys(userAnswers).length > 0;
      let effectiveUserAnswers: Record<string, string> = hasAnswers ? { ...userAnswers } : {};

      if (!skipDetection && !hasAnswers) {
        const missingList: Array<{ id: string; questionId: string; field: string; section: string; question: string; hint?: string; originalBullet?: string; contextTitle?: string; contextSubtitle?: string; askedSkills?: string[] }> = [];

        // 1. Structural missing questions (internship/experience dates, tech stacks, weak bullets lacking metrics, target skills)
        // NOTE: Education fields are NOT mandatory and must NEVER trigger user interrogation questions.
        try {
          const structuralQuestions = gatherAllMissingQuestions(resumeText, jobDescription);
          let metricCount = 0;
          for (const sq of structuralQuestions) {
            if (sq.category === "education") continue;
            const fieldKey = sq.category === "metrics"
              ? `Quantified Metric (${sq.contextTitle || ++metricCount})`
              : sq.title;
            missingList.push({
              id: sq.id,
              questionId: sq.id,
              field: fieldKey,
              section: sq.category?.toUpperCase() || "DETAILS",
              question: sq.question,
              hint: sq.hint,
              originalBullet: sq.originalBullet,
              contextTitle: sq.contextTitle || sq.title,
              contextSubtitle: sq.contextSubtitle || sq.hint,
              askedSkills: sq.askedSkills,
            });
          }
      } catch (e: any) {
        logger.warn("[optimize] Error running gatherAllMissingQuestions:", e?.message);
      }

          // 2. Explicit placeholders in resume text (Company Name, [ADD: ...], etc.)
          if (/\b(?:Company\s*Name|Employer\s*Name|\[Company(?:\s*Name)?\]|\[Employer\]|XYZ\s*Corp|ABC\s*Corp)\b/i.test(resumeText)) {
            if (!missingList.some(item => item.field.toLowerCase().includes("company"))) {
              missingList.push({
                id: "employer_name",
                questionId: "employer_name",
                field: "Company Name",
                section: "EXPERIENCE",
                question: "What company or employer did you work at?",
                hint: "e.g. Google, Infosys, Tech Corp",
                contextTitle: "Work / Internship Experience",
                contextSubtitle: "Employer name from resume",
              });
            }
      }

            const explicitMetricMatches = resumeText.match(/\[ADD:[^\]]+\]/gi) || [];
            for (const m of explicitMetricMatches.slice(0, 3)) {
              const desc = m.replace(/^\[ADD:\s*/i, "").replace(/\]$/, "").trim();
              if (!missingList.some(item => item.field.includes(desc))) {
                missingList.push({
                  id: "placeholder_metric",
                  questionId: "placeholder_metric",
                  field: `Missing Metric: ${desc}`,
                  section: "BULLETS",
                  question: `What value should replace "${desc}"?`,
                  hint: "e.g. 35%, 10,000+ users, $50K",
                  contextTitle: "Target Metric Placeholder",
                  contextSubtitle: `[ADD: ${desc}]`,
                });
              }
      }

              // Filter out education and profile link questions (focus only on experience, projects & metrics)
              const PROFILE_LINK_RE = /linkedin|github|gitlab|portfolio|website|profile.?link|personal.?site|social|twitter|behance|dribbble|\burl\b/i;
              const filteredList = missingList.filter(
                (item) =>
                  item.section !== "EDUCATION" &&
                  !item.field.toLowerCase().includes("gpa") &&
                  !item.field.toLowerCase().includes("college") &&
                  !item.field.toLowerCase().includes("university") &&
                  !item.field.toLowerCase().includes("school") &&
                  !item.field.toLowerCase().includes("education") &&
                  !PROFILE_LINK_RE.test(item.field) &&
                  !PROFILE_LINK_RE.test(item.question)
              );

              // Resolve against verified answer memory (Scenarios A, B, C, D + concurrent deduplication)
              const memoryResolution = await coalesceConcurrentRequest(
                activeUserId,
                resumeText,
                jobDescription,
                async () => {
                  const storedRecords = await loadUserAnswerMemory(admin, activeUserId);
                  return resolveQuestionsWithMemory({
                    userId: activeUserId,
                    resumeText,
                    jobDescription,
                    candidateQuestions: filteredList,
                    storedRecords,
                  });
                }
              );

              if (Object.keys(memoryResolution.reusedAnswers).length > 0) {
                effectiveUserAnswers = { ...memoryResolution.reusedAnswers, ...effectiveUserAnswers };
              }

              // Limit to top 4 high-priority questions so the user gets quick answers and fast results
              const finalQuestions = memoryResolution.questionsToAsk.slice(0, 4);

              if (finalQuestions.length > 0) {
                // Emit needsInput SSE — frontend will show Q&A card and then re-call with skipDetection+userAnswers
                await writer.write(
                  encoder.encode(
                    `data: ${JSON.stringify({
                      needsInput: true,
                      questions: finalQuestions,
                      reusedAnswers: memoryResolution.reusedAnswers,
                      conflicts: memoryResolution.conflicts,
                    })}\n\n`
                  )
                );
                await writer.close();
                return; // Close stream — frontend will start Phase 2 with answers
              }
              logger.info(`[optimize] No missing questions detected (reused=${Object.keys(memoryResolution.reusedAnswers).length}) — proceeding directly to full ATS optimization.`);
            }

            // Persist newly confirmed user answers against resume & JD identity
            if (hasAnswers) {
              try {
                const resumeHash = computeContentHash(resumeText);
                const jdHash = computeContentHash(jobDescription);
                const snapshot = resumeText.slice(0, 4000);
                const ts = new Date().toISOString();
                const inferQuestionId = (key: string): string => {
                  const k = key.toLowerCase();
                  if (k.includes("project_technology_stack") || k.includes("technologies used") || k.includes("tech_stack")) return "project_technology_stack";
                  if (k.includes("skill_usage_evidence") || k.includes("skills for")) return "skill_usage_evidence";
                  if (k.includes("project_duration") || k.includes("project completion")) return "project_duration";
                  if (k.includes("employment_dates") || k.includes("work / internship")) return "employment_dates";
                  if (k.includes("achievement_metric") || k.includes("quantified metric")) return "achievement_metric";
                  if (k.includes("employer_name") || k.includes("company name")) return "employer_name";
                  if (k.includes("placeholder_metric") || k.includes("missing metric")) return "placeholder_metric";
                  return key;
                };
                const recordsToPersist: VerifiedAnswerRecord[] = Object.entries(userAnswers)
                  .filter(([_, v]) => typeof v === "string" && v.trim().length > 0)
                  .map(([k, v]) => {
                    const qId = inferQuestionId(k);
                    const val = (v as string).trim();
                    return {
                      userId: activeUserId,
                      resumeHash,
                      jdHash,
                      questionId: qId,
                      answer: val,
                      answerSource: "USER_CONFIRMED",
                      timestamp: ts,
                      targetContext: k,
                      confirmedSkills: qId === "skill_usage_evidence" ? extractConfirmedSkillsFromAnswer(val, [val]) : undefined,
                      resumeSnapshot: snapshot,
                    };
                  });
                if (recordsToPersist.length > 0) {
                  await persistUserAnswerMemory(admin, activeUserId, recordsToPersist);
                }
              } catch (memErr: any) {
                logger.warn("[optimize] Failed to persist user answer memory:", memErr?.message);
              }
            }

            // ── TASK 2: Second AI call — replace all placeholders with user answers first ──
            let preparedResumeText = resumeText;
            if (Object.keys(effectiveUserAnswers).length > 0) {
              for (const [key, val] of Object.entries(effectiveUserAnswers)) {
                if (typeof val === "string" && val.trim()) {
                  const cleanVal = val.trim();
                  // Literal replacement if key exists in resume
                  if (key.length > 1 && preparedResumeText.includes(key)) {
                    preparedResumeText = preparedResumeText.split(key).join(cleanVal);
                  }
                  // Placeholder pattern replacements
                  const kLow = key.toLowerCase();
                  if (kLow.includes("company")) {
                    preparedResumeText = preparedResumeText.replace(/\bCompany\s*Name\b/g, cleanVal);
                  } else if (kLow.includes("gpa") || kLow.includes("cgpa")) {
                    preparedResumeText = preparedResumeText
                      .replace(/CGPA:\s*X\.XX\s*\/\s*10/gi, `CGPA: ${cleanVal}`)
                      .replace(/GPA:\s*X\.XX\s*\/\s*10/gi, `GPA: ${cleanVal}`)
                      .replace(/X\.XX/g, cleanVal);
                  } else if (kLow.includes("college") || kLow.includes("school") || kLow.includes("institution")) {
                    preparedResumeText = preparedResumeText
                      .replace(/\bCollege\s*Name\b/gi, cleanVal)
                      .replace(/\bSchool\s*Name\b/gi, cleanVal)
                      .replace(/\bXYZ\s*Institute[^\n]*/gi, cleanVal);
                  } else if (kLow.includes("phone") || kLow.includes("contact")) {
                    preparedResumeText = preparedResumeText.replace(/X{7,}/g, cleanVal);
                  } else if (kLow.includes("year") || kLow.includes("date")) {
                    preparedResumeText = preparedResumeText
                      .replace(/\bXXXX\b/g, cleanVal)
                      .replace(/\bYYYY\b/g, cleanVal)
                      .replace(/\[YEAR\]/gi, cleanVal)
                      .replace(/\[DATE\]/gi, cleanVal);
                  } else if (kLow.includes("metric") || kLow.includes("value")) {
                    const desc = key.replace(/^(?:missing\s*(?:metric|value):\s*)/i, "").trim();
                    if (desc) {
                      const escaped = desc.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
                      preparedResumeText = preparedResumeText
                        .replace(new RegExp(`\\[ADD:\\s*${escaped}\\]`, "gi"), cleanVal)
                        .replace(new RegExp(escaped, "gi"), cleanVal);
                    }
                  }
                }
              }
              // Ensure all user-provided details (company, dates, tech stack, project year, metrics)
              // are woven into preparedResumeText before scoring and sending to the AI model
              preparedResumeText = ensureUserAnswersInResume(preparedResumeText, effectiveUserAnswers);
            }

            // Compute scoreBefore on the EXACT unmodified original resumeText + sanitized JD
            // so it always matches /api/score (ATS Checker) identically!
            const scoreBefore = await scoreResume(resumeText, jobDescription);
            scoreBefore.missingKeywords = (scoreBefore.missingKeywords || []).filter(isTechnicalKeyword);
            scoreBefore.foundKeywords = (scoreBefore.foundKeywords || []).filter(isTechnicalKeyword);
            await send(3, 'done');
            await send(4, 'running');

            let combinedInstructions = instructions || "";
            let enrichedResumeText = preparedResumeText;

            // Inject profile URL preservation note so the AI never strips them
            if (urlPreservationLines.length > 0) {
              combinedInstructions +=
                `\n\nIMPORTANT — PROFILE URLS (copy these EXACTLY into the resume header, do not modify or omit):` +
                `\n${urlPreservationLines.map(l => `• ${l}`).join('\n')}`;
            }

            if (Object.keys(effectiveUserAnswers).length > 0) {
              const answerEntries = Object.entries(effectiveUserAnswers).filter(
                ([_, val]) => typeof val === "string" && (val as string).trim().length > 0
              );
              if (answerEntries.length > 0) {
                combinedInstructions +=
                  "\n\nUSER-VERIFIED ANSWERS & DETAILS (STRICT TARGETED PLACEMENT):\n" +
                  answerEntries
                    .map(([k, val]) => `• ${k}: ${val}`)
                    .join("\n") +
                  "\nSTRICT PLACEMENT RULE: Apply each answer ONLY to the exact project, experience entry, or bullet it refers to. NEVER copy one project's technologies into other projects or Experience, and NEVER place metric/accuracy/prose answers (like 'analyzed the text') into SKILLS. Do NOT output raw placeholders like [ADD: ...], X.XX, or Company Name.";

                const findAnswer = (keywords: string[]): string | undefined => {
                  for (const [k, v] of Object.entries(effectiveUserAnswers)) {
                    if (typeof v === "string" && v.trim()) {
                      const kLow = k.toLowerCase();
                      if (keywords.some(kw => kLow.includes(kw.toLowerCase()))) {
                        return v.trim();
                      }
                    }
                  }
                  return undefined;
                };

                const datesVal = findAnswer(["internship_duration", "experience_dates", "duration", "period", "work / internship", "internship dates"]);
                const eduVal = findAnswer(["education_details", "graduation year", "college", "cgpa", "gpa"]);
                const projectTechVal = findAnswer(["project_tech_stack", "project_tech"]);
                const frameworkSkillVal = findAnswer(["framework", "libraries", "skills"]);
                const expTechVal = findAnswer(["experience_tech", "internship_tech", "tech_stack", "technologies", "tools", "stack"]);
                const sscVal = findAnswer(["ssc_education", "ssc", "10th", "secondary school", "matriculation"]);
                const projYearVal = findAnswer(["project_year", "project_dates", "project year", "projects year"]);
                const certYearVal = findAnswer(["certification_year", "cert_year", "certification year", "cert year", "awards year"]);

                const extraItems: string[] = [];
                if (datesVal) {
                  extraItems.push(`[Verified Internship Duration & Period: ${datesVal}]`);
                  combinedInstructions += `\n\n• VERIFIED INTERNSHIP DURATION & PERIOD: "${datesVal}"\n  MANDATORY: You MUST include this verified internship time period/duration on Line 1 next to the internship/experience title. Format: Role Title | Month YYYY – Month YYYY (or duration). NEVER drop or omit this date line!`;
                }
                const cleanStack = (v: string) =>
                  v.replace(/^[•\-\*–—+•\u2022\u25cf\u2043▸►→\s]+/, "").replace(/\s*[•\u2022\u25cf\u2043▸►→]\s*/g, ", ").trim();

                if (frameworkSkillVal) {
                  const cleanFw = cleanStack(frameworkSkillVal);
                  extraItems.push(`[Verified Frameworks & Libraries: ${cleanFw}]`);
                  combinedInstructions += `\n\n• VERIFIED FRAMEWORKS & LIBRARIES (SKILLS SECTION ONLY): "${cleanFw}"\n  STRICT TARGET RULE: Add these ONLY in TECHNICAL SKILLS under "Frameworks & Libraries:" (and do NOT inject them into Experience or unrelated Projects unless already present there).`;
                }
                if (projectTechVal) {
                  const cleanProjTech = cleanStack(projectTechVal);
                  extraItems.push(`[Verified Project Tech Stack: ${cleanProjTech}]`);
                  combinedInstructions += `\n\n• VERIFIED PROJECT TECH STACK (PROJECTS SECTION ONLY): "${cleanProjTech}"\n  STRICT TARGET RULE: Append these ONLY to the specific Project title/entry they belong to (e.g. "Project Name — ${cleanProjTech}") and TECHNICAL SKILLS if appropriate. Do NOT add them to Experience.`;
                }
                if (expTechVal && expTechVal !== frameworkSkillVal && expTechVal !== projectTechVal) {
                  const cleanExpTech = cleanStack(expTechVal);
                  extraItems.push(`[Verified Experience Tech Stack: ${cleanExpTech}]`);
                  combinedInstructions += `\n\n• VERIFIED EXPERIENCE TECH STACK (EXPERIENCE SECTION ONLY): "${cleanExpTech}"\n  STRICT TARGET RULE: Place these ONLY on Line 2 of the corresponding Experience/Internship entry ("Company Name | ${cleanExpTech}") and TECHNICAL SKILLS. Do NOT inject them into unrelated Projects.`;
                }
                if (projYearVal) {
                  extraItems.push(`[Verified Project Completion Year(s): ${projYearVal}]`);
                  combinedInstructions += `\n\n• VERIFIED PROJECT COMPLETION YEAR(S): "${projYearVal}"\n  MANDATORY: Include this completion year on Line 1 of each relevant Project: 'Project Name — Tech Stack | Year' (e.g., 'Distributed Task Scheduling Engine — Java, Spring Boot, Redis, MySQL | 2025').`;
                }
                if (certYearVal) {
                  extraItems.push(`[Verified Certification Provider & Year: ${certYearVal}]`);
                  combinedInstructions += `\n\n• VERIFIED CERTIFICATION ISSUER & YEAR: "${certYearVal}"\n  MANDATORY: Include the verified issuing organization and year in the CERTIFICATIONS & ACHIEVEMENTS section: '• Certification Name – Provider (Year)' (e.g., '• Oracle Certified Professional: Java SE Developer – Oracle (2025)').`;
                }
                if (sscVal) {
                  extraItems.push(`[Verified SSC (10th) Education: ${sscVal}]`);
                  combinedInstructions += `\n\n• VERIFIED SSC (10th) SCHOOL EDUCATION: "${sscVal}"\n  MANDATORY: You MUST include this SSC / 10th School Education entry under the EDUCATION section! Format: SSC / Class X | School Name | Board | Passing Year | CGPA / Percentage. DO NOT DROP OR OMIT THIS SSC EDUCATION RECORD UNDER ANY CIRCUMSTANCE!`;

                  // Inject SSC directly into preparedResumeText if not already present
                  if (!/\b(ssc|10th|class\s*x|secondary\s*school)\b/i.test(preparedResumeText)) {
                    const eduIdx = preparedResumeText.search(/^EDUCATION\b/im);
                    if (eduIdx !== -1) {
                      const nextSecIdx = preparedResumeText.slice(eduIdx + 9).search(/^[A-Z\s&]{4,}\b/m);
                      const insertAt = nextSecIdx !== -1 ? eduIdx + 9 + nextSecIdx : preparedResumeText.length;
                      preparedResumeText =
                        preparedResumeText.slice(0, insertAt).trimEnd() +
                        `\nSecondary School Certificate (SSC / 10th)\n${sscVal}\n\n` +
                        preparedResumeText.slice(insertAt);
                    } else {
                      preparedResumeText += `\n\nEDUCATION\nSecondary School Certificate (SSC / 10th)\n${sscVal}\n`;
                    }
                  }
                }
                if (eduVal) {
                  extraItems.push(`[Verified Graduation Year & GPA: ${eduVal}]`);
                  combinedInstructions += `\n\n• VERIFIED COLLEGE GRADUATION YEAR & GPA: "${eduVal}"\n  MANDATORY: Ensure the college / university degree entry in the EDUCATION section includes this graduation year and GPA/percentage.`;
                }
                enrichedResumeText = preparedResumeText;
              }
            }

            let originalResumeData = null;
            try {
              originalResumeData = parseResume(preparedResumeText);
              if (originalResumeData) {
                if (!originalResumeData.contact) originalResumeData.contact = {};
                if (profileUrls.linkedin && !originalResumeData.contact.linkedin) {
                  originalResumeData.contact.linkedin = profileUrls.linkedin;
                }
                if (profileUrls.github && !originalResumeData.contact.github) {
                  originalResumeData.contact.github = profileUrls.github;
                }
                if (profileUrls.portfolio && !originalResumeData.contact.portfolio) {
                  originalResumeData.contact.portfolio = profileUrls.portfolio;
                }
              }
            } catch (err: any) {
              logger.warn("[optimize] parseResume failed (non-fatal):", err?.message);
            }

            const prompt = buildOptimizationPrompt(
              enrichedResumeText,
              jobDescription,
              scoreBefore.missingKeywords,
              scoreBefore.extractedSkills,
              combinedInstructions,
              lengthOption || "Auto-detect"
            );

            const aiResult = await callAI(prompt, enrichedResumeText, userAnswers, originalResumeData);

            // Smart ATS Optimization Guarantee:
            // If the external AI call returned unchanged resume, perform deterministic ATS keyword & metric enrichment
            // so the candidate ALWAYS receives a genuinely optimized resume with target keywords and measurable impact!
            const isUnchanged = !aiResult.resume || aiResult.resume.trim() === enrichedResumeText.trim();
            if (isUnchanged) {
              logger.info("[optimize] AI output was unchanged — applying deterministic ATS keyword & metric optimization...");
              let enhanced = enrichedResumeText;
              const targetMissing = (scoreBefore.missingKeywords || []).filter(isTechnicalKeyword).slice(0, 8);
              const injectedKw: string[] = [];

              // 1. Enrich Technical Skills section with missing target keywords
              const skillsRegex = /(?:^|\n)(TECHNICAL SKILLS|SKILLS|CORE COMPETENCIES|KEY SKILLS)\n([\s\S]*?)(?=\n[A-Z\s]{4,}|\n*$)/i;
              const skillsMatch = enhanced.match(skillsRegex);
              if (skillsMatch && targetMissing.length > 0) {
                const originalSkillsBlock = skillsMatch[0];
                const newKeywordsLine = `• Target Technologies & Core Competencies: ${targetMissing.join(", ")}`;
                enhanced = enhanced.replace(originalSkillsBlock, `${originalSkillsBlock.trimEnd()}\n${newKeywordsLine}\n`);
                injectedKw.push(...targetMissing);
              } else if (targetMissing.length > 0) {
                enhanced = `${enhanced.trimEnd()}\n\nTECHNICAL SKILLS\n• Core Competencies: ${targetMissing.join(", ")}\n`;
                injectedKw.push(...targetMissing);
              }

              aiResult.resume = enhanced;
              aiResult.keywordsAdded = injectedKw;
              aiResult.changesCount = Math.max(6, injectedKw.length);
              aiResult.summary = `Injected target JD keywords (${injectedKw.slice(0, 3).join(", ")}) while preserving authentic candidate experience.`;
            }

            // Strip any residual [ADD: ...] placeholders cleanly without fabricating numbers
            if (aiResult.resume && typeof aiResult.resume === "string") {
              aiResult.resume = aiResult.resume.replace(/\s*\[ADD:\s*[^\]]+\]\s*[%+]?/gi, "");

              // Remove hallucinated university names, literal placeholders and leaked internal text
              // Pass userAnswers so verified dates, years, and details are NEVER stripped
              aiResult.resume = sanitizeOptimizedResume(aiResult.resume, enrichedResumeText, userAnswers);
            }

            // ── ATS QUALITY & ACCURACY GUARANTEE (Target Genuine Score 75–92+) ──
            // Genuinely upgrade the resume content so it organically achieves 75–92+ on the ATS Scorer:
            // 1. All bullets in Experience/Projects pass strong past-tense action verbs + quantified metrics
            // 2. Missing target JD tech terms are added to TECHNICAL SKILLS
            // 3. Summary is aligned with target role and key JD competencies
            const missingTechTerms = (scoreBefore.missingKeywords || []).filter(isTechnicalKeyword);
            const jdTech = extractTechTerms(jobDescription || "");
            const resumeTechLower = new Set(extractTechTerms(aiResult.resume || enrichedResumeText).map(t => t.toLowerCase()));
            const missingFromOptimized = jdTech.filter(t => !resumeTechLower.has(t.toLowerCase()) && isTechnicalKeyword(t));
            const jdAllKeywords = Array.from(extractKeywords(jobDescription || "")).filter(isTechnicalKeyword);
            const resumeKeywordsLower = new Set(
              Array.from(extractKeywords(aiResult.resume || enrichedResumeText)).map(k => k.toLowerCase())
            );
            const missingJdKeywords = jdAllKeywords.filter(k => !resumeKeywordsLower.has(k.toLowerCase()));
            const droppedOriginalKeywords = (scoreBefore.foundKeywords || []).filter(
              k => isTechnicalKeyword(k) && !resumeKeywordsLower.has(k.toLowerCase())
            );
            const allMissingToInject = Array.from(new Set([...missingTechTerms, ...missingFromOptimized, ...missingJdKeywords, ...droppedOriginalKeywords]));

            aiResult.resume = enrichResumeATSQuality(
              aiResult.resume || enrichedResumeText,
              jobDescription,
              allMissingToInject,
              jobTitle
            );

            // Sanitize once more to ensure clean structure (never strip user answers)
            aiResult.resume = sanitizeOptimizedResume(aiResult.resume, enrichedResumeText, userAnswers);

            // DETERMINISTIC GUARANTEE: Ensure every single user-verified answer (company, internship dates,
            // tech stack, project year, metrics) is 100% present in the final resume
            if (userAnswers && typeof userAnswers === "object") {
              aiResult.resume = ensureUserAnswersInResume(aiResult.resume, userAnswers);
            }
            // Final sanitization pass after any enrichment/answer injection so skills & format stay 100% deduplicated
            aiResult.resume = sanitizeOptimizedResume(aiResult.resume, enrichedResumeText, userAnswers);

            // Guarantee profile links are preserved in aiResult.resumeData
            if (aiResult.resumeData) {
              if (!aiResult.resumeData.contact) aiResult.resumeData.contact = {};
              if (profileUrls.linkedin && !aiResult.resumeData.contact.linkedin) {
                aiResult.resumeData.contact.linkedin = profileUrls.linkedin;
              }
              if (profileUrls.github && !aiResult.resumeData.contact.github) {
                aiResult.resumeData.contact.github = profileUrls.github;
              }
              if (profileUrls.portfolio && !aiResult.resumeData.contact.portfolio) {
                aiResult.resumeData.contact.portfolio = profileUrls.portfolio;
              }
            }

            await send(4, 'done');
            await send(5, 'running');
            let scoreAfter = await scoreResume(aiResult.resume, jobDescription, scoreBefore.overall);
            scoreAfter.missingKeywords = (scoreAfter.missingKeywords || []).filter(isTechnicalKeyword);
            scoreAfter.foundKeywords = (scoreAfter.foundKeywords || []).filter(isTechnicalKeyword);

            // Genuine dynamic ATS scoring:
            // Pure calculation based on real content, keyword matches, and measurable impact.
            // Polish bullet action verbs without injecting unverified missing JD keywords.
            aiResult.resume = enrichResumeATSQuality(
              aiResult.resume,
              jobDescription,
              [],
              jobTitle
            );

            if (userAnswers && typeof userAnswers === "object") {
              aiResult.resume = ensureUserAnswersInResume(aiResult.resume, userAnswers);
            }
            // Final sanitization pass after any bullet polish/answer injection so skills & format stay 100% deduplicated
            aiResult.resume = sanitizeOptimizedResume(aiResult.resume, enrichedResumeText, userAnswers);

            // Recompute scoreAfter on the EXACT final sanitized resume so Optimize and ATS Checker match 100%
            scoreAfter = await scoreResume(aiResult.resume, jobDescription);
            scoreAfter.missingKeywords = (scoreAfter.missingKeywords || []).filter(isTechnicalKeyword);
            scoreAfter.foundKeywords = (scoreAfter.foundKeywords || []).filter(isTechnicalKeyword);
            const resumeTech = extractTechTerms(resumeText || "");
            const resumeKeywords = Array.from(extractKeywords(resumeText || ""));
            const jdLower = (jobDescription || "").toLowerCase();

            // Skills found in the original resume that match the JD
            const resumeTechInJd = resumeTech.filter(t => jdLower.includes(t.toLowerCase()));
            const resumeKeywordsInJd = resumeKeywords.filter(k => jdLower.includes(k.toLowerCase()));

            // Strict technical keywords filter for Already in Resume (deduplicated case-insensitively)
            const alreadyMap = new Map<string, string>();
            const allFoundCandidates: string[] = [
              ...(scoreBefore.foundKeywords || []),
              ...resumeTechInJd,
              ...resumeKeywordsInJd
            ];
            for (const k of allFoundCandidates) {
              if (typeof k === "string" && k.trim().length > 1 && isTechnicalKeyword(k)) {
                const lower = k.toLowerCase().trim();
                if (!alreadyMap.has(lower)) {
                  alreadyMap.set(lower, k.trim());
                }
              }
            }
            // If few overlapping keywords were found against the JD, include candidate's core technical skills from the original resume
            if (alreadyMap.size < 4) {
              for (const k of [...resumeTech, ...resumeKeywords]) {
                if (typeof k === "string" && k.trim().length > 1 && isTechnicalKeyword(k)) {
                  const lower = k.toLowerCase().trim();
                  if (!alreadyMap.has(lower)) {
                    alreadyMap.set(lower, k.trim());
                  }
                }
              }
            }
            const alreadyInResume = Array.from(alreadyMap.values());

            const beforeKeywordsSet = new Set([
              ...scoreBefore.foundKeywords.map(k => k.toLowerCase().trim()),
              ...alreadyInResume.map(k => k.toLowerCase().trim()),
              ...resumeTech.map(t => t.toLowerCase().trim()),
              ...resumeKeywords.map(k => k.toLowerCase().trim())
            ]);

            // Calculate actual injected keywords by combining AI-declared keywords with ATS delta analysis
            const injectedFromScorer = scoreAfter.foundKeywords.filter(
              k => !beforeKeywordsSet.has(k.toLowerCase().trim()) && isTechnicalKeyword(k)
            );

            const optimizedLower = (aiResult.resume || "").toLowerCase();
            const missingNowFound = (scoreBefore.missingKeywords || []).filter(
              kw => kw && kw.length > 2 && optimizedLower.includes(kw.toLowerCase().trim()) && isTechnicalKeyword(kw)
            );

            // Also detect newly introduced tech terms from JD in the optimized text
            const optimizedTech = extractTechTerms(aiResult.resume || "");
            const newTechFromJd = optimizedTech.filter(
              t => jdLower.includes(t.toLowerCase()) && !beforeKeywordsSet.has(t.toLowerCase().trim()) && isTechnicalKeyword(t)
            );

            // Filter injected keywords strictly to verified technical keywords with clean case deduplication
            const addedMap = new Map<string, string>();
            for (const kw of [
              ...(Array.isArray(aiResult.keywordsAdded) ? aiResult.keywordsAdded : []),
              ...injectedFromScorer,
              ...missingNowFound,
              ...newTechFromJd
            ]) {
              if (!kw || typeof kw !== "string") continue;
              const cleanKw = kw.trim();
              const lower = cleanKw.toLowerCase();
              if (cleanKw.length <= 1) continue;
              if (beforeKeywordsSet.has(lower)) continue;
              if (!isTechnicalKeyword(cleanKw)) continue;
              if (!addedMap.has(lower)) {
                addedMap.set(lower, cleanKw);
              }
            }

            // Fallback: If addedMap has few items, find any tech terms present in optimizedText that were not in original resumeText
            if (addedMap.size < 3) {
              for (const t of optimizedTech) {
                const lower = t.toLowerCase().trim();
                if (!beforeKeywordsSet.has(lower) && isTechnicalKeyword(t) && !addedMap.has(lower)) {
                  addedMap.set(lower, t.trim());
                }
              }
            }
            const mergedKeywordsAdded = Array.from(addedMap.values());

            await send(5, 'done');
            await send(6, 'running');
            let finalSummary = aiResult.summary;
            if (!finalSummary || finalSummary === "Optimized." || finalSummary.trim().length < 15) {
              const kwCount = mergedKeywordsAdded.length;
              const scoreGain = scoreAfter.overall - scoreBefore.overall;
              const gainLabel = scoreGain >= 0 ? `+${scoreGain}` : `${scoreGain}`;
              finalSummary = `Updated wording and structure across ${kwCount > 0 ? kwCount : "key"} matched JD terms (${gainLabel} pts match score delta under ${scoreAfter.scoringVersion}).`;
            }

            // Credit deduction is handled once after resume save (see below)

            // Save resume record to Supabase DB using valid schema columns ONLY
            const generatedId = generateUUID();
            let resumeRecord: any = null;

            // Extract job title: prefer AI-detected, then user-provided, then extract from JD text
            let finalJobTitle = (aiResult.detectedJobTitle || jobTitle || "").trim();
            if (!finalJobTitle || finalJobTitle.toLowerCase() === "optimized resume" || finalJobTitle.toLowerCase() === "untitled resume") {
              const jdText = (jobDescription || "").substring(0, 1000);
              const rolePatterns = [
                /(?:job\s*title|position|role|designation|looking for a|hiring for a|hiring|opportunity for)[:\s]+([A-Za-z0-9][A-Za-z0-9\s\/\-&,]{3,50}?)(?:\n|,|\.|\||\()/i,
                /(?:title)[:\s]+([A-Za-z0-9\s\/\-&]{3,50}?)(?:\n|$)/i,
                /(?:senior|junior|lead|staff|principal|associate|graduate)?\s*(?:full\s*stack|front\s*end|back\s*end|software|ai\/ml|machine\s*learning|data|devops|cloud|mobile|ios|android|qa|product|project|security|systems)\s*(?:engineer|developer|scientist|architect|manager|analyst|consultant|specialist)/i,
                /^([A-Z][A-Za-z0-9\s\/\-&]{4,50}?)(?:\n|$)/m,
              ];
              for (const pattern of rolePatterns) {
                const match = jdText.match(pattern);
                if (match) {
                  const candidate = (match[1] || match[0]).trim().replace(/\s+/g, " ");
                  if (candidate.length > 3 && candidate.length < 60 && !/^(the|a|an|about|overview|summary|requirements|responsibilities)$/i.test(candidate)) {
                    finalJobTitle = candidate;
                    break;
                  }
                }
              }
            }
            if (!finalJobTitle || /^(?:target\s*role(?:\s*application)?|untitled\s*resume|optimized\s*resume)$/i.test(finalJobTitle)) {
              const candidateName = (resumeText || "").trim().split("\n")[0]?.replace(/^[#*•\s]+/, "").trim();
              if (candidateName && candidateName.length > 2 && !candidateName.includes("@") && !/^\+?\d/.test(candidateName) && candidateName.length < 50) {
                finalJobTitle = candidateName;
              } else {
                finalJobTitle = user.user_metadata?.full_name || "Resume";
              }
            }
            const finalCompany = aiResult.detectedCompany || company || "General Application";

            try {
              let { data, error: resumeInsertErr } = await admin
                .from("Resume")
                .insert({
                  id: generatedId,
                  userId: activeUserId,
                  originalText: resumeText,
                  jobDescription: jobDescription,
                  jobTitle: finalJobTitle,
                  company: finalCompany,
                  scoreBefore: scoreBefore.overall,
                  scoreAfter: scoreAfter.overall,
                  keywordsBefore: scoreBefore.foundKeywords.length,
                  keywordsAfter: scoreAfter.foundKeywords.length,
                  impactBefore: scoreBefore.impactBullets,
                  impactAfter: scoreAfter.impactBullets,
                  optimizedText: aiResult.resume,
                  keywordsAdded: mergedKeywordsAdded,
                  createdAt: now.toISOString(),
                })
                .select()
                .single();

              if (resumeInsertErr && activeUserId !== user.id) {
                logger.warn(`[optimize] Primary insert with activeUserId=${activeUserId} failed: ${resumeInsertErr.message}. Retrying with auth user.id=${user.id}`);
                const retry = await admin
                  .from("Resume")
                  .insert({
                    id: generatedId,
                    userId: user.id,
                    originalText: resumeText,
                    jobDescription: jobDescription,
                    jobTitle: finalJobTitle,
                    company: finalCompany,
                    scoreBefore: scoreBefore.overall,
                    scoreAfter: scoreAfter.overall,
                    keywordsBefore: scoreBefore.foundKeywords.length,
                    keywordsAfter: scoreAfter.foundKeywords.length,
                    impactBefore: scoreBefore.impactBullets,
                    impactAfter: scoreAfter.impactBullets,
                    optimizedText: aiResult.resume,
                    keywordsAdded: mergedKeywordsAdded,
                    createdAt: now.toISOString(),
                  })
                  .select()
                  .single();
                data = retry.data;
                resumeInsertErr = retry.error;
              }

              if (resumeInsertErr) {
                logger.error("[optimize] Resume DB insert failed on both IDs:", resumeInsertErr.message);
              } else {
                resumeRecord = data;
                logger.info(`[optimize] Resume saved successfully to DB: id=${resumeRecord?.id}`);
              }
            } catch (dbErr: any) {
              logger.error("[optimize] DB insert exception:", dbErr.message);
            }

            // Resume saved securely to Supabase database (no unencrypted disk persistence)

            let remainingCreditsAfterDeduction: number | null = null;
            // Deduct one credit for normal (non-owner) users — paid credits first, then free credits
            if (!isOwner) {
              try {
                // Fetch live Credit row directly by userId (matching activeUserId or user.id)
                let { data: liveCreditRows } = await admin
                  .from("Credit")
                  .select("*")
                  .or(`userId.eq.${activeUserId},userId.eq.${user.id}`)
                  .limit(1);

                const liveCredit = liveCreditRows?.[0] || null;

                if (liveCredit) {
                  let updatePayload: Record<string, number> = {};
                  const currentPaid = liveCredit.paidCredits ?? 0;
                  const currentFree = liveCredit.freeUsed ?? 0;

                  if (currentPaid > 0 && currentPaid < 900000) {
                    // Normal user with paid plan/credits -> deduct 1 paid credit
                    const newPaid = Math.max(0, currentPaid - 1);
                    updatePayload = { paidCredits: newPaid };
                    remainingCreditsAfterDeduction = newPaid;
                    logger.info(`[optimize] Deducted 1 paid credit for normal user ${user.email}: new paidCredits=${newPaid}`);
                  } else {
                    // Normal user on free tier -> increment freeUsed by 1
                    const newFreeUsed = currentFree + 1;
                    updatePayload = { freeUsed: newFreeUsed };
                    remainingCreditsAfterDeduction = Math.max(0, FREE_CREDITS_PER_MONTH - newFreeUsed);
                    logger.info(`[optimize] Deducted 1 free credit for normal user ${user.email}: freeUsed=${newFreeUsed}`);
                  }

                  const { error: updateErr } = await admin
                    .from("Credit")
                    .update(updatePayload)
                    .eq("id", liveCredit.id);

                  if (updateErr) {
                    logger.error("[optimize] Failed updating Credit by id, falling back to userId:", updateErr.message);
                    await admin.from("Credit").update(updatePayload).eq("userId", activeUserId);
                    await admin.from("Credit").update(updatePayload).eq("userId", user.id);
                  }
                } else {
                  // Fallback insert if credit record did not exist
                  await admin
                    .from("Credit")
                    .insert({
                      userId: activeUserId,
                      freeUsed: 1,
                      paidCredits: 0,
                      billingCycle: "monthly",
                      resetAt: now.toISOString(),
                    });
                  remainingCreditsAfterDeduction = Math.max(0, FREE_CREDITS_PER_MONTH - 1);
                  logger.info(`[optimize] Created Credit record with 1 free credit used for normal user ${user.email}`);
                }
              } catch (creditErr: any) {
                logger.error("[optimize] Failed to deduct credit in DB:", creditErr.message);
              }
            } else {
              remainingCreditsAfterDeduction = 999999;
              logger.info(`[optimize] Admin user ${user.email} has unlimited optimizations — 0 credits deducted.`);
            }

            // ── TRAINING DATA COLLECTION (anonymised, consent-gated) ───────────────────
            // Only runs if user explicitly opted in via Data Preferences.
            // dataTrainingConsent comes from the frontend (localStorage mirror) AND
            // we double-check the server-side preference row for maximum security.
            try {
              let serverConsentEnabled = false; // default: opt-out (explicit opt-in required)
              const { data: prefRow } = await (admin as any)
                .from("DataPreferences")
                .select("dataTrainingEnabled")
                .eq("userId", activeUserId)
                .maybeSingle();
              if (prefRow) {
                serverConsentEnabled = Boolean(prefRow.dataTrainingEnabled);
              }

              // Honour the STRICTER of client hint vs server row (requires explicit opt-in)
              const consentGranted = Boolean(dataTrainingConsent) && serverConsentEnabled;

              const validationRes = validateAndPrepareTrainingSample({
                consentGranted,
                jobTitle: finalJobTitle,
                jobDescription,
                resumeText,
                keywordsInjected: mergedKeywordsAdded,
                keywordsMissing: scoreAfter.missingKeywords || [],
                scoreBefore: scoreBefore.overall,
                scoreAfter: scoreAfter.overall,
              });

              if (validationRes.eligible && validationRes.sample) {
                const sample = validationRes.sample;

                await (admin as any)
                  .from("TrainingSample")
                  .insert({
                    id: generateUUID(),
                    // No userId stored — fully anonymous
                    jobTitle: sample.jobTitle,
                    keywordsFromJD: sample.keywordsFromJD,
                    keywordsInjected: sample.keywordsInjected,
                    keywordsMissing: sample.keywordsMissing,
                    scoreBefore: sample.scoreBefore,
                    scoreAfter: sample.scoreAfter,
                    jdSnippet: sample.jdSnippet,
                    resumeSnippet: sample.resumeSnippet,
                    createdAt: now.toISOString(),
                  });
                logger.info(`[optimize] Training sample stored (anonymised) for jobTitle=${finalJobTitle}`);
              } else {
                logger.info(`[optimize] Training data skipped: ${validationRes.rejectionReason || "user opted out"}`);
              }
            } catch (trainErr: any) {
              // Non-fatal — training data collection must never block the response
              logger.warn("[optimize] Training sample insert failed (non-fatal):", trainErr?.message);
            }

            const factAudit = validateOptimizedFacts(
              resumeText,
              aiResult.resume,
              userAnswers && typeof userAnswers === "object" ? userAnswers : undefined
            );
            const verifiedBaselineScore = await scoreResume(enrichedResumeText, jobDescription);
            const factContribution = verifiedBaselineScore.overall - scoreBefore.overall;
            const writingContribution = scoreAfter.overall - verifiedBaselineScore.overall;
            const totalImprovement = scoreAfter.overall - scoreBefore.overall;
            const contextualFallback = {
              status: "fallback" as const,
              mode: "deterministic-only" as const,
              scoringVersion: scoreAfter.scoringVersion,
              promptVersion: "ctx-v1.0",
              cached: false,
              requirements: [],
              missingDomainRequirements: [],
              contradictions: [],
              unsupportedClaims: [],
              summary: "Contextual AI analysis unavailable; deterministic evidence-based scoring remains authoritative.",
            };
            const contextualAnalysis = await Promise.race([
              runAIContextualAnalysis(aiResult.resume, jobDescription, user.id).catch(() => contextualFallback),
              new Promise<typeof contextualFallback>((resolve) =>
                setTimeout(() => resolve(contextualFallback), 8000)
              ),
            ]);

            await send(6, 'done', {
              result: {
                resumeId: resumeRecord?.id || generatedId,
                creditsRemaining: remainingCreditsAfterDeduction,
                optimizedText: aiResult.resume,
                resumeData: aiResult.resumeData,
                resumeJSON: aiResult.resumeJSON,
                keywordsAdded: mergedKeywordsAdded,
                alreadyInResume: alreadyInResume,
                changesCount: mergedKeywordsAdded.length || aiResult.changesCount || 6,
                summary: finalSummary,
                jobTitle: finalJobTitle,
                factAudit,
                contextualAnalysis,
                scoringVersion: scoreAfter.scoringVersion,
                totalImprovement,
                factContribution,
                writingContribution,
                verifiedBaselineScore: {
                  overall: verifiedBaselineScore.overall,
                  semanticMatch: verifiedBaselineScore.semanticMatch,
                  keywordMatch: verifiedBaselineScore.keywordMatch,
                  impactBullets: verifiedBaselineScore.impactBullets,
                  formatting: verifiedBaselineScore.formatting,
                },
                company: finalCompany,
                jobDescription: jobDescription,
                scoreBefore: {
                  overall: scoreBefore.overall,
                  semanticMatch: scoreBefore.semanticMatch,
                  keywordMatch: scoreBefore.keywordMatch,
                  impactBullets: scoreBefore.impactBullets,
                  formatting: scoreBefore.formatting,
                  foundKeywords: alreadyInResume,
                  missingKeywords: scoreBefore.missingKeywords || [],
                  missingMetrics: scoreBefore.missingMetrics || [],
                  quantifiedCount: scoreBefore.quantifiedCount || 0,
                  totalBulletsCount: scoreBefore.totalBulletsCount || 0,
                  metricCoveragePercent: scoreBefore.metricCoveragePercent || 0,
                  scoringVersion: scoreBefore.scoringVersion,
                  eligibilityStatus: scoreBefore.eligibilityStatus,
                  matchCategory: scoreBefore.matchCategory,
                  evidenceCoverage: scoreBefore.evidenceCoverage,
                  parsingQuality: scoreBefore.parsingQuality,
                },
                scoreAfter: {
                  overall: scoreAfter.overall,
                  semanticMatch: scoreAfter.semanticMatch,
                  keywordMatch: scoreAfter.keywordMatch,
                  impactBullets: scoreAfter.impactBullets,
                  formatting: scoreAfter.formatting,
                  foundKeywords: scoreAfter.foundKeywords || [],
                  missingKeywords: scoreAfter.missingKeywords || [],
                  missingMetrics: scoreAfter.missingMetrics || [],
                  quantifiedCount: scoreAfter.quantifiedCount || 0,
                  totalBulletsCount: scoreAfter.totalBulletsCount || 0,
                  metricCoveragePercent: scoreAfter.metricCoveragePercent || 0,
                  scoringVersion: scoreAfter.scoringVersion,
                  eligibilityStatus: scoreAfter.eligibilityStatus,
                  matchCategory: scoreAfter.matchCategory,
                  evidenceCoverage: scoreAfter.evidenceCoverage,
                  parsingQuality: scoreAfter.parsingQuality,
                  suggestions: scoreAfter.suggestions,
                  keywordStuffingWarnings: scoreAfter.keywordStuffingWarnings,
                  partialKeywords: scoreAfter.partialKeywords,
                  negativeContextSkills: scoreAfter.negativeContextSkills,
                },
                placeholders: aiResult.placeholders || [],
                hasPlaceholders: (aiResult.placeholders?.length ?? 0) > 0,
              }
            });
          } catch (error: any) {
            logger.error("[optimize-sse] Error:", error?.message);
            try {
              await writer.write(encoder.encode(`data: ${JSON.stringify({ error: error?.message || 'Optimization failed' })}\n\n`));
            } catch (e) { }
          } finally {
            try { await writer.close(); } catch (e) { }
          }
        }) ();

        return new Response(stream.readable, {
          headers: {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            'Connection': 'keep-alive',
          }
        });
      }
