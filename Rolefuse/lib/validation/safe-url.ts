import dns from "node:dns/promises";

export type ImportSourceType =
  | "LINKEDIN_AUTHORIZED_API"
  | "USER_UPLOADED_DOCUMENT"
  | "PUBLIC_DOCUMENT_URL"
  | "USER_PASTED_TEXT"
  | "PUBLIC_PORTFOLIO_PAGE"
  | "USER_CONFIRMED";

export function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.replace(/[\[\]]/g, "").toLowerCase().trim();
  if (!clean) return true;

  // IPv4 check
  const ipv4Match = clean.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const o = ipv4Match.slice(1).map(Number);
    if (o.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
    if (o[0] === 0) return true; // 0.0.0.0/8
    if (o[0] === 10) return true; // 10.0.0.0/8
    if (o[0] === 127) return true; // 127.0.0.0/8 loopback
    if (o[0] === 169 && o[1] === 254) return true; // link-local & cloud metadata
    if (o[0] === 172 && o[1] >= 16 && o[1] <= 31) return true; // 172.16.0.0/12
    if (o[0] === 192 && o[1] === 168) return true; // 192.168.0.0/16
    if (o[0] === 100 && o[1] >= 64 && o[1] <= 127) return true; // CGNAT
    if (o[0] >= 224) return true; // multicast & reserved
    return false;
  }

  // IPv6 check
  if (
    clean === "::1" ||
    clean === "::" ||
    clean.startsWith("fe80:") ||
    clean.startsWith("fc") ||
    clean.startsWith("fd") ||
    clean.startsWith("::ffff:127.") ||
    clean.startsWith("::ffff:10.") ||
    clean.startsWith("::ffff:169.254.") ||
    clean.startsWith("::ffff:192.168.") ||
    /^::ffff:172\.(1[6-9]|2\d|3[01])\./.test(clean)
  ) {
    return true;
  }

  return false;
}

export interface UrlValidationResult {
  valid: boolean;
  url?: URL;
  error?: string;
}

/**
 * Validates that a URL uses HTTPS and points to a public, non-reserved host.
 * Protects against SSRF, localhost, private networks, and cloud metadata endpoints.
 */
export function validateSafeHttpsUrl(rawUrl: string): UrlValidationResult {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) {
    return { valid: false, error: "Please enter a valid HTTPS URL." };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: "Invalid URL format. Please include https://." };
  }

  if (parsed.protocol !== "https:") {
    return { valid: false, error: "Only HTTPS URLs are allowed for security." };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: "URLs with embedded credentials are not allowed." };
  }

  if (parsed.port && parsed.port !== "443") {
    return { valid: false, error: "Only standard HTTPS port (443) is allowed." };
  }

  const host = parsed.hostname.toLowerCase().trim();
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".arpa") ||
    host === "metadata.google.internal"
  ) {
    return { valid: false, error: "Local, internal, and private network URLs are blocked." };
  }

  // If hostname is a raw IP literal, check directly
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(":") || host.startsWith("[")) {
    if (isPrivateOrReservedIp(host)) {
      return { valid: false, error: "Private or reserved IP addresses are not allowed." };
    }
  }

  return { valid: true, url: parsed };
}

/**
 * Resolves DNS records for a hostname and blocks any private/reserved IPs
 * (prevents DNS rebinding SSRF attacks).
 */
export async function assertDnsIsPublic(hostname: string): Promise<void> {
  const records = await dns.lookup(hostname, { all: true, verbatim: true });
  if (!records || records.length === 0) {
    throw new Error("Could not resolve domain name.");
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error("Blocked URL: domain resolves to a private or restricted IP address.");
    }
  }
}

export interface LinkedInUrlValidation {
  isLinkedIn: boolean;
  validProfile: boolean;
  normalizedUrl?: string;
  username?: string;
  error?: string;
}

/**
 * Validates and normalizes genuine LinkedIn profile URLs (/in/<username>).
 */
