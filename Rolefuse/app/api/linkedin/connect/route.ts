import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  LINKEDIN_AUTH_URL,
  LINKEDIN_STATE_COOKIE,
  encryptPayload,
  generateOAuthState,
  getCookieOptions,
  getLinkedInOAuthConfig,
} from "@/lib/linkedin/oauth";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const targetPage = `${origin}/dashboard/linkedin-optimizer`;

  const supabase = createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.redirect(`${origin}/auth/login?redirect=/dashboard/linkedin-optimizer`);
  }

  const config = getLinkedInOAuthConfig(origin);
  if (!config.configured) {
    return NextResponse.redirect(`${targetPage}?linkedin_error=not_configured`);
  }

  const state = generateOAuthState();
  const encryptedState = encryptPayload({
    state,
    userId: user.id,
    createdAt: Date.now(),
  });

  const authParams = new URLSearchParams({
    response_type: "code",
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    state,
    scope: config.scopes,
  });

  const response = NextResponse.redirect(`${LINKEDIN_AUTH_URL}?${authParams.toString()}`);
  response.cookies.set(LINKEDIN_STATE_COOKIE, encryptedState, getCookieOptions(600));
  return response;
}
