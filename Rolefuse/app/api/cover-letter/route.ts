import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buildCoverLetterPrompt } from "@/lib/ai/prompts";
import { callAIText } from "@/lib/ai/router";
import { validateResumeAndJdInputs } from "@/lib/validation/input-classifier";
import { logger } from "@/lib/logger";

export async function POST(request: NextRequest) {
  try {
    const supabase = createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const isEmailUser = user.app_metadata?.provider === "email" || user.identities?.[0]?.provider === "email";
    if (isEmailUser && !user.email_confirmed_at) {
      return NextResponse.json({ error: "Please verify your email address to generate cover letters." }, { status: 403 });
    }

    const body = await request.json();
    const { resumeText, jobDescription, jobTitle, company, tone, resumeId } = body;

    if (!resumeText || typeof resumeText !== "string" || !resumeText.trim()) {
      return NextResponse.json(
        { error: "Resume text is required to generate a personalized cover letter." },
        { status: 400 }
      );
    }

    if (!jobDescription || typeof jobDescription !== "string" || jobDescription.trim().length < 50) {
      return NextResponse.json(
        { error: "Job description is required and must contain at least 50 characters." },
        { status: 400 }
      );
    }

    const inputCheck = validateResumeAndJdInputs(resumeText, jobDescription, {
      requireResume: true,
      requireJd: true,
    });
    if (!inputCheck.valid) {
      return NextResponse.json(
        { error: inputCheck.error, resumeError: inputCheck.resumeError, jdError: inputCheck.jdError },
        { status: 400 }
      );
    }

    const { getAdminClient } = await import("@/lib/supabase/admin");
    const { resolveUserPlan } = await import("@/lib/server-plan");
    const admin = getAdminClient();
    const plan = await resolveUserPlan(user);
    const isOwner = plan.isOwner;
    const activeUserId = plan.activeUserId;
    const userCreditRow: any = plan.creditRow;
    let currentLetterCount = 0;
    const letterLimit = plan.limits.coverLettersPerMonth;

    if (!isOwner) {
      const hasPaidCredits = (userCreditRow?.paidCredits ?? 0) > 0;
      const isProMax = plan.planId === "promax";
      const isPaidUser = plan.planId === "premium" || isProMax;

      // Count cover letters created this month
      const startOfMonth = new Date();
      startOfMonth.setDate(1);
      startOfMonth.setHours(0, 0, 0, 0);

      const userIds = Array.from(new Set([activeUserId, user.id, user.email].filter(Boolean)));
      const { count: monthlyLettersCount } = await admin
        .from("Resume")
        .select("id", { count: "exact", head: true })
        .in("userId", userIds)
        .not("coverLetter", "is", null)
        .gte("createdAt", startOfMonth.toISOString());

      currentLetterCount = monthlyLettersCount || 0;

      if (!isPaidUser) {
        if (currentLetterCount >= 1 || (userCreditRow?.freeUsed ?? 0) >= 1) {
          return NextResponse.json(
            { error: "You have used your 1 free cover letter sample. Please upgrade to Premium Pro (5 letters/month) or Pro Max (15 letters/month) to continue generating tailored cover letters." },
            { status: 403 }
          );
        }
      } else {
        if (currentLetterCount >= letterLimit) {
          return NextResponse.json(
            { error: `You have reached your monthly quota of ${letterLimit} cover letters on ${isProMax ? "Pro Max" : "Premium Pro"}. ${isProMax ? "Please wait for your next billing cycle reset." : "Please upgrade to Pro Max for 15 cover letters per month."}` },
            { status: 403 }
          );
        }
        if (!hasPaidCredits && !plan.isFirst50) {
          return NextResponse.json(
            { error: "You have 0 credits remaining in your plan. Please wait for your next billing cycle reset or renew your plan to continue using Cover Letter Studio." },
            { status: 403 }
          );
        }
      }
    }

    const prompt = buildCoverLetterPrompt(
      resumeText,
      jobDescription,
      jobTitle || "target position",
      company || "company",
      tone
    );

    const coverLetter = await callAIText(prompt);

    // Persist cover letter to database for history retention based on plan
    let persistedResumeId = resumeId || null;
    try {
      if (persistedResumeId) {
        await admin
          .from("Resume")
          .update({ coverLetter })
          .eq("id", persistedResumeId);
      } else {
        const { data: newResume } = await admin
          .from("Resume")
          .insert({
            userId: activeUserId,
            jobTitle: (jobTitle || "Target Role").trim(),
            company: (company || "Target Company").trim(),
            originalText: resumeText,
            optimizedText: resumeText,
            jobDescription: jobDescription,
            coverLetter: coverLetter,
            scoreBefore: 70,
            scoreAfter: 75,
            createdAt: new Date().toISOString(),
          })
          .select("id")
          .maybeSingle();

        if (newResume?.id) {
          persistedResumeId = newResume.id;
        }
      }
    } catch (saveErr: any) {
      logger.warn("[cover-letter] Failed to persist cover letter to DB:", saveErr?.message);
    }

    // Deduct 1 credit for non-owners (cuts from paidCredits or increments freeUsed)
    let remainingCredits: number | null = null;
    if (!isOwner && userCreditRow) {
      try {
        const currentPaid = userCreditRow.paidCredits ?? 0;
        if (currentPaid > 0) {
          const newPaidCredits = Math.max(0, currentPaid - 1);
          await admin
            .from("Credit")
            .update({ paidCredits: newPaidCredits })
            .eq("id", userCreditRow.id);
          remainingCredits = newPaidCredits;
          logger.info(`[cover-letter] Deducted 1 paid credit for ${user.email}. Remaining: ${newPaidCredits}`);
        } else {
          const currentFreeUsed = userCreditRow.freeUsed ?? 0;
          const newFreeUsed = currentFreeUsed + 1;
          await admin
            .from("Credit")
            .update({ freeUsed: newFreeUsed })
            .eq("id", userCreditRow.id);
          remainingCredits = 0;
          logger.info(`[cover-letter] Incremented freeUsed for ${user.email}: ${newFreeUsed}`);
        }
      } catch (deductErr: any) {
        logger.error("[cover-letter] Failed to deduct credit:", deductErr.message);
      }
    }

    return NextResponse.json({
      coverLetter,
      remainingCredits,
      resumeId: persistedResumeId,
      usage: isOwner ? { used: 0, limit: 999999 } : { used: currentLetterCount + 1, limit: letterLimit },
    });
  } catch (error: any) {
    logger.error("[cover-letter] API Route error:", error?.message);
    return NextResponse.json(
      { error: error?.message || "Failed to generate personalized cover letter." },
      { status: 500 }
    );
  }
}