export function validateLinkedInProfileUrl(rawUrl: string): LinkedInUrlValidation {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) {
    return { isLinkedIn: false, validProfile: false, error: "LinkedIn URL is empty." };
  }

  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withProto);
  } catch {
    return { isLinkedIn: false, validProfile: false, error: "Invalid LinkedIn URL format." };
  }

  const host = parsed.hostname.toLowerCase();
  const isLinkedInHost = host === "linkedin.com" || host === "www.linkedin.com" || /^[a-z]{2,3}\.linkedin\.com$/.test(host);
  if (!isLinkedInHost) {
    return { isLinkedIn: false, validProfile: false, error: "URL is not a genuine linkedin.com link." };
  }

  const match = parsed.pathname.match(/^\/in\/([a-zA-Z0-9][a-zA-Z0-9\-_%]{1,100})\/?$/);
  if (!match) {
    return {
      isLinkedIn: true,
      validProfile: false,
      error: "Please enter a valid LinkedIn profile URL like https://www.linkedin.com/in/your-username/",
    };
  }

  const username = match[1];
  return {
    isLinkedIn: true,
    validProfile: true,
    username,
    normalizedUrl: `https://www.linkedin.com/in/${username}`,
  };
}

/**
 * Converts supported Google Drive / Google Docs share links into direct downloadable HTTPS URLs.
 */
export function resolveGoogleDriveDownloadUrl(parsed: URL): { downloadUrl: string; suggestedFileName?: string } | null {
  const host = parsed.hostname.toLowerCase();

  // Google Drive file share link: /file/d/<ID>/view
  if (host === "drive.google.com") {
    const fileMatch = parsed.pathname.match(/^\/file\/d\/([a-zA-Z0-9_-]+)/);
    const idParam = parsed.searchParams.get("id");
    const fileId = fileMatch?.[1] || (parsed.pathname === "/open" || parsed.pathname === "/uc" ? idParam : null);
    if (fileId) {
      return {
        downloadUrl: `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`,
        suggestedFileName: `drive-resume-${fileId.slice(0, 8)}`,
      };
    }
  }

  // Google Docs share link: /document/d/<ID>/edit
  if (host === "docs.google.com") {
    const docMatch = parsed.pathname.match(/^\/document\/d\/([a-zA-Z0-9_-]+)/);
    if (docMatch?.[1]) {
      const fileId = docMatch[1];
      return {
        downloadUrl: `https://docs.google.com/document/d/${encodeURIComponent(fileId)}/export?format=docx`,
        suggestedFileName: `google-doc-${fileId.slice(0, 8)}.docx`,
      };
    }
  }

  return null;
}

export type DetectedFileType = "pdf" | "docx" | "doc" | "html" | "unknown";

/**
 * Inspects actual file bytes (magic numbers) rather than trusting URL extension or HTTP 200.
 */
export function detectFileSignature(buffer: Buffer, contentType?: string): DetectedFileType {
  if (!buffer || buffer.length < 4) return "unknown";

  // PDF magic bytes: %PDF-
  if (
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46
  ) {
    return "pdf";
  }

  // ZIP / OOXML (DOCX) magic bytes: PK\x03\x04
  if (
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07) &&
    (buffer[3] === 0x04 || buffer[3] === 0x06 || buffer[3] === 0x08)
  ) {
    return "docx";
  }

  // Legacy DOC (OLE2 Compound File) magic bytes
  if (
    buffer.length >= 8 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0 &&
    buffer[4] === 0xa1 &&
    buffer[5] === 0xb1 &&
    buffer[6] === 0x1a &&
    buffer[7] === 0xe1
  ) {
    return "doc";
  }

  const head = buffer.subarray(0, 256).toString("utf8").trim().toLowerCase();
  const ct = (contentType || "").toLowerCase();
  if (
    ct.includes("text/html") ||
    head.startsWith("<!doctype html") ||
    head.startsWith("<html") ||
    head.startsWith("<head") ||
    head.includes("<body")
  ) {
    return "html";
  }

  return "unknown";
}
