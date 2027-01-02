import { parseResume } from "@/lib/parser/resume-parser";

export type FieldSource =
  | "FROM_RESUME"
  | "USER_CONFIRMED"
  | "MANUALLY_EDITED"
  | "CALCULATED"
  | "NOT_PROVIDED";

export interface ExperienceEntry {
  id: string;
  title: string;
  company: string;
  employmentType: string;
  location: string;
  workMode: string;
  startDate: string; // YYYY-MM or text
  endDate: string;   // YYYY-MM or "" if current
  currentlyWorking: boolean;
  responsibilities: string;
  achievements: string;
  technologies: string;
}

export interface EducationEntry {
  id: string;
  institution: string;
  degree: string;
  fieldOfStudy: string;
  specialization: string;
  startYear: string;
  graduationYear: string;
  currentlyStudying: boolean;
  grade: string;
  gradingScale: string;
  location: string;
}

export interface CertificationEntry {
  id: string;
  name: string;
  issuer: string;
  issueDate: string;
  expiryDate: string;
  credentialId: string;
  credentialUrl: string;
}

export interface ProjectEntry {
  id: string;
  name: string;
  description: string;
  technologies: string;
  contribution: string;
  startDate: string;
  endDate: string;
  githubUrl: string;
  liveUrl: string;
  achievements: string;
}

export interface ApplicationProfile {
  // Basics
  fullName: string;
  firstName: string;
  lastName: string;
  preferredName: string;
  position: string;
  headline: string;
  email: string;
  countryCode: string;
  phone: string;
  phoneExtension: string;
  location: string;
  address: {
    line1: string;
    line2: string;
    line3: string;
    district: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
    localAddress: string;
  };
  // Links
  linkedin: string;
  github: string;
  portfolio: string;
  website: string;
  leetcode: string;
  otherLinks: string;
  // About
  summary: string;
  careerObjective: string;
  introduction: string;
  // Experience
  experience: ExperienceEntry[];
  // Education
  education: EducationEntry[];
  // Skills & Certifications
  skills: string[];
  programmingLanguages: string[];
  frameworks: string[];
  databases: string[];
  developerTools: string[];
  cloudPlatforms: string[];
  softSkills: string[];
  spokenLanguages: string[];
  languageProficiency: string;
  certifications: CertificationEntry[];
  // Projects
  projects: ProjectEntry[];
  // Work Authorization (explicit user confirmation only — NEVER inferred)
  workAuthorization: {
    country: string;
    status: string;
    legallyAuthorized: string;
    requiresSponsorshipNow: string;
    requiresSponsorshipFuture: string;
    authorizedCountries: string;
    visaType: string;
    visaExpiration: string;
    additionalDetails: string;
  };
  // Job Preferences (salary requires manual review)
  jobPreferences: {
    currentEmploymentStatus: string;
    preferredEmploymentType: string;
    preferredWorkMode: string;
    willingToRelocate: string;
    noticePeriod: string;
    earliestJoiningDate: string;
    currentAnnualSalary: string;
    expectedAnnualSalary: string;
    minimumExpectedSalary: string;
    salaryCurrency: string;
    desiredRoles: string;
    preferredDepartments: string;
    preferredIndustries: string;
    preferredLocations: string;
    relocationDistance: string;
    internationalRelocation: string;
    willingToTravel: string;
    preferredShifts: string;
  };
  // Optional manual-only About You (EXCLUDED from completion, ATS, training, and autofill)
  aboutYouOptional?: {
    gender?: string;
    raceEthnicity?: string;
    disabilityStatus?: string;
    veteranStatus?: string;
  };
  // Metadata & Provenance
  savedAnswers: Record<string, string>;
  fieldSources: Record<string, FieldSource>;
  defaultResumeId?: string;
  baseResumeFilename?: string;
  lastResumeUploadedAt?: string;
  updatedAt?: string;
}

