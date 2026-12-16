export interface InputClassificationResult {
  valid: boolean;
  resumeError?: string;
  jdError?: string;
  error?: string;
}

const JD_STRONG_PATTERNS: RegExp[] = [
  /\bjob\s+description\b/i,
  /\babout\s+the\s+(role|job|position|company|team)\b/i,
  /\b(key\s+|job\s+)?responsibilities\b/i,
  /\bwhat\s+you(?:'ll|\s+will)\s+do\b/i,
  /\b(minimum|preferred|basic|required)\s+qualifications\b/i,
  /\bwhat\s+we\s+offer\b/i,
  /\bwe\s+are\s+(looking|hiring|seeking)\s+(for|a)\b/i,
  /\bis\s+looking\s+for\s+(a|an)\b/i,
  /\bselected\s+candidate\b/i,
  /\bequal\s+opportunity\s+employer\b/i,
  /\bapply\s+now\b/i,
  /\bwork\s+model\b/i,
  /\b(full[-\s]?time|part[-\s]?time|on[-\s]?site|hybrid|remote)\s+(role|position|contract|opportunity)\b/i,
  /\breports\s+to\b/i,
  /\bcompensation\s*(and|&)\s*benefits\b/i,
];

const JD_MEDIUM_PATTERNS: RegExp[] = [
  /\brequirements\b/i,
  /\bqualifications\b/i,
  /\bbenefits\b/i,
  /\bperks\b/i,
  /\bsalary\b/i,
  /\bmust\s+have\b/i,
  /\bgood\s+to\s+have\b/i,
  /\bnice\s+to\s+have\b/i,
  /\bideal\s+candidate\b/i,
  /\brole\s+overview\b/i,
  /\bjob\s+summary\b/i,
  /\byou\s+will\s+(be|work|collaborate|build|design|lead|develop)\b/i,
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
    const jdClass = classifyInputText(jdStr);
    if (jdClass.kind === "resume" && jdClass.resumeScore >= 3) {
      jdError = "It seems like it is not a job description. Please use a valid job description.";
    } else if (jdClass.kind === "other" && jdClass.jdScore === 0 && jdStr.length >= 40) {
      // Allow short/concise JDs that at least mention technical/role words
      const hasRoleOrSkillWords = /\b(engineer|developer|analyst|manager|designer|intern|specialist|experience|skills|python|java|sql|react|communication|team|years|degree|remote|hybrid)\b/i.test(jdStr);
      if (!hasRoleOrSkillWords) {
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
