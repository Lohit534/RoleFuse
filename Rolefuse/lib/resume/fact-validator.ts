import { extractTechTerms, normSkillKey } from "../ats/keywords";
import { extractProfileUrls } from "./normalize";

export type FactProvenance =
  | "ORIGINAL_RESUME"
  | "USER_CONFIRMED"
  | "CALCULATED"
  | "AI_REPHRASED";

export interface VerifiedFactRecord {
  factId: string;
  value: string;
  source: FactProvenance;
  section: string;
  evidence: string;
  confirmed: boolean;
  sessionId?: string;
}

export interface CandidateFactStore {
  emails: string[];
  phones: string[];
  urls: string[];
  metrics: string[];
  skills: string[];
  records?: VerifiedFactRecord[];
}

export interface FactValidationResult {
  isFactuallyConsistent: boolean;
  preservedContacts: boolean;
  missingContacts: string[];
  unverifiedMetrics: string[];
  unverifiedSkills: string[];
  crossSectionMetricLeaks?: string[];
  warnings: string[];
}

function extractMetrics(text: string): string[] {
  const matches = (text || "").match(/\b\d+(?:\.\d+)?\s*(?:%|x|ms|s|k|m|b|\+)(?![a-z0-9])/gi) || [];
  return Array.from(new Set(matches.map((m) => m.trim().toLowerCase())));
}

export function buildCandidateFactStore(originalText: string): CandidateFactStore {
  const text = originalText || "";
  const emails = Array.from(new Set((text.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) || []).map((e) => e.toLowerCase())));
  const phones = Array.from(new Set((text.match(/(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/g) || []).map((p) => p.replace(/\D/g, ""))));
  const urls = Object.values(extractProfileUrls(text)).filter((v): v is string => Boolean(v));
  const metrics = extractMetrics(text);
  const skills = extractTechTerms(text);

  const records: VerifiedFactRecord[] = [
    ...emails.map((e, i) => ({
      factId: `email_${i + 1}`,
      value: e,
      source: "ORIGINAL_RESUME" as FactProvenance,
      section: "CONTACT",
      evidence: e,
      confirmed: true,
    })),
    ...phones.map((p, i) => ({
      factId: `phone_${i + 1}`,
      value: p,
      source: "ORIGINAL_RESUME" as FactProvenance,
      section: "CONTACT",
      evidence: p,
      confirmed: true,
    })),
    ...skills.map((s, i) => ({
      factId: `skill_${i + 1}`,
      value: s,
      source: "ORIGINAL_RESUME" as FactProvenance,
      section: "SKILLS_OR_EXPERIENCE",
      evidence: s,
      confirmed: true,
    })),
  ];

  return { emails, phones, urls, metrics, skills, records };
}

/**
 * Classifies a user's answer from the AI Questions Box so uncertain,
 * non-applicable, or "currently learning" responses are never promoted
 * into verified professional skills or fabricated metrics.
 */
export function isConfirmedUserAnswer(answer: string): boolean {
  const trimmed = (answer || "").trim().toLowerCase();
  if (!trimmed) return false;
  if (
    /^(?:never used|not sure|none|n\/a|na|no measured result|date unknown|unknown|currently learning|planned|skipped?)$/i.test(
      trimmed
    )
  ) {
    return false;
  }
  return true;
}

export function buildUserConfirmedFacts(
  userAnswers: Record<string, string>,
  sessionId?: string
): VerifiedFactRecord[] {
  const facts: VerifiedFactRecord[] = [];
  let idx = 0;
  for (const [key, rawVal] of Object.entries(userAnswers || {})) {
    if (typeof rawVal !== "string" || !isConfirmedUserAnswer(rawVal)) continue;
    idx++;
    const section = /project/i.test(key)
      ? "PROJECTS"
      : /intern|exp|company/i.test(key)
      ? "EXPERIENCE"
      : /skill|target/i.test(key)
      ? "TECHNICAL SKILLS"
      : "BULLETS";
    facts.push({
      factId: `user_ans_${idx}`,
      value: rawVal.trim(),
      source: "USER_CONFIRMED",
      section,
      evidence: `Answered "${key}": ${rawVal.trim()}`,
      confirmed: true,
      sessionId,
    });
  }
  return facts;
}

function extractSectionSlice(text: string, headerRegex: RegExp): string {
  const m = (text || "").match(
    new RegExp(
      `(?:^|\\n)\\s*(?:#+\\s*)?(?:${headerRegex.source})\\s*:?\\s*\\n([\\s\\S]*?)(?=\\n\\s*(?:#+\\s*)?(?:summary|skills|technical\\s+skills|experience|work\\s+experience|projects|education|certifications?|awards?|achievements?|languages?)\\s*:?\\s*(?:\\n|$)|$)`,
      "i"
    )
  );
  return m ? m[1] : "";
}

