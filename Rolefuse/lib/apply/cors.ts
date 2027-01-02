import { NextRequest, NextResponse } from "next/server";

export function applyCorsHeaders(
  request: NextRequest,
  extra: Record<string, string> = {}
): Record<string, string> {
  const origin = request.headers.get("origin") || "";
  const isAllowed =
    origin.startsWith("chrome-extension://") ||
    origin === "https://rolefuse.in" ||
    origin === "https://www.rolefuse.in" ||
    origin === "http://localhost:3000" ||
    origin === "http://127.0.0.1:4173";

  return {
    ...(isAllowed ? { "Access-Control-Allow-Origin": origin } : {}),
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-RoleFuse-Extension",
    "Access-Control-Expose-Headers": "X-RoleFuse-Filename, X-RoleFuse-Resume-Id",
    Vary: "Origin",
    ...extra,
  };
}

export function handleApplyOptions(request: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: applyCorsHeaders(request),
  });
}
