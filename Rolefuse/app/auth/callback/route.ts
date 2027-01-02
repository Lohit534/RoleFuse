import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

function getSafeRedirectUrl(request: Request, targetPathOrUrl: string): string {
  const requestUrl = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host");
  const host = forwardedHost || request.headers.get("host") || requestUrl.host;
  const hostname = host.split(":")[0];

  let raw = (targetPathOrUrl || "").trim();

  // If full URL was provided, extract pathname + search safely
  if (raw.startsWith("http://") || raw.startsWith("https://")) {
    try {
      const parsed = new URL(raw);
      raw = parsed.pathname + parsed.search + parsed.hash;
    } catch {
      raw = "/dashboard";
    }
  }

  // Prevent protocol-relative URLs (//evil.com) and backslash tricks (/\\evil.com)
  if (
    !raw ||
    raw.includes("://") ||
    raw.startsWith("//") ||
    raw.startsWith("/\\") ||
    raw.startsWith("\\") ||
    raw.toLowerCase().startsWith("javascript:") ||
    raw.toLowerCase().startsWith("data:")
  ) {
    raw = "/dashboard";
  }

  const cleanPath = (raw.startsWith("/") ? raw : `/${raw}`).replace(/[\r\n\0\t]/g, "");
  const finalPath = (cleanPath.startsWith("//") || cleanPath.startsWith("/\\")) ? "/dashboard" : cleanPath;

  const isLocal =
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "0.0.0.0" ||
    requestUrl.hostname === "localhost" ||
    requestUrl.hostname === "127.0.0.1" ||
    requestUrl.hostname === "0.0.0.0";

  if (isLocal) {
    const port = requestUrl.port ? `:${requestUrl.port}` : (host.includes(":") ? `:${host.split(":")[1]}` : ":3000");
    return `http://localhost${port}${finalPath}`;
  }

  // Production (Vercel deployment or custom production domain)
  if (forwardedHost) {
    return `https://${forwardedHost}${finalPath}`;
  }

  if (process.env.NEXT_PUBLIC_APP_URL && !process.env.NEXT_PUBLIC_APP_URL.includes("localhost")) {
    const base = process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
    return `${base}${finalPath}`;
  }

  return `https://${requestUrl.host}${finalPath}`;
}

async function shrinkOversizedMetadata(supabase: ReturnType<typeof createClient>) {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const meta = user.user_metadata || {};
    if (!meta.rolefuse_apply_profile && !meta.rolefuse_jobs) return;

    const { getAdminClient } = await import("@/lib/supabase/admin");
    const admin = getAdminClient() as any;

    if (meta.rolefuse_apply_profile) {
      const serialized = JSON.stringify(meta.rolefuse_apply_profile);
      const { data: existing } = await admin
        .from("Resume")
        .select("id")
        .eq("userId", user.id)
        .eq("jobTitle", "__APPLY_PROFILE__")
        .maybeSingle();
      if (!existing?.id) {
        await admin.from("Resume").insert({
          id: `apply_profile_${user.id}`,
          userId: user.id,
          jobTitle: "__APPLY_PROFILE__",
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
        }).catch(() => {});
      }
    }

    if (meta.rolefuse_jobs) {
      const serialized = JSON.stringify(meta.rolefuse_jobs);
      const { data: existing } = await admin
        .from("Resume")
        .select("id")
        .eq("userId", user.id)
        .eq("jobTitle", "__APPLY_JOBS__")
        .maybeSingle();
      if (!existing?.id) {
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
        }).catch(() => {});
      }
    }

    const cleanedMeta = { ...meta };
    delete cleanedMeta.rolefuse_apply_profile;
    delete cleanedMeta.rolefuse_jobs;
    await admin.auth.admin.updateUserById(user.id, { user_metadata: cleanedMeta });
    await supabase.auth.refreshSession().catch(() => {});
  } catch (err) {
    console.error("[auth/callback] shrinkOversizedMetadata error:", err);
  }
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const token_hash = requestUrl.searchParams.get("token_hash");
  const type = requestUrl.searchParams.get("type");
  const code = requestUrl.searchParams.get("code");
  const next = requestUrl.searchParams.get("next") ?? requestUrl.searchParams.get("redirect") ?? "/dashboard";

  // 1. Handle token_hash from OTP email template
  if (token_hash && type) {
    const supabase = createClient();
    const { error } = await supabase.auth.verifyOtp({
      type: type as any,
      token_hash,
    });
    if (!error) {
      await shrinkOversizedMetadata(supabase);
      return NextResponse.redirect(getSafeRedirectUrl(request, next));
    }
  }

  // 2. Handle code from OAuth / PKCE flow
  if (code) {
    const supabase = createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      await shrinkOversizedMetadata(supabase);
      return NextResponse.redirect(getSafeRedirectUrl(request, next));
    } else {
      console.error("Auth callback exchange error:", error);
    }
  }

  // 3. If session already exists, proceed to dashboard
  try {
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    if (session) {
      return NextResponse.redirect(getSafeRedirectUrl(request, next));
    }
  } catch (err) {
    console.error("Error reading session in callback:", err);
  }

  // 4. Fallback for mock mode
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder-project.supabase.co";
  if (supabaseUrl.includes("placeholder-project")) {
    return NextResponse.redirect(getSafeRedirectUrl(request, next));
  }

  // 5. On actual error, redirect to login with error parameter
  return NextResponse.redirect(getSafeRedirectUrl(request, "/auth/login?error=auth-code-error"));
}
