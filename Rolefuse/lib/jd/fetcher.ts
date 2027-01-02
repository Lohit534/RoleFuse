import crypto from "node:crypto";
import * as cheerio from "cheerio";
import { logger } from "@/lib/logger";
import { assertDnsIsPublic, isPrivateOrReservedIp } from "@/lib/validation/safe-url";

export interface JdFetchResult {
  title: string;
  company: string;
  location: string;
  description: string;
  text: string; // backward compatibility with existing callers
  source: string;
  method: string;
  status: "ok" | "needs_paste";
  reason?: string;
}

const DEFAULT_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "Accept-Language": "en-US,en;q=0.9",
  Accept: "application/json,text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
};

const FETCH_TIMEOUT_MS = 10000;
const MAX_REDIRECTS = 5;
const MAX_RETRIES = 2;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

const JOB_KEYWORD_RE =
  /\b(responsibilities|requirements|qualifications|experience|skills|what you will do|about the role|minimum qualifications|preferred qualifications|duties)\b/i;

const memoryCache = new Map<string, { result: JdFetchResult; expiresAt: number }>();

export function hashJobUrl(url: string): string {
  return crypto.createHash("sha256").update((url || "").trim().toLowerCase()).digest("hex");
}

export function htmlToCleanText(rawHtml: string): string {
  if (!rawHtml) return "";
  // Preserve structural breaks & bullets before stripping tags
  const withBreaks = rawHtml
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|section|article|tr|h[1-6])>/gi, "\n")
    .replace(/<li[^>]*>/gi, "\n• ")
    .replace(/<\/li>/gi, "");

  const $ = cheerio.load(withBreaks);
  $("script, style, noscript, nav, header, footer, aside, iframe, svg, button, form, input, meta, link").remove();
  $('[class*="cookie"], [id*="cookie"], [class*="banner"], [class*="footer"], [class*="header"], [class*="navbar"]').remove();

  return $.text()
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&bull;/g, "•")
    .replace(/[ \t]+/g, " ")
    .replace(/\r\n/g, "\n")
    .replace(/^\s+/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function passesQualityGate(text: string): boolean {
  const clean = (text || "").trim();
  return clean.length >= 300 && JOB_KEYWORD_RE.test(clean);
}

export function isSafePublicHttpUrl(urlString: string): boolean {
  try {
    const parsed = new URL(urlString);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    if (parsed.username || parsed.password) return false;
    if (parsed.port && parsed.port !== "80" && parsed.port !== "443") return false;
    const host = parsed.hostname.toLowerCase().trim();
    if (
      !host ||
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      host.endsWith(".arpa")
    ) {
      return false;
    }
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(":") || host.startsWith("[")) {
      if (isPrivateOrReservedIp(host)) return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function safeFetch(url: string, init: RequestInit = {}): Promise<Response | null> {
  let currentUrl = url;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      currentUrl = url;
      for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        if (!isSafePublicHttpUrl(currentUrl)) return null;
        const parsed = new URL(currentUrl);
        await assertDnsIsPublic(parsed.hostname);

        const res = await fetch(currentUrl, {
          ...init,
          headers: { ...DEFAULT_HEADERS, ...(init.headers || {}) },
          redirect: "manual",
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        });

        if (res.status >= 300 && res.status < 400) {
          const loc = res.headers.get("location");
          if (!loc) return null;
          currentUrl = new URL(loc, currentUrl).toString();
          continue;
        }
        return res;
      }
      return null;
    } catch {
      if (attempt < MAX_RETRIES) {
        await new Promise((r) => setTimeout(r, 300 * Math.pow(3, attempt)));
      }
    }
  }
  return null;
}

function makeOk(partial: Omit<JdFetchResult, "text" | "status">): JdFetchResult {
  const desc = partial.description.trim();
  return {
    title: partial.title || "",
    company: partial.company || "",
    location: partial.location || "",
    description: desc,
    text: desc,
    source: partial.source,
    method: partial.method,
    status: "ok",
  };
}

