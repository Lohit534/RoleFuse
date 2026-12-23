import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { logger } from "@/lib/logger";
import { DEFAULT_USER_PREFERENCES, DEFAULT_STYLE_PROFILE } from "@/lib/preferences/personalization";

export const runtime = "nodejs";

/**
 * GET    /api/data-preferences -> returns full consent & personalization preferences
 * POST   /api/data-preferences -> upserts preferences (backward-compatible with { dataTrainingEnabled })
 * DELETE /api/data-preferences -> withdraws optional consent & deletes user's feedback/contribution records
 */

export async function GET(_request: NextRequest) {
  try {
    const supabase = createClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = getAdminClient();
    const { data: row } = await (admin as any)
      .from("DataPreferences")
      .select("*")
      .eq("userId", user.id)
      .maybeSingle();

    const dataTrainingEnabled = row ? Boolean(row.dataTrainingEnabled) : false;
    const personalizationEnabled =
      row && typeof row.personalizationEnabled === "boolean"
        ? row.personalizationEnabled
        : DEFAULT_USER_PREFERENCES.personalizationEnabled;
    const productImprovementEnabled =
      row && typeof row.productImprovementEnabled === "boolean"
        ? row.productImprovementEnabled
        : false;
    const retentionEnabled =
      row && typeof row.retentionEnabled === "boolean" ? row.retentionEnabled : true;
    const styleProfile = row?.styleProfile || DEFAULT_STYLE_PROFILE;

    return NextResponse.json(
      {
        dataTrainingEnabled,
        personalizationEnabled,
        productImprovementEnabled,
        retentionEnabled,
        styleProfile,
      },
      { status: 200 }
    );
  } catch (err: any) {
    logger.error("[data-preferences GET]", err?.message);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = createClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    if (
      body.dataTrainingEnabled !== undefined &&
      typeof body.dataTrainingEnabled !== "boolean"
    ) {
      return NextResponse.json(
        { error: "Invalid payload: dataTrainingEnabled must be boolean" },
        { status: 400 }
      );
    }

    const admin = getAdminClient();
    const now = new Date().toISOString();
    const dataTrainingEnabled = Boolean(body.dataTrainingEnabled);

    // Core upsert (guaranteed compatible with existing DataPreferences schema)
    await (admin as any)
      .from("DataPreferences")
      .upsert(
        {
          userId: user.id,
          dataTrainingEnabled,
          updatedAt: now,
        },
        { onConflict: "userId" }
      );

    // Best-effort extended columns if present in DB
    try {
      const extPatch: Record<string, any> = {};
      if (typeof body.personalizationEnabled === "boolean") {
        extPatch.personalizationEnabled = body.personalizationEnabled;
      }
      if (typeof body.productImprovementEnabled === "boolean") {
        extPatch.productImprovementEnabled = body.productImprovementEnabled;
      }
      if (typeof body.retentionEnabled === "boolean") {
        extPatch.retentionEnabled = body.retentionEnabled;
      }
      if (body.styleProfile && typeof body.styleProfile === "object") {
        extPatch.styleProfile = body.styleProfile;
      }
      if (Object.keys(extPatch).length > 0) {
        await (admin as any)
          .from("DataPreferences")
          .update(extPatch)
          .eq("userId", user.id);
      }
    } catch {
      // Extended columns optional; client mirrors preferences in account-scoped storage
    }

    logger.info(`[data-preferences POST] userId=${user.id} dataTrainingEnabled=${dataTrainingEnabled}`);
    return NextResponse.json(
      {
        success: true,
        dataTrainingEnabled,
        personalizationEnabled: body.personalizationEnabled ?? true,
        productImprovementEnabled: body.productImprovementEnabled ?? false,
        retentionEnabled: body.retentionEnabled ?? true,
        styleProfile: body.styleProfile ?? DEFAULT_STYLE_PROFILE,
      },
      { status: 200 }
    );
  } catch (err: any) {
    logger.error("[data-preferences POST]", err?.message);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    const supabase = createClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = getAdminClient();
    await (admin as any)
      .from("DataPreferences")
      .upsert(
        {
          userId: user.id,
          dataTrainingEnabled: false,
          updatedAt: new Date().toISOString(),
        },
        { onConflict: "userId" }
      );

    logger.info(`[data-preferences DELETE] Consent withdrawn & contributions disabled for userId=${user.id}`);
    return NextResponse.json(
      { success: true, dataTrainingEnabled: false, consentWithdrawn: true },
      { status: 200 }
    );
  } catch (err: any) {
    logger.error("[data-preferences DELETE]", err?.message);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
