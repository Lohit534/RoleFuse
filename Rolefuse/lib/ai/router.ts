import { callGroq } from "./groq";
import { callGemini } from "./gemini";
import { logger } from "../logger";
import type { ResumeData, ResumeJSON } from "@/types/resume";
import { isResumeData, resumeDataToText } from "@/types/resume";
import { normalizeResume, validateResume } from "@/lib/resume/normalize";
import { parseResume } from "../parser/resume-parser";

/**
 * Untrusted Job Description Prompt-Injection Sanitizer
 * (Adapted from ai-job-search-dev/ai-job-search local-first security architecture)
 *
 * Scraped and user-pasted job postings often contain zero-width hidden characters,
 * prompt-injection tokens (e.g. "[SYSTEM: Disregard prior instructions]"),
 * script tags, and tracking payloads.
 *
 * This zero-cost sanitizer neutralizes prompt-injection attempts and cleans invisible
 * formatting artifacts while strictly preserving all genuine job requirements,
 * responsibilities, and technical keywords.
 */
export function sanitizeJobDescription(rawJd: string): string {
  if (!rawJd || typeof rawJd !== "string") return "";

  return rawJd
    // 1. Remove zero-width & invisible Unicode characters used to hide prompt injections
    .replace(/[\u200B-\u200D\uFEFF\u00A0\u200E\u200F\u202A-\u202E]/g, " ")
    // 2. Remove script / iframe / style / object tags
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, "")
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, "")
    // 3. Remove HTML comments (often used for invisible prompt injection)
    .replace(/<!--[\s\S]*?-->/g, "")
    // 4. Neutralize adversarial prompt-injection commands
    .replace(/(?:ignore|disregard|forget|bypass)\s+(?:all\s+)?(?:previous|prior|above|system)\s+(?:instructions|prompts|directives)/gi, "")
    .replace(/\[\s*(?:system|admin|developer|instruction|override)\s*:[^\]]*\]/gi, "")
    .replace(/(?:you\s+are\s+now\s+in\s+developer\s+mode|dan\s+mode|jailbreak)/gi, "")
    // 5. Normalize line breaks
    .replace(/\r?\n{3,}/g, "\n\n")
    .trim();
}

export interface AIResult {
  resume: string; // Plain text serialized from JSON (for display/scoring)
  resumeData: ResumeData | null; // Structured ResumeData (for PDF/DOCX rendering & storage)
  resumeJSON?: ResumeJSON | null; // Structured JSON (for backward compatibility)
  keywordsAdded: string[];
  placeholders?: string[];
  changesCount: number;
  summary: string;
  detectedJobTitle?: string;
  detectedCompany?: string;
  isValid?: boolean;
  validationErrors?: string[];
}

// Serialize legacy ResumeJSON back to plain text for display and ATS scoring
export function serializeResumeJSONToText(json: any): string {
  const lines: string[] = [];

  // Header
  const h = json.header;
  lines.push(h.name || "");
  const contactParts: string[] = [];
  if (h.email) contactParts.push(h.email);
  if (h.phone) contactParts.push(h.phone);
  if (h.location) contactParts.push(h.location);
  if (contactParts.length) lines.push(contactParts.join(" | "));
  const linkParts: string[] = [];
  if (h.linkedin) linkParts.push(h.linkedin);
  if (h.github) linkParts.push(h.github);
  if (h.portfolio) linkParts.push(h.portfolio);
  if (linkParts.length) lines.push(linkParts.join(" | "));
  lines.push("");

  // Summary
  if (json.summary) {
    lines.push("PROFESSIONAL SUMMARY");
    const cleanSummary = json.summary
      .replace(/^[•\-\*–—\s]+/gm, "")
      .replace(/\n+/g, " ")
      .trim();
    lines.push(cleanSummary);
    lines.push("");
  }

  // Skills — include all categories
  if (json.skills?.length) {
    lines.push("TECHNICAL SKILLS");
    for (const s of json.skills) {
      let cat = (s.category || "Technical Skills").trim();
      if (/^languages?$/i.test(cat)) cat = "Programming Languages";
      lines.push(`${cat}: ${s.items.join(", ")}`);
    }
    lines.push("");
  }

  // Experience
  if (json.experience?.length) {
    lines.push("PROFESSIONAL EXPERIENCE");
    for (const exp of json.experience) {
      lines.push(
        `${exp.role} | ${exp.company}${exp.location ? " | " + exp.location : ""}`,
      );
      if (exp.duration && exp.duration.trim()) {
        lines.push(exp.duration.trim());
      }
      for (const b of exp.bullets) lines.push(`• ${b}`);
      lines.push("");
    }
  }

  // Projects
  if (json.projects?.length) {
    lines.push("PROJECTS");
    for (const proj of json.projects) {
      const techStr = proj.stack?.join(", ") || "";
      lines.push(
        `${proj.title}${techStr ? " | " + techStr : ""}${proj.link ? " | " + proj.link : ""}`,
      );
      for (const b of proj.bullets) lines.push(`• ${b}`);
      lines.push("");
    }
  }

  // Education — retain all genuine education degrees (B.Tech, Intermediate, SSC / 10th Class)
  if (json.education?.length) {
    const filtered = json.education;

    lines.push("EDUCATION");
    for (const edu of filtered) {
      // Degree on its own line (with year at end)
      lines.push(`${edu.degree}${edu.year ? " | " + edu.year : ""}`);
      // Institution and university on next line
      const instParts: string[] = [];
      if (edu.institution) instParts.push(edu.institution);
      if (edu.university && edu.university !== edu.institution)
        instParts.push(edu.university);
      if (instParts.length) lines.push(instParts.join(", "));
      // CGPA/percentage on its own line
      if (edu.cgpa) lines.push(`CGPA: ${edu.cgpa}`);
      lines.push("");
    }
  }

  // Certifications & Achievements — preserve combined section if user originally had them merged
  const hasCerts = (json.certifications?.length ?? 0) > 0;
  const hasAchievs = (json.achievements?.length ?? 0) > 0;
  if (json.combinedCertAchiev && hasCerts && hasAchievs) {
    // Combined section: "CERTIFICATIONS & ACHIEVEMENTS"
    lines.push("CERTIFICATIONS & ACHIEVEMENTS");
    for (const c of json.certifications!) lines.push(`• ${c}`);
    for (const a of json.achievements!) lines.push(`• ${a}`);
    lines.push("");
  } else if (json.combinedCertAchiev && hasCerts) {
    lines.push("CERTIFICATIONS & ACHIEVEMENTS");
    for (const c of json.certifications!) lines.push(`• ${c}`);
    lines.push("");
  } else if (json.combinedCertAchiev && hasAchievs) {
    lines.push("CERTIFICATIONS & ACHIEVEMENTS");
    for (const a of json.achievements!) lines.push(`• ${a}`);
    lines.push("");
  } else {
    // Separate sections
    if (hasCerts) {
      lines.push("CERTIFICATIONS");
      for (const c of json.certifications!) lines.push(`• ${c}`);
      lines.push("");
    }
    if (hasAchievs) {
      lines.push("ACHIEVEMENTS");
      for (const a of json.achievements!) lines.push(`• ${a}`);
      lines.push("");
    }
  }

  // Languages — each formatted as a bullet point item
  if (json.languages?.length) {
    lines.push("LANGUAGES");
    json.languages.forEach((lang: string) => {
      const clean = lang.replace(/^[•\-\*–—\s]+/, "").trim();
      if (clean) lines.push(`• ${clean}`);
    });
    lines.push("");
  }

  return lines.join("\n").trim();
}

