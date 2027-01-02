import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { callAIText, sanitizeJobDescription } from "@/lib/ai/router";
import { applyCorsHeaders, handleApplyOptions } from "@/lib/apply/cors";
import { getApplyAuthUser } from "@/lib/apply/auth";
import { ApplicationProfile } from "@/lib/apply/profile";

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
    const body = await request.json();

    const company = String(body?.company || "").trim().slice(0, 120);
    const jobTitle = String(body?.jobTitle || body?.title || "").trim().slice(0, 140);
    const jobDescription = sanitizeJobDescription(String(body?.jobDescription || "").slice(0, 5000));

    if (!jobDescription && !jobTitle) {
      return NextResponse.json(
        { error: "Provide a job title or description to generate a cover letter." },
        { status: 400, headers: cors }
      );
    }

    const admin = getAdminClient() as any;
    const { data: profileRow } = await admin
      .from("Resume")
      .select("originalText")
      .eq("userId", user.id)
      .eq("jobTitle", "__APPLY_PROFILE__")
      .maybeSingle();

    let profile: Partial<ApplicationProfile> = {};
    if (profileRow?.originalText) {
      try {
        profile = JSON.parse(profileRow.originalText);
      } catch {}
    }

    const facts = [
      profile.fullName ? `Candidate: ${profile.fullName}` : "",
      profile.headline ? `Target/Current Role: ${profile.headline}` : "",
      profile.summary ? `Summary: ${profile.summary}` : "",
      profile.skills?.length ? `Skills: ${profile.skills.slice(0, 20).join(", ")}` : "",
      profile.experience?.length
        ? `Experience: ${profile.experience.slice(0, 4).map((e) => `${e.title} at ${e.company}`).join("; ")}`
        : "",
      profile.projects?.length
        ? `Projects: ${profile.projects.slice(0, 4).map((p) => `${p.name}${p.technologies ? ` (${p.technologies})` : ""}`).join("; ")}`
        : "",
      profile.education?.length
        ? `Education: ${profile.education.slice(0, 2).map((ed) => `${ed.degree} at ${ed.institution}`).join("; ")}`
        : "",
    ]
      .filter(Boolean)
      .join("\n");

    if (!facts) {
      return NextResponse.json(
        { error: "Complete My Application Profile in RoleFuse first." },
        { status: 400, headers: cors }
      );
    }

    const prompt = [
      "Write a concise, genuine, ATS-friendly cover letter (180–260 words, 3 short paragraphs).",
      "RULES:",
      "- Use ONLY the verified candidate facts below.",
      "- NEVER invent metrics, years of experience, employers, skills, or certifications.",
      "- Tailor cleanly to the role and company.",
      "- No placeholders like [Date] or [Address].",
      "",
      `COMPANY: ${company || "Hiring Team"}`,
      `ROLE: ${jobTitle || "Open Position"}`,
      jobDescription ? `JOB DESCRIPTION EXCERPT:\n${jobDescription.slice(0, 2500)}` : "",
      "",
      "VERIFIED CANDIDATE FACTS:",
      facts,
    ]
      .filter(Boolean)
      .join("\n");

    const letter = await callAIText(prompt, {
      task: "lightweight",
      temperature: 0.3,
      timeoutMs: 20000,
    });

    if (!letter) {
      return NextResponse.json(
        { error: "Cover letter generation is temporarily unavailable. Please try again." },
        { status: 503, headers: cors }
      );
    }

    return NextResponse.json({ coverLetter: letter.trim() }, { headers: cors });
  } catch (err: any) {
    console.error("[api/apply/cover-letter] error:", err?.message);
    return NextResponse.json(
      { error: "Failed to generate cover letter." },
      { status: 500, headers: cors }
    );
  }
}