export const SENSITIVE_QUESTION_PATTERNS: RegExp[] = [
  /\b(gender|sex|pronouns|race|ethnicity|hispanic|latino|veteran|disability|handicap|demographic|eeo|equal\s+employment)\b/i,
  /\b(ssn|social\s+security|aadhaar|pan\s+card|passport|national\s+id|driver'?s?\s+licen[cs]e)\b/i,
  /\b(citizenship|visa|work\s+authorization|sponsor(?:ship)?|legally\s+authorized|right\s+to\s+work)\b/i,
  /\b(criminal|felony|conviction|arrest|background\s+check|drug\s+test)\b/i,
  /\b(salary|compensation|expected\s+ctc|current\s+ctc|notice\s+period|expected\s+pay|desired\s+salary)\b/i,
  /\b(date\s+of\s+birth|dob|marital\s+status|religion|sexual\s+orientation)\b/i,
];

export function isSensitiveQuestion(label: string): boolean {
  return SENSITIVE_QUESTION_PATTERNS.some((rx) => rx.test(label || ""));
}

export function createEmptyApplicationProfile(email = ""): ApplicationProfile {
  return {
    fullName: "",
    firstName: "",
    lastName: "",
    preferredName: "",
    position: "",
    headline: "",
    email,
    countryCode: "",
    phone: "",
    phoneExtension: "",
    location: "",
    address: {
      line1: "",
      line2: "",
      line3: "",
      district: "",
      city: "",
      state: "",
      postalCode: "",
      country: "",
      localAddress: "",
    },
    linkedin: "",
    github: "",
    portfolio: "",
    website: "",
    leetcode: "",
    otherLinks: "",
    summary: "",
    careerObjective: "",
    introduction: "",
    experience: [],
    education: [],
    skills: [],
    programmingLanguages: [],
    frameworks: [],
    databases: [],
    developerTools: [],
    cloudPlatforms: [],
    softSkills: [],
    spokenLanguages: [],
    languageProficiency: "",
    certifications: [],
    projects: [],
    workAuthorization: {
      country: "",
      status: "",
      legallyAuthorized: "",
      requiresSponsorshipNow: "",
      requiresSponsorshipFuture: "",
      authorizedCountries: "",
      visaType: "",
      visaExpiration: "",
      additionalDetails: "",
    },
    jobPreferences: {
      currentEmploymentStatus: "",
      preferredEmploymentType: "",
      preferredWorkMode: "",
      willingToRelocate: "",
      noticePeriod: "",
      earliestJoiningDate: "",
      currentAnnualSalary: "",
      expectedAnnualSalary: "",
      minimumExpectedSalary: "",
      salaryCurrency: "",
      desiredRoles: "",
      preferredDepartments: "",
      preferredIndustries: "",
      preferredLocations: "",
      relocationDistance: "",
      internationalRelocation: "",
      willingToTravel: "",
      preferredShifts: "",
    },
    savedAnswers: {},
    fieldSources: {},
  };
}

function parseMonthYearToIndex(val: string, isEnd: boolean): number | null {
  const s = (val || "").trim();
  if (!s) return null;
  if (/^(present|current|ongoing)$/i.test(s)) {
    const now = new Date();
    return now.getFullYear() * 12 + now.getMonth() + 1;
  }
  const ym = s.match(/^((?:19|20)\d{2})-(\d{1,2})$/);
  if (ym) {
    return parseInt(ym[1], 10) * 12 + Math.max(0, Math.min(11, parseInt(ym[2], 10) - 1)) + (isEnd ? 1 : 0);
  }
  const months: Record<string, number> = {
    jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
    jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
  };
  const my = s.match(/([a-z]{3})[a-z]*\.?\s+((?:19|20)\d{2})/i);
  if (my) {
    const mIdx = months[my[1].toLowerCase()] ?? 0;
    return parseInt(my[2], 10) * 12 + mIdx + (isEnd ? 1 : 0);
  }
  const y = s.match(/\b((?:19|20)\d{2})\b/);
  if (y) {
    return parseInt(y[1], 10) * 12 + (isEnd ? 12 : 0);
  }
  return null;
}

/**
 * Calculates non-overlapping total, professional, and internship months from valid dates.
 */
export function calculateExperienceSummary(entries: ExperienceEntry[]): {
  totalMonths: number;
  professionalMonths: number;
  internshipMonths: number;
  formattedTotal: string;
} {
  const mergeSum = (list: Array<[number, number]>) => {
    if (list.length === 0) return 0;
    const sorted = [...list].sort((a, b) => a[0] - b[0]);
    const merged: Array<[number, number]> = [sorted[0]];
    for (let i = 1; i < sorted.length; i++) {
      const last = merged[merged.length - 1];
      if (sorted[i][0] <= last[1]) {
        last[1] = Math.max(last[1], sorted[i][1]);
      } else {
        merged.push(sorted[i]);
      }
    }
    return merged.reduce((sum, [s, e]) => sum + Math.max(0, e - s), 0);
  };

  const allIntervals: Array<[number, number]> = [];
  const proIntervals: Array<[number, number]> = [];
  const internIntervals: Array<[number, number]> = [];
  const nowIdx = new Date().getFullYear() * 12 + new Date().getMonth() + 1;

  for (const e of entries || []) {
    const start = parseMonthYearToIndex(e.startDate, false);
    const end = e.currentlyWorking ? nowIdx : parseMonthYearToIndex(e.endDate, true);
    if (start === null || end === null || end < start || end - start > 600) continue;
    allIntervals.push([start, end]);
    const isIntern = /intern/i.test(e.employmentType || "") || /\bintern\b/i.test(e.title || "");
    if (isIntern) internIntervals.push([start, end]);
    else proIntervals.push([start, end]);
  }

  const totalMonths = mergeSum(allIntervals);
  const yrs = Math.floor(totalMonths / 12);
  const mos = totalMonths % 12;
  const formattedTotal =
    totalMonths === 0
      ? "Not provided"
      : yrs > 0 && mos > 0
      ? `${yrs} year${yrs === 1 ? "" : "s"} ${mos} month${mos === 1 ? "" : "s"}`
      : yrs > 0
      ? `${yrs} year${yrs === 1 ? "" : "s"}`
      : `${mos} month${mos === 1 ? "" : "s"}`;

  return {
    totalMonths,
    professionalMonths: mergeSum(proIntervals),
    internshipMonths: mergeSum(internIntervals),
    formattedTotal,
  };
}

/**
 * Dynamic completion calculation — strictly EXCLUDES optional "About You" sensitive fields.
 */
export function computeProfileCompletion(profile: Partial<ApplicationProfile>): {
  percent: number;
  filledCount: number;
  totalCount: number;
  missingFields: Array<{ key: string; label: string; section: string }>;
  nextRecommended: { key: string; label: string; section: string } | null;
} {
  const checks: Array<{ key: string; label: string; section: string; ok: boolean }> = [
    { key: "fullName", label: "Full name", section: "basics", ok: Boolean(profile.fullName?.trim()) },
    { key: "headline", label: "Headline / Target role", section: "basics", ok: Boolean(profile.headline?.trim()) },
    { key: "email", label: "Email address", section: "basics", ok: Boolean(profile.email?.trim()) },
    { key: "phone", label: "Phone number", section: "basics", ok: Boolean(profile.phone?.trim()) },
    { key: "city", label: "City", section: "basics", ok: Boolean(profile.address?.city?.trim() || profile.location?.trim()) },
    { key: "country", label: "Country", section: "basics", ok: Boolean(profile.address?.country?.trim()) },
    { key: "linkedin", label: "LinkedIn URL", section: "links", ok: Boolean(profile.linkedin?.trim()) },
    { key: "github", label: "GitHub URL", section: "links", ok: Boolean(profile.github?.trim()) },
    { key: "summary", label: "Professional summary", section: "about", ok: Boolean(profile.summary?.trim()) },
    { key: "experience", label: "Work experience or internship", section: "experience", ok: (profile.experience?.length || 0) > 0 },
    { key: "education", label: "Education", section: "education", ok: (profile.education?.length || 0) > 0 },
    { key: "skills", label: "Skills", section: "skills", ok: (profile.skills?.length || 0) > 0 },
    { key: "projects", label: "Projects", section: "projects", ok: (profile.projects?.length || 0) > 0 },
    { key: "workAuth", label: "Work authorization status", section: "work-auth", ok: Boolean(profile.workAuthorization?.legallyAuthorized?.trim()) },
    { key: "workMode", label: "Preferred work mode", section: "preferences", ok: Boolean(profile.jobPreferences?.preferredWorkMode?.trim()) },
    { key: "noticePeriod", label: "Notice period", section: "preferences", ok: Boolean(profile.jobPreferences?.noticePeriod?.trim()) },
  ];

  const filledCount = checks.filter((c) => c.ok).length;
  const totalCount = checks.length;
  const missingFields = checks
    .filter((c) => !c.ok)
    .map(({ key, label, section }) => ({ key, label, section }));

  return {
    percent: Math.round((filledCount / totalCount) * 100),
    filledCount,
    totalCount,
    missingFields,
    nextRecommended: missingFields[0] || null,
  };
}

export function buildApplicationProfileFromResume(
  resumeText: string,
  fallbackEmail = "",
  filename?: string
): ApplicationProfile {
  const base = createEmptyApplicationProfile(fallbackEmail);
  if (!resumeText?.trim()) return base;

  const parsed = parseResume(resumeText);
  const fullName = (parsed.name || "").trim();
  const nameParts = fullName.split(/\s+/).filter(Boolean);
  const firstName = nameParts[0] || "";
  const lastName = nameParts.length > 1 ? nameParts.slice(1).join(" ") : "";

  // Strictly extract email, phone (+ country code), and links directly from resumeText
  // so phone numbers NEVER leak into the email field or vice-versa.
  const emailMatch = resumeText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const rawEmailContact = parsed.contacts.find((c) => c.type === "email")?.text || "";
  const email =
    emailMatch?.[0]?.trim() ||
    (rawEmailContact.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/)?.[0] || "") ||
    fallbackEmail ||
    "";

  // Extract phone strictly outside email addresses and avoid 4-digit year ranges
  const textWithoutEmails = resumeText.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, " ");
  const phoneMatch = textWithoutEmails.match(
    /(?:^|[^\d])(\+\d{1,3})?[\s.-]*(?:\(?(\d{3,5})\)?[\s.-]*)?(\d{3,5})[\s.-]*(\d{4,5})(?!\d)/
  );
  let countryCode = "";
  let phone = "";
  if (phoneMatch) {
    const candidateDigits = `${phoneMatch[2] || ""}${phoneMatch[3] || ""}${phoneMatch[4] || ""}`.replace(/\D/g, "");
    if (candidateDigits.length >= 10 && candidateDigits.length <= 12) {
      countryCode = phoneMatch[1] || (candidateDigits.length === 10 ? "+91" : "");
      phone = candidateDigits.slice(-10);
    }
  }
  if (!phone) {
    const rawPhone = (parsed.contacts.find((c) => c.type === "phone")?.text || "").replace(/[a-zA-Z@._%+-]/g, "");
    const digits = rawPhone.replace(/\D/g, "");
    if (digits.length >= 10) {
      phone = digits.slice(-10);
      if (digits.length > 10 && digits.length <= 13) {
        countryCode = `+${digits.slice(0, digits.length - 10)}`;
      }
    }
  }

  const ensureHttps = (u: string) =>
    !u ? "" : /^https?:\/\//i.test(u) ? u : `https://${u.replace(/^\/+/, "")}`;

  const linkedinMatch = resumeText.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[a-zA-Z0-9_%\-]+\/?/i);
  const githubMatch = resumeText.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[a-zA-Z0-9_\-]+\/?/i);

  const linkedin = ensureHttps(
    linkedinMatch?.[0] ||
      parsed.contacts.find((c) => c.type === "linkedin")?.url ||
      parsed.contacts.find((c) => c.type === "linkedin")?.text ||
      ""
  );
  const github = ensureHttps(
    githubMatch?.[0] ||
      parsed.contacts.find((c) => c.type === "github")?.url ||
      parsed.contacts.find((c) => c.type === "github")?.text ||
      ""
  );
  const portfolio = ensureHttps(
    parsed.contacts.find((c) => c.type === "portfolio")?.url ||
      parsed.contacts.find((c) => c.type === "portfolio")?.text ||
      ""
  );

  const skillItems = Array.from(
    new Set(
      parsed.skills
        .flatMap((s) => (s.skills || "").split(/[,|]+/))
        .map((x) => x.trim())
        .filter((x) => x.length >= 2)
    )
  ).slice(0, 60);

  const experience: ExperienceEntry[] = parsed.experience.map((e, i) => {
    const parts = (e.dateRange || "").split(/\s*[-–—to]+\s*/i);
    const startDate = parts[0]?.trim() || "";
    const endRaw = parts[1]?.trim() || "";
    const currentlyWorking = /present|current|ongoing/i.test(endRaw);
    return {
      id: `exp_${i + 1}`,
      title: e.title || "",
      company: e.company || "",
      employmentType: /intern/i.test(e.title || "") ? "Internship" : "",
      location: "",
      workMode: "",
      startDate,
      endDate: currentlyWorking ? "" : endRaw,
      currentlyWorking,
      responsibilities: (e.bullets || []).join("\n"),
      achievements: "",
      technologies: e.techTags || "",
    };
  });

  const splitDegreeAndField = (raw: string): { degree: string; fieldOfStudy: string } => {
    const cleaned = String(raw || "").replace(/\s+/g, " ").trim();
    if (!cleaned) return { degree: "", fieldOfStudy: "" };

    // 1. "B.Tech in Computer Science and Engineering"
    const inMatch = cleaned.match(/^(.+?)\s+(?:in|of)\s+(.+)$/i);
    if (inMatch && !/^bachelor|master|doctor$/i.test(inMatch[1].trim())) {
      return { degree: inMatch[1].trim(), fieldOfStudy: inMatch[2].trim() };
    }

    // 2. "B.Tech (Computer Science and Engineering)" / "Intermediate (MPC)"
    const parenMatch = cleaned.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
    if (parenMatch) {
      return { degree: parenMatch[1].trim(), fieldOfStudy: parenMatch[2].trim() };
    }

    // 3. "B.Tech - CSE" / "Bachelor of Technology – Computer Science"
    const dashMatch = cleaned.match(/^(.+?)\s*[-–—|,:]\s*(.+)$/);
    if (dashMatch && dashMatch[1].trim().length >= 2 && dashMatch[2].trim().length >= 2) {
      return { degree: dashMatch[1].trim(), fieldOfStudy: dashMatch[2].trim() };
    }

    // 4. "B.Tech Computer Science and Engineering" / "B.Sc Data Science"
    const knownPrefix = cleaned.match(
      /^(B\.?\s*Tech|M\.?\s*Tech|B\.?\s*E\.?|M\.?\s*E\.?|B\.?\s*Sc\.?|M\.?\s*Sc\.?|B\.?\s*Com\.?|M\.?\s*Com\.?|B\.?\s*A\.?|M\.?\s*A\.?|BCA|MCA|BBA|MBA|Ph\.?\s*D\.?|Bachelor\s+of\s+[A-Za-z]+|Master\s+of\s+[A-Za-z]+|Intermediate|Diploma)\s+(.+)$/i
    );
    if (knownPrefix) {
      return { degree: knownPrefix[1].trim(), fieldOfStudy: knownPrefix[2].trim() };
    }

    return { degree: cleaned, fieldOfStudy: "" };
  };

  const education: EducationEntry[] = parsed.education.map((ed, i) => {
    const yrParts = (ed.yearOrDates || "").split(/\s*[-–—to]+\s*/i);
    const { degree, fieldOfStudy } = splitDegreeAndField(ed.degree || "");
    return {
      id: `edu_${i + 1}`,
      institution: ed.institution || "",
      degree,
      fieldOfStudy,
      specialization: "",
      startYear: yrParts.length > 1 ? yrParts[0].trim() : "",
      graduationYear: (yrParts.length > 1 ? yrParts[1] : yrParts[0] || "").trim(),
      currentlyStudying: /present|current|ongoing/i.test(ed.yearOrDates || ""),
      grade: ed.grade || "",
      gradingScale: "",
      location: "",
    };
  });

  const projects: ProjectEntry[] = parsed.projects.map((p, i) => ({
    id: `proj_${i + 1}`,
    name: p.name || "",
    description: (p.bullets || []).join("\n"),
    technologies: p.techStack || "",
    contribution: "",
    startDate: "",
    endDate: p.year || "",
    githubUrl: "",
    liveUrl: "",
    achievements: "",
  }));

  const certifications: CertificationEntry[] = parsed.certifications
    .map((c, i) => ({
      id: `cert_${i + 1}`,
      name: (c.title || c.raw || "").trim(),
      issuer: c.issuer || "",
      issueDate: c.year || "",
      expiryDate: "",
      credentialId: "",
      credentialUrl: "",
    }))
    .filter((c) => c.name.length > 0);

  const sources: Record<string, FieldSource> = {};
  const mark = (key: string, val: any) => {
    const hasVal = Array.isArray(val) ? val.length > 0 : Boolean(val && String(val).trim());
    sources[key] = hasVal ? "FROM_RESUME" : "NOT_PROVIDED";
  };
  mark("fullName", fullName);
  mark("firstName", firstName);
  mark("lastName", lastName);
  mark("headline", parsed.role);
  mark("email", email);
  mark("phone", phone);
  mark("linkedin", linkedin);
  mark("github", github);
  mark("portfolio", portfolio);
  mark("summary", parsed.summary);
  mark("skills", skillItems);
  mark("experience", experience);
  mark("education", education);
  mark("projects", projects);
  mark("certifications", certifications);

  return {
    ...base,
    fullName,
    firstName,
    lastName,
    headline: parsed.role || "",
    email,
    countryCode,
    phone,
    linkedin,
    github,
    portfolio,
    summary: parsed.summary || "",
    skills: skillItems,
    experience,
    education,
    projects,
    certifications,
    fieldSources: sources,
    baseResumeFilename: filename,
    lastResumeUploadedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}
