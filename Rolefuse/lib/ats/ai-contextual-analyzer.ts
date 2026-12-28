import { callAIText } from "@/lib/ai/router";
import { SCORING_VERSION } from "./scorer";

export const CONTEXTUAL_PROMPT_VERSION = "ctx-v1.0";

export type ContextualMatchType =
  | "exact"
  | "semantic"
  | "transferable"
  | "missing";

export interface ContextualRequirementMatch {
  requirement: string;
  category: "required_skill" | "responsibility" | "domain_knowledge" | "experience_project" | "education_cert";
  importance: "mandatory" | "preferred";
  matchType: ContextualMatchType;
  evidenceExcerpt: string;
  evidenceSection: string;
  explanation: string;
  evidenceVerified: boolean;
}

export interface ContextualAnalysisResult {
  status: "ok" | "fallback";
  mode: "hybrid-ai-evidence" | "deterministic-only";
  scoringVersion: string;
  promptVersion: string;
  cached: boolean;
  requirements: ContextualRequirementMatch[];
  missingDomainRequirements: string[];
  contradictions: string[];
  unsupportedClaims: string[];
  summary: string;
}

function hashKey(str: string): string {
  const norm = (str || "").trim().replace(/\s+/g, " ");
  let h = 2166136261;
  for (let i = 0; i < norm.length; i++) {
    h ^= norm.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

// Per-process cache & in-flight deduplication keyed by userScope + resumeHash + jdHash + answersHash + versions
const analysisCache = new Map<string, { result: ContextualAnalysisResult; ts: number }>();
const inFlightRequests = new Map<string, Promise<ContextualAnalysisResult>>();
const CACHE_TTL_MS = 30 * 60 * 1000;

function extractJsonObject(raw: string): any {
  let cleaned = (raw || "").trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\r?\n?/i, "").replace(/\r?\n?```$/i, "").trim();
  }
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1).replace(/,\s*([}\]])/g, "$1"));
    }
    throw new Error("Invalid JSON from contextual analyzer");
  }
}

function verifyExcerptInResume(excerpt: string, resumeText: string): boolean {
  const cleanExcerpt = (excerpt || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (cleanExcerpt.length < 4) return false;
  const cleanResume = (resumeText || "").toLowerCase().replace(/\s+/g, " ");
  if (cleanResume.includes(cleanExcerpt)) return true;
  // Require at least 80% of significant tokens from the excerpt to appear in resume
  const tokens = cleanExcerpt.split(/[^a-z0-9+#.]+/).filter((t) => t.length >= 3);
  if (tokens.length === 0) return false;
  const matched = tokens.filter((t) => cleanResume.includes(t)).length;
  return matched / tokens.length >= 0.8;
}

export async function runAIContextualAnalysis(
  resumeText: string,
  jobDescription: string,
  userScope = "anon",
  confirmedAnswersKey = ""
): Promise<ContextualAnalysisResult> {
  const key = `${userScope}:${hashKey(resumeText)}:${hashKey(jobDescription)}:${hashKey(confirmedAnswersKey)}:${SCORING_VERSION}:${CONTEXTUAL_PROMPT_VERSION}`;
  const cached = analysisCache.get(key);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return { ...cached.result, cached: true };
  }
  const existing = inFlightRequests.get(key);
  if (existing) {
    return existing;
  }

  const fallback: ContextualAnalysisResult = {
    status: "fallback",
    mode: "deterministic-only",
    scoringVersion: SCORING_VERSION,
    promptVersion: CONTEXTUAL_PROMPT_VERSION,
    cached: false,
    requirements: [],
    missingDomainRequirements: [],
    contradictions: [],
    unsupportedClaims: [],
    summary: "Contextual AI analysis unavailable; deterministic evidence-based scoring remains authoritative.",
  };

  if (!resumeText?.trim() || !jobDescription?.trim()) {
    return fallback;
  }

  const prompt = [
    "You are an objective ATS evidence auditor.",
    "Compare the CANDIDATE RESUME against the JOB DESCRIPTION.",
    "CRITICAL RULES:",
    "- Do NOT assign or output any numeric ATS score or percentage.",
    "- Ignore JD marketing fluff, company benefits, diversity/EEO statements, and duplicate paragraphs.",
    "- Every positive match (exact, semantic, or transferable) MUST quote a real excerpt verbatim from the CANDIDATE RESUME.",
    "- NEVER treat a JD requirement as candidate experience.",
    "- Return STRICT JSON matching this exact shape (no markdown fences):",
    `{`,
    `  "requirements": [`,
    `    { "requirement": "...", "category": "required_skill|responsibility|domain_knowledge|experience_project|education_cert", "importance": "mandatory|preferred", "matchType": "exact|semantic|transferable|missing", "evidenceExcerpt": "verbatim quote or empty string", "evidenceSection": "Summary|Skills|Experience|Projects|Education|Certifications|None", "explanation": "short factual reason" }`,
    `  ],`,
    `  "missingDomainRequirements": ["..."],`,
    `  "contradictions": ["..."],`,
    `  "unsupportedClaims": ["..."],`,
    `  "summary": "1-2 sentence factual gap summary"`,
    `}`,
    "",
    "JOB DESCRIPTION:",
    jobDescription.slice(0, 5000),
    "",
    "CANDIDATE RESUME:",
    resumeText.slice(0, 6000),
  ].join("\n");

  const promise = (async (): Promise<ContextualAnalysisResult> => {
    try {
      const raw = await callAIText(prompt, {
        task: "analysis",
        jsonMode: true,
        temperature: 0.1,
        timeoutMs: 15000,
      });
      const parsed = extractJsonObject(raw);
    const rawReqs = Array.isArray(parsed?.requirements) ? parsed.requirements : [];

    // Programmatically verify every positive match cites genuine resume evidence
    const verifiedReqs: ContextualRequirementMatch[] = rawReqs.slice(0, 25).map((r: any) => {
      const reqText = String(r?.requirement || "").trim();
      const rawType = String(r?.matchType || "missing").toLowerCase();
      const excerpt = String(r?.evidenceExcerpt || "").trim();
      const isPositive = rawType === "exact" || rawType === "semantic" || rawType === "transferable";
      const excerptOk = isPositive ? verifyExcerptInResume(excerpt, resumeText) : false;

      return {
        requirement: reqText,
        category: (["required_skill", "responsibility", "domain_knowledge", "experience_project", "education_cert"].includes(r?.category)
          ? r.category
          : "required_skill") as ContextualRequirementMatch["category"],
        importance: r?.importance === "preferred" ? "preferred" : "mandatory",
        matchType: (isPositive && !excerptOk ? "missing" : isPositive ? rawType : "missing") as ContextualMatchType,
        evidenceExcerpt: excerptOk ? excerpt : "",
        evidenceSection: excerptOk ? String(r?.evidenceSection || "Resume") : "None",
        explanation: isPositive && !excerptOk
          ? "AI claimed a match without verifiable resume evidence — downgraded to missing."
          : String(r?.explanation || "").trim(),
        evidenceVerified: excerptOk,
      };
    }).filter((r: ContextualRequirementMatch) => r.requirement.length > 0);

    const result: ContextualAnalysisResult = {
      status: "ok",
      mode: "hybrid-ai-evidence",
      scoringVersion: SCORING_VERSION,
      promptVersion: CONTEXTUAL_PROMPT_VERSION,
      cached: false,
      requirements: verifiedReqs,
      missingDomainRequirements: Array.isArray(parsed?.missingDomainRequirements)
        ? parsed.missingDomainRequirements.map((x: any) => String(x)).filter(Boolean).slice(0, 15)
        : [],
      contradictions: Array.isArray(parsed?.contradictions)
        ? parsed.contradictions.map((x: any) => String(x)).filter(Boolean).slice(0, 10)
        : [],
      unsupportedClaims: Array.isArray(parsed?.unsupportedClaims)
        ? parsed.unsupportedClaims.map((x: any) => String(x)).filter(Boolean).slice(0, 10)
        : [],
      summary: String(parsed?.summary || "").trim(),
    };

      analysisCache.set(key, { result, ts: Date.now() });
      return result;
    } catch {
      return fallback;
    } finally {
      inFlightRequests.delete(key);
    }
  })();

  inFlightRequests.set(key, promise);
  return promise;
}
