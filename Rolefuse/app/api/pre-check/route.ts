import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";
import { detectMissingFields } from "@/lib/resume-inspector";
import { gatherAllMissingQuestions } from "@/lib/pre-check";
import { sanitizeJobDescription } from "@/lib/ai/router";

export const runtime = "nodejs";
export const maxDuration = 30; // Quick pre-check, should take < 10s

export async function POST(request: NextRequest) {
  try {
    const { resumeText, jobDescription: rawJd } = await request.json();
    const jobDescription = rawJd ? sanitizeJobDescription(rawJd) : "";

    if (!resumeText || resumeText.length < 50) {
      return NextResponse.json({ questions: [] });
    }

    // 1. Verify auth (optional fallback for guest/sample mode)
    const supabase = createClient();
    let {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      const authHeader = request.headers.get("Authorization");
      if (authHeader && authHeader.startsWith("Bearer ")) {
        const token = authHeader.replace("Bearer ", "").trim();
        const { data: tokenData } = await supabase.auth.getUser(token);
        if (tokenData?.user) user = tokenData.user;
      }
    }

    // Gather all structural missing fields (years, dates, GPA, stack) and weak metrics
    const questions = gatherAllMissingQuestions(resumeText, jobDescription);
    return NextResponse.json({ questions });
  } catch (error: any) {
    logger.error(`[pre-check] Error: ${error.message}`);
    return NextResponse.json({ questions: [] });
  }
}
