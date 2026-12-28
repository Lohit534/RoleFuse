import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { generatePDF } from "@/lib/export/pdf";
import { getCleanExportFilename } from "@/lib/export/pdf-document";
import { validateGeneratedPDF } from "@/lib/export/pdf-validator";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    // 1. Verify Authentication
    const supabase = createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      logger.warn("Unauthorized attempt to export PDF");
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = getAdminClient() as any;
    const { resolveUserPlan } = await import("@/lib/server-plan");
    const plan = await resolveUserPlan(user);
    const activeUserId = plan.activeUserId;
    const watermarked = !plan.isOwner && plan.planId === "free";

    // 2. Parse Request Body
    const body = await request.json();
    const { resumeId, type = "optimized", text: bodyText } = body;

    // If caller passed text directly, generate PDF without DB lookup
    if (bodyText && typeof bodyText === "string" && !resumeId) {
      logger.info(`Generating on-the-fly PDF from body text (no resumeId)`);
      const pdfBuffer = await generatePDF(bodyText, watermarked);
      const filename = getCleanExportFilename(bodyText, ".pdf");
      return new NextResponse(new Uint8Array(pdfBuffer), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${filename}"`,
        },
      });
    }

    if (!resumeId) {
      return NextResponse.json({ error: "Missing resumeId" }, { status: 400 });
    }

    // 3. Fetch Resume and Verify Ownership
    const { data: resume, error: fetchErr } = await admin
      .from("Resume")
      .select("id, userId, originalText, optimizedText, jobTitle")
      .eq("id", resumeId)
      .maybeSingle();

    if (fetchErr) {
      logger.error("Resume fetch error:", fetchErr.message);
      // If DB fetch fails but caller passed text, fall through to plain text renderer
      if (bodyText) {
        const pdfBuffer = await generatePDF(bodyText as string, watermarked);
        const filename = getCleanExportFilename(bodyText as string, ".pdf");
        return new NextResponse(new Uint8Array(pdfBuffer), {
          status: 200,
          headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": `attachment; filename="${filename}"`,
          },
        });
      }
      return NextResponse.json({ error: "Database error fetching resume." }, { status: 500 });
    }

    if (!resume) {
      if (bodyText && typeof bodyText === "string") {
        const pdfBuffer = await generatePDF(bodyText, watermarked);
        const filename = getCleanExportFilename(bodyText, ".pdf");
        return new NextResponse(new Uint8Array(pdfBuffer), {
          status: 200,
          headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": `attachment; filename="${filename}"`,
          },
        });
      }
      return NextResponse.json({ error: "Resume not found" }, { status: 404 });
    }

    // Accept both the email-resolved activeUserId AND the raw auth user.id
    const isOwnerOfResume = resume.userId === activeUserId || resume.userId === user.id;
    if (!isOwnerOfResume) {
      logger.warn(`User ${user.email} (activeUserId: ${activeUserId}, authId: ${user.id}) attempted to export unauthorized resume ${resumeId} owned by ${resume.userId}`);
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // 4. Generate PDF strictly for optimized resume
    let pdfBuffer: Buffer;
    const textToExport = resume.optimizedText || resume.originalText || "";

    logger.info(`Generating PDF for resume ${resumeId} (watermarked=${watermarked})`);
    pdfBuffer = await generatePDF(textToExport, watermarked, resume.originalText);

    const validation = await validateGeneratedPDF(pdfBuffer, textToExport, resume.originalText);
    if (!validation.valid) {
      logger.error("Exported PDF failed validation:", validation.errors);
      return NextResponse.json(
        { error: `PDF validation failed: ${validation.errors.join("; ")}` },
        { status: 500 }
      );
    }

    // 5. Return PDF download
    const filename = getCleanExportFilename(textToExport, ".pdf", resume.jobTitle);

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(pdfBuffer.length),
        "Cache-Control": "no-store, max-age=0",
        "X-PDF-Pages": String(validation.pageCount),
        "X-PDF-Validated": "true",
      },
    });
  } catch (error: any) {
    console.error("[api/export/pdf] Error:", error?.name, error?.message, error?.stack?.split("\n").slice(0, 4).join(" | "));
    logger.error("Failed to export PDF resume file:", error);
    return NextResponse.json(
      { error: error?.message || "Internal server error during PDF generation." },
      { status: 500 }
    );
  }
}
