import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buildLinkedInOptimizerPrompt } from "@/lib/ai/prompts";
import { callAIText, sanitizeJobDescription } from "@/lib/ai/router";
import { scoreResume, SCORING_VERSION } from "@/lib/ats/scorer";
import { gatherAllMissingQuestions } from "@/lib/pre-check";
import { validateLinkedInPackFacts } from "@/lib/resume/fact-validator";
import { buildPersonalizationPromptHint, DEFAULT_USER_PREFERENCES } from "@/lib/preferences/personalization";
import { validateLinkedInProfileUrl } from "@/lib/validation/safe-url";
import { logger } from "@/lib/logger";

export const maxDuration = 60;

function extractJSON(text: string) {
  let cleaned = (text || "").trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned
      .replace(/^```(?:json)?\r?\n?/i, "")
      .replace(/\r?\n?```$/i, "")
      .trim();
  }
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      const sub = cleaned.slice(start, end + 1);
      try {
        return JSON.parse(sub);
      } catch {
        // Strip trailing commas before closing braces/brackets
        const repaired = sub.replace(/,\s*([}\]])/g, "$1");
        return JSON.parse(repaired);
      }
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

    // Accept any non-empty target job description or role input and optimize accordingly
    const rawJd = typeof jobDescription === "string" ? jobDescription.trim() : "";
    const effectiveJd = rawJd || (typeof targetRole === "string" ? targetRole.trim() : "");
    if (!effectiveJd) {
      return NextResponse.json(
        { error: "Target job description or target role is required." },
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

    // Use ONLY the LinkedIn profile text/PDF provided by the user.
    // Do NOT silently substitute a saved resume when a LinkedIn URL is given.
    const content = typeof resumeText === "string" ? resumeText.trim() : "";

    const cleanJobDescription = sanitizeJobDescription(effectiveJd);

    // Validate LinkedIn URL format if provided
    let normalizedLinkedInUrl = linkedinUrl;
    if (linkedinUrl && typeof linkedinUrl === "string" && linkedinUrl.trim()) {
      const urlCheck = validateLinkedInProfileUrl(linkedinUrl);
      if (!urlCheck.validProfile) {
        return NextResponse.json(
          { error: urlCheck.error || "Invalid LinkedIn profile URL. Use format https://www.linkedin.com/in/your-username/" },
          { status: 400 }
        );
      }
      normalizedLinkedInUrl = urlCheck.normalizedUrl;
    }

    // Never fabricate a profile or silently swap in a saved resume when no LinkedIn profile content is provided
    if (!content) {
      if (normalizedLinkedInUrl) {
        return NextResponse.json(
          {
            error:
              "RoleFuse does not substitute your saved resume for a LinkedIn URL, and LinkedIn does not allow direct fetching or scraping of profile URLs without approved API access. Please upload your LinkedIn profile PDF (Profile → More → Save to PDF) or paste your LinkedIn profile text to analyze your actual LinkedIn profile.",
            sourceType: "LINKEDIN_REQUIRES_PDF",
            normalizedUrl: normalizedLinkedInUrl,
          },
          { status: 422 }
        );
      }
      return NextResponse.json(
        { error: "Please upload your LinkedIn profile PDF (More → Save to PDF) or paste your LinkedIn profile text." },
        { status: 400 }
      );
    }

    // Exact LinkedIn profile parser & shared ATS v3.0 resume optimizer scoring engine
    const { parseLinkedInProfile, calculateLinkedInProfileMetrics } = await import("@/lib/parser/linkedin-parser");
    const parsedProfile = parseLinkedInProfile(content, normalizedLinkedInUrl);
    const metrics = calculateLinkedInProfileMetrics(parsedProfile, cleanJobDescription, targetRole);
    const atsBefore = await scoreResume(content, cleanJobDescription).catch(() => null);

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
      normalizedLinkedInUrl || parsedProfile.linkedinUrl,
      parsedProfile,
      metrics
    );
    if (personalizationHint) {
      prompt += `\n\n${personalizationHint}`;
    }

    const rawResponse = await callAIText(prompt, {
      task: "generation",
      temperature: 0.25,
      timeoutMs: 45000,
    });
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

    // Merge exact parsed profile, shared ATS v3.0 score, deterministic section scores, AI Questions, and fact-check audit
    parsedData.extractedProfile = parsedProfile;
    if (metrics.profileScore) {
      parsedData.profileScore = metrics.profileScore;
    }
    parsedData.sectionScores = metrics.sectionScores;
    parsedData.scoringVersion = atsBefore ? SCORING_VERSION : metrics.scoringVersion;
    parsedData.roleFamily = metrics.roleFamily;
    parsedData.scoringDisclaimer = metrics.scoringDisclaimer;
    if (atsBefore) {
      parsedData.atsScore = atsBefore;
      const topHeadline = parsedData.headlines?.[0]?.headline || "";
      const topAbout = parsedData.aboutSummaries?.[0]?.content || "";
      const optimizedCombined = [topHeadline, topAbout, content].filter(Boolean).join("\n\n");
      const atsAfter = await scoreResume(optimizedCombined, cleanJobDescription).catch(() => null);
      if (atsAfter) {
        parsedData.atsScoreAfter = atsAfter;
      }
    }
    parsedData.suggestedQuestions = gatherAllMissingQuestions(content, cleanJobDescription);
    parsedData.factAudit = validateLinkedInPackFacts(content, parsedData);

    const atsMissing = atsBefore?.missingKeywords || [];
    const atsFound = atsBefore?.foundKeywords || [];
    if (!parsedData.skillGaps) {
      parsedData.skillGaps = {
        missingSkills: Array.from(new Set([...atsMissing, ...metrics.missingSkills])).slice(0, 20),
        matchedSkills: Array.from(new Set([...atsFound, ...metrics.matchedSkills])),
      };
    } else {
      parsedData.skillGaps.missingSkills = Array.from(new Set([
        ...atsMissing.slice(0, 15),
        ...metrics.missingSkills.slice(0, 15),
        ...(parsedData.skillGaps.missingSkills || []),
      ])).slice(0, 20);

      parsedData.skillGaps.matchedSkills = Array.from(new Set([
        ...atsFound,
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

