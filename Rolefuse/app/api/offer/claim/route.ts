import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { logger } from "@/lib/logger";
import { OFFER } from "@/lib/offer";
import { generateUUID } from "@/lib/utils";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const supabase = createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ claimed: false }, { status: 200 });
    }

    const offerId = request.nextUrl.searchParams.get("offerId") || OFFER.id;
    const admin = getAdminClient() as any;

    let activeUserId = user.id;
    const userEmail = (user.email || "").toLowerCase().trim();
    if (userEmail) {
      const { data: existingUser } = await admin
        .from("User")
        .select("id")
        .eq("email", userEmail)
        .maybeSingle();
      if (existingUser?.id) activeUserId = existingUser.id;
    }

    const { data: existingClaims } = await admin
      .from("Resume")
      .select("id, originalText, createdAt")
      .eq("jobTitle", "OFFER_CLAIM")
      .eq("userId", activeUserId);

    if (Array.isArray(existingClaims)) {
      const match = existingClaims.find((row: any) => {
        try {
          const parsed = JSON.parse(row.originalText || "{}");
          return parsed.offerId === offerId;
        } catch {
          return false;
        }
      });
      if (match) {
        return NextResponse.json({ claimed: true, claimedAt: match.createdAt });
      }
    }

    return NextResponse.json({ claimed: false });
  } catch (err: any) {
    logger.error("[offer/claim GET] Error:", err?.message);
    return NextResponse.json({ claimed: false }, { status: 200 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const offerId = typeof body?.offerId === "string" && body.offerId.trim() ? body.offerId.trim() : OFFER.id;
    const admin = getAdminClient() as any;

    // Resolve public.User id
    let activeUserId = user.id;
    const userEmail = (user.email || "").toLowerCase().trim();
    const userName = user.user_metadata?.full_name || userEmail.split("@")[0] || "User";
    if (userEmail) {
      const { data: existingUser } = await admin
        .from("User")
        .select("id")
        .eq("email", userEmail)
        .maybeSingle();
      if (existingUser?.id) {
        activeUserId = existingUser.id;
      }
    }

    // Deduplicate: check if this user already claimed this offerId
    const { data: existingClaims } = await admin
      .from("Resume")
      .select("id, originalText, createdAt")
      .eq("jobTitle", "OFFER_CLAIM")
      .eq("userId", activeUserId);

    if (Array.isArray(existingClaims)) {
      const alreadyClaimed = existingClaims.find((row: any) => {
        try {
          const parsed = JSON.parse(row.originalText || "{}");
          return parsed.offerId === offerId;
        } catch {
          return false;
        }
      });
      if (alreadyClaimed) {
        return NextResponse.json({ success: true, alreadyClaimed: true, claimedAt: alreadyClaimed.createdAt });
      }
    }

    const nowIso = new Date().toISOString();
    const payload = JSON.stringify({
      offerId,
      email: userEmail,
      name: userName,
      claimedAt: nowIso,
    });

    const { error: insertErr } = await admin.from("Resume").insert({
      id: generateUUID(),
      userId: activeUserId,
      originalText: payload,
      jobDescription: offerId,
      jobTitle: "OFFER_CLAIM",
      company: "WINTER_SALE",
      scoreBefore: 0,
      scoreAfter: 0,
      keywordsBefore: 0,
      keywordsAfter: 0,
      impactBefore: 0,
      impactAfter: 0,
      optimizedText: "",
      keywordsAdded: [],
      createdAt: nowIso,
    });

    if (insertErr) {
      logger.error("[offer/claim] Insert error:", insertErr.message);
      return NextResponse.json({ error: "Failed to record offer claim" }, { status: 500 });
    }

    return NextResponse.json({ success: true, alreadyClaimed: false, claimedAt: nowIso });
  } catch (err: any) {
    logger.error("[offer/claim] Error:", err?.message);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
