export interface ExtractedContactField {
  value: string;
  normalizedUrl?: string;
  originalText?: string;
  source: "text" | "pdf_annotation" | "docx_hyperlink" | "mailto" | "tel" | "none";
  confidence: number;
  conflictWarning?: string;
}

export interface StructuredContactExtraction {
  name: ExtractedContactField;
  email: ExtractedContactField;
  phone: ExtractedContactField;
  linkedin: ExtractedContactField;
  github: ExtractedContactField;
  portfolio: ExtractedContactField;
  otherLinks: Array<{ value: string; normalizedUrl: string; source: string }>;
}

const UNSAFE_PROTOCOL_RE = /^(?:javascript|data|file|vbscript):/i;

export function isSafeContactUrl(rawUrl: string): boolean {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed || UNSAFE_PROTOCOL_RE.test(trimmed)) return false;
  return /^(?:https?:\/\/|mailto:|tel:|www\.|linkedin\.com\/|github\.com\/)/i.test(trimmed);
}

export function normalizeContactUrl(rawUrl: string): string {
  let url = (rawUrl || "")
    .trim()
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[,;.\)>\]]+$/, "")
    .trim();

  if (!url || UNSAFE_PROTOCOL_RE.test(url)) return "";
  if (/^(?:mailto:|tel:)/i.test(url)) return url;

  if (!/^https?:\/\//i.test(url)) {
    url = `https://${url.replace(/^\/+/, "")}`;
  }
  return url;
}

/**
 * Rejoins URLs that were split across PDF text spans or line breaks
 * (e.g. "https://linkedin.com/in/\njohn-doe" or "github.com/ john").
 */
export function rejoinBrokenUrls(text: string): string {
  return (text || "")
    .replace(/(https?:\/\/(?:www\.)?(?:linkedin\.com|github\.com)\/[a-zA-Z0-9\-_./]*)\s*\r?\n\s*([a-zA-Z0-9\-_]+)/gi, "$1$2")
    .replace(/((?:linkedin\.com\/in\/|github\.com\/))\s+([a-zA-Z0-9\-_]+)/gi, "$1$2");
}

