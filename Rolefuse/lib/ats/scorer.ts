import axios from "axios";
import { ATSScore } from "../../types";
import { logger } from "../logger";
import { extractKeywords, extractTechTerms, normSkillKey } from "./keywords";
import { extractScorableBullets, hasStrongActionVerb, hasQuantifiedMetric } from "./bullets";
import { analyzeJobDescription } from "./jd-analyzer";
import { estimateYearsOfExperience } from "../resume-format";

export { hasQuantifiedMetric };

export const SCORING_VERSION = "ats-v2.2-deterministic";

function computeInputHash(input: string): string {
  const norm = (input || "").trim().replace(/\s+/g, " ");
  let h = 2166136261;
  for (let i = 0; i < norm.length; i++) {
    h ^= norm.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/**
 * Checks whether a technical term appears in a negative/disclaiming context
 * (e.g., "no experience with Kubernetes", "not familiar with AWS", "without Docker").
 */
function hasNegativeContext(resumeText: string, term: string): boolean {
  if (!resumeText || !term) return false;
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const negPattern = new RegExp(
    `\\b(?:no|not|never|lack(?:ing)?|without|zero|limited|minimal)\\s+(?:prior\\s+|hands-?on\\s+)?(?:experience|knowledge|exposure|familiarity|background|proficiency|skills?)\\s+(?:with|in|of|on)?\\s*[^.\\n]{0,35}\\b${escaped}\\b`,
    "i"
  );
  return negPattern.test(resumeText);
}

/**
 * Splits resume text into canonical sections for skill-evidence attribution
 * and parsing-quality diagnostics.
 */
function splitResumeSections(resumeText: string): Record<string, string> {
  const sections: Record<string, string> = {
    summary: "",
    skills: "",
    experience: "",
    projects: "",
    education: "",
    certifications: "",
  };
  let current = "summary";
  const lines = (resumeText || "").split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (/^(?:professional\s+)?(?:summary|objective|profile|about\s*me)\b[:\s]*$/i.test(line)) {
      current = "summary";
      continue;
    }
    if (/^(?:technical\s+)?(?:skills|technologies|core\s+competencies|tech\s+stack)\b[:\s]*$/i.test(line)) {
      current = "skills";
      continue;
    }
    if (/^(?:work\s+|professional\s+|internship\s+)?(?:experience|employment(?:\s+history)?|career\s+history|internships?)\b[:\s]*$/i.test(line)) {
      current = "experience";
      continue;
    }
    if (/^(?:key\s+|academic\s+|personal\s+)?projects?\b[:\s]*$/i.test(line)) {
      current = "projects";
      continue;
    }
    if (/^(?:education|academic\s+background|qualifications?)\b[:\s]*$/i.test(line)) {
      current = "education";
      continue;
    }
    if (/^(?:awards?\s*(?:&|and)?\s*)?(?:certifications?|certificates|achievements?|licenses?)\b[:\s]*$/i.test(line)) {
      current = "certifications";
      continue;
    }
    sections[current] += rawLine + "\n";
  }

  return sections;
}

function auditResumeParsingQuality(resumeText: string, sections: Record<string, string>) {
  const warnings: string[] = [];
  const hasEmail = /@[a-z0-9.-]+\.[a-z]{2,}/i.test(resumeText);
  const hasPhone = /(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/.test(resumeText);
  const hasContactInfo = hasEmail || hasPhone;
  const hasDates = /\b(19|20)\d{2}\s*[–\-—to]+\s*((19|20)\d{2}|present|current)\b/i.test(resumeText);

  const detectedSections: string[] = [];
  if (sections.summary.trim().length > 15) detectedSections.push("Summary");
  if (sections.skills.trim().length > 10) detectedSections.push("Skills");
  if (sections.experience.trim().length > 20) detectedSections.push("Experience");
  if (sections.projects.trim().length > 20) detectedSections.push("Projects");
  if (sections.education.trim().length > 10) detectedSections.push("Education");
  if (sections.certifications.trim().length > 10) detectedSections.push("Certifications");

  const lines = (resumeText || "").split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 20);
  const uniqueLines = new Set(lines.map((l) => l.toLowerCase()));
  if (lines.length > 8 && uniqueLines.size < lines.length * 0.75) {
    warnings.push("Duplicate or repeated lines detected — verify PDF text extraction order.");
  }

  const wordCount = (resumeText || "").split(/\s+/).filter(Boolean).length;
  const weirdCharRatio = ((resumeText || "").match(/[^\x20-\x7E\n\r\t•–—\-]/g)?.length || 0) / Math.max(1, resumeText.length);
  const needsOcrReview = wordCount < 60 || weirdCharRatio > 0.08;
  if (needsOcrReview) {
    warnings.push("Low extractable text or encoding artifacts detected — scanned/image PDF may require OCR or manual review.");
  }
  if (!hasContactInfo) warnings.push("Missing clear email or phone contact information.");
  if (!hasDates && sections.experience.trim().length > 20) {
    warnings.push("Work experience dates were not clearly detected (use YYYY - YYYY or Month YYYY format).");
  }

  let confidence = 100;
  if (!hasContactInfo) confidence -= 15;
  if (!hasDates) confidence -= 10;
  if (detectedSections.length < 3) confidence -= 20;
  if (needsOcrReview) confidence -= 35;
  confidence = Math.max(15, Math.min(100, confidence));

  return {
    confidence,
    hasContactInfo,
    hasDates,
    detectedSections,
    warnings,
    needsOcrReview,
  };
}

/** Dynamic scale ceiling (0-100) */
export const MAX_ATS_SCORE = 100;

export const COMMON_TITLES = [
  "Software Engineer", "Frontend Engineer", "Backend Engineer", "Full Stack Developer",
  "Full Stack Engineer", "Backend Developer", "Frontend Developer",
  "Developer", "Data Scientist", "Data Analyst", "Data Engineer",
  "Machine Learning Engineer", "Generative AI Engineer", "AI Engineer", "AI/ML Engineer",
  "NLP Engineer", "Computer Vision Engineer", "Cloud Engineer", "Cloud Architect",
  "Java Developer", "Java Backend Developer", "Python Developer", "Python Backend Developer",
  "Product Manager", "Project Manager", "Business Analyst", "System Administrator",
  "DevOps Engineer", "QA Engineer", "Mobile Developer", "UI/UX Designer",
  "Software Developer", "Application Developer", "Associate Software Engineer", "Junior Software Engineer",
  "Software Development Engineer", "Web Developer", "Android Developer", "iOS Developer",
  "Site Reliability Engineer", "Security Engineer", "Solutions Architect",
  "Network Product Support Engineer", "Product Support Engineer", "Network Support Engineer",
  "Technical Support Engineer", "Support Engineer", "Network Engineer", "Systems Engineer",
  "IT Support Specialist", "Network Administrator", "Systems Administrator",
  "Cloud Support Engineer", "Quality Assurance Engineer", "Security Analyst",
  "SOC Analyst", "Database Administrator", "Incident Response Engineer"
];

function normalizeWord(word: string): string {
  return word
    .replace(/ies$/, 'y')
    .replace(/es$/, '')
    .replace(/s$/, '')
    .toLowerCase()
    .trim();
}

// Common tech synonyms/aliases for robust matching
const TECH_SYNONYMS: Record<string, string[]> = {
  "react": ["react.js", "reactjs"],
  "node": ["node.js", "nodejs"],
  "next": ["next.js", "nextjs"],
  "vue": ["vue.js", "vuejs"],
  "typescript": ["ts"],
  "javascript": ["js"],
  "postgresql": ["postgres", "psql"],
  "kubernetes": ["k8s"],
  "docker": ["containerization", "containers"],
  "aws": ["amazon web services"],
  "gcp": ["google cloud", "google cloud platform"],
  "golang": ["go"],
  "rest": ["restful", "rest api", "restful apis", "rest apis"],
  "rest api": ["rest", "restful", "rest apis", "restful apis"],
  "rest apis": ["rest", "rest api", "restful", "restful apis"],
  "ci/cd": ["cicd", "continuous integration", "continuous deployment"],
  "mongodb": ["mongo"],
  "scikit-learn": ["scikitlearn", "sklearn"],
  "scikitlearn": ["scikit-learn", "sklearn"],
  "llm": ["llms", "large language models", "large language model", "generative ai"],
  "llms": ["llm", "large language models", "large language model", "generative ai"],
  "large language models": ["llm", "llms", "large language model"],
  "generative ai": ["genai", "gen ai", "llms", "llm", "large language models"],
  "prompt engineering": ["prompt optimization", "prompts", "prompt design"],
  "neural network": ["neural networks", "ann", "cnn", "rnn", "lstm", "deep learning"],
  "neural networks": ["neural network", "ann", "cnn", "rnn", "lstm", "deep learning"],
  "django rest framework": ["drf", "django rest", "django"],
  "version control": ["git", "github", "gitlab"],
  "data structures": ["dsa", "algorithms", "leetcode"],
};

/** Closely related skills that earn PARTIAL (0.5) credit for a JD skill. */
const RELATED_SKILLS: Record<string, string[]> = {
  "typescript": ["javascript"],
  "javascript": ["typescript"],
  "react": ["javascript", "angular", "vue", "next.js", "react native"],
  "react.js": ["javascript", "angular", "vue"],
  "angular": ["react", "vue", "typescript"],
  "vue": ["react", "angular"],
  "next.js": ["react"],
  "node.js": ["javascript", "express"],
  "node": ["javascript", "express"],
  "express": ["node.js", "node"],
  "postgresql": ["mysql", "sql", "oracle", "sql server", "sqlite"],
  "mysql": ["postgresql", "sql", "oracle", "sqlite"],
  "sql": ["mysql", "postgresql", "oracle", "sqlite"],
  "mongodb": ["nosql", "firebase", "dynamodb"],
  "redis": ["memcached", "caching"],
  "aws": ["azure", "gcp", "cloud"],
  "azure": ["aws", "gcp", "cloud"],
  "gcp": ["aws", "azure", "cloud"],
  "docker": ["kubernetes", "containers"],
  "kubernetes": ["docker"],
  "ci/cd": ["jenkins", "github actions", "gitlab"],
  "jenkins": ["ci/cd", "github actions"],
  "rest": ["api", "apis", "graphql"],
  "rest api": ["api", "apis", "restful", "rest apis"],
  "rest apis": ["api", "apis", "restful", "rest api"],
  "graphql": ["rest", "api"],
  "microservices": ["api", "backend", "distributed"],
  "jest": ["testing", "unit test", "mocha", "junit", "pytest"],
  "java": ["kotlin", "spring", "spring boot"],
  "spring boot": ["java", "spring", "spring mvc"],
  "spring mvc": ["spring", "spring boot", "java"],
  "python": ["django", "flask", "pandas", "numpy"],
  "django": ["python", "flask", "django rest framework"],
  "django rest framework": ["django", "python", "rest api", "rest apis"],
  "flask": ["python", "django", "fastapi"],
  "fastapi": ["python", "flask"],
  "tensorflow": ["pytorch", "keras", "machine learning", "deep learning"],
  "pytorch": ["tensorflow", "keras", "machine learning", "deep learning"],
  "machine learning": ["deep learning", "scikit-learn", "tensorflow", "pytorch", "supervised learning"],
  "deep learning": ["neural networks", "tensorflow", "pytorch", "keras", "cnn", "lstm", "ann"],
  "generative ai": ["llm", "llms", "prompt engineering", "rag", "deep learning", "machine learning", "nlp"],
  "prompt engineering": ["llm", "llms", "generative ai", "rag"],
  "rag": ["retrieval-augmented generation", "vector databases", "embeddings", "llm", "generative ai"],
  "scikit-learn": ["machine learning", "pandas", "numpy", "supervised learning", "classification"],
  "data structures": ["algorithms", "leetcode", "dsa", "problem solving"],
  "algorithms": ["data structures", "leetcode", "dsa", "problem solving"],
  "html": ["css"],
  "css": ["html", "tailwind", "bootstrap"],
  "tailwind": ["css", "bootstrap"],
  "agile": ["scrum", "jira"],
  "git": ["github", "gitlab"],
};

export function localScore(resumeText: string, jobDescription: string): ATSScore {
  logger.info("Executing dynamic ATS scoring calculation...");

  const resumeLower = (resumeText || "").toLowerCase();
  const jdLower = (jobDescription || "").toLowerCase();
  const resumeCleanAlpha = resumeLower.replace(/[^a-z0-9]/g, "");

  const isStandaloneResume = !jobDescription || jobDescription.trim().length < 20;

  // ── 1. DYNAMIC KEYWORD EXTRACTION & MATCHING ────────────────────────────
  const resumeKeywords = extractKeywords(resumeText);
  const jdKeywords = isStandaloneResume ? new Set<string>() : extractKeywords(jobDescription);
  const jdTechTerms = isStandaloneResume ? [] : extractTechTerms(jobDescription);
  const resumeTechTerms = extractTechTerms(resumeText);

  const foundKeywordsSet = new Set<string>();
  const missingKeywordsSet = new Set<string>();
  const negativeContextSet = new Set<string>();

  // Evaluate technical keywords and phrases dynamically
  const allTargetKeywords = Array.from(new Set([...jdTechTerms, ...jdKeywords]))
    .filter(k => k.length > 2 && !/^\d+$/.test(k));

  for (const targetKw of allTargetKeywords) {
    const kwLower = targetKw.toLowerCase();
    const cleanKw = kwLower.replace(/[^a-z0-9]/g, "");
    let isMatched = false;

    // Never award a match if the term is explicitly negated (e.g., "no experience with Kubernetes")
    if (hasNegativeContext(resumeText, targetKw)) {
      negativeContextSet.add(targetKw);
      missingKeywordsSet.add(targetKw);
      continue;
    }

    if (resumeKeywords.has(targetKw) || resumeLower.includes(kwLower) || (cleanKw.length > 2 && resumeCleanAlpha.includes(cleanKw))) {
      isMatched = true;
    } else {
      // Check stemming & aliases
      const normTarget = normalizeWord(kwLower);
      if ([...resumeKeywords].some(rk => normalizeWord(rk) === normTarget)) {
        isMatched = true;
      } else {
        // Check known tech synonyms
        const synonyms = TECH_SYNONYMS[kwLower] || [];
        for (const syn of synonyms) {
          const synClean = syn.replace(/[^a-z0-9]/g, "");
          if (
            !hasNegativeContext(resumeText, syn) &&
            (resumeLower.includes(syn) || (synClean.length > 2 && resumeCleanAlpha.includes(synClean)))
          ) {
            isMatched = true;
            break;
          }
        }
      }
    }

    if (isMatched) {
      foundKeywordsSet.add(targetKw);
    } else {
      // Prioritize substantial technical keywords and domain phrases
      const isTech = jdTechTerms.includes(targetKw);
      const isPhrase = kwLower.includes(" ") || targetKw.length > 3;
      if (isTech || isPhrase) {
        missingKeywordsSet.add(targetKw);
      }
    }
  }

  const foundKeywords = isStandaloneResume ? resumeTechTerms : Array.from(foundKeywordsSet);
  const missingKeywords = isStandaloneResume ? [] : Array.from(missingKeywordsSet);
  const partialKeywords: Array<{ target: string; matchedVia: string }> = [];

  // Dynamic Keyword Match calculation (honest, ATS-style):
  // - If standalone (no JD provided): score technical depth from resumeTechTerms (>= 8 skills is strong)
  // - If JD provided: exact JD skill match = 1.0 credit, closely related skill = 0.5 credit
  let keywordMatch: number;
  let effectiveTechTerms: string[] = [];
  let techCredit = 0;

  if (isStandaloneResume) {
    const standaloneTechRatio = Math.min(1.0, resumeTechTerms.length / 8);
    keywordMatch = Math.min(95, Math.max(50, Math.round(50 + standaloneTechRatio * 40)));
    effectiveTechTerms = resumeTechTerms;
  } else {
    // If JD has few or no hardcoded tech terms, use all target keywords so non-dictionary roles (support, operations, QA, systems, etc.) are scored accurately
    effectiveTechTerms = jdTechTerms.length >= 3
      ? jdTechTerms
      : allTargetKeywords.filter(k => k.length > 2);

    // Deduplicate effectiveTechTerms by normalized skill key so aliases (e.g. React + React.js) are never double-counted
    const seenSkillKeys = new Set<string>();
    const dedupedEffectiveTechTerms: string[] = [];
    for (const t of effectiveTechTerms) {
      const key = normSkillKey(t);
      if (!seenSkillKeys.has(key)) {
        seenSkillKeys.add(key);
        dedupedEffectiveTechTerms.push(t);
      }
    }
    effectiveTechTerms = dedupedEffectiveTechTerms;

    for (const t of effectiveTechTerms) {
      const tl = t.toLowerCase();
      if (negativeContextSet.has(t)) {
        continue;
      }
      if (foundKeywordsSet.has(t) || resumeLower.includes(tl)) {
        techCredit += 1;
      } else {
        const matchedRelated = (RELATED_SKILLS[tl] || []).find(
          (r) =>
            !hasNegativeContext(resumeText, r) &&
            new RegExp(`(^|[^a-z])${r.replace(/[.+#]/g, "\\$&")}([^a-z]|$)`, "i").test(resumeLower)
        );
        if (matchedRelated) {
          techCredit += 0.5;
          partialKeywords.push({ target: t, matchedVia: matchedRelated });
        }
      }
    }
    const techCoverage = effectiveTechTerms.length > 0 ? Math.min(1, techCredit / effectiveTechTerms.length) : 0;
    const generalDenominator = foundKeywords.length + missingKeywords.length;
    const generalCoverage = generalDenominator > 0 ? foundKeywords.length / generalDenominator : 0;
    const keywordRatio = effectiveTechTerms.length >= 3
      ? techCoverage * 0.7 + generalCoverage * 0.3
      : generalCoverage > 0 ? generalCoverage : techCoverage;
    keywordMatch = Math.min(98, Math.max(5, Math.round(Math.pow(keywordRatio, 0.72) * 100)));
  }

  // ── 2. DYNAMIC SEMANTIC & ROLE ALIGNMENT ────────────────────────────────
  let semanticMatch: number;

  if (isStandaloneResume) {
    let standaloneTitleScore = 15;
    for (const title of COMMON_TITLES) {
      if (new RegExp(`\\b${title}\\b`, "i").test(resumeLower)) {
        standaloneTitleScore = 25;
        break;
      }
    }
    const standaloneTechRatio = Math.min(1.0, resumeTechTerms.length / 8);
    const standaloneTechScore = Math.round(standaloneTechRatio * 45);
    const hasSummary = /\b(summary|objective|profile|about me)\b/i.test(resumeText);
    const standaloneSummaryScore = hasSummary ? 18 : 10;
    semanticMatch = Math.min(95, Math.max(50, standaloneTitleScore + standaloneTechScore + standaloneSummaryScore));
  } else {
    // Check target job titles against candidate resume headline/summary
    // Multi-word specific titles matched first to avoid generic single-word false matches
    const sortedTitles = [...COMMON_TITLES].sort((a, b) => b.length - a.length);
    let titleScore = 5;
    for (const title of sortedTitles) {
      if (new RegExp(`\\b${title}\\b`, "i").test(jdLower)) {
        if (new RegExp(`\\b${title}\\b`, "i").test(resumeLower)) {
          // Multi-word specific title match (e.g. "Senior Java Developer", "Backend Engineer")
          titleScore = title.includes(" ") ? 25 : 15;
          break;
        }
      }
    }

    // Domain role matching if exact title string was not an identical match
    if (titleScore < 20) {
      const roleKeywordGroups = [
        ["machine learning", "ml", "artificial intelligence"],
        ["generative ai", "genai", "llm", "large language"],
        ["data science", "data scientist", "data analyst", "data engineer"],
        ["backend", "java developer", "python developer", "software developer", "application developer"],
        ["frontend", "react developer", "web developer", "ui engineer"],
        ["full stack", "fullstack", "software engineer"],
        ["devops", "cloud", "sre", "infrastructure"],
        ["network", "support", "incident management", "troubleshooting", "product support", "systems engineer"],
        ["quality assurance", "qa engineer", "testing", "software tester"],
        ["security", "soc analyst", "cybersecurity", "information security"],
      ];
      for (const group of roleKeywordGroups) {
        const inJd = group.some(k => jdLower.includes(k));
        const inResume = group.some(k => resumeLower.includes(k));
        if (inJd && inResume) {
          titleScore = 22;
          break;
        }
      }
    }

    // Dynamic role matching from JD header/lines (works across ALL industries & roles)
    if (titleScore < 20) {
      const roleHeaderMatch = jdLower.match(/(?:role|position|job\s*title|looking\s*for\s*a|hiring\s*(?:for)?\s*a?|title)\s*[:\-]?\s*([a-z0-9\s\/\-&]+?)(?:\n|,|\.|\()/i);
      const firstMeaningfulLine = (jobDescription || "")
        .split(/\r?\n/)
        .map((l) => l.trim().toLowerCase())
        .find((l) => l.length >= 4 && l.length <= 60 && !/^(about|we are|overview|summary|requirements|responsibilities|job description)/i.test(l));
      const candidateRole = (roleHeaderMatch?.[1] || firstMeaningfulLine || "").trim();
      if (candidateRole.length > 3 && candidateRole.length < 55) {
        if (resumeLower.includes(candidateRole)) {
          titleScore = 25;
        } else {
          const roleTokens = candidateRole
            .split(/[^a-z0-9]+/)
            .filter((w) => w.length >= 3 && !/^(and|the|for|with|role|position|job|title|senior|junior|lead|intern)$/i.test(w));
          if (roleTokens.length > 0) {
            const matchedRoleTokens = roleTokens.filter((w) => resumeLower.includes(w));
            if (matchedRoleTokens.length === roleTokens.length) {
              titleScore = 24;
            } else if (matchedRoleTokens.length >= Math.ceil(roleTokens.length / 2)) {
              titleScore = 18;
            }
          }
        }
      }
    }

    // Tech stack domain overlap
    const targetTechCount = Math.max(3, Math.min(10, effectiveTechTerms.length));
    const techMatches = effectiveTechTerms.filter(t => {
      const tl = t.toLowerCase();
      const tClean = tl.replace(/[^a-z0-9]/g, "");
      return resumeLower.includes(tl) || (tClean.length > 2 && resumeCleanAlpha.includes(tClean));
    }).length;
    const techRatio = targetTechCount > 0 ? Math.min(1.0, (techCredit || techMatches) / targetTechCount) : 0;
    const techScore = Math.round(Math.pow(techRatio, 0.75) * 55);

    // Summary & narrative alignment
    const hasSummary = /\b(summary|objective|profile|about me)\b/i.test(resumeText);
    const summaryMatch = resumeText.match(/(?:(?:professional\s+)?summary|career\s+objective|objective|profile|about me)[^\n]*\n([\s\S]{0,800}?)(?:\n\s*\n|\n[A-Z][A-Z &]{3,}\n|$)/i);
    const summaryText = (summaryMatch?.[1] || "").toLowerCase();
    const summaryClean = summaryText.replace(/[^a-z0-9]/g, "");
    const summaryJdTerms = effectiveTechTerms.filter(t => {
      const tl = t.toLowerCase();
      const tClean = tl.replace(/[^a-z0-9]/g, "");
      return summaryText.includes(tl) || (tClean.length > 2 && summaryClean.includes(tClean));
    }).length;
    const summaryScore = !hasSummary ? 0 : summaryJdTerms >= 2 ? 20 : summaryJdTerms >= 1 ? 16 : 12;

    semanticMatch = Math.min(97, Math.max(10, Math.round(titleScore + techScore + summaryScore)));
  }

  // ── 3. DYNAMIC IMPACT BULLETS & MISSING METRICS DETECTION ──────────────
  // Single canonical, section-aware extractor (shared with the Bullet Improver) so the
  // "Missing Metrics" box always lists exactly the bullets the Bullet Improver shows.
  // Certifications, Languages, Education, Skills and Summary are never evaluated.
  const bulletLines = extractScorableBullets(resumeText).map(b => b.cleanText);

  const missingMetrics: string[] = [];
  let scoreSum = 0;
  let quantifiedBulletsCount = 0;
  let fullyPassingCount = 0;

  for (const cleanBullet of bulletLines) {
    const hasVerb = hasStrongActionVerb(cleanBullet);
    const hasMetric = hasQuantifiedMetric(cleanBullet);

    if (hasMetric) quantifiedBulletsCount++;

    if (hasVerb && hasMetric) {
      fullyPassingCount++;
      scoreSum += 100; // Perfect impact bullet: strong verb + measurable result
    } else {
      // Any bullet that fails EITHER check is highlighted (same rule as Bullet Improver)
      missingMetrics.push(cleanBullet);
      if (hasMetric) scoreSum += 80;      // Quantified but weak/no action verb
      else if (hasVerb) scoreSum += 70;   // Action verb but no measurable outcome (solid active work)
      else scoreSum += 40;                // Describes real work, but lacks both
    }
  }

  const totalBulletsCount = Math.max(1, bulletLines.length);
  const metricCoveragePercent = Math.round((quantifiedBulletsCount / totalBulletsCount) * 100);
  // A resume with no detectable impact bullets cannot earn a strong impact score
  const impactBullets = bulletLines.length === 0
    ? 15
    : Math.min(100, Math.max(5, Math.round(scoreSum / totalBulletsCount)));

  // ── 4. DYNAMIC FORMATTING & STRUCTURE ───────────────────────────────────
  let formatting = 0;
  const sectionChecks: [RegExp, number][] = [
    [/\b(experience|work history|employment|internships?|positions? held)\b/i, 14],
    [/\b(education|academic|college|university|degree|bachelor|master|phd)\b/i, 14],
    [/\b(skills|technical skills|technologies|expertise)\b/i, 14],
    [/\b(projects?|portfolio)\b/i, 8],
    [/\b(summary|profile|objective|about me)\b/i, 8],
    [/@[a-z0-9]/i, 6],
    [/\b\d{10}\b|\+\d{1,3}[\s\-]?\d/i, 6],
  ];

  for (const [pattern, pts] of sectionChecks) {
    if (pattern.test(resumeText)) formatting += pts;
  }

  // Structure quality checks (ATS parsers reward these)
  const wordCount = (resumeText || "").split(/\s+/).filter(Boolean).length;
  if (bulletLines.length >= 6) formatting += 10;
  else if (bulletLines.length >= 3) formatting += 5;
  if (/\b(19|20)\d{2}\s*[–\-—to]+\s*((19|20)\d{2}|present|current)\b/i.test(resumeText)) formatting += 10;
  if (wordCount >= 250 && wordCount <= 1100) formatting += 10;
  else if (wordCount >= 150) formatting += 4;
  formatting = Math.min(100, formatting);

  // ── 5. PURE DYNAMIC OVERALL SCORE ────────────────────────────────────────
  // Standard ATS weighted composite:
  // - Technical Keywords Match : 40%
  // - Semantic Role Alignment  : 25%
  // - Measurable Impact Bullets: 25%
  // - Resume ATS Formatting    : 10%
  //
  // Follows evaluation criteria (Accuracy, Consistency, Fairness):
  // Honest calculation based on actual keyword matches and content quality,
  // avoiding artificial downscaling or wild single-digit crashes.
  const rawComposite = (
    keywordMatch    * 0.40 +
    semanticMatch   * 0.25 +
    impactBullets   * 0.25 +
    formatting      * 0.10
  );

  const overall = Math.min(MAX_ATS_SCORE, Math.max(15, Math.round(rawComposite)));

  const extractedSkills = Array.from(new Set([...resumeTechTerms, ...foundKeywords]));
  const extractedTitles: string[] = [];
  for (const title of COMMON_TITLES) {
    if (new RegExp(`\\b${title}\\b`, "i").test(resumeText)) extractedTitles.push(title);
  }

  // ── 6. EVIDENCE-BASED ATTRIBUTION, PARSING AUDIT & EXPLAINABILITY ───────
  const sections = splitResumeSections(resumeText);
  const parsingQuality = auditResumeParsingQuality(resumeText, sections);
  const jdAnalysis = isStandaloneResume ? undefined : analyzeJobDescription(jobDescription);

  const skillEvidence = foundKeywords.slice(0, 30).map((skill) => {
    const escaped = skill.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const rx = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i");
    const matchedSections: string[] = [];
    if (rx.test(sections.summary)) matchedSections.push("Summary");
    if (rx.test(sections.skills)) matchedSections.push("Technical Skills");
    if (rx.test(sections.experience)) matchedSections.push("Work Experience");
    if (rx.test(sections.projects)) matchedSections.push("Projects");
    if (rx.test(sections.certifications)) matchedSections.push("Certifications");

    return {
      skill,
      sections: matchedSections.length > 0 ? matchedSections : ["Resume Body"],
      demonstratedInWorkOrProjects:
        matchedSections.includes("Work Experience") || matchedSections.includes("Projects"),
    };
  });

  const demonstratedCount = skillEvidence.filter((e) => e.demonstratedInWorkOrProjects).length;
  const evidenceCoverage =
    skillEvidence.length > 0 ? Math.round((demonstratedCount / skillEvidence.length) * 100) : 0;

  // Detect keyword stuffing (same skill repeated >= 6 times or >= 3 times with zero work/project evidence)
  const keywordStuffingWarnings: string[] = [];
  for (const ev of skillEvidence) {
    const escaped = ev.skill.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const occurrences = (resumeLower.match(new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, "g")) || []).length;
    if (occurrences >= 6 || (occurrences >= 4 && !ev.demonstratedInWorkOrProjects)) {
      keywordStuffingWarnings.push(
        `"${ev.skill}" appears ${occurrences} times${ev.demonstratedInWorkOrProjects ? "" : " without Work Experience or Project evidence"}.`
      );
    }
  }

  const matchCategory: ATSScore["matchCategory"] =
    parsingQuality.needsOcrReview
      ? "NEEDS_REVIEW"
      : overall >= 78
      ? "STRONG_MATCH"
      : overall >= 60
      ? "GOOD_MATCH"
      : overall >= 45
      ? "NEEDS_REVIEW"
      : "LOW_MATCH";

  // Mandatory criteria eligibility: PASS, FAIL, UNKNOWN, or NEEDS_REVIEW
  let eligibilityStatus: ATSScore["eligibilityStatus"] = "UNKNOWN";
  if (parsingQuality.needsOcrReview) {
    eligibilityStatus = "NEEDS_REVIEW";
  } else if (isStandaloneResume || !jdAnalysis) {
    eligibilityStatus = "UNKNOWN";
  } else {
    const required = jdAnalysis.requiredSkills || [];
    const reqMatched = required.filter((req) =>
      foundKeywords.some((f) => normSkillKey(f) === normSkillKey(req))
    ).length;
    const reqCoverage = required.length > 0 ? reqMatched / required.length : 1;
    const hasNegatedRequired = required.some((req) =>
      Array.from(negativeContextSet).some((neg) => normSkillKey(neg) === normSkillKey(req))
    );

    const candidateYears = estimateYearsOfExperience(resumeText);
    const jdYearsMatch = jdAnalysis.experienceYears?.match(/(\d+)/);
    const minRequiredYears = jdYearsMatch ? parseInt(jdYearsMatch[1], 10) : 0;
    const failsExperience = minRequiredYears > 0 && candidateYears > 0 && candidateYears + 0.5 < minRequiredYears;
    const unknownExperience = minRequiredYears > 0 && candidateYears === 0;

    if (hasNegatedRequired || (required.length >= 3 && reqCoverage < 0.35)) {
      eligibilityStatus = "FAIL";
    } else if (failsExperience || unknownExperience || (required.length > 0 && reqCoverage < 0.7)) {
      eligibilityStatus = "NEEDS_REVIEW";
    } else {
      eligibilityStatus = "PASS";
    }
  }

  const suggestions: string[] = [];
  if (missingKeywords.length > 0) {
    suggestions.push(
      `Add genuine experience or projects covering missing JD keywords: ${missingKeywords.slice(0, 5).join(", ")}.`
    );
  }
  if (evidenceCoverage < 50 && skillEvidence.length > 0) {
    suggestions.push(
      "Several matched skills are only listed in Technical Skills — demonstrate how you used them in Work Experience or Projects."
    );
  }
  if (metricCoveragePercent < 50 && bulletLines.length > 0) {
    suggestions.push(
      "Quantify more Work Experience / Project bullets with real metrics (%, latency, users, revenue, or scale)."
    );
  }
  if (parsingQuality.warnings.length > 0) {
    suggestions.push(...parsingQuality.warnings);
  }

  return {
    overall,
    semanticMatch,
    keywordMatch,
    impactBullets,
    formatting,
    extractedSkills,
    extractedTitles,
    missingKeywords,
    foundKeywords,
    missingMetrics,
    quantifiedCount: quantifiedBulletsCount,
    totalBulletsCount: bulletLines.length,
    metricCoveragePercent,
    scoringVersion: SCORING_VERSION,
    partialKeywords,
    negativeContextSkills: Array.from(negativeContextSet),
    skillEvidence,
    jdAnalysis: jdAnalysis
      ? {
          jobTitle: jdAnalysis.jobTitle,
          roleFamily: jdAnalysis.roleFamily,
          seniority: jdAnalysis.seniority,
          requiredSkills: jdAnalysis.requiredSkills,
          preferredSkills: jdAnalysis.preferredSkills,
          experienceYears: jdAnalysis.experienceYears,
          educationRequirement: jdAnalysis.educationRequirement,
        }
      : undefined,
    parsingQuality,
    eligibilityStatus,
    matchCategory,
    evidenceCoverage,
    suggestions,
    keywordStuffingWarnings,
    inputHashes: {
      resumeHash: computeInputHash(resumeText),
      jdHash: computeInputHash(jobDescription),
    },
  };
}

export async function scoreResume(
  resumeText: string,
  jobDescription: string,
  _scoreBefore?: number,
  _bulletImprovementsCount?: number
): Promise<ATSScore> {
  // Purely strict, deterministic score calculation based solely on real resume + JD content
  return localScore(resumeText, jobDescription);
}
