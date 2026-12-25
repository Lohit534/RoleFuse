import crypto from "node:crypto";

export const LINKEDIN_AUTH_URL = "https://www.linkedin.com/oauth/v2/authorization";
export const LINKEDIN_TOKEN_URL = "https://www.linkedin.com/oauth/v2/accessToken";
export const LINKEDIN_USERINFO_URL = "https://api.linkedin.com/v2/userinfo";
export const LINKEDIN_JWKS_URL = "https://www.linkedin.com/oauth/openid/jwks";

export const LINKEDIN_STATE_COOKIE = "rf_li_oauth_state";
export const LINKEDIN_SESSION_COOKIE = "rf_li_session";

export const AVAILABLE_OIDC_FIELDS = [
  "Full Name",
  "Email Address",
  "Profile Picture",
  "Locale",
] as const;

export const UNAVAILABLE_OIDC_FIELDS = [
  "Headline",
  "About / Summary",
  "Work Experience",
  "Education",
  "Skills",
  "Projects",
  "Certifications",
] as const;

export interface LinkedInOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  scopes: string;
  configured: boolean;
}

export interface LinkedInVerifiedProfile {
  sub: string;
  name: string;
  givenName?: string;
  familyName?: string;
  email?: string;
  emailVerified?: boolean;
  picture?: string;
  locale?: string;
}

export interface LinkedInServerSession {
  userId: string;
  accessToken: string;
  scope: string;
  expiresAt: number;
  fetchedAt: string;
  idTokenVerified: boolean;
  profile: LinkedInVerifiedProfile;
}

export function getLinkedInOAuthConfig(requestOrigin?: string): LinkedInOAuthConfig {
  const clientId = (process.env.LINKEDIN_CLIENT_ID || "").trim();
  const clientSecret = (process.env.LINKEDIN_CLIENT_SECRET || "").trim();
  const baseOrigin =
    (process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || requestOrigin || "").replace(/\/+$/, "");
  const redirectUri = (
    process.env.LINKEDIN_REDIRECT_URI ||
    (baseOrigin ? `${baseOrigin}/api/linkedin/callback` : "")
  ).trim();
  const scopes = (process.env.LINKEDIN_SCOPES || "openid profile email").trim();

  return {
    clientId,
    clientSecret,
    redirectUri,
    scopes,
    configured: Boolean(clientId && clientSecret && redirectUri),
  };
}

function getEncryptionKey(): Buffer {
  const rawSecret =
    process.env.LINKEDIN_TOKEN_SECRET ||
    process.env.LINKEDIN_CLIENT_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "rolefuse-local-dev-ephemeral-key";
  return crypto.createHash("sha256").update(rawSecret).digest();
}

export function generateOAuthState(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a || "", "utf8");
  const bufB = Buffer.from(b || "", "utf8");
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Encrypts server-only OAuth state or session payloads with AES-256-GCM.
 */
export function encryptPayload<T>(payload: T): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptPayload<T>(token: string): T | null {
  try {
    const parts = (token || "").split(".");
    if (parts.length !== 3) return null;
    const [ivB64, tagB64, dataB64] = parts;
    const iv = Buffer.from(ivB64, "base64url");
    const tag = Buffer.from(tagB64, "base64url");
    const data = Buffer.from(dataB64, "base64url");
    const decipher = crypto.createDecipheriv("aes-256-gcm", getEncryptionKey(), iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
    return JSON.parse(decrypted) as T;
  } catch {
    return null;
  }
}

interface JwkKey {
  kty: string;
  kid?: string;
  use?: string;
  alg?: string;
  n?: string;
  e?: string;
}

let cachedJwks: { keys: JwkKey[]; expiresAt: number } | null = null;

async function getLinkedInJwks(): Promise<JwkKey[]> {
  if (cachedJwks && cachedJwks.expiresAt > Date.now()) {
    return cachedJwks.keys;
  }
  const res = await fetch(LINKEDIN_JWKS_URL, {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch LinkedIn JWKS (HTTP ${res.status})`);
  }
  const data = await res.json();
  const keys = Array.isArray(data?.keys) ? (data.keys as JwkKey[]) : [];
  cachedJwks = { keys, expiresAt: Date.now() + 60 * 60 * 1000 };
  return keys;
}

export interface IdTokenVerificationResult {
  valid: boolean;
  claims?: Record<string, any>;
  error?: string;
}

/**
 * Verifies a LinkedIn OpenID Connect ID token (JWT RS256) against LinkedIn's official JWKS,
 * plus issuer, audience, and expiration claims.
 */
export async function verifyLinkedInIdToken(
  idToken: string,
  expectedClientId: string
): Promise<IdTokenVerificationResult> {
  try {
    const parts = (idToken || "").split(".");
    if (parts.length !== 3) {
      return { valid: false, error: "Malformed ID token." };
    }
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(Buffer.from(headerB64, "base64url").toString("utf8"));
    const claims = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));

    if (header.alg !== "RS256") {
      return { valid: false, error: `Unsupported ID token algorithm: ${header.alg}` };
    }

    const keys = await getLinkedInJwks();
    const matchingKey = keys.find((k) => k.kid === header.kid) || (keys.length === 1 ? keys[0] : undefined);
    if (!matchingKey) {
      return { valid: false, error: "No matching signing key found in LinkedIn JWKS." };
    }

    const publicKey = crypto.createPublicKey({ key: matchingKey as any, format: "jwk" });
    const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, "utf8");
    const signature = Buffer.from(sigB64, "base64url");
    const sigOk = crypto.verify("RSA-SHA256", signingInput, publicKey, signature);
    if (!sigOk) {
      return { valid: false, error: "ID token signature verification failed." };
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const iss = String(claims.iss || "");
    if (iss !== "https://www.linkedin.com/oauth" && iss !== "https://www.linkedin.com") {
      return { valid: false, error: `Unexpected ID token issuer: ${iss}` };
    }

    const aud = claims.aud;
    const audMatches = Array.isArray(aud) ? aud.includes(expectedClientId) : aud === expectedClientId;
    if (!audMatches) {
      return { valid: false, error: "ID token audience does not match client ID." };
    }

    if (typeof claims.exp !== "number" || claims.exp <= nowSec) {
      return { valid: false, error: "ID token has expired." };
    }

    if (typeof claims.iat === "number" && claims.iat > nowSec + 60) {
      return { valid: false, error: "ID token issued-at time is in the future." };
    }

    return { valid: true, claims };
  } catch (err: any) {
    return { valid: false, error: err?.message || "ID token verification error." };
  }
}

export function getCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}