// ── Layer 1: ATS Public JSON Adapters ─────────────────────────────────────────
export function parseWorkdayUrl(url: URL): { apiUrl: string; tenant: string; site: string } | null {
  const host = url.hostname.toLowerCase();
  if (!host.endsWith(".myworkdayjobs.com")) return null;
  const tenant = host.split(".")[0];
  const segments = url.pathname.split("/").filter(Boolean);
  const jobIdx = segments.findIndex((s) => s.toLowerCase() === "job");
  if (jobIdx < 1 || jobIdx + 1 >= segments.length) return null;
  // Strip locale prefix like "en-US"
  const siteIdx = /^[a-z]{2}-[a-z]{2}$/i.test(segments[0]) ? 1 : 0;
  const site = segments[siteIdx];
  const jobPath = segments.slice(jobIdx + 1).join("/");
  return {
    tenant,
    site,
    apiUrl: `https://${host}/wday/cxs/${tenant}/${site}/job/${jobPath}`,
  };
}

async function tryAtsAdapters(parsed: URL): Promise<JdFetchResult | null> {
  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname;

  // Greenhouse
  if (host === "boards.greenhouse.io" || host === "job-boards.greenhouse.io") {
    const m = path.match(/^\/([^/]+)\/jobs\/(\d+)/);
    if (m) {
      const apiUrl = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(m[1])}/jobs/${encodeURIComponent(m[2])}`;
      const res = await safeFetch(apiUrl, { headers: { Accept: "application/json" } });
      if (res?.ok) {
        const data = await res.json().catch(() => null);
        const description = htmlToCleanText(data?.content || "");
        if (passesQualityGate(description)) {
          return makeOk({
            title: String(data?.title || ""),
            company: m[1],
            location: String(data?.location?.name || ""),
            description,
            source: "greenhouse",
            method: "ats_json_api",
          });
        }
      }
    }
  }

  // Lever
  if (host === "jobs.lever.co") {
    const m = path.match(/^\/([^/]+)\/([a-f0-9-]{8,})/i);
    if (m) {
      const apiUrl = `https://api.lever.co/v0/postings/${encodeURIComponent(m[1])}/${encodeURIComponent(m[2])}?mode=json`;
      const res = await safeFetch(apiUrl, { headers: { Accept: "application/json" } });
      if (res?.ok) {
        const data = await res.json().catch(() => null);
        const parts = [
          data?.descriptionPlain || htmlToCleanText(data?.description || ""),
          ...(Array.isArray(data?.lists)
            ? data.lists.map((l: any) => `${l.text || ""}\n${htmlToCleanText(l.content || "")}`)
            : []),
          data?.additionalPlain || htmlToCleanText(data?.additional || ""),
        ].filter(Boolean);
        const description = parts.join("\n\n").trim();
        if (passesQualityGate(description)) {
          return makeOk({
            title: String(data?.text || ""),
            company: m[1],
            location: String(data?.categories?.location || ""),
            description,
            source: "lever",
            method: "ats_json_api",
          });
        }
      }
    }
  }

  // Ashby
  if (host === "jobs.ashbyhq.com") {
    const m = path.match(/^\/([^/]+)\/([a-f0-9-]{8,})/i);
    if (m) {
      const apiUrl = `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(m[1])}`;
      const res = await safeFetch(apiUrl, { headers: { Accept: "application/json" } });
      if (res?.ok) {
        const data = await res.json().catch(() => null);
        const jobs = Array.isArray(data?.jobs) ? data.jobs : [];
        const match = jobs.find((j: any) => j?.id === m[2] || String(j?.jobUrl || "").includes(m[2]));
        const description = htmlToCleanText(match?.descriptionHtml || match?.descriptionPlain || "");
        if (passesQualityGate(description)) {
          return makeOk({
            title: String(match?.title || ""),
            company: m[1],
            location: String(match?.location || ""),
            description,
            source: "ashby",
            method: "ats_json_api",
          });
        }
      }
    }
  }

  // SmartRecruiters
  if (host === "jobs.smartrecruiters.com") {
    const m = path.match(/^\/([^/]+)\/(\d+)/);
    if (m) {
      const apiUrl = `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(m[1])}/postings/${encodeURIComponent(m[2])}`;
      const res = await safeFetch(apiUrl, { headers: { Accept: "application/json" } });
      if (res?.ok) {
        const data = await res.json().catch(() => null);
        const sections = data?.jobAd?.sections || {};
        const description = [
          sections.companyDescription?.text,
          sections.jobDescription?.text,
          sections.qualifications?.text,
          sections.additionalInformation?.text,
        ]
          .filter(Boolean)
          .map((s: string) => htmlToCleanText(s))
          .join("\n\n");
        if (passesQualityGate(description)) {
          return makeOk({
            title: String(data?.name || ""),
            company: String(data?.company?.name || m[1]),
            location: String(data?.location?.city || ""),
            description,
            source: "smartrecruiters",
            method: "ats_json_api",
          });
        }
      }
    }
  }

  // Workday
  const wd = parseWorkdayUrl(parsed);
  if (wd) {
    const res = await safeFetch(wd.apiUrl, { headers: { Accept: "application/json" } });
    if (res?.ok) {
      const data = await res.json().catch(() => null);
      const info = data?.jobPostingInfo;
      const description = htmlToCleanText(info?.jobDescription || "");
      if (passesQualityGate(description)) {
        return makeOk({
          title: String(info?.title || ""),
          company: wd.tenant,
          location: String(info?.location || ""),
          description,
          source: "workday",
          method: "ats_json_api",
        });
      }
    }
  }

  // Amazon Jobs JSON API
  if (host === "www.amazon.jobs" || host === "amazon.jobs") {
    const m = path.match(/\/jobs\/(\d+)/);
    if (m) {
      const apiUrl = `https://www.amazon.jobs/en/jobs/${m[1]}.json`;
      const res = await safeFetch(apiUrl, { headers: { Accept: "application/json" } });
      if (res?.ok) {
        const data = await res.json().catch(() => null);
        const description = htmlToCleanText(
          [data?.description, data?.basic_qualifications, data?.preferred_qualifications].filter(Boolean).join("\n\n")
        );
        if (passesQualityGate(description)) {
          return makeOk({
            title: String(data?.title || ""),
            company: "Amazon",
            location: String(data?.location || ""),
            description,
            source: "amazon",
            method: "ats_json_api",
          });
        }
      }
    }
  }

  // Microsoft Careers JSON API
  if (host === "jobs.careers.microsoft.com") {
    const m = path.match(/\/job\/(\d+)/);
    if (m) {
      const apiUrl = `https://gcsservices.careers.microsoft.com/search/api/v1/search?q=${encodeURIComponent(m[1])}`;
      const res = await safeFetch(apiUrl, { headers: { Accept: "application/json" } });
      if (res?.ok) {
        const data = await res.json().catch(() => null);
        const job = data?.operationResult?.result?.jobs?.[0];
        const props = job?.properties || {};
        const description = htmlToCleanText(
          [props.description, props.qualifications, props.responsibilities].filter(Boolean).join("\n\n")
        );
        if (passesQualityGate(description)) {
          return makeOk({
            title: String(job?.title || ""),
            company: "Microsoft",
            location: Array.isArray(props.locations) ? String(props.locations[0] || "") : "",
            description,
            source: "microsoft",
            method: "ats_json_api",
          });
        }
      }
    }
  }

  return null;
}

