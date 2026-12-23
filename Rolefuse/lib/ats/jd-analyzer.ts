import { extractTechTerms, extractKeywords } from "./keywords";

export type RoleFamily =
  | "Frontend Developer"
  | "Backend Developer"
  | "Full Stack Developer"
  | "Java Developer"
  | "Python Developer"
  | "Software Engineer"
  | "Data Analyst"
  | "Data Scientist"
  | "Machine Learning Engineer"
  | "Generative AI Engineer"
  | "DevOps Engineer"
  | "QA Automation Engineer"
  | "Cybersecurity Analyst"
  | "General";

export interface StructuredJDAnalysis {
  jobTitle: string;
  roleFamily: RoleFamily;
  seniority: "Intern" | "Junior" | "Mid-Level" | "Senior" | "Lead/Staff" | "Unspecified";
  requiredSkills: string[];
  preferredSkills: string[];
  toolsAndTechnologies: string[];
  experienceYears: string | null;
  educationRequirement: string | null;
  responsibilities: string[];
  importantKeywords: string[];
}

const ROLE_FAMILY_PATTERNS: Array<{ family: RoleFamily; pattern: RegExp }> = [
  { family: "Generative AI Engineer", pattern: /\b(generative ai|genai|llm|large language model|rag|prompt engineer)\b/i },
  { family: "Machine Learning Engineer", pattern: /\b(machine learning|ml engineer|deep learning|pytorch|tensorflow|mlops)\b/i },
  { family: "Data Scientist", pattern: /\b(data scientist|data science|predictive modeling|statistical modeling)\b/i },
  { family: "Data Analyst", pattern: /\b(data analyst|business analyst|bi analyst|power bi|tableau|sql analyst)\b/i },
  { family: "Cybersecurity Analyst", pattern: /\b(cybersecurity|security analyst|soc analyst|siem|splunk|mitre|penetration test|infosec)\b/i },
  { family: "QA Automation Engineer", pattern: /\b(qa automation|sdet|quality assurance|selenium|playwright|cypress|test automation)\b/i },
  { family: "DevOps Engineer", pattern: /\b(devops|site reliability|sre|platform engineer|terraform|kubernetes|ci\/cd)\b/i },
  { family: "Full Stack Developer", pattern: /\b(full[\s-]?stack)\b/i },
  { family: "Frontend Developer", pattern: /\b(front[\s-]?end|ui engineer|react developer|angular developer|vue developer)\b/i },
  { family: "Java Developer", pattern: /\b(java developer|java backend|spring boot|j2ee)\b/i },
  { family: "Python Developer", pattern: /\b(python developer|python backend|django developer|fastapi)\b/i },
  { family: "Backend Developer", pattern: /\b(back[\s-]?end|server[\s-]?side|api developer)\b/i },
  { family: "Software Engineer", pattern: /\b(software engineer|software developer|sde|application developer)\b/i },
];

export function detectRoleFamily(jdText: string): RoleFamily {
  if (!jdText) return "General";
  // Prefer matching against the explicit first line (job title), then header, then full JD
  const firstLine = jdText.split(/\r?\n/).find((l) => l.trim().length > 0) || "";
  for (const { family, pattern } of ROLE_FAMILY_PATTERNS) {
    if (pattern.test(firstLine)) return family;
  }
  const headerSlice = jdText.slice(0, 500);
  for (const { family, pattern } of ROLE_FAMILY_PATTERNS) {
    if (pattern.test(headerSlice)) return family;
  }
  for (const { family, pattern } of ROLE_FAMILY_PATTERNS) {
    if (pattern.test(jdText)) return family;
  }
  return "General";
}

export function detectSeniority(jdText: string): StructuredJDAnalysis["seniority"] {
  const header = jdText.slice(0, 600);
  if (/\b(intern|internship|trainee|apprentice)\b/i.test(header)) return "Intern";
  if (/\b(staff|principal|architect|lead|director)\b/i.test(header)) return "Lead/Staff";
  if (/\b(senior|sr\.?|iii|iv)\b/i.test(header)) return "Senior";
  if (/\b(junior|jr\.?|entry[\s-]?level|fresher|associate|graduate)\b/i.test(header)) return "Junior";
  if (/\b(mid[\s-]?level|intermediate|ii)\b/i.test(header)) return "Mid-Level";
  return "Unspecified";
}

/**
 * Deterministically analyzes a Job Description into structured requirements,
 * separating Required vs Preferred skills, experience, education, and role family.
 */
export function analyzeJobDescription(jdText: string): StructuredJDAnalysis {
  const text = (jdText || "").trim();
  if (!text) {
    return {
      jobTitle: "Unspecified",
      roleFamily: "General",
      seniority: "Unspecified",
      requiredSkills: [],
      preferredSkills: [],
      toolsAndTechnologies: [],
      experienceYears: null,
      educationRequirement: null,
      responsibilities: [],
      importantKeywords: [],
    };
  }

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const titleMatch = text.match(/(?:job\s*title|position|role|title)\s*[:\-]\s*([^\n]{3,70})/i);
  const jobTitle = (titleMatch?.[1] || lines[0] || "Target Role").slice(0, 70).trim();

  const roleFamily = detectRoleFamily(text);
  const seniority = detectSeniority(text);

  // Split into preferred vs required sections if present
  const preferredSectionMatch = text.match(
    /(?:preferred|nice\s+to\s+have|bonus|good\s+to\s+have|optional|plus)\s*(?:qualifications?|skills?|requirements?)?\s*[:\n]([\s\S]{0,1500}?)(?=\n\s*(?:about|benefits|compensation|what we offer|how to apply|$))/i
  );
  const preferredText = preferredSectionMatch?.[1] || "";
  const preferredTech = new Set(extractTechTerms(preferredText).map((s) => s));

  const allTech = extractTechTerms(text);
  const requiredSkills: string[] = [];
  const preferredSkills: string[] = [];

  for (const term of allTech) {
    if (preferredTech.has(term) && !text.slice(0, Math.max(0, text.indexOf(preferredText))).toLowerCase().includes(term.toLowerCase())) {
      preferredSkills.push(term);
    } else {
      requiredSkills.push(term);
    }
  }

  const expMatch = text.match(/(\d+\s*(?:\+|to|-|–)?\s*\d*\s*(?:years?|yrs?)(?:\s+of)?\s+(?:experience|exp)?)/i);
  const eduMatch = text.match(/((?:bachelor'?s?|master'?s?|b\.?tech|m\.?tech|b\.?e\.?|b\.?s\.?|m\.?s\.?|ph\.?d|degree)\s*(?:in\s+[A-Za-z0-9\s,&\/]{3,45})?)/i);

  const responsibilities = lines
    .filter((l) => /^[•\-*]\s+/.test(l))
    .map((l) => l.replace(/^[•\-*]\s+/, "").trim())
    .slice(0, 8);

  const importantKeywords = Array.from(extractKeywords(text)).slice(0, 30);

  return {
    jobTitle,
    roleFamily,
    seniority,
    requiredSkills,
    preferredSkills,
    toolsAndTechnologies: allTech,
    experienceYears: expMatch ? expMatch[1].trim() : null,
    educationRequirement: eduMatch ? eduMatch[1].trim() : null,
    responsibilities,
    importantKeywords,
  };
}
