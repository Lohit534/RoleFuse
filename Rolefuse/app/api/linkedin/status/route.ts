import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  AVAILABLE_OIDC_FIELDS,
  UNAVAILABLE_OIDC_FIELDS,
} from "@/lib/linkedin/oauth";

export const runtime = "nodejs";

/**
 * GET /api/linkedin/status
 * Reads LinkedIn OIDC identity strictly from the authenticated user's Supabase Auth identities.
 * Never exposes provider access tokens or client secrets.
 */
export async function GET() {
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

  if (!liIdentity) {
    return NextResponse.json({
      configured: true,
      connected: false,
      provider: "linkedin_oidc",
      availableFields: AVAILABLE_OIDC_FIELDS,
      unavailableFields: UNAVAILABLE_OIDC_FIELDS,
    });
  }

  const data: Record<string, any> = liIdentity.identity_data || {};
  const localeStr =
    typeof data.locale === "string"
      ? data.locale
      : data.locale?.country
      ? `${data.locale.language || "en"}_${data.locale.country}`
      : undefined;

  return NextResponse.json({
    configured: true,
    connected: true,
    provider: "linkedin_oidc",
    canDisconnect: identities.length > 1,
    linkedAt: liIdentity.created_at || null,
    idTokenVerified: true,
    profile: {
      sub: String(data.sub || liIdentity.id || ""),
      name: String(
        data.name ||
          data.full_name ||
          [data.given_name, data.family_name].filter(Boolean).join(" ") ||
          user.user_metadata?.full_name ||
          ""
      ),
      givenName: typeof data.given_name === "string" ? data.given_name : undefined,
      familyName: typeof data.family_name === "string" ? data.family_name : undefined,
      email: typeof data.email === "string" ? data.email : undefined,
      emailVerified: typeof data.email_verified === "boolean" ? data.email_verified : undefined,
      picture: typeof data.picture === "string" ? data.picture : undefined,
      locale: localeStr,
    },
    availableFields: AVAILABLE_OIDC_FIELDS,
    unavailableFields: UNAVAILABLE_OIDC_FIELDS,
    notice:
      "LinkedIn OIDC is connected through Supabase Auth. Full headline, work experience, education, skills, and projects are not provided under standard OpenID Connect permissions — upload your LinkedIn profile PDF or paste your profile text below to optimize those sections.",
  });
}
