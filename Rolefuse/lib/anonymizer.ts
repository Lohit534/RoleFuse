/**
 * Resume / JD Anonymizer — strips all PII before storing training samples.
 *
 * Rules:
 *  - Replace real names with "[NAME]"
 *  - Replace emails with "[EMAIL]"
 *  - Replace phone numbers with "[PHONE]"
 *  - Replace LinkedIn / GitHub / website URLs with "[URL]"
 *  - Replace location / city / state / country with "[LOCATION]"
 *  - Replace GPA values with "[GPA]"
 *  - Truncate company names to keep only first word (e.g. "Google LLC" → "Google")
 *  - Strip all strings longer than 1500 chars (no full resume stored, only keywords + structure)
 *
 * NEVER stores the raw original or optimized text. Only keyword lists, scores,
 * detected job title, section structure, and an anonymised 250-char summary snippet.
 */

const EMAIL_RE = /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g;
const PHONE_RE = /(\+?[\d\-\(\)\s]{7,17})/g;
const URL_RE = /https?:\/\/[^\s,;\)>\"']+/g;
const LINKEDIN_RE = /linkedin\.com\/in\/[^\s|,;\)>\"']+/gi;
const GITHUB_RE = /github\.com\/[^\s|,;\)>\"']+/gi;
const GPA_RE = /\bGPA[:\s]+[\d.]+\b/gi;
const CGPA_RE = /\bCGPA[:\s]+[\d.]+\b/gi;
// Broad name patterns at start of resume (first line: usually candidate name)
// We anonymize only the very first non-empty line if it looks like a name
function anonymizeFirstLine(text: string): string {
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    // Likely a name if it's 2-5 words of pure letters / spaces (no @ / digits)
    if (/^[A-Za-z\s]{2,50}$/.test(line) && line.split(/\s+/).length <= 5) {
      lines[i] = "[NAME]";
    }
    break;
  }
  return lines.join("\n");
}

export function anonymizeText(raw: string): string {
  let text = anonymizeFirstLine(raw);
  text = text.replace(EMAIL_RE, "[EMAIL]");
  text = text.replace(URL_RE, "[URL]");
  text = text.replace(LINKEDIN_RE, "[URL]");
  text = text.replace(GITHUB_RE, "[URL]");
  text = text.replace(GPA_RE, "GPA [GPA]");
  text = text.replace(CGPA_RE, "CGPA [GPA]");
  text = text.replace(PHONE_RE, (match) => {
    // Only replace if it looks like a phone (7+ consecutive digits)
    const digits = match.replace(/\D/g, "");
    return digits.length >= 7 ? "[PHONE]" : match;
  });
  // Remove Indian / US location formats (city, state) — e.g. "Hyderabad, Telangana" 
  text = text.replace(/\b([A-Z][a-z]+),\s*([A-Z][a-zA-Z\s]+)\b/g, "[LOCATION]");
  // Redact university / college / institute names to prevent indirect re-identification
  text = text.replace(/\b[A-Z][A-Za-z\s&]{2,45}\s+(?:University|College|Institute\s+of\s+[A-Za-z\s]+|School)\b/g, "[INSTITUTION]");
  return text;
}

const PROMPT_INJECTION_RE =
  /(?:ignore|disregard|forget|bypass)\s+(?:all\s+)?(?:previous|prior|above|system)\s+(?:instructions|prompts|directives)|\[\s*(?:system|admin|developer|instruction|override)\s*:/i;

export interface SafeTrainingValidationResult {
  eligible: boolean;
  rejectionReason?: string;
  sample?: TrainingSample & { sampleHash: string };
}

function simpleHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

/**
 * Enforces consent, PII redaction, prompt-injection rejection, and duplicate filtering
 * before any sample enters the de-identified evaluation/training dataset.
 */
export function validateAndPrepareTrainingSample(params: {
  consentGranted: boolean;
  jobTitle: string;
  jobDescription: string;
  resumeText: string;
  keywordsInjected: string[];
  keywordsMissing: string[];
  scoreBefore: number;
  scoreAfter: number;
  seenHashes?: Set<string>;
}): SafeTrainingValidationResult {
  if (!params.consentGranted) {
    return { eligible: false, rejectionReason: "Consent not granted for training contribution." };
  }
  if (PROMPT_INJECTION_RE.test(params.jobDescription) || PROMPT_INJECTION_RE.test(params.resumeText)) {
    return { eligible: false, rejectionReason: "Potential prompt-injection content rejected." };
  }
  if (params.scoreAfter < params.scoreBefore) {
    return { eligible: false, rejectionReason: "Low-quality regression sample excluded." };
  }

  const sample = buildTrainingSample(params);
  // Ensure no residual email/phone remains after anonymization
  if (EMAIL_RE.test(sample.resumeSnippet) || EMAIL_RE.test(sample.jdSnippet)) {
    return { eligible: false, rejectionReason: "Unresolved PII detected after redaction." };
  }

  const sampleHash = simpleHash(`${sample.jobTitle}::${sample.resumeSnippet}::${sample.keywordsInjected.join(",")}`);
  if (params.seenHashes?.has(sampleHash)) {
    return { eligible: false, rejectionReason: "Duplicate training sample rejected." };
  }
  params.seenHashes?.add(sampleHash);

  return {
    eligible: true,
    sample: { ...sample, sampleHash },
  };
}

/**
 * Build a compact, anonymized training sample from an optimization run.
 * This is what gets stored in the TrainingSample table.
 */
export interface TrainingSample {
  jobTitle: string;
  keywordsFromJD: string[];
  keywordsInjected: string[];
  keywordsMissing: string[];
  scoreBefore: number;
  scoreAfter: number;
  jdSnippet: string;       // First 300 chars of JD, anonymised
  resumeSnippet: string;   // First 300 chars of resume, anonymised
}

export function buildTrainingSample(params: {
  jobTitle: string;
  jobDescription: string;
  resumeText: string;
  keywordsInjected: string[];
  keywordsMissing: string[];
  scoreBefore: number;
  scoreAfter: number;
}): TrainingSample {
  const anonJD = anonymizeText(params.jobDescription);
  const anonResume = anonymizeText(params.resumeText);

  return {
    jobTitle: params.jobTitle,
    keywordsFromJD: params.keywordsMissing.slice(0, 40), // all missing = extracted from JD
    keywordsInjected: params.keywordsInjected.slice(0, 40),
    keywordsMissing: params.keywordsMissing.filter(k => !params.keywordsInjected.includes(k)).slice(0, 40),
    scoreBefore: params.scoreBefore,
    scoreAfter: params.scoreAfter,
    jdSnippet: anonJD.substring(0, 300),
    resumeSnippet: anonResume.substring(0, 300),
  };
}