// ── Layer 2: Static HTML Extraction (JSON-LD, embedded JSON, main content) ───
export function extractFromStaticHtml(html: string): JdFetchResult | null {
  if (!html) return null;
  const $ = cheerio.load(html);

  // 2a. JSON-LD JobPosting
  const ldScripts = $('script[type="application/ld+json"]');
  for (let i = 0; i < ldScripts.length; i++) {
    try {
      const parsed = JSON.parse($(ldScripts[i]).html() || "{}");
      const candidates = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.["@graph"])
        ? parsed["@graph"]
        : [parsed];
      for (const item of candidates) {
        if (item?.["@type"] === "JobPosting" && typeof item?.description === "string") {
          const description = htmlToCleanText(item.description);
          if (passesQualityGate(description)) {
            return makeOk({
              title: String(item.title || ""),
              company: String(item.hiringOrganization?.name || ""),
              location: String(item.jobLocation?.address?.addressLocality || ""),
              description,
              source: "jsonld",
              method: "jsonld_jobposting",
            });
          }
        }
      }
    } catch {}
  }

  // 2b. __NEXT_DATA__ embedded JSON
  const nextDataRaw = $("#__NEXT_DATA__").html();
  if (nextDataRaw) {
    try {
      const jsonStr = nextDataRaw;
      const descMatch = jsonStr.match(/"(?:description|jobDescription|content)"\s*:\s*"((?:[^"\\]|\\.)*)"/);
      if (descMatch?.[1]) {
        const unescaped = JSON.parse(`"${descMatch[1]}"`);
        const description = htmlToCleanText(unescaped);
        if (passesQualityGate(description)) {
          return makeOk({
            title: $("title").text().trim(),
            company: "",
            location: "",
            description,
            source: "next_data",
            method: "embedded_json",
          });
        }
      }
    } catch {}
  }

  // 2c. Main content selectors (includes LinkedIn & Naukri)
  const selectors = [
    "#job-description",
    ".job-description",
    ".show-more-less-html__markup", // LinkedIn
    ".styles_JDC__dang-inner-html__h0K4t", // Naukri
    ".jobsearch-JobComponent-description", // Indeed
    "#jobDetailsSection",
    ".job-details",
    '[data-automation="jobDescription"]',
    ".description",
    "article",
    "main",
  ];
  for (const sel of selectors) {
    const el = $(sel);
    if (el.length > 0) {
      let best = "";
      el.each((_: unknown, node: unknown) => {
        const txt = htmlToCleanText($(node).html() || "");
        if (txt.length > best.length) best = txt;
      });
      if (passesQualityGate(best)) {
        return makeOk({
          title: $("h1").first().text().trim() || $("title").text().trim(),
          company: "",
          location: "",
          description: best.slice(0, 12000),
          source: "static_html",
          method: "selector_extraction",
        });
      }
    }
  }

  return null;
}

