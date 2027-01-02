import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { scoreResume, SCORING_VERSION } from "@/lib/ats/scorer";
import { analyzeJobDescription } from "@/lib/ats/jd-analyzer";
import { sanitizeJobDescription } from "@/lib/ai/router";
import { applyCorsHeaders, handleApplyOptions } from "@/lib/apply/cors";
import { getApplyAuthUser } from "@/lib/apply/auth";

export const runtime = "nodejs";

const SYSTEM_EXCLUDE = new Set([
  "SUPPORT_TICKET",
  "USER_FEEDBACK",
  "ADMIN_BROADCAST",
  "OFFER_CLAIM",
  "__APPLY_PROFILE__",
  "__APPLY_JOBS__",
]);

interface CachedAnalysis {
  timestamp: number;
  payload: Record<string, unknown>;
}

const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const analysisCache = new Map<string, CachedAnalysis>();

function hashText(text: string): string {
  return crypto.createHash("sha256").update(text || "").digest("hex").slice(0, 16);
}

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

    const rawJd = String(body?.jobDescription || "").trim();
    const selectedResumeId = body?.resumeId ? String(body.resumeId) : "";
    const compareAllResumes = Boolean(body?.compareAllResumes);

    // Never fabricate a score from an empty or missing JD
    if (rawJd.length < 40) {
      return NextResponse.json(
        {
          status: "needs_jd",
          scoringVersion: SCORING_VERSION,
          message: "No job description detected on this page. Paste the job description below to compute an exact ATS match score.",
          score: null,
        },
        { status: 200, headers: cors }
      );
    }

    const cleanJd = sanitizeJobDescription(rawJd);
    const admin = getAdminClient() as any;

    const { data: allResumes } = await admin
      .from("Resume")
      .select("id, jobTitle, company, originalText, optimizedText, scoreAfter, createdAt")
      .eq("userId", user.id)
      .order("createdAt", { ascending: false })
      .limit(20);

    const userResumes = (allResumes || []).filter(
      (r: any) => !SYSTEM_EXCLUDE.has(r.jobTitle || "") && !String(r.jobTitle || "").startsWith("ADMIN_BROADCAST")
    );

    if (userResumes.length === 0) {
      return NextResponse.json(
        {
          status: "no_resume",
          scoringVersion: SCORING_VERSION,
          message: "Upload a resume in RoleFuse first to compute an ATS match score.",
          score: null,
        },
        { status: 200, headers: cors }
      );
    }

    const targetResume =
      (selectedResumeId && userResumes.find((r: any) => r.id === selectedResumeId)) ||
      userResumes[0];
    const resumeText = String(targetResume.optimizedText || targetResume.originalText || "").trim();

    if (resumeText.length < 30) {
      return NextResponse.json(
        {
          status: "empty_resume",
          scoringVersion: SCORING_VERSION,
          message: "Selected resume has no readable text. Select or upload a text-based PDF.",
          score: null,
        },
        { status: 200, headers: cors }
      );
    }

    const cacheKey = `${user.id}:${targetResume.id}:${hashText(resumeText)}:${hashText(cleanJd)}:${SCORING_VERSION}:${compareAllResumes ? "all" : "one"}`;
    const cached = analysisCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return NextResponse.json({ ...cached.payload, cached: true }, { headers: cors });
    }

    // Use the exact authoritative deterministic scoring engine (ats-v3.0-evidence-based)
    const [scoreResult, jdAnalysis] = await Promise.all([
      scoreResume(resumeText, cleanJd),
      Promise.resolve(analyzeJobDescription(cleanJd)),
    ]);

    let recommendations: Array<{
      id: string;
      filename: string;
      company: string;
      score: number;
      isOptimized: boolean;
      isRecommended: boolean;
    }> = [];

    if (compareAllResumes) {
      const candidates = userResumes.slice(0, 6);
      const scored = await Promise.all(
        candidates.map(async (r: any) => {
          const text = String(r.optimizedText || r.originalText || "").trim();
          if (text.length < 30) return null;
          const sc =
            r.id === targetResume.id
              ? scoreResult
              : await scoreResume(text, cleanJd);
          const rawTitle = String(r.jobTitle || "Resume").trim();
          const filename = /\.(pdf|docx?|txt)$/i.test(rawTitle) ? rawTitle : `${rawTitle}.pdf`;
          return {
            id: r.id,
            filename,
            company: String(r.company || ""),
            score: sc.overall ?? 0,
            isOptimized: Boolean(r.optimizedText && r.optimizedText !== r.originalText),
            isRecommended: false,
          };
        })
      );
      recommendations = scored
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .sort((a, b) => b.score - a.score);
      if (recommendations.length > 0) {
        recommendations[0].isRecommended = true;
      }
    }

    const rawTitle = String(targetResume.jobTitle || "Resume").trim();
    const selectedFilename = /\.(pdf|docx?|txt)$/i.test(rawTitle) ? rawTitle : `${rawTitle}.pdf`;

    const payload = {
      status: "ok",
      scoringVersion: SCORING_VERSION,
      selectedResume: {
        id: targetResume.id,
        filename: selectedFilename,
      },
      score: {
        overall: scoreResult.overall,
        semanticMatch: scoreResult.semanticMatch,
        keywords: scoreResult.keywordMatch,
        impact: scoreResult.impactBullets,
        formatting: scoreResult.formatting,
        missingKeywords: scoreResult.missingKeywords || [],
        matchedKeywords: scoreResult.foundKeywords || [],
        partialMatches: scoreResult.partialKeywords || [],
        warnings: (scoreResult as any).warnings || [],
      },
      jdAnalysis: {
        roleTitle: (jdAnalysis as any).title || (jdAnalysis as any).jobTitle || "",
        requiredSkills: (jdAnalysis as any).requiredSkills || [],
        preferredSkills: (jdAnalysis as any).preferredSkills || [],
        experienceYears: (jdAnalysis as any).minYearsExperience ?? null,
        education: (jdAnalysis as any).educationRequirements || [],
        responsibilities: ((jdAnalysis as any).responsibilities || []).slice(0, 6),
      },
      recommendations,
      recommendedResumeId: recommendations[0]?.id || targetResume.id,
      cached: false,
    };

    analysisCache.set(cacheKey, { timestamp: Date.now(), payload });
    if (analysisCache.size > 100) {
      const oldestKey = analysisCache.keys().next().value;
      if (oldestKey) analysisCache.delete(oldestKey);
    }

    return NextResponse.json(payload, { headers: cors });
  } catch (err: any) {
    console.error("[api/apply/analyze] error:", err?.message);
    return NextResponse.json(
      { error: "Failed to analyze job against resume." },
      { status: 500, headers: cors }
    );
  }
}
