import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { generatePDF } from "@/lib/export/pdf";
import { getCleanExportFilename } from "@/lib/export/pdf-document";
import { logger } from "@/lib/logger";
import { isOwnerEmail } from "@/types";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    // 1. Verify Authentication
    const supabase = createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      logger.warn("Unauthorized attempt to directly generate PDF");
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { resolveUserPlan } = await import("@/lib/server-plan");
    const plan = await resolveUserPlan(user);
    const watermarked = !plan.isOwner && plan.planId === "free";

    // 2. Parse Request Body
    const body = await request.json();
    const { text, originalText, jobTitle } = body;
    if (!text) {
      return NextResponse.json({ error: "Missing text content" }, { status: 400 });
    }

    // 3. Generate PDF Document
    logger.info(`Generating direct PDF for user ${user.email} (watermarked=${watermarked})`);
    const pdfBuffer = await generatePDF(text, watermarked, originalText);

    // 4. Return PDF download
    const filename = getCleanExportFilename(text, ".pdf", jobTitle);
    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error: any) {
    logger.error("Failed to generate direct PDF:", error);
    return NextResponse.json(
      { error: error?.message || "Internal server error during PDF generation." },
      { status: 500 }
    );
  }
}
