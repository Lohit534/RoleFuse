import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buildLinkedInOptimizerPrompt } from "@/lib/ai/prompts";
import { callAIText, sanitizeJobDescription } from "@/lib/ai/router";
import { validateResumeAndJdInputs } from "@/lib/validation/input-classifier";
import { gatherAllMissingQuestions } from "@/lib/pre-check";
import { validateLinkedInPackFacts } from "@/lib/resume/fact-validator";
import { buildPersonalizationPromptHint, DEFAULT_USER_PREFERENCES } from "@/lib/preferences/personalization";
import { logger } from "@/lib/logger";

function extractJSON(text: string) {
  try {
    return JSON.parse(text);
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (match) {
      return JSON.parse(match[0]);
    }
    throw new Error("Invalid AI LinkedIn JSON format");
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { getAdminClient } = await import("@/lib/supabase/admin");
    const { resolveUserPlan } = await import("@/lib/server-plan");
    const admin = getAdminClient();
    const plan = await resolveUserPlan(user);
    const isOwner = plan.isOwner;
    const activeUserId = plan.activeUserId;
    const userCreditRow: any = plan.creditRow;

    if (!isOwner) {
      if (!plan.limits.linkedinOptimizer) {
        return NextResponse.json(
          { error: "LinkedIn Profile Optimizer is exclusively available for Pro Max members. Please upgrade to Pro Max to access." },
          { status: 403 }
        );
      }

      // Credit-wise check on 60 credits pool: LinkedIn Profile Optimization requires 2 credits
      const currentCredits = userCreditRow?.paidCredits ?? 0;
      if (currentCredits < 2) {
        return NextResponse.json(
          { error: `LinkedIn Profile Optimization requires 2 Pro Max credits. You have ${currentCredits} credit${currentCredits === 1 ? "" : "s"} remaining in your pool. Please top up or renew your credits to continue.` },
          { status: 403 }
        );
      }
    }

    const body = await request.json();
    const { resumeText, targetRole, industry, jobDescription, linkedinUrl } = body;

    // Strict validation: Job description must be provided and contain at least 50 characters
    if (!jobDescription || typeof jobDescription !== "string" || jobDescription.trim().length < 50) {
      return NextResponse.json(
        { error: "Target job description is required and must contain at least 50 characters." },
        { status: 400 }
      );
    }

    const inputCheck = validateResumeAndJdInputs(
      typeof resumeText === "string" ? resumeText : "",
      jobDescription,
      { requireResume: false, requireJd: true }
    );
    if (!inputCheck.valid) {
      return NextResponse.json(
        { error: inputCheck.error, resumeError: inputCheck.resumeError, jdError: inputCheck.jdError },
        { status: 400 }
      );
    }

    const userIds = Array.from(
      new Set(
        [
          activeUserId,
          user.id,
          user.email,
          user.user_metadata?.email,
          user.email?.toLowerCase(),
        ].filter(Boolean)
      )
    );

    // Use provided resume/profile text or look up candidate's latest saved resume across user aliases
    let content = resumeText;
    if (!content || !content.trim()) {
      for (const uid of userIds) {
        try {
          const { data: dbResumes } = await admin
            .from("Resume")
            .select("originalText, optimizedText")
            .eq("userId", uid)
            .order("createdAt", { ascending: false })
            .limit(5);
          if (dbResumes && dbResumes.length > 0) {
            for (const r of dbResumes) {
              const txt = r.optimizedText || r.originalText;
              if (txt && txt.trim().length > 80) {
                content = txt;
                break;
              }
            }
          }
        } catch (_e) {}
        if (content) break;
      }
    }

    // Also check optimization history for candidate profile data if not yet found
    if (!content || !content.trim()) {
      for (const uid of userIds) {
        try {
          const { data: hist } = await admin
            .from("History")
            .select("optimizedResumeText, resumeText, inputResume")
            .eq("userId", uid)
            .order("createdAt", { ascending: false })
            .limit(3);
          if (hist && hist.length > 0) {
            for (const h of hist) {
              const txt = h.optimizedResumeText || h.resumeText || h.inputResume;
              if (txt && txt.trim().length > 80) {
                content = txt;
                break;
              }
            }
          }
        } catch (_e) {}
        if (content) break;
      }
    }

    const cleanJobDescription = sanitizeJobDescription(jobDescription);

    // Exact LinkedIn profile parser & ATS metrics calculation
    const { parseLinkedInProfile, calculateLinkedInProfileMetrics } = await import("@/lib/parser/linkedin-parser");
    const parsedProfile = parseLinkedInProfile(content || "", linkedinUrl);
    const metrics = calculateLinkedInProfileMetrics(parsedProfile, cleanJobDescription, targetRole);

    if (!content || !content.trim()) {
      if (linkedinUrl) {
        content = `LinkedIn Profile: ${parsedProfile.fullName}\nHeadline: ${parsedProfile.headline}\nTarget Role: ${targetRole || "Technical Role"}\nURL: ${linkedinUrl}`;
      } else {
        return NextResponse.json(
          { error: "LinkedIn Profile URL or profile content is required." },
          { status: 400 }
        );
      }
    }

    // Load user-isolated Data Preferences for personalization (optional, never leaks across accounts)
    let personalizationHint = "";
    try {
      const { data: prefRow } = await (admin as any)
        .from("DataPreferences")
        .select("*")
        .eq("userId", user.id)
        .maybeSingle();
      if (prefRow) {
        personalizationHint = buildPersonalizationPromptHint({
          ...DEFAULT_USER_PREFERENCES,
          personalizationEnabled:
            typeof prefRow.personalizationEnabled === "boolean"
              ? prefRow.personalizationEnabled
              : true,
          styleProfile: prefRow.styleProfile || DEFAULT_USER_PREFERENCES.styleProfile,
        });
      }
    } catch {}

    let prompt = buildLinkedInOptimizerPrompt(
      content,
      targetRole || parsedProfile.headline || "Target Industry Professional",
      industry || "Technology / Corporate",
      cleanJobDescription,
      linkedinUrl || parsedProfile.linkedinUrl,
      parsedProfile,
      metrics
    );
    if (personalizationHint) {
      prompt += `\n\n${personalizationHint}`;
    }

    const rawResponse = await callAIText(prompt);
    const parsedData = extractJSON(rawResponse);

    // Enforce LinkedIn platform limits (Headline <= 220 chars, About <= 2600 chars)
    if (Array.isArray(parsedData.headlines)) {
      parsedData.headlines = parsedData.headlines.map((h: any) => ({
        ...h,
        headline: typeof h?.headline === "string" ? h.headline.slice(0, 220) : h?.headline,
      }));
    }
    if (Array.isArray(parsedData.aboutSummaries)) {
      parsedData.aboutSummaries = parsedData.aboutSummaries.map((a: any) => ({
        ...a,
        content: typeof a?.content === "string" ? a.content.slice(0, 2600) : a?.content,
      }));
    }

    // Merge exact parsed profile, deterministic section scores, AI Questions, and fact-check audit
    parsedData.extractedProfile = parsedProfile;
    if (metrics.profileScore) {
      parsedData.profileScore = metrics.profileScore;
    }
    parsedData.sectionScores = metrics.sectionScores;
    parsedData.scoringVersion = metrics.scoringVersion;
    parsedData.roleFamily = metrics.roleFamily;
    parsedData.scoringDisclaimer = metrics.scoringDisclaimer;
    parsedData.suggestedQuestions = gatherAllMissingQuestions(content, cleanJobDescription);
    parsedData.factAudit = validateLinkedInPackFacts(content, parsedData);

    if (!parsedData.skillGaps) {
      parsedData.skillGaps = {
        missingSkills: metrics.missingSkills.slice(0, 20),
        matchedSkills: metrics.matchedSkills,
      };
    } else {
      parsedData.skillGaps.missingSkills = Array.from(new Set([
        ...metrics.missingSkills.slice(0, 15),
        ...(parsedData.skillGaps.missingSkills || []),
      ])).slice(0, 20);

      parsedData.skillGaps.matchedSkills = Array.from(new Set([
        ...metrics.matchedSkills,
        ...(parsedData.skillGaps.matchedSkills || []),
      ]));
    }

    // Deduct 2 credits for non-owner Pro Max users
    let remainingCredits: number | null = null;
    if (!isOwner && userCreditRow) {
      try {
        const currentPaid = userCreditRow.paidCredits ?? 0;
        const newPaidCredits = Math.max(0, currentPaid - 2);
        const creditTargetId = userCreditRow.userId || activeUserId;
        await admin
          .from("Credit")
          .update({ paidCredits: newPaidCredits })
          .eq("id", userCreditRow.id);
        remainingCredits = newPaidCredits;
        logger.info(`[linkedin-optimize] Deducted 2 credits for ${user.email}. Remaining credits: ${newPaidCredits}`);
      } catch (deductErr: any) {
        logger.error("[linkedin-optimize] Failed to deduct credit:", deductErr.message);
      }
    }

    return NextResponse.json({
      success: true,
      data: parsedData,
      remainingCredits
    });
  } catch (error: any) {
    logger.error("[linkedin-optimize] API error:", error?.message);
    return NextResponse.json(
      { error: error?.message || "Failed to generate LinkedIn optimization pack." },
      { status: 500 }
    );
  }
}

