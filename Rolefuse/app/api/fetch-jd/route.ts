/**
 * POST /api/fetch-jd
 *
 * Layered, SSRF-safe job description URL fetcher.
 * Layer 1: Public ATS JSON APIs (Greenhouse, Lever, Ashby, SmartRecruiters, Workday, Amazon, Microsoft)
 * Layer 2: Static HTML extraction (JSON-LD JobPosting, __NEXT_DATA__, main content selectors)
 * Layer 3: Optional external Playwright render service (never runs Chromium inside Vercel)
 * Layer 4: Honest { status: "needs_paste", reason } fallback
 */
import { NextRequest, NextResponse } from "next/server";
import { fetchJobDescriptionLayered } from "@/lib/jd/fetcher";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const maxDuration = 20;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const url = typeof body?.url === "string" ? body.url.trim() : "";

    const result = await fetchJobDescriptionLayered(url);
    if (result.status === "ok") {
      return NextResponse.json(result, { status: 200 });
    }

    return NextResponse.json(
      {
        ...result,
        error: result.reason || "Please paste the job description.",
      },
      { status: 422 }
    );
  } catch (err: any) {
    logger.warn("[fetch-jd] Unhandled error:", err?.message);
    return NextResponse.json(
      {
        title: "",
        company: "",
        location: "",
        description: "",
        text: "",
        source: "error",
        method: "none",
        status: "needs_paste",
        reason: "Could not fetch job description from that URL. Please paste the job description directly.",
        error: "Could not fetch job description from that URL. Please paste the job description directly.",
      },
      { status: 422 }
    );
  }
}