export function extractStructuredContacts(
  rawText: string,
  annotationLinks: Array<{ url: string; source: "pdf_annotation" | "docx_hyperlink" }> = []
): StructuredContactExtraction {
  const text = rejoinBrokenUrls(rawText || "");
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  // 1. Candidate Name (first non-contact, non-header line)
  let nameVal = "";
  for (const line of lines.slice(0, 5)) {
    if (
      !line.includes("@") &&
      !/https?:\/\/|linkedin\.com|github\.com/i.test(line) &&
      !/^\+?\d[\d\s\-()]{6,}$/.test(line) &&
      !/^(?:summary|skills|experience|projects|education|certifications?)$/i.test(line)
    ) {
      nameVal = line.replace(/^[#*•\s]+|[#*•\s]+$/g, "").trim();
      if (nameVal.length >= 2 && nameVal.length <= 60) break;
    }
  }

  // 2. Email (visible text + mailto: annotations)
  const mailtoLink = annotationLinks.find((l) => /^mailto:/i.test(l.url));
  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const mailtoEmail = mailtoLink ? mailtoLink.url.replace(/^mailto:/i, "").split("?")[0].trim() : "";
  const emailVal = emailMatch?.[0] || mailtoEmail || "";
  const emailSource: ExtractedContactField["source"] = emailMatch
    ? "text"
    : mailtoEmail
    ? "mailto"
    : "none";

  // 3. Phone (visible text + tel: annotations)
  const telLink = annotationLinks.find((l) => /^tel:/i.test(l.url));
  const phoneMatch = text.match(/(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/);
  const telPhone = telLink ? telLink.url.replace(/^tel:/i, "").trim() : "";
  const phoneVal = phoneMatch?.[0]?.trim() || telPhone || "";
  const phoneSource: ExtractedContactField["source"] = phoneMatch
    ? "text"
    : telPhone
    ? "tel"
    : "none";

  // 4. Filter safe external annotation links
  const safeAnnots = annotationLinks.filter((l) => isSafeContactUrl(l.url) && !/^(?:mailto:|tel:)/i.test(l.url));

  // Helper to resolve LinkedIn / GitHub / Portfolio with conflict checking
  const resolveProfile = (
    domainRegex: RegExp,
    textRegex: RegExp
  ): ExtractedContactField => {
    const textMatch = text.match(textRegex)?.[0];
    const annotMatch = safeAnnots.find((a) => domainRegex.test(a.url));

    const normText = textMatch ? normalizeContactUrl(textMatch) : "";
    const normAnnot = annotMatch ? normalizeContactUrl(annotMatch.url) : "";

    let conflictWarning: string | undefined;
    if (normText && normAnnot && normText.toLowerCase() !== normAnnot.toLowerCase()) {
      conflictWarning = `Visible URL (${normText}) differs from hyperlink destination (${normAnnot}).`;
    }

    const chosen = normAnnot || normText;
    const source: ExtractedContactField["source"] = normAnnot
      ? annotMatch!.source
      : normText
      ? "text"
      : "none";

    return {
      value: chosen,
      normalizedUrl: chosen || undefined,
      originalText: textMatch || annotMatch?.url,
      source,
      confidence: chosen ? (conflictWarning ? 0.7 : 0.98) : 0,
      conflictWarning,
    };
  };

  const linkedin = resolveProfile(
    /linkedin\.com\/in\//i,
    /(?:https?:\/\/)?(?:www\.)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/[a-zA-Z0-9\-_%.]+/i
  );

  const github = resolveProfile(
    /github\.com\/[a-zA-Z0-9\-_]+/i,
    /(?:https?:\/\/)?(?:www\.)?github\.com\/[a-zA-Z0-9\-_]+(?:\/[a-zA-Z0-9\-_.]+)?/i
  );

  // Portfolio / personal website (non-linkedin, non-github safe http/https URLs)
  const textUrls = (text.match(/https?:\/\/[a-zA-Z0-9\-._~:/?#[\]@!$&'()*+,;=%]+/gi) || [])
    .map(normalizeContactUrl)
    .filter((u) => u && !/linkedin\.com|github\.com/i.test(u));

  const annotPortfolios = safeAnnots
    .map((a) => ({ url: normalizeContactUrl(a.url), source: a.source }))
    .filter((a) => a.url && !/linkedin\.com|github\.com/i.test(a.url));

  const primaryPortfolioUrl = annotPortfolios[0]?.url || textUrls[0] || "";
  const portfolio: ExtractedContactField = {
    value: primaryPortfolioUrl,
    normalizedUrl: primaryPortfolioUrl || undefined,
    originalText: primaryPortfolioUrl || undefined,
    source: annotPortfolios[0] ? annotPortfolios[0].source : textUrls[0] ? "text" : "none",
    confidence: primaryPortfolioUrl ? 0.9 : 0,
  };

  const otherLinks = Array.from(
    new Map(
      [...annotPortfolios, ...textUrls.map((u) => ({ url: u, source: "text" }))]
        .filter((x) => x.url && x.url !== primaryPortfolioUrl)
        .map((x) => [x.url.toLowerCase(), { value: x.url, normalizedUrl: x.url, source: x.source }])
    ).values()
  );

  return {
    name: { value: nameVal, source: nameVal ? "text" : "none", confidence: nameVal ? 0.9 : 0 },
    email: { value: emailVal, normalizedUrl: emailVal ? `mailto:${emailVal}` : undefined, source: emailSource, confidence: emailVal ? 0.98 : 0 },
    phone: { value: phoneVal, normalizedUrl: phoneVal ? `tel:${phoneVal.replace(/\s+/g, "")}` : undefined, source: phoneSource, confidence: phoneVal ? 0.95 : 0 },
    linkedin,
    github,
    portfolio,
    otherLinks,
  };
}
