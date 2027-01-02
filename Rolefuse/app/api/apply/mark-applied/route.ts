import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { applyCorsHeaders, handleApplyOptions } from "@/lib/apply/cors";
import { getApplyAuthUser, normalizeJobUrl } from "@/lib/apply/auth";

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
    const title = String(body?.title || body?.jobTitle || "").trim().slice(0, 140);
    const url = String(body?.url || "").trim().slice(0, 500);
    const jobId = String(body?.jobId || "").trim().slice(0, 80);
    const location = String(body?.location || "").trim().slice(0, 120);
    const resumeId = body?.resumeId ? String(body.resumeId) : undefined;
    const resumeName = body?.resumeName ? String(body.resumeName).slice(0, 160) : undefined;
    const status = body?.status === "saved" ? "saved" : "applied";

    if (!title && !company) {
      return NextResponse.json({ error: "Company or job title is required." }, { status: 400, headers: cors });
    }

    const admin = getAdminClient() as any;
    const { data: jobsRow } = await admin
      .from("Resume")
      .select("id, originalText")
      .eq("userId", user.id)
      .eq("jobTitle", "__APPLY_JOBS__")
      .maybeSingle();

    let existingJobs: any[] = [];
    if (jobsRow?.originalText) {
      try {
        const parsed = JSON.parse(jobsRow.originalText);
        if (Array.isArray(parsed)) existingJobs = parsed;
      } catch {}
    }

    const normUrl = normalizeJobUrl(url);
    const newJob = {
      id: `apply_${Date.now()}`,
      company: company || "Company",
      title: title || "Role",
      role: title || "Role",
      jobId: jobId || undefined,
      location: location || undefined,
      status,
      appliedAt: status === "applied" ? new Date().toISOString() : undefined,
      savedAt: new Date().toISOString(),
      url: /^https?:\/\//i.test(url) ? url : "",
      source: "RoleFuse AI Apply",
      resumeId,
      resumeName,
    };

    const deduped = existingJobs.filter((j) => {
      if (jobId && j?.jobId && String(j.jobId).toLowerCase() === jobId.toLowerCase()) return false;
      if (normUrl && j?.url && normalizeJobUrl(j.url) === normUrl) return false;
      return true;
    });
    const updatedJobs = [newJob, ...deduped].slice(0, 200);
    const serialized = JSON.stringify(updatedJobs);

    if (jobsRow?.id) {
      await admin
        .from("Resume")
        .update({ originalText: serialized, optimizedText: serialized })
        .eq("id", jobsRow.id);
    } else {
      await admin.from("Resume").insert({
        id: `apply_jobs_${user.id}`,
        userId: user.id,
        jobTitle: "__APPLY_JOBS__",
        company: "SYSTEM",
        originalText: serialized,
        optimizedText: serialized,
        jobDescription: "",
        scoreBefore: 0,
        scoreAfter: 0,
        keywordsBefore: 0,
        keywordsAfter: 0,
        impactBefore: 0,
        impactAfter: 0,
        keywordsAdded: [],
      });
    }

    return NextResponse.json({ success: true, job: newJob }, { headers: cors });
  } catch (err: any) {
    console.error("[api/apply/mark-applied] error:", err?.message);
    return NextResponse.json({ error: "Failed to save job." }, { status: 500, headers: cors });
  }
}
