import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

export async function getApplyAuthUser(request: NextRequest) {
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
      if (!error && data?.user) return { user: data.user, viaBearer: true };
    }
  }
  const supabase = createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return null;
  return { user, viaBearer: false };
}

export function normalizeJobUrl(rawUrl: string): string {
  if (!rawUrl) return "";
  try {
    const u = new URL(rawUrl.trim());
    // Strip tracking query params and hash so the same job matches consistently
    const dropParams = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "ref", "source", "gh_src"];
    for (const p of dropParams) u.searchParams.delete(p);
    u.hash = "";
    return `${u.origin}${u.pathname.replace(/\/+$/, "")}${u.search}`.toLowerCase();
  } catch {
    return rawUrl.trim().toLowerCase().replace(/\/+$/, "");
  }
}
