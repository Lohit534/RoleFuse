import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  LINKEDIN_SESSION_COOKIE,
  LINKEDIN_STATE_COOKIE,
  getCookieOptions,
} from "@/lib/linkedin/oauth";

export const runtime = "nodejs";

/**
 * POST /api/linkedin/disconnect
 * Unlinks the authenticated user's linkedin_oidc Supabase identity (when another sign-in method exists)
 * and clears any legacy OAuth cookies.
 */
export async function POST() {
  const supabase = createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const identities = Array.isArray(user.identities) ? user.identities : [];
  const liIdentity = identities.find((id: any) => id?.provider === "linkedin_oidc");

  if (liIdentity) {
    if (identities.length <= 1) {
      return NextResponse.json(
        {
          error:
            "LinkedIn is currently your only sign-in method. Link Google or another provider before disconnecting LinkedIn to avoid losing access to your account.",
        },
        { status: 409 }
      );
    }

    const { error: unlinkError } = await supabase.auth.unlinkIdentity(liIdentity as any);
    if (unlinkError) {
      return NextResponse.json(
        { error: unlinkError.message || "Failed to unlink LinkedIn identity." },
        { status: 500 }
      );
    }
  }

  const response = NextResponse.json({ disconnected: true });
  response.cookies.set(LINKEDIN_SESSION_COOKIE, "", getCookieOptions(0));
  response.cookies.set(LINKEDIN_STATE_COOKIE, "", getCookieOptions(0));
  return response;
}
