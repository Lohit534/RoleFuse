import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getAdminClient } from "@/lib/supabase/admin";
import { generatePDF } from "@/lib/export/pdf";
import { getCleanExportFilename } from "@/lib/export/pdf-document";
import { applyCorsHeaders, handleApplyOptions } from "@/lib/apply/cors";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function OPTIONS(request: NextRequest) {
  return handleApplyOptions(request);
}

async function getAuthenticatedUser(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (token && url && anonKey) {
      const tokenClient = createSupabaseClient(url, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await tokenClient.auth.getUser(token);
      if (!error && data?.user) return data.user;
    }
  }
  const supabase = createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;
  return user;
}

export async function GET(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: applyCorsHeaders(request) });
    }

    const admin = getAdminClient() as any;
    const requestedId = request.nextUrl.searchParams.get("resumeId")?.trim() || "";
    let defaultId = "";
    if (!requestedId) {
      const { data: profileRow } = await admin
        .from("Resume")
        .select("originalText")
        .eq("userId", user.id)
        .eq("jobTitle", "__APPLY_PROFILE__")
        .maybeSingle();
      if (profileRow?.originalText) {
        try {
          defaultId = JSON.parse(profileRow.originalText)?.defaultResumeId || "";
        } catch {}
      }
    }
    const targetId = requestedId || defaultId;

    let resume: any = null;
    if (targetId) {
      const { data } = await admin
        .from("Resume")
        .select("id, userId, jobTitle, originalText, optimizedText")
        .eq("id", targetId)
        .eq("userId", user.id)
        .maybeSingle();
      resume = data || null;
    }

    if (!resume) {
      const { data: fallbackList } = await admin
        .from("Resume")
        .select("id, userId, jobTitle, originalText, optimizedText")
        .eq("userId", user.id)
        .not("jobTitle", "in", '("OFFER_CLAIM","__APPLY_PROFILE__","__APPLY_JOBS__")')
        .order("createdAt", { ascending: false })
        .limit(1);
      resume = fallbackList?.[0] || null;
    }

    if (!resume) {
      return NextResponse.json(
        { error: "No saved resume found for this account. Upload or optimize a resume in RoleFuse first." },
        { status: 404 }
      );
    }

    // Strict ownership enforcement
    if (resume.userId !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const textToExport = (resume.optimizedText || resume.originalText || "").trim();
    if (!textToExport) {
      return NextResponse.json({ error: "Selected resume has no readable content." }, { status: 422 });
    }

    const pdfBuffer = await generatePDF(textToExport, false, resume.originalText || undefined);
    if (!pdfBuffer || pdfBuffer.length < 500 || !pdfBuffer.subarray(0, 5).toString("ascii").startsWith("%PDF-")) {
      return NextResponse.json({ error: "Generated PDF is invalid or empty." }, { status: 500 });
    }

    const filename = getCleanExportFilename(textToExport, ".pdf", resume.jobTitle);
    const mode = request.nextUrl.searchParams.get("download") === "1" ? "attachment" : "inline";

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: applyCorsHeaders(request, {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${mode}; filename="${filename}"`,
        "Content-Length": String(pdfBuffer.length),
        "X-RoleFuse-Resume-Id": String(resume.id),
        "X-RoleFuse-Filename": filename,
        "X-Frame-Options": "SAMEORIGIN",
        "Content-Security-Policy": "frame-ancestors 'self'",
        "Cache-Control": "no-store, max-age=0",
      }),
    });
  } catch (err: any) {
    console.error("[api/apply/resume-file] error:", err?.name, err?.message);
    return NextResponse.json(
      { error: err?.message || "Failed to retrieve resume PDF." },
      { status: 500, headers: applyCorsHeaders(request) }
    );
  }
}