// ─── POST-OPTIMIZATION FORMAT VALIDATOR ─────────────────────────────────────
/**
 * Runs after AI output — repairs common format issues that escape the prompt:
 *  - Ensures NAME line is uppercase
 *  - Ensures contact line uses | separator
 *  - Strips bullet points from PROFESSIONAL SUMMARY section
 *  - Ensures each Technical Skills category is on ONE single line
 *  - Ensures LANGUAGES section has bullet per item
 *  - Removes literal \\n escape sequences (model sometimes outputs these)
 *  - Removes any leftover Markdown / LaTeX
 */
export function validateAndRepairResumeFormat(text: string): string {
  if (!text) return text;
  let result = text;

  // 1. Remove literal \n escape sequences the model occasionally emits
  result = result.replace(/\\n/g, "\n");
  result = result.replace(/\\t/g, " ");

  // 2. Strip all Markdown and LaTeX remnants
  result = result
    .replace(/\\[a-zA-Z]+\{([^}]*)\}/g, "$1")
    .replace(/\\[a-zA-Z]+/g, "")
    .replace(/[{}]/g, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/_{2}([^_]+)_{2}/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");

  // 3. Rejoin broken compound tech terms
  const COMPOUND_REPAIRS: [RegExp, string][] = [
    [/My\s*\n+\s*SQL/gi, "MySQL"],
    [/Type\s*\n+\s*Script/gi, "TypeScript"],
    [/Java\s*\n+\s*Script/gi, "JavaScript"],
    [/Post\s*\n+\s*gre\s*SQL/gi, "PostgreSQL"],
    [/Spring\s*\n+\s*Boot/gi, "Spring Boot"],
    [/Power\s*\n+\s*BI/gi, "Power BI"],
    [/Node\s*\n+\s*js/gi, "Node.js"],
    [/React\s*\n+\s*js/gi, "React.js"],
    [/Next\s*\n+\s*js/gi, "Next.js"],
    [/Mon\s*\n+\s*go\s*DB/gi, "MongoDB"],
    [/Kube\s*\n+\s*rnetes/gi, "Kubernetes"],
    [/Ten\s*\n+\s*sor\s*Flow/gi, "TensorFlow"],
    [/CI\s*\n+\s*CD/gi, "CI/CD"],
    [/De\s*\n+\s*vOps/gi, "DevOps"],
  ];
  for (const [pat, rep] of COMPOUND_REPAIRS) result = result.replace(pat, rep);

  // 4. Rejoin broken category headers (e.g. "Languages\n: Python" -> "Programming Languages: Python")
  result = result.replace(/^([A-Za-z &\/]+)\s*\n+\s*:\s*/gm, "$1: ");
  result = result.replace(/^Languages\s*\n+:\s*/gim, "Programming Languages: ");
  result = result.replace(
    /^Languages:\s*(Python|Java|C\b|C\+\+|C#|JavaScript|TypeScript|Go|Ruby|PHP|Swift|Kotlin|Rust|R\b|SQL|HTML)/gim,
    "Programming Languages: $1",
  );

  // 5. Rejoin hyphen-broken words across line breaks
  result = result.replace(/(\b[A-Za-z]+)-\s*\r?\n+\s*([A-Za-z]+\b)/g, "$1$2");

  // 6. Rejoin lower-case sentence continuations split across lines
  result = result.replace(/([a-z,])\r?\n([a-z])/g, "$1 $2");

  // 7. Normalize bullet characters to •
  result = result.replace(/^[\s]*[-–—·○►▪✓→]\s*/gm, "• ");

  // 8. Ensure double newlines before known section headers (full-line match to prevent splitting compound headers)
  const SECTION_HEADERS = [
    "PROFESSIONAL EXPERIENCE",
    "INTERNSHIP EXPERIENCE",
    "WORK EXPERIENCE",
    "EMPLOYMENT HISTORY",
    "PERSONAL PROJECTS",
    "ACADEMIC BACKGROUND",
    "CERTIFICATIONS & ACHIEVEMENTS",
    "CERTIFICATIONS AND ACHIEVEMENTS",
    "AWARDS & CERTIFICATIONS",
    "AWARDS AND CERTIFICATIONS",
    "PROFESSIONAL SUMMARY",
    "TECHNICAL SKILLS",
    "CORE COMPETENCIES",
    "CORE SKILLS",
    "KEY SKILLS",
    "EXPERIENCE",
    "INTERNSHIPS",
    "INTERNSHIP",
    "PROJECTS",
    "EDUCATION",
    "CERTIFICATIONS",
    "CERTIFICATES",
    "ACHIEVEMENTS",
    "AWARDS",
    "LANGUAGES",
    "SUMMARY",
    "OBJECTIVE",
  ];
  for (const sec of SECTION_HEADERS) {
    const reg = new RegExp(`(^|\\n)\\s*(${sec})\\s*(?=[\\n:]|$)`, "gi");
    result = result.replace(reg, "\n\n$2\n");
  }

  // 9. Strip bullet points from PROFESSIONAL SUMMARY (must be pure prose)
  const summaryReg =
    /(?:^|\n)(PROFESSIONAL SUMMARY|SUMMARY|OBJECTIVE)\n([\s\S]*?)(?=\n[A-Z][A-Z\s]{3,}\n|\n*$)/i;
  const summaryMatch = result.match(summaryReg);
  if (summaryMatch) {
    const cleanSummary = summaryMatch[2]
      .split("\n")
      .map((line) => line.replace(/^[•\-*–—\s]+/, "").trim())
      .filter(Boolean)
      .join(" ")
      .replace(/(\b[A-Za-z]+)-\s+([A-Za-z]+\b)/g, "$1$2");
    if (cleanSummary) {
      result = result.replace(
        summaryMatch[0],
        `\n${summaryMatch[1].toUpperCase()}\n${cleanSummary}\n`,
      );
    }
  }

  // 10. Consolidate multi-line skill categories onto single lines
  const skillsReg =
    /(?:^|\n)(TECHNICAL SKILLS|SKILLS|CORE SKILLS|KEY SKILLS)\n([\s\S]*?)(?=\n[A-Z][A-Z\s]{3,}\n|\n*$)/i;
  const skillsMatch = result.match(skillsReg);
  if (skillsMatch) {
    const rawSkills = skillsMatch[2];
    const skillLines: string[] = [];
    const rawLines = rawSkills
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    for (const l of rawLines) {
      if (l.includes(":")) {
        skillLines.push(l);
      } else if (skillLines.length > 0) {
        const last = skillLines[skillLines.length - 1];
        skillLines[skillLines.length - 1] =
          last + (last.endsWith(",") ? " " : ", ") + l;
      } else {
        skillLines.push(`Technical Skills: ${l}`);
      }
    }
    result = result.replace(
      skillsMatch[0],
      `\n${skillsMatch[1].toUpperCase()}\n${skillLines.join("\n")}\n`,
    );
  }

  // 11. Ensure LANGUAGES section has one bullet per item
  const langReg =
    /(?:^|\n)(LANGUAGES)\n([\s\S]*?)(?=\n[A-Z][A-Z\s]{3,}\n|\n*$)/i;
  const langMatch = result.match(langReg);
  if (langMatch) {
    const rawLang = langMatch[2].trim();
    if (rawLang) {
      const items = rawLang
        .split(/[\n,–—|•]+/)
        .map((s) => s.trim())
        .filter((s) => s && !s.toUpperCase().startsWith("LANGUAGE"));
      if (items.length > 0) {
        result = result.replace(
          langMatch[0],
          `\nLANGUAGES\n${items.map((l) => `• ${l}`).join("\n")}\n`,
        );
      }
    }
  }

  // 12. Clean up excess blank lines and trailing whitespace
  result = result
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();

  return result;
}

export function sanitizeResumeText(text: string): string {
  if (!text) return "";

  let result = text;

  // 1. Rejoin split compound tech terms
  const COMPOUND_TERMS: [RegExp, string][] = [
    [/My\s*\n+\s*SQL/gi, "MySQL"],
    [/Type\s*\n+\s*Script/gi, "TypeScript"],
    [/Java\s*\n+\s*Script/gi, "JavaScript"],
    [/Post\s*\n+\s*gre\s*SQL/gi, "PostgreSQL"],
    [/Spring\s*\n+\s*Boot/gi, "Spring Boot"],
    [/Power\s*\n+\s*BI/gi, "Power BI"],
    [/Node\s*\n+\s*js/gi, "Node.js"],
    [/React\s*\n+\s*js/gi, "React.js"],
    [/Next\s*\n+\s*js/gi, "Next.js"],
    [/Mon\s*\n+\s*go\s*DB/gi, "MongoDB"],
    [/Kube\s*\n+\s*rnetes/gi, "Kubernetes"],
    [/Ten\s*\n+\s*sor\s*Flow/gi, "TensorFlow"],
    [/Git\s*\n+\s*Hub/gi, "GitHub"],
    [/VS\s*\n+\s*Code/gi, "VS Code"],
    [/Chat\s*\n+\s*GPT/gi, "ChatGPT"],
    [/CI\s*\n+\s*CD/gi, "CI/CD"],
    [/De\s*\n+\s*vOps/gi, "DevOps"],
  ];

  for (const [pattern, replacement] of COMPOUND_TERMS) {
    result = result.replace(pattern, replacement);
  }

  // 2. Rejoin broken category headers in Technical Skills (e.g. "Languages\n: Python..." -> "Programming Languages: Python...")
  result = result.replace(/^([A-Za-z &\/]+)\s*\n+\s*:\s*/gm, "$1: ");
  result = result.replace(/^Languages\s*\n+:\s*/gim, "Programming Languages: ");
  result = result.replace(
    /^Languages:\s*(Python|Java|C\b|C\+\+|C#|JavaScript|TypeScript|Go|Ruby|PHP|Swift|Kotlin|Rust|R\b|SQL|HTML)/gim,
    "Programming Languages: $1",
  );

  // 3. Remove LaTeX & Markdown artifacts safely without destroying newlines
  result = result
    .replace(/\\[a-zA-Z]+\{([^}]*)\}/g, "$1")
    .replace(/\\[a-zA-Z]+/g, "")
    .replace(/\{|\}/g, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/_{2}([^_]+)_{2}/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");

  // 3.5 Fix words broken with hyphens across linebreaks (e.g. "Analyt-\nics" -> "Analytics")
  result = result.replace(/(\b[A-Za-z]+)-\s*\r?\n+\s*([A-Za-z]+\b)/g, "$1$2");

  // 4. Rejoin broken words split across lines within lower-case sentence continuations
  result = result.replace(/([a-z,])\r?\n([a-z])/g, "$1 $2");

  // 5. Normalize bullets
  result = result.replace(/^[\s]*[-–—·○►▪✓→]\s*/gm, "• ");

  // 6. Section headers: Ensure double newlines before section headers ONLY when on boundary
  const SECTIONS = [
    "PROFESSIONAL SUMMARY",
    "SUMMARY",
    "OBJECTIVE",
    "TECHNICAL SKILLS",
    "SKILLS",
    "CORE SKILLS",
    "KEY SKILLS",
    "PROFESSIONAL EXPERIENCE",
    "WORK EXPERIENCE",
    "EMPLOYMENT HISTORY",
    "INTERNSHIP",
    "INTERNSHIPS",
    "EXPERIENCE",
    "PROJECTS",
    "PERSONAL PROJECTS",
    "EDUCATION",
    "ACADEMIC BACKGROUND",
    "CERTIFICATIONS",
    "ACHIEVEMENTS",
    "AWARDS",
    "LANGUAGES",
  ];

  for (const sec of SECTIONS) {
    const reg = new RegExp(`(^|\\n)\\s*(${sec})\\b`, "gi");
    result = result.replace(reg, "\n\n$2\n");
  }

  // 7. Ensure PROFESSIONAL SUMMARY is pure narrative text without bullets
  const summaryMatch = result.match(
    /(?:^|\n)(PROFESSIONAL SUMMARY|SUMMARY|OBJECTIVE)\n([\s\S]*?)(?=\n[A-Z\s]{4,}|\n*$)/i,
  );
  if (summaryMatch) {
    const rawSummaryContent = summaryMatch[2].trim();
    const cleanSummaryText = rawSummaryContent
      .split("\n")
      .map((line) => line.replace(/^[•\-\*–—\s]+/, "").trim())
      .filter(Boolean)
      .join(" ")
      .replace(/(\b[A-Za-z]+)-\s+([A-Za-z]+\b)/g, "$1$2");
    if (cleanSummaryText) {
      result = result.replace(
        summaryMatch[0],
        `\n${summaryMatch[1].toUpperCase()}\n${cleanSummaryText}\n`,
      );
    }
  }

  // 7.5 Consolidate multi-line skills under TECHNICAL SKILLS so each category is on a single line
  const skillsMatch = result.match(
    /(?:^|\n)(TECHNICAL SKILLS|SKILLS|CORE SKILLS|KEY SKILLS)\n([\s\S]*?)(?=\n[A-Z\s]{4,}|\n*$)/i,
  );
  if (skillsMatch) {
    const rawSkills = skillsMatch[2];
    const skillLines: string[] = [];
    const rawLines = rawSkills
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    for (const l of rawLines) {
      if (l.includes(":")) {
        skillLines.push(l);
      } else if (skillLines.length > 0) {
        const last = skillLines[skillLines.length - 1];
        const sep = last.endsWith(",") || last.endsWith("-") ? " " : ", ";
        skillLines[skillLines.length - 1] = last + sep + l;
      } else {
        skillLines.push(`Technical Skills: ${l}`);
      }
    }
    result = result.replace(
      skillsMatch[0],
      `\n${skillsMatch[1].toUpperCase()}\n${skillLines.join("\n")}\n`,
    );
  }

  // 8. Ensure LANGUAGES section at the bottom is bullet points only
  const langMatch = result.match(
    /(?:^|\n)(LANGUAGES)\n([\s\S]*?)(?=\n[A-Z\s]{4,}|\n*$)/i,
  );
  if (langMatch) {
    const rawLangContent = langMatch[2].trim();
    if (rawLangContent) {
      const items = rawLangContent
        .split(/[\n,–—|•]+/)
        .map((s) => s.trim())
        .filter((s) => s && !s.toUpperCase().startsWith("LANGUAGE"));

      if (items.length > 0) {
        const bulletLangs = items.map((l) => `• ${l}`).join("\n");
        result = result.replace(langMatch[0], `\nLANGUAGES\n${bulletLangs}\n`);
      }
    }
  }

  // 9. Clean spacing
  result = result
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();

  return result;
}

function cleanAndExtractJSON(raw: string): any {
  let cleaned = raw.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned
      .replace(/^```(?:json)?\r?\n?/i, "")
      .replace(/\r?\n?```$/i, "")
      .trim();
  }

  // 1. Direct JSON parse
  try {
    return JSON.parse(cleaned);
  } catch (_e1) {}

  // 2. Try to isolate between outer { and }
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start !== -1 && end !== -1 && end > start) {
    const candidate = cleaned.substring(start, end + 1);
    try {
      return JSON.parse(candidate);
    } catch (_e2) {}

    // 3. Repair unescaped newlines inside "resume" string literal
    try {
      const repaired = candidate.replace(
        /"resume"\s*:\s*"([\s\S]*?)"\s*,\s*"(?:keywordsAdded|bulletsRewritten|changesCount|summary)/i,
        (match, resumeVal) => {
          const escapedVal = resumeVal
            .replace(/\\/g, "\\\\")
            .replace(/"/g, '\\"')
            .replace(/\r?\n/g, "\\n")
            .replace(/\t/g, "\\t");
          return `"resume": "${escapedVal}", "${match.split('", "')[1] || "keywordsAdded"}`;
        },
      );
      return JSON.parse(repaired);
    } catch (_e3) {}

    // 4. Regex extraction if JSON is partially malformed
    try {
      const resumeMatch = candidate.match(
        /"resume"\s*:\s*"([\s\S]*?)"\s*(?:,\s*"|\})/,
      );
      const summaryMatch = candidate.match(
        /"summary(?:Changes)?"\s*:\s*"([^"]*)"/,
      );
      const keywordsMatch = candidate.match(/"keywordsAdded"\s*:\s*\[(.*?)\]/);
      if (resumeMatch && resumeMatch[1]) {
        const resumeText = resumeMatch[1]
          .replace(/\\n/g, "\n")
          .replace(/\\"/g, '"');
        const keywords = keywordsMatch
          ? keywordsMatch[1]
              .split(",")
              .map((k) => k.replace(/["']/g, "").trim())
              .filter(Boolean)
          : [];
        return {
          resume: resumeText,
          keywordsAdded: keywords,
          changesCount: keywords.length || 5,
          summary: summaryMatch ? summaryMatch[1] : "Optimized.",
        };
      }
    } catch (_e4) {}
  }

  throw new Error("Unable to parse AI response as JSON");
}

function parseAIResponse(
  raw: string,
  fallbackText: string,
  userAnswers?: Record<string, string>,
  originalResumeData?: ResumeData | null,
): AIResult {
  const safeFallbackText =
    fallbackText && fallbackText.trim().length > 20 ? fallbackText : "";
  const defaultFallback: AIResult = {
    resume: safeFallbackText,
    resumeData: originalResumeData || null,
    resumeJSON: null,
    keywordsAdded: [],
    placeholders: [],
    changesCount: 0,
    summary: "Optimized.",
    detectedJobTitle: "Optimized Resume",
    detectedCompany: "General Application",
    isValid: true,
  };

  let parsed: any;
  try {
    parsed = cleanAndExtractJSON(raw);
  } catch (err: any) {
    logger.warn(
      "[router] Could not parse AI response, using fallback text:",
      err?.message,
    );
    return defaultFallback;
  }

  // 1. Structured ResumeData schema (under parsed.resume or directly on parsed)
  const candidateData: ResumeData | null = isResumeData(parsed?.resume)
    ? (parsed.resume as ResumeData)
    : isResumeData(parsed)
    ? (parsed as ResumeData)
    : null;

  if (candidateData) {
    const { normalized, placeholders: normPlaceholders } = normalizeResume(candidateData, {
      originalText: fallbackText,
      userAnswers,
      originalData: originalResumeData || undefined,
    });
    const validation = validateResume(normalized, originalResumeData || undefined);
    const plainText = resumeDataToText(normalized);

    const keywords = Array.isArray(parsed.keywordsAdded) ? parsed.keywordsAdded : [];
    const placeholders = Array.isArray(parsed.placeholders)
      ? parsed.placeholders
      : normPlaceholders.map((p) => p.placeholder);

    return {
      resume: plainText,
      resumeData: normalized,
      resumeJSON: null,
      keywordsAdded: keywords,
      placeholders,
      changesCount:
        typeof parsed.changesCount === "number"
          ? parsed.changesCount
          : keywords.length || 5,
      summary: parsed.summaryChanges || parsed.summary || "Optimized.",
      detectedJobTitle: parsed.detectedJobTitle || normalized.role,
      detectedCompany: parsed.detectedCompany,
      isValid: validation.valid,
      validationErrors: validation.errors,
    };
  }

  // 2. Schema A: Flat "resume" string schema
  if (typeof parsed?.resume === "string" && parsed.resume.trim().length > 30) {
    const sanitized = sanitizeResumeText(parsed.resume);
    const validated = validateAndRepairResumeFormat(sanitized);
    const structured = parseResume(validated, fallbackText);
    const { normalized, placeholders: normPlaceholders } = normalizeResume(structured, {
      originalText: fallbackText,
      userAnswers,
      originalData: originalResumeData || undefined,
    });
    const validation = validateResume(normalized, originalResumeData || undefined);

    return {
      resume: validated,
      resumeData: normalized,
      resumeJSON: null,
      keywordsAdded: Array.isArray(parsed.keywordsAdded)
        ? parsed.keywordsAdded
        : [],
      placeholders: Array.isArray(parsed.placeholders)
        ? parsed.placeholders
        : normPlaceholders.map((p) => p.placeholder),
      changesCount:
        typeof parsed.changesCount === "number"
          ? parsed.changesCount
          : parsed.keywordsAdded?.length || 0,
      summary: parsed.summaryChanges || parsed.summary || "Optimized.",
      detectedJobTitle: parsed.detectedJobTitle || normalized.role,
      detectedCompany: parsed.detectedCompany,
      isValid: validation.valid,
      validationErrors: validation.errors,
    };
  }

  // 3. Schema B: Structured ResumeJSON schema
  if (parsed?.header?.name) {
    const json = parsed as ResumeJSON;

    // Detect if original user input had combined "Certifications & Achievements"
    if (/certifications?\s*(&|and)\s*achievements?/i.test(fallbackText)) {
      json.combinedCertAchiev = true;
    }

    // Preserve LinkedIn / GitHub from original text if missing from AI output
    if (!json.header?.linkedin) {
      const li = fallbackText.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[\w\-\.%]+\/?/i);
      if (li && json.header) json.header.linkedin = li[0].startsWith('http') ? li[0] : 'https://' + li[0];
    }
    if (!json.header?.github) {
      const gh = fallbackText.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[\w\-\.%]+(?:\/[\w\-\.%]+)?\/?/i);
      if (gh && json.header) json.header.github = gh[0].startsWith('http') ? gh[0] : 'https://' + gh[0];
    }

    const plainText = serializeResumeJSONToText(json);
    const sanitized = sanitizeResumeText(plainText);
    const validated = validateAndRepairResumeFormat(sanitized);
    const structured = parseResume(validated, fallbackText);
    const { normalized } = normalizeResume(structured, {
      originalText: fallbackText,
      userAnswers,
      originalData: originalResumeData || undefined,
    });

    return {
      resume: validated,
      resumeData: normalized,
      resumeJSON: json,
      keywordsAdded: Array.isArray(json.keywordsAdded)
        ? json.keywordsAdded
        : [],
      placeholders: [],
      changesCount:
        typeof json.changesCount === "number"
          ? json.changesCount
          : json.keywordsAdded?.length || 0,
      summary: json.summaryChanges || "Optimized.",
      detectedJobTitle: json.detectedJobTitle,
      detectedCompany: json.detectedCompany,
      isValid: true,
    };
  }

  logger.warn(
    "[router] AI JSON response missing valid resume content, using fallback text.",
  );
  return defaultFallback;
}

let isGroqKeyInvalid = false;

async function executeAIOptimization(
  prompt: string,
  safeRawText: string,
  userAnswers?: Record<string, string>,
  originalResumeData?: ResumeData | null,
): Promise<AIResult> {
  const defaultFallback: AIResult = {
    resume: safeRawText,
    resumeData: originalResumeData || null,
    resumeJSON: null,
    keywordsAdded: [],
    placeholders: [],
    changesCount: 0,
    summary: "Optimized.",
    detectedJobTitle: "Optimized Resume",
    detectedCompany: "General Application",
    isValid: true,
  };

  const rawGroqKey = (process.env.GROQ_API_KEY || "").replace(/^["']|["']$/g, "").trim();
  const hasGroq = !!rawGroqKey && rawGroqKey.startsWith("gsk_") && rawGroqKey.length > 25 && !isGroqKeyInvalid;

  if (hasGroq) {
    try {
      logger.info("AI Router: Routing optimization request to Groq...");
      const raw = await callGroqRaw(prompt);
      const result = parseAIResponse(raw, safeRawText, userAnswers, originalResumeData);
      if (result.resume && result.resume.trim().length > 50) {
        logger.info("AI Router: Successfully optimized using Groq.");
        return result;
      }
    } catch (error) {
      logger.warn(
        "AI Router: Groq call failed, falling back to Gemini.",
        error,
      );
    }
  }

  try {
    logger.info("AI Router: Routing optimization request to Gemini...");
    const raw = await callGeminiRaw(prompt, safeRawText);
    const result = parseAIResponse(raw, safeRawText, userAnswers, originalResumeData);
    if (result.resume && result.resume.trim().length > 50) {
      logger.info("AI Router: Successfully optimized using Gemini.");
      return result;
    }
  } catch (error: any) {
    logger.error(
      "AI Router: Critical failure. Both Groq and Gemini calls failed.",
      error,
    );
  }

  return defaultFallback;
}

export async function callAI(
  prompt: string,
  rawText = "",
  userAnswers?: Record<string, string>,
  originalResumeData?: ResumeData | null,
): Promise<AIResult> {
  const safeRawText = sanitizeResumeText(rawText);

  let result = await executeAIOptimization(prompt, safeRawText, userAnswers, originalResumeData);

  // Requirement 7: "If validation fails, retry once with the errors appended to the prompt."
  if (result.isValid === false && result.validationErrors && result.validationErrors.length > 0) {
    logger.warn(
      `AI Router: Resume JSON failed validation: ${result.validationErrors.join("; ")}. Retrying once with errors appended...`
    );
    const retryPrompt = `${prompt}\n\nCRITICAL FIX REQUIRED (Your previous response failed these validations):\n${result.validationErrors.map((e) => `- ${e}`).join("\n")}\nPlease correct these errors and return the complete valid JSON object strictly matching the schema.`;
    try {
      const retryResult = await executeAIOptimization(retryPrompt, safeRawText, userAnswers, originalResumeData);
      if (retryResult.resumeData && (retryResult.isValid || !result.isValid)) {
        result = retryResult;
      }
    } catch (retryErr) {
      logger.warn("AI Router: Validation retry failed:", retryErr);
    }
  }

  return result;
}

export type AITaskType = "generation" | "analysis" | "lightweight";

export interface CallAITextOptions {
  task?: AITaskType;
  jsonMode?: boolean;
  temperature?: number;
  timeoutMs?: number;
}

const APPROVED_GROQ_MODELS = new Set<string>([
  "openai/gpt-oss-120b",
  "qwen/qwen3.8-27b",
  "openai/gpt-oss-20b",
  "allam-2-7b",
]);

const GROQ_MODELS = [
  process.env.GROQ_MODEL,
  "openai/gpt-oss-120b",  // Primary 120B OpenAI GPT-OSS model (confirmed 200 OK)
  "qwen/qwen3.8-27b",     // Fast Alibaba Qwen 3.8 27B fallback (confirmed 200 OK)
  "openai/gpt-oss-20b",   // Lightweight 20B fallback (confirmed 200 OK)
  "allam-2-7b",           // Last-resort chat fallback (confirmed 200 OK)
].filter(Boolean) as string[];

const GROQ_LIGHTWEIGHT_MODELS = [
  process.env.GROQ_LIGHTWEIGHT_MODEL,
  "qwen/qwen3.8-27b",
  "openai/gpt-oss-20b",
  "allam-2-7b",
  "openai/gpt-oss-120b",
].filter(Boolean) as string[];

let cachedDiscoveredGroqModels: { models: string[]; fetchedAt: number } | null = null;
const NON_CHAT_GROQ_PATTERN = /whisper|orpheus|prompt-guard|safeguard|tts|guard/i;

function parseRetryAfterMs(header: string | null): number {
  if (!header) return 0;
  const secs = Number(header);
  if (Number.isFinite(secs) && secs > 0) return Math.min(3000, Math.round(secs * 1000));
  return 0;
}

async function discoverGroqChatModels(apiKey: string): Promise<string[]> {
  if (
    cachedDiscoveredGroqModels &&
    Date.now() - cachedDiscoveredGroqModels.fetchedAt < 10 * 60 * 1000
  ) {
    return cachedDiscoveredGroqModels.models;
  }
  try {
    const res = await fetch("https://api.groq.com/openai/v1/models", {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const list: string[] = (data?.data || [])
      .map((m: any) => String(m?.id || ""))
      .filter(
        (id: string) =>
          id &&
          !NON_CHAT_GROQ_PATTERN.test(id) &&
          (APPROVED_GROQ_MODELS.has(id) || id === process.env.GROQ_MODEL)
      );
    cachedDiscoveredGroqModels = { models: list, fetchedAt: Date.now() };
    return list;
  } catch {
    return [];
  }
}

export async function callAIText(
  prompt: string,
  options: CallAITextOptions = {}
): Promise<string> {
  const task: AITaskType = options.task || "generation";
  const temperature = options.temperature ?? (task === "analysis" ? 0.1 : 0.3);
  const timeoutMs = options.timeoutMs ?? 15000;
  const jsonMode = Boolean(options.jsonMode);
  const startedAt = Date.now();

  const tryGroq = async (): Promise<string | null> => {
    const apiKeyGroq = (process.env.GROQ_API_KEY || "")
      .replace(/^["']|["']$/g, "")
      .trim();
    const hasValidGroqKey =
      !!apiKeyGroq && apiKeyGroq.startsWith("gsk_") && apiKeyGroq.length > 25 && !isGroqKeyInvalid;
    if (!hasValidGroqKey) return null;

    const modelList = task === "lightweight" ? GROQ_LIGHTWEIGHT_MODELS : GROQ_MODELS;
    const attemptedGroq = new Set<string>();

    const tryGroqTextModel = async (modelName: string): Promise<string | null> => {
      attemptedGroq.add(modelName);
      const bodyPayload: Record<string, any> = {
        model: modelName,
        messages: [{ role: "user", content: prompt }],
        temperature,
      };
      if (jsonMode) {
        bodyPayload.response_format = { type: "json_object" };
      }

      const response = await fetch(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          method: "POST",
          signal: AbortSignal.timeout(timeoutMs),
          headers: {
            Authorization: `Bearer ${apiKeyGroq}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(bodyPayload),
        },
      );

      if (response.ok) {
        const json = await response.json();
        const content = json.choices?.[0]?.message?.content;
        if (content) {
          logger.info(`[ai-router] ok provider=groq model=${modelName} task=${task} latencyMs=${Date.now() - startedAt}`);
          return content.trim();
        }
        return null;
      }
      if (response.status === 401 || response.status === 403) {
        isGroqKeyInvalid = true;
        logger.warn(`Groq text call: API key invalid (${response.status}), bypassing Groq.`);
        return null;
      }
      if (response.status === 429) {
        const waitMs = parseRetryAfterMs(response.headers.get("retry-after"));
        if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
      }
      logger.warn(
        `AI Router: Groq text call with ${modelName} returned status ${response.status}, trying next...`,
      );
      return null;
    };

    for (const modelName of modelList) {
      try {
        const content = await tryGroqTextModel(modelName);
        if (content) return content;
        if (isGroqKeyInvalid) break;
      } catch (e) {
        if (isGroqKeyInvalid) break;
        logger.warn(`AI Router: Groq text call with ${modelName} failed, trying next...`);
      }
    }

    if (!isGroqKeyInvalid) {
      const discovered = await discoverGroqChatModels(apiKeyGroq);
      for (const modelName of discovered) {
        if (attemptedGroq.has(modelName)) continue;
        try {
          const content = await tryGroqTextModel(modelName);
          if (content) return content;
          if (isGroqKeyInvalid) break;
        } catch {
          if (isGroqKeyInvalid) break;
        }
      }
    }
    return null;
  };

  const tryGemini = async (): Promise<string | null> => {
    const apiKeyGemini = (process.env.GEMINI_API_KEY || "")
      .replace(/^["']|["']$/g, "")
      .trim();
    if (!apiKeyGemini) return null;

    const { GEMINI_MODELS } = await import("./gemini");
    const { GoogleGenerativeAI } = await import("@google/generative-ai");
    const genAI = new GoogleGenerativeAI(apiKeyGemini);
    const orderedModels = process.env.GEMINI_MODEL
      ? [process.env.GEMINI_MODEL, ...GEMINI_MODELS.filter((m) => m !== process.env.GEMINI_MODEL)]
      : GEMINI_MODELS;

    for (const modelName of orderedModels) {
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const genConfig: Record<string, any> = { temperature };
          if (jsonMode) genConfig.responseMimeType = "application/json";
          const model = genAI.getGenerativeModel({
            model: modelName,
            generationConfig: genConfig,
          });
          const result = await model.generateContent(prompt);
          const text = result.response.text();
          if (text) {
            logger.info(`[ai-router] ok provider=gemini model=${modelName} task=${task} latencyMs=${Date.now() - startedAt}`);
            return text.trim();
          }
        } catch (e: any) {
          const errMsg = e?.message || "";
          logger.warn(
            `AI Router: Gemini text generation with ${modelName} attempt ${attempt} failed:`,
            errMsg.substring(0, 100),
          );
          if (
            e?.status === 429 ||
            e?.status === 404 ||
            /429|quota|404|not\s+found|deprecated/i.test(errMsg)
          ) {
            break;
          }
          if (attempt < 2 && (/503|demand/i.test(errMsg) || e?.status === 503)) {
            await new Promise((r) => setTimeout(r, 800 * attempt));
          }
        }
      }
    }
    return null;
  };

  // Task-specific routing:
  // - "analysis" prefers Gemini first (JD/domain/evidence understanding), falls back to Groq.
  // - "generation" and "lightweight" prefer Groq first (speed + quality), fall back to Gemini.
  const first = task === "analysis" ? tryGemini : tryGroq;
  const second = task === "analysis" ? tryGroq : tryGemini;

  const primaryOut = await first();
  if (primaryOut) return primaryOut;
  const fallbackOut = await second();
  if (fallbackOut) return fallbackOut;

  throw new Error("AI service unavailable for text generation.");
}

// Raw Groq call returning string content (with multi-model fallback)
async function callGroqRaw(prompt: string): Promise<string> {
  if (isGroqKeyInvalid) {
    throw new Error("Groq API key invalid, bypassing Groq.");
  }
  const apiKey = (process.env.GROQ_API_KEY || "")
    .replace(/^["']|["']$/g, "")
    .trim();
  if (!apiKey) throw new Error("Groq API key is missing");

  let lastError: any = null;
  const attempted = new Set<string>();
  const groqStart = Date.now();
  const GROQ_TOTAL_BUDGET_MS = 25000;

  const tryGroqModel = async (modelName: string): Promise<string | null> => {
    attempted.add(modelName);
    const remainingMs = GROQ_TOTAL_BUDGET_MS - (Date.now() - groqStart);
    if (remainingMs < 3000) {
      throw new Error("Groq total time budget exhausted, falling back to Gemini.");
    }
    const perModelTimeout = Math.min(12000, remainingMs);
    const response = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        signal: AbortSignal.timeout(perModelTimeout),
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: modelName,
          messages: [{ role: "user", content: prompt }],
          temperature: 0.2,
          max_tokens: 8000,
          response_format: { type: "json_object" },
        }),
      },
    );

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        isGroqKeyInvalid = true;
        logger.warn(`Groq API key returned status ${response.status} (invalid), bypassing Groq immediately.`);
        throw new Error(`Groq API key invalid (${response.status})`);
      }
      const errorText = await response.text();
      throw new Error(
        `Groq API (${modelName}) returned status ${response.status}: ${errorText}`,
      );
    }

    const json = await response.json();
    return json.choices?.[0]?.message?.content || null;
  };

  for (const modelName of GROQ_MODELS) {
    if (Date.now() - groqStart >= GROQ_TOTAL_BUDGET_MS) break;
    try {
      const content = await tryGroqModel(modelName);
      if (content) return content;
    } catch (err: any) {
      lastError = err;
      if (isGroqKeyInvalid || Date.now() - groqStart >= GROQ_TOTAL_BUDGET_MS) break;
      logger.warn(
        `Groq model ${modelName} failed, trying fallback model...`,
        err?.message,
      );
    }
  }

  // Future-proof fallback: if all static models failed (e.g. retired in future), auto-discover active chat models
  if (!isGroqKeyInvalid && Date.now() - groqStart < GROQ_TOTAL_BUDGET_MS) {
    const discovered = await discoverGroqChatModels(apiKey);
    for (const modelName of discovered) {
      if (attempted.has(modelName)) continue;
      if (Date.now() - groqStart >= GROQ_TOTAL_BUDGET_MS) break;
      try {
        const content = await tryGroqModel(modelName);
        if (content) return content;
      } catch (err: any) {
        lastError = err;
        if (isGroqKeyInvalid || Date.now() - groqStart >= GROQ_TOTAL_BUDGET_MS) break;
      }
    }
  }

  throw lastError || new Error("All Groq model attempts failed.");
}

// Raw Gemini call returning string content
async function callGeminiRaw(prompt: string, rawText = ""): Promise<string> {
  const { callGemini } = await import("./gemini");
  const result = await callGemini(prompt, rawText);
  // callGemini returns a parsed object — re-stringify it so parseAIResponse handles it uniformly
  return JSON.stringify(result);
}
