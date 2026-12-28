export interface InputClassificationResult {
  valid: boolean;
  resumeError?: string;
  jdError?: string;
  error?: string;
}

const JD_STRONG_PATTERNS: RegExp[] = [
  /\bjob\s+description\b/i,
  /\bjob\s+(title|role|summary|overview|location|type|posting)\b/i,
  /\babout\s+the\s+(role|job|position|company|team)\b/i,
  /\b(key\s+|job\s+|core\s+)?responsibilities\b/i,
  /\bwhat\s+you(?:'ll|\s+will)\s+(do|bring|build|own|need)\b/i,
  /\b(minimum|preferred|basic|required)\s+qualifications\b/i,
  /\bwhat\s+we\s+(offer|are\s+looking\s+for|need)\b/i,
  /\bwe\s+are\s+(looking|hiring|seeking)\s+(for|a|an)\b/i,
  /\bis\s+(looking|hiring|seeking)\s+(for|a|an)\b/i,
  /\bjoin\s+our\s+team\b/i,
  /\bselected\s+candidate\b/i,
  /\bequal\s+opportunity\s+employer\b/i,
  /\bapply\s+now\b/i,
  /\bwork\s+model\b/i,
  /\b(full[-\s]?time|part[-\s]?time|on[-\s]?site|hybrid|remote)\s+(role|position|contract|opportunity|job)\b/i,
  /\breports\s+to\b/i,
  /\bcompensation\s*(and|&)\s*benefits\b/i,
];

const JD_MEDIUM_PATTERNS: RegExp[] = [
  /\brequirements\b/i,
  /\bqualifications\b/i,
  /\bbenefits\b/i,
  /\bperks\b/i,
  /\bsalary\b/i,
  /\bstipend\b/i,
  /\bmust\s+have\b/i,
  /\bgood\s+to\s+have\b/i,
  /\bnice\s+to\s+have\b/i,
  /\bideal\s+candidate\b/i,
  /\brole\s+overview\b/i,
  /\bjob\s+summary\b/i,
  /\bhiring\b/i,
  /\bposition\b/i,
  /\bvacancy\b/i,
  /\bcandidate\b/i,
  /\bapplicant\b/i,
  /\blocation\s*:/i,
  /\brole\s*:/i,
  /\byou\s+will\s+(be|work|collaborate|build|design|lead|develop|help|manage|support|drive)\b/i,
  /\byou\s+have\b/i,
  /\byears?\s+of\s+(?:relevant\s+)?experience\b/i,
];

const RESUME_SECTION_HEADER_PATTERNS: RegExp[] = [
  /^\s*(education|academic\s+background)\s*:?\s*$/im,
  /^\s*(work\s+experience|professional\s+experience|experience|employment\s+history|internships?)\s*:?\s*$/im,
  /^\s*(projects|key\s+projects|academic\s+projects|personal\s+projects)\s*:?\s*$/im,
  /^\s*(skills|technical\s+skills|core\s+competencies)\s*:?\s*$/im,
  /^\s*(summary|professional\s+summary|career\s+objective|objective|profile)\s*:?\s*$/im,
  /^\s*(certifications?|achievements?|awards?|publications?|extracurricular)\s*:?\s*$/im,
];

const RESUME_PERSONAL_PATTERNS: RegExp[] = [
  /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/,
  /(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/,
  /linkedin\.com\/in\/[a-zA-Z0-9_-]+/i,
  /github\.com\/[a-zA-Z0-9_-]+/i,
  /\b(cgpa|gpa)\s*[:\-]?\s*\d+(\.\d+)?/i,
  /\b(b\.?tech|b\.?e\.?|m\.?tech|m\.?sc|b\.?sc|bca|mca|mba)\b/i,
  /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\s+\d{4}\s*[-–—to]+\s*(present|current|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\s+\d{4}|\d{4})/i,
];

function countMatches(text: string, patterns: RegExp[]): number {
  let count = 0;
  for (const p of patterns) {
    if (p.test(text)) count++;
  }
  return count;
}

export function classifyInputText(text: string): {
  kind: "resume" | "jd" | "other";
  resumeScore: number;
  jdScore: number;
} {
  const normalized = (text || "").trim();
  if (!normalized) return { kind: "other", resumeScore: 0, jdScore: 0 };

  const strongJd = countMatches(normalized, JD_STRONG_PATTERNS);
  const mediumJd = countMatches(normalized, JD_MEDIUM_PATTERNS);
  const jdScore = strongJd * 2 + mediumJd;

  const sectionHeaders = countMatches(normalized, RESUME_SECTION_HEADER_PATTERNS);
  const personalSignals = countMatches(normalized, RESUME_PERSONAL_PATTERNS);
  const hasBullets = (normalized.match(/^\s*[•\-*]\s+/gm) || []).length >= 2;
  const resumeScore = sectionHeaders * 2 + personalSignals * 2 + (hasBullets ? 1 : 0);

  if (jdScore >= 3 && jdScore > resumeScore + 1) {
    return { kind: "jd", resumeScore, jdScore };
  }
  if (resumeScore >= 3 && resumeScore > jdScore + 1) {
    return { kind: "resume", resumeScore, jdScore };
  }
  if (jdScore >= 2 && resumeScore === 0) {
    return { kind: "jd", resumeScore, jdScore };
  }
  if (resumeScore >= 2 && jdScore === 0) {
    return { kind: "resume", resumeScore, jdScore };
  }
  if (resumeScore >= 1 || jdScore >= 1) {
    return { kind: resumeScore >= jdScore ? "resume" : "jd", resumeScore, jdScore };
  }
  return { kind: "other", resumeScore, jdScore };
}

function isObviouslyNotJdContent(text: string): boolean {
  const trimmed = (text || "").trim();
  if (!trimmed) return true;

  // Single URL pasted directly into the JD text box instead of fetching/pasting the JD
  if (/^https?:\/\/\S+$/i.test(trimmed)) return true;

  // Mostly numbers, punctuation, or symbols (e.g. "1234567890 !!! ???")
  const alphaCount = (trimmed.match(/[a-zA-Z]/g) || []).length;
  if (trimmed.length >= 20 && alphaCount / trimmed.length < 0.4) return true;

  // Check for real word diversity only on longer inputs (>= 40 chars)
  if (trimmed.length >= 40) {
    const words = trimmed
      .toLowerCase()
      .split(/[^a-zA-Z0-9]+/)
      .filter((w) => w.length >= 2);
    const uniqueWords = new Set(words);
    // Repeated single word/phrase spam like "test test test test test..."
    if (words.length >= 6 && uniqueWords.size <= 2) return true;

    // Keyboard smash / gibberish with no vowels in most words
    if (words.length >= 5) {
      const alphaWords = words.filter((w) => /^[a-z]+$/.test(w) && w.length >= 3);
      if (alphaWords.length >= 5) {
        const vowelWords = alphaWords.filter((w) => /[aeiou]/.test(w));
        if (vowelWords.length / alphaWords.length < 0.35) return true;
      }
    }
  }

  return false;
}

export function validateResumeAndJdInputs(
  resumeText?: string,
  jobDescription?: string,
  options?: { requireResume?: boolean; requireJd?: boolean }
): InputClassificationResult {
  const requireResume = options?.requireResume ?? true;
  const requireJd = options?.requireJd ?? false;

  const resStr = (resumeText || "").trim();
  const jdStr = (jobDescription || "").trim();

  let resumeError: string | undefined;
  let jdError: string | undefined;

  if (resStr) {
    const resClass = classifyInputText(resStr);
    if (resClass.kind === "jd" && resClass.jdScore >= 3) {
      resumeError = "It seems like it is not a resume. Please use your resume.";
    } else if (resClass.kind === "other" && resClass.resumeScore === 0 && resStr.length >= 40) {
      resumeError = "It seems like it is not a resume. Please use your resume.";
    }
  } else if (requireResume) {
    resumeError = "Please paste or upload your resume first.";
  }

  if (jdStr) {
    // Accept JDs from ANY career/industry (tech, healthcare, finance, sales, HR, teaching, legal, etc.).
    // Only error when the input is unmistakably a personal resume or totally unrelated gibberish/non-JD text.
    const jdClass = classifyInputText(jdStr);
    if (isObviouslyNotJdContent(jdStr)) {
      jdError = "It seems like it is not a job description. Please use a valid job description.";
    } else if (jdClass.kind === "resume" && jdClass.jdScore === 0 && jdClass.resumeScore >= 4) {
      const hasPersonalContact =
        /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(jdStr) ||
        /linkedin\.com\/in\/[a-zA-Z0-9_-]+/i.test(jdStr) ||
        /github\.com\/[a-zA-Z0-9_-]+/i.test(jdStr) ||
        /\b(cgpa|gpa)\s*[:\-]?\s*\d+(\.\d+)?/i.test(jdStr);
      const sectionHeaders = countMatches(jdStr, RESUME_SECTION_HEADER_PATTERNS);
      if (hasPersonalContact && sectionHeaders >= 2) {
        jdError = "It seems like it is not a job description. Please use a valid job description.";
      }
    }
  } else if (requireJd) {
    jdError = "Please paste a target job description first.";
  }

  if (resumeError || jdError) {
    return {
      valid: false,
      resumeError,
      jdError,
      error: resumeError || jdError,
    };
  }

  return { valid: true };
}