/**
 * Validates an optimized resume against the original Candidate Fact Store
 * (and optional confirmed user answers from the AI Questions Box).
 * Flags dropped contact info, newly invented numerical metrics, unverified skills,
 * and cross-section metric leakage (e.g. project metrics moved into internships).
 */
export function validateOptimizedFacts(
  originalText: string,
  optimizedText: string,
  userAnswers?: Record<string, string>
): FactValidationResult {
  const confirmedText = userAnswers
    ? Object.values(userAnswers)
        .filter((v) => typeof v === "string" && isConfirmedUserAnswer(v))
        .join("\n")
    : "";
  const combinedSource = confirmedText ? `${originalText}\n${confirmedText}` : originalText;

  const store = buildCandidateFactStore(combinedSource);
  const optLower = (optimizedText || "").toLowerCase();
  const warnings: string[] = [];

  const missingContacts: string[] = [];
  const origContactsStore = buildCandidateFactStore(originalText);
  for (const email of origContactsStore.emails) {
    if (!optLower.includes(email)) missingContacts.push(email);
  }
  const optDigits = (optimizedText || "").replace(/\D/g, "");
  for (const phone of origContactsStore.phones) {
    if (phone.length >= 7 && !optDigits.includes(phone.slice(-7))) {
      missingContacts.push(phone);
    }
  }
  const preservedContacts = missingContacts.length === 0;
  if (!preservedContacts) {
    warnings.push(`Missing original contact details in optimized resume: ${missingContacts.join(", ")}`);
  }

  // Flag newly invented percentage / multiplier / scale metrics not in originalText or confirmed answers
  const origMetricSet = new Set(store.metrics);
  const optMetrics = (optimizedText || "").match(/\b\d+(?:\.\d+)?\s*(?:%|x|\+)(?![a-z0-9])/gi) || [];
  const unverifiedMetrics = Array.from(
    new Set(
      optMetrics
        .map((m) => m.trim().toLowerCase())
        .filter((m) => !origMetricSet.has(m))
    )
  );
  if (unverifiedMetrics.length > 0) {
    warnings.push(`Unverified numerical metrics not found in source resume or confirmed answers: ${unverifiedMetrics.join(", ")}`);
  }

  // Flag newly introduced technical skills not in originalText or confirmed answers
  const origSkillKeys = new Set(store.skills.map((s) => normSkillKey(s)));
  const optSkills = extractTechTerms(optimizedText || "");
  const unverifiedSkills = optSkills.filter((s) => !origSkillKeys.has(normSkillKey(s)));
  if (unverifiedSkills.length > 0) {
    warnings.push(`Skills in optimized output not explicitly found in source resume: ${unverifiedSkills.join(", ")}`);
  }

  // Detect project metrics wrongly transferred into Work Experience / Internship section
  const origProjMetrics = new Set(extractMetrics(extractSectionSlice(originalText, /projects?|academic\s+projects?|personal\s+projects?/)));
  const origExpMetrics = new Set(extractMetrics(extractSectionSlice(originalText, /experience|work\s+experience|internships?/)));
  const optExpMetrics = extractMetrics(extractSectionSlice(optimizedText, /experience|work\s+experience|internships?/));
  const crossSectionMetricLeaks = optExpMetrics.filter(
    (m) => origProjMetrics.has(m) && !origExpMetrics.has(m)
  );
  if (crossSectionMetricLeaks.length > 0) {
    warnings.push(
      `Possible cross-section transfer: metric(s) ${crossSectionMetricLeaks.join(", ")} appeared in Projects originally but were moved into Experience/Internship.`
    );
  }

  return {
    isFactuallyConsistent:
      preservedContacts &&
      unverifiedMetrics.length === 0 &&
      unverifiedSkills.length === 0 &&
      crossSectionMetricLeaks.length === 0,
    preservedContacts,
    missingContacts,
    unverifiedMetrics,
    unverifiedSkills,
    crossSectionMetricLeaks,
    warnings,
  };
}

/**
 * Validates AI-generated LinkedIn headlines, About sections, and experience upgrades
 * against the verified candidate source profile so no unverified skills or metrics slip through.
 */
export function validateLinkedInPackFacts(
  sourceProfileText: string,
  pack: {
    headlines?: Array<{ headline?: string }>;
    aboutSummaries?: Array<{ content?: string }>;
    experienceUpgrades?: Array<{ after?: string }>;
  }
): FactValidationResult {
  const combinedGenerated = [
    ...(pack.headlines || []).map((h) => h.headline || ""),
    ...(pack.aboutSummaries || []).map((a) => a.content || ""),
    ...(pack.experienceUpgrades || []).map((e) => e.after || ""),
  ].join("\n");

  return validateOptimizedFacts(sourceProfileText, combinedGenerated);
}