// ── Layer 3: External Playwright Render Service (never inside Vercel) ─────────
async function tryRenderFallback(url: string): Promise<JdFetchResult | null> {
  const renderEndpoint = (process.env.AI_SERVICE_RENDER_URL || "").trim();
  if (!renderEndpoint) return null;
  try {
    const res = await fetch(renderEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    const description = htmlToCleanText(data?.html || data?.description || "");
    if (passesQualityGate(description)) {
      return makeOk({
        title: String(data?.title || ""),
        company: String(data?.company || ""),
        location: String(data?.location || ""),
        description,
        source: "rendered",
        method: "playwright_service",
      });
    }
  } catch {}
  return null;
}

export async function fetchJobDescriptionLayered(rawUrl: string): Promise<JdFetchResult> {
  const url = (rawUrl || "").trim();
  if (!url || !isSafePublicHttpUrl(url)) {
    return {
      title: "",
      company: "",
      location: "",
      description: "",
      text: "",
      source: "validation",
      method: "none",
      status: "needs_paste",
      reason: "Invalid or restricted URL provided. Please paste the job description directly.",
    };
  }

  const cacheKey = hashJobUrl(url);
  const cached = memoryCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    logger.info(`[fetch-jd] Cache hit (${cached.result.source})`);
    return cached.result;
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return {
      title: "",
      company: "",
      location: "",
      description: "",
      text: "",
      source: "validation",
      method: "none",
      status: "needs_paste",
      reason: "Malformed URL. Please paste the job description directly.",
    };
  }

  // Layer 1: ATS public JSON adapters
  const atsResult = await tryAtsAdapters(parsed);
  if (atsResult) {
    logger.info(`[fetch-jd] Layer 1 succeeded: source=${atsResult.source} len=${atsResult.description.length}`);
    memoryCache.set(cacheKey, { result: atsResult, expiresAt: Date.now() + CACHE_TTL_MS });
    return atsResult;
  }

  // Layer 2: Static HTML extraction
  const res = await safeFetch(url);
  if (res && (res.status === 401 || res.status === 403)) {
    return {
      title: "",
      company: "",
      location: "",
      description: "",
      text: "",
      source: "blocked",
      method: "none",
      status: "needs_paste",
      reason: "This site blocked automated fetching (login or bot protection). Please paste the job description.",
    };
  }

  if (res?.ok) {
    const html = await res.text().catch(() => "");
    const staticRes = extractFromStaticHtml(html);
    if (staticRes) {
      logger.info(`[fetch-jd] Layer 2 succeeded: source=${staticRes.source} len=${staticRes.description.length}`);
      memoryCache.set(cacheKey, { result: staticRes, expiresAt: Date.now() + CACHE_TTL_MS });
      return staticRes;
    }
  }

  // Layer 3: External Playwright render fallback (if configured)
  const renderRes = await tryRenderFallback(url);
  if (renderRes) {
    logger.info(`[fetch-jd] Layer 3 succeeded: source=${renderRes.source} len=${renderRes.description.length}`);
    memoryCache.set(cacheKey, { result: renderRes, expiresAt: Date.now() + CACHE_TTL_MS });
    return renderRes;
  }

  // Layer 4: Honest fallback — ask user to paste
  return {
    title: "",
    company: "",
    location: "",
    description: "",
    text: "",
    source: "fallback",
    method: "none",
    status: "needs_paste",
    reason: "Could not reliably extract a full job description from this page. Please paste the job description directly.",
  };
}
