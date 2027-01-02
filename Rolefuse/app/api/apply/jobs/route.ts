import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { applyCorsHeaders, handleApplyOptions } from "@/lib/apply/cors";
import { getApplyAuthUser, normalizeJobUrl } from "@/lib/apply/auth";

export async function OPTIONS(request: NextRequest) {
  return handleApplyOptions(request);
}

export async function GET(request: NextRequest) {
  const cors = applyCorsHeaders(request);
  try {
    const auth = await getApplyAuthUser(request);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: cors });
    }
    const { user } = auth;
    const admin = getAdminClient() as any;

    const { data: jobsRow } = await admin
      .from("Resume")
      .select("originalText")
      .eq("userId", user.id)
      .eq("jobTitle", "__APPLY_JOBS__")
      .maybeSingle();

    let jobs: any[] = [];
    if (jobsRow?.originalText) {
      try {
        const parsed = JSON.parse(jobsRow.originalText);
        if (Array.isArray(parsed)) jobs = parsed;
      } catch {}
    }

    const rawUrl = request.nextUrl.searchParams.get("url") || "";
    const company = (request.nextUrl.searchParams.get("company") || "").trim().toLowerCase();
    const jobId = (request.nextUrl.searchParams.get("jobId") || "").trim().toLowerCase();
    const normUrl = normalizeJobUrl(rawUrl);

    const matched = jobs.find((j) => {
      if (jobId && j?.jobId && String(j.jobId).toLowerCase() === jobId) return true;
      if (normUrl && j?.url && normalizeJobUrl(j.url) === normUrl) return true;
      if (
        company &&
        j?.company &&
        String(j.company).toLowerCase() === company &&
        request.nextUrl.searchParams.get("title") &&
        String(j.title || "").toLowerCase() === String(request.nextUrl.searchParams.get("title") || "").toLowerCase()
      ) {
        return true;
      }
      return false;
    });

    return NextResponse.json(
      {
        alreadyTracked: Boolean(matched),
        alreadyApplied: Boolean(matched && matched.status === "applied"),
        previousJob: matched || null,
        totalApplied: jobs.filter((j) => j.status === "applied").length,
        totalSaved: jobs.filter((j) => j.status === "saved").length,
        jobs: jobs.slice(0, 25),
      },
      { headers: cors }
    );
  } catch (err: any) {
    console.error("[api/apply/jobs] error:", err?.message);
    return NextResponse.json({ error: "Failed to load job tracker status." }, { status: 500, headers: cors });
  }
}
