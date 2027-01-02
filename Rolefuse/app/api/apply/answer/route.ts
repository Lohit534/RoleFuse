import { NextRequest, NextResponse } from "next/server";
import { callAIText } from "@/lib/ai/router";
import { ApplicationProfile, isSensitiveQuestion } from "@/lib/apply/profile";
import { applyCorsHeaders, handleApplyOptions } from "@/lib/apply/cors";
import { getApplyAuthUser } from "@/lib/apply/auth";

export async function OPTIONS(request: NextRequest) {
  return handleApplyOptions(request);
}

export async function POST(request: NextRequest) {
  const cors = applyCorsHeaders(request);
  try {
    const auth = await getApplyAuthUser(request);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: cors });
    }
    const { user } = auth;

    const { question, jobContext, maxChars, maxWords, regenerate } = await request.json();
    const q = String(question || "").trim();
    if (!q) {
      return NextResponse.json({ error: "Missing question." }, { status: 400, headers: cors });
    }

    // Never auto-answer sensitive, legal, demographic, compensation, or authorization questions
    if (isSensitiveQuestion(q)) {
      return NextResponse.json(
        {
          answer: null,
          requiresReview: true,
          reason: "Sensitive, legal, demographic, or compensation question — please answer manually.",
        },
        { headers: cors }
      );
    }

    const { getAdminClient } = await import("@/lib/supabase/admin");
    const admin = getAdminClient() as any;
    const { data: profileRow } = await admin
      .from("Resume")
      .select("originalText")
      .eq("userId", user.id)
      .eq("jobTitle", "__APPLY_PROFILE__")
      .maybeSingle();

    let profile = {} as Partial<ApplicationProfile>;
    if (profileRow?.originalText) {
      try {
        profile = JSON.parse(profileRow.originalText) as Partial<ApplicationProfile>;
      } catch {}
    } else if (user.user_metadata?.rolefuse_apply_profile) {
      profile = user.user_metadata.rolefuse_apply_profile as Partial<ApplicationProfile>;
    }
    const normalizedKey = q.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

    // 1. Check saved confirmed user answers first unless regenerating
    if (!regenerate && profile.savedAnswers && typeof profile.savedAnswers === "object") {
      for (const [k, v] of Object.entries(profile.savedAnswers)) {
        if (k.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() === normalizedKey && String(v).trim()) {
          return NextResponse.json(
            {
              answer: String(v).trim(),
              requiresReview: false,
              source: "saved_memory",
            },
            { headers: cors }
          );
        }
      }
    }

    // 2. Deterministic AI draft using ONLY verified profile facts
    const factBlock = [
      profile.fullName ? `Name: ${profile.fullName}` : "",
      profile.headline ? `Headline: ${profile.headline}` : "",
      profile.summary ? `Summary: ${profile.summary}` : "",
      profile.skills?.length ? `Skills: ${profile.skills.join(", ")}` : "",
      profile.experience?.length
        ? `Experience: ${profile.experience.map((e) => `${e.title} at ${e.company} (${e.startDate || ""}${e.currentlyWorking ? " - Present" : e.endDate ? ` - ${e.endDate}` : ""})`).join("; ")}`
        : "",
      profile.projects?.length
        ? `Projects: ${profile.projects.map((p) => `${p.name}${p.technologies ? ` [${p.technologies}]` : ""}`).join("; ")}`
        : "",
      profile.education?.length
        ? `Education: ${profile.education.map((ed) => `${ed.degree} at ${ed.institution} (${ed.startYear || ""}${ed.graduationYear ? ` - ${ed.graduationYear}` : ""})`).join("; ")}`
        : "",
    ]
      .filter(Boolean)
      .join("\n");

    if (!factBlock) {
      return NextResponse.json(
        {
          answer: null,
          requiresReview: true,
          reason: "Complete My Application Profile in RoleFuse to generate tailored answers.",
        },
        { headers: cors }
      );
    }

    const limitNote = [
      maxChars && Number(maxChars) > 20 ? `Strictly under ${Number(maxChars)} characters.` : "",
      maxWords && Number(maxWords) > 5 ? `Strictly under ${Number(maxWords)} words.` : "",
    ]
      .filter(Boolean)
      .join(" ");

    const prompt = [
      "You are assisting a job applicant with a concise, honest answer for an application form field.",
      "CRITICAL RULES:",
      "- Use ONLY the verified candidate facts below.",
      "- NEVER invent experience, metrics, degrees, certifications, dates, or skills.",
      "- If the facts do not answer the question, respond exactly with: NEEDS_USER_INPUT",
      "- Keep the response natural, concise (1–3 sentences), and ready to review before submission.",
      limitNote,
      "",
      `QUESTION: ${q}`,
      jobContext ? `JOB CONTEXT: ${String(jobContext).slice(0, 800)}` : "",
      "",
      "VERIFIED CANDIDATE FACTS:",
      factBlock,
    ]
      .filter(Boolean)
      .join("\n");

    const draft = await callAIText(prompt, {
      task: "lightweight",
      temperature: regenerate ? 0.4 : 0.2,
      timeoutMs: 12000,
    });
    if (!draft || /NEEDS_USER_INPUT/i.test(draft)) {
      return NextResponse.json(
        {
          answer: null,
          requiresReview: true,
          reason: "Insufficient verified facts — please enter this answer manually.",
        },
        { headers: cors }
      );
    }

    let finalAnswer = draft.trim();
    if (maxChars && Number(maxChars) > 20 && finalAnswer.length > Number(maxChars)) {
      finalAnswer = finalAnswer.slice(0, Number(maxChars)).trim();
    }

    return NextResponse.json(
      {
        answer: finalAnswer,
        requiresReview: true,
        source: "ai_draft_verified_facts",
      },
      { headers: cors }
    );
  } catch (err: any) {
    console.error("[api/apply/answer] error:", err?.message);
    return NextResponse.json(
      { answer: null, requiresReview: true, reason: "AI draft unavailable — please answer manually." },
      { status: 200, headers: cors }
    );
  }
}
