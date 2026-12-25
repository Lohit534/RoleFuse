import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { logger } from "@/lib/logger";
import {
  LINKEDIN_SESSION_COOKIE,
  LINKEDIN_STATE_COOKIE,
  LINKEDIN_TOKEN_URL,
  LINKEDIN_USERINFO_URL,
  decryptPayload,
  encryptPayload,
  getCookieOptions,
  getLinkedInOAuthConfig,
  timingSafeEqualStr,
  verifyLinkedInIdToken,
  type LinkedInServerSession,
} from "@/lib/linkedin/oauth";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const targetPage = `${origin}/dashboard/linkedin-optimizer`;

  const clearStateAndRedirect = (query: string) => {
    const res = NextResponse.redirect(`${targetPage}?${query}`);
    res.cookies.set(LINKEDIN_STATE_COOKIE, "", getCookieOptions(0));
    return res;
  };

  try {
    const params = request.nextUrl.searchParams;
    const oauthError = params.get("error");
    if (oauthError) {
      logger.warn(`[linkedin/callback] OAuth error returned: ${oauthError}`);
      return clearStateAndRedirect(`linkedin_error=${encodeURIComponent(oauthError)}`);
    }

    const code = params.get("code") || "";
    const state = params.get("state") || "";
    if (!code || !state) {
      return clearStateAndRedirect("linkedin_error=missing_code_or_state");
    }

    // 1. Verify authenticated Supabase user
    const supabase = createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.redirect(`${origin}/auth/login?redirect=/dashboard/linkedin-optimizer`);
    }

    // 2. Validate encrypted server-only OAuth state cookie (CSRF protection)
    const stateCookie = request.cookies.get(LINKEDIN_STATE_COOKIE)?.value || "";
    const storedState = decryptPayload<{ state: string; userId: string; createdAt: number }>(stateCookie);
    if (
      !storedState ||
      storedState.userId !== user.id ||
      Date.now() - storedState.createdAt > 10 * 60 * 1000 ||
      !timingSafeEqualStr(storedState.state, state)
    ) {
      return clearStateAndRedirect("linkedin_error=invalid_state");
    }

    const config = getLinkedInOAuthConfig(origin);
    if (!config.configured) {
      return clearStateAndRedirect("linkedin_error=not_configured");
    }

    // 3. Exchange authorization code for access token server-side
    const tokenBody = new URLSearchParams({
      grant_type: "authorization_code",
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
    });

    const tokenRes = await fetch(LINKEDIN_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: tokenBody.toString(),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

    if (!tokenRes.ok) {
      logger.warn(`[linkedin/callback] Token exchange failed: HTTP ${tokenRes.status}`);
      return clearStateAndRedirect("linkedin_error=token_exchange_failed");
    }

    const tokenData = await tokenRes.json();
    const accessToken = String(tokenData.access_token || "");
    const idToken = typeof tokenData.id_token === "string" ? tokenData.id_token : "";
    const expiresIn = typeof tokenData.expires_in === "number" ? tokenData.expires_in : 3600;
    const scope = String(tokenData.scope || config.scopes);

    if (!accessToken) {
      return clearStateAndRedirect("linkedin_error=missing_access_token");
    }

    // 4. Verify OpenID Connect ID token signature & claims (when issued)
    let idTokenVerified = false;
    if (idToken) {
      const idCheck = await verifyLinkedInIdToken(idToken, config.clientId);
      if (!idCheck.valid) {
        logger.warn(`[linkedin/callback] ID token verification failed: ${idCheck.error}`);
        return clearStateAndRedirect("linkedin_error=invalid_id_token");
      }
      idTokenVerified = true;
    }

    // 5. Retrieve available profile data from LinkedIn's official userinfo endpoint
    const userInfoRes = await fetch(LINKEDIN_USERINFO_URL, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

    if (!userInfoRes.ok) {
      logger.warn(`[linkedin/callback] Userinfo fetch failed: HTTP ${userInfoRes.status}`);
      return clearStateAndRedirect("linkedin_error=userinfo_failed");
    }

    const info = await userInfoRes.json();
    const localeStr =
      typeof info.locale === "string"
        ? info.locale
        : info.locale?.country
        ? `${info.locale.language || "en"}_${info.locale.country}`
        : undefined;

    const sessionPayload: LinkedInServerSession = {
      userId: user.id,
      accessToken,
      scope,
      expiresAt: Date.now() + expiresIn * 1000,
      fetchedAt: new Date().toISOString(),
      idTokenVerified,
      profile: {
        sub: String(info.sub || ""),
        name: String(info.name || [info.given_name, info.family_name].filter(Boolean).join(" ")),
        givenName: typeof info.given_name === "string" ? info.given_name : undefined,
        familyName: typeof info.family_name === "string" ? info.family_name : undefined,
        email: typeof info.email === "string" ? info.email : undefined,
        emailVerified: typeof info.email_verified === "boolean" ? info.email_verified : undefined,
        picture: typeof info.picture === "string" ? info.picture : undefined,
        locale: localeStr,
      },
    };

    // Store tokens strictly encrypted on the server via httpOnly cookie (never in localStorage or JS)
    const encryptedSession = encryptPayload(sessionPayload);
    const maxAge = Math.min(Math.max(60, expiresIn), 60 * 60 * 24 * 7);

    const response = NextResponse.redirect(`${targetPage}?linkedin_connected=1`);
    response.cookies.set(LINKEDIN_STATE_COOKIE, "", getCookieOptions(0));
    response.cookies.set(LINKEDIN_SESSION_COOKIE, encryptedSession, getCookieOptions(maxAge));
    return response;
  } catch (err: any) {
    logger.error("[linkedin/callback] Unexpected error:", err?.message);
    return clearStateAndRedirect("linkedin_error=unexpected_error");
  }
}
