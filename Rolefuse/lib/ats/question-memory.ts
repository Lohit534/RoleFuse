import { isConfirmedUserAnswer } from "@/lib/resume/fact-validator";

export type AnswerProvenance =
  | "USER_CONFIRMED"
  | "ORIGINAL_RESUME"
  | "CALCULATED"
  | "AI_REPHRASED";

export type SemanticQuestionId =
  | "project_technology_stack"
  | "skill_usage_evidence"
  | "project_duration"
  | "achievement_metric"
  | "employment_dates"
  | "employer_name"
  | "placeholder_metric";

export interface VerifiedAnswerRecord {
  userId: string;
  resumeHash: string;
  jdHash: string;
  questionId: SemanticQuestionId | string;
  answer: string;
  answerSource: AnswerProvenance;
  timestamp: string;
  targetContext?: string;
  askedSkills?: string[];
  confirmedSkills?: string[];
  resumeSnapshot?: string;
}

export interface MemoryQuestionInput {
  id: string;
  field?: string;
  category?: string;
  question: string;
  hint?: string;
  originalBullet?: string;
  contextTitle?: string;
  contextSubtitle?: string;
  askedSkills?: string[];
  answerOptions?: string[];
}

export interface ConflictNotice {
  questionId: string;
  targetContext?: string;
  previousAnswer: string;
  reason: string;
}

export interface MemoryResolutionResult<T extends MemoryQuestionInput> {
  questionsToAsk: T[];
  reusedAnswers: Record<string, string>;
  conflicts: ConflictNotice[];
}

const RESUME_SCOPED_QUESTION_IDS = new Set<string>([
  "project_technology_stack",
  "project_duration",
  "achievement_metric",
  "employment_dates",
  "employer_name",
  "placeholder_metric",
]);

/**
 * Normalizes text consistently across server and client before hashing.
 */
export function normalizeForHash(text: string): string {
  return (text || "")
    .toLowerCase()
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

/**
 * Deterministic 128-bit hex content hash (isomorphic: works in Node & browser).
 */
export function computeContentHash(text: string): string {
  const norm = normalizeForHash(text);
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  let h3 = 0x85ebca6b;
  let h4 = 0xc2b2ae35;
  for (let i = 0; i < norm.length; i++) {
    const c = norm.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
    h3 = Math.imul(h3 ^ (c * 31), 0xc2b2ae35) >>> 0;
    h4 = Math.imul(h4 ^ ((c << 3) ^ i), 0x27d4eb2f) >>> 0;
  }
  return [h1, h2, h3, h4].map((h) => h.toString(16).padStart(8, "0")).join("");
}

/**
 * Computes line/token Jaccard similarity between two resumes (0..1)
 * to distinguish an updated version of the same resume (Scenario D)
 * from a completely different resume (Scenario C).
 */
export function computeResumeSimilarity(prevText: string, nextText: string): number {
  const tokenize = (t: string) =>
    new Set(
      normalizeForHash(t)
        .split(/[^a-z0-9+#.]+/)
        .filter((w) => w.length >= 3)
    );
  const a = tokenize(prevText);
  const b = tokenize(nextText);
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const tok of a) {
    if (b.has(tok)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Only USER_CONFIRMED, ORIGINAL_RESUME, and CALCULATED facts may be reused.
 * AI_REPHRASED wording must never be promoted into verified factual evidence.
 */
export function isVerifiedReusableSource(source: AnswerProvenance | string): boolean {
  return source === "USER_CONFIRMED" || source === "ORIGINAL_RESUME" || source === "CALCULATED";
}

function getDedupeKey(q: MemoryQuestionInput): string {
  const qid = q.id || "general";
  if (qid === "achievement_metric" || qid === "placeholder_metric") {
    const ctx = (q.originalBullet || q.contextTitle || q.field || "").trim().toLowerCase();
    return `${qid}::${ctx}`;
  }
  return qid;
}

/**
 * Extracts technical skill tokens mentioned in a user answer for cross-JD reuse.
 */
export function extractConfirmedSkillsFromAnswer(answer: string, askedSkills?: string[]): string[] {
  const lower = (answer || "").toLowerCase();
  const matched: string[] = [];
  if (Array.isArray(askedSkills)) {
    for (const s of askedSkills) {
      if (s && lower.includes(s.toLowerCase())) {
        matched.push(s.toLowerCase());
      }
    }
  }
  // If user gave a general affirmative answer ("used in capstone project") without naming a single skill
  // and only 1 skill was asked, associate that skill
  if (matched.length === 0 && Array.isArray(askedSkills) && askedSkills.length === 1 && isConfirmedUserAnswer(answer)) {
    matched.push(askedSkills[0].toLowerCase());
  }
  return matched;
}

/**
 * Detects whether an updated resume contradicts a previously stored answer
 * (e.g., user changed dates or company in the updated resume).
 */
export function detectResumeConflict(
  record: VerifiedAnswerRecord,
  currentResumeText: string
): ConflictNotice | null {
  if (!record.resumeSnapshot || !currentResumeText) return null;
  const ansNorm = normalizeForHash(record.answer);
  const currNorm = normalizeForHash(currentResumeText);

  if (record.questionId === "employment_dates" || record.questionId === "project_duration") {
    const prevYears: string[] = ansNorm.match(/\b(?:19|20)\d{2}\b/g) || [];
    const targetSection =
      record.questionId === "employment_dates"
        ? currNorm.match(/(?:experience|work experience|internships?)[\s\S]*?(?=(?:education|projects?|skills|$))/i)?.[0] || ""
        : currNorm.match(/(?:projects?|academic projects?)[\s\S]*?(?=(?:education|experience|skills|$))/i)?.[0] || "";

    const currYears: string[] = targetSection.match(/\b(?:19|20)\d{2}\b/g) || [];
    if (prevYears.length > 0 && currYears.length > 0) {
      const hasAnyOverlap = prevYears.some((y) => currYears.includes(y));
      if (!hasAnyOverlap) {
        return {
          questionId: record.questionId,
          targetContext: record.targetContext,
          previousAnswer: record.answer,
          reason: `Updated resume contains different years (${currYears.join(", ")}) than previous answer (${record.answer}).`,
        };
      }
    }
  }

  return null;
}

/**
 * Deduplicates candidate questions and resolves them against stored verified answers
 * across Scenarios A, B, C, and D.
 */
export function resolveQuestionsWithMemory<T extends MemoryQuestionInput>(params: {
  userId: string;
  resumeText: string;
  jobDescription: string;
  candidateQuestions: T[];
  storedRecords: VerifiedAnswerRecord[];
}): MemoryResolutionResult<T> {
  const { userId, resumeText, jobDescription, candidateQuestions, storedRecords } = params;
  const resumeHash = computeContentHash(resumeText);
  const jdHash = computeContentHash(jobDescription);

  // Deduplicate incoming candidate questions by stable semantic key
  const seenKeys = new Set<string>();
  const dedupedQuestions: T[] = [];
  for (const q of candidateQuestions) {
    const key = getDedupeKey(q);
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      dedupedQuestions.push(q);
    }
  }

  // Strictly isolate records by userId, verified provenance, and confirmed answer
  const validRecords = (storedRecords || []).filter(
    (r) =>
      r.userId === userId &&
      isVerifiedReusableSource(r.answerSource) &&
      isConfirmedUserAnswer(r.answer)
  );

  const reusedAnswers: Record<string, string> = {};
  const conflicts: ConflictNotice[] = [];
  const questionsToAsk: T[] = [];

  for (const q of dedupedQuestions) {
    const qContext = (q.originalBullet || q.contextTitle || "").trim().toLowerCase();

    // 1. Scenario A: Exact Same Resume + Same JD
    const exactMatch = validRecords.find(
      (r) =>
        r.resumeHash === resumeHash &&
        r.jdHash === jdHash &&
        r.questionId === q.id &&
        (!qContext || !r.targetContext || r.targetContext.toLowerCase() === qContext)
    );
    if (exactMatch) {
      reusedAnswers[q.field || q.id] = exactMatch.answer;
      continue;
    }

    // 2. Scenario B: Same Resume + Different JD
    if (RESUME_SCOPED_QUESTION_IDS.has(q.id)) {
      const sameResumeMatch = validRecords.find(
        (r) =>
          r.resumeHash === resumeHash &&
          r.questionId === q.id &&
          (!qContext || !r.targetContext || r.targetContext.toLowerCase() === qContext)
      );
      if (sameResumeMatch) {
        reusedAnswers[q.field || q.id] = sameResumeMatch.answer;
        continue;
      }
    }

    // 2b. Scenario B for skill_usage_evidence: reuse previously confirmed skills for the same resume
    if (q.id === "skill_usage_evidence") {
      const sameResumeSkillRecords = validRecords.filter(
        (r) => r.resumeHash === resumeHash && r.questionId === "skill_usage_evidence"
      );
      if (sameResumeSkillRecords.length > 0) {
        const confirmedSkillSet = new Set<string>();
        const combinedAnswers: string[] = [];
        for (const rec of sameResumeSkillRecords) {
          combinedAnswers.push(rec.answer);
          const skills = rec.confirmedSkills?.length
            ? rec.confirmedSkills
            : extractConfirmedSkillsFromAnswer(rec.answer, rec.askedSkills);
          for (const s of skills) confirmedSkillSet.add(s.toLowerCase());
        }

        const asked = q.askedSkills || [];
        const remainingSkills = asked.filter((s) => !confirmedSkillSet.has(s.toLowerCase()));

        if (asked.length > 0 && remainingSkills.length === 0) {
          // Every skill needed by this new JD was already verified on this resume
          reusedAnswers[q.field || q.id] = combinedAnswers.join("; ");
          continue;
        }

        if (asked.length > 0 && remainingSkills.length < asked.length) {
          // Only ask about genuinely new missing skills
          reusedAnswers[`${q.field || q.id}_verified`] = combinedAnswers.join("; ");
          const updatedQ: T = {
            ...q,
            askedSkills: remainingSkills,
            contextSubtitle: remainingSkills.join(", "),
            question: `The target job also asks for ${remainingSkills.join(", ")}. Where have you used any of these?`,
            hint: `Example: Used ${remainingSkills[0]} in a college project (or click Skip if none)`,
          };
          questionsToAsk.push(updatedQ);
          continue;
        }
      }
    }

    // 3. Scenario C vs Scenario D: Different Resume vs Updated Resume
    const priorDifferentHashRecords = validRecords.filter(
      (r) =>
        r.resumeHash !== resumeHash &&
        r.questionId === q.id &&
        (!qContext || !r.targetContext || r.targetContext.toLowerCase() === qContext)
    );

    let reusedFromUpdate = false;
    for (const prev of priorDifferentHashRecords) {
      if (!prev.resumeSnapshot) continue; // Cannot verify similarity -> Scenario C (treat as different resume)
      const sim = computeResumeSimilarity(prev.resumeSnapshot, resumeText);
      if (sim < 0.55) {
        // Scenario C: Different resume -> do NOT reuse blindly
        continue;
      }
      // Scenario D: Updated resume -> check for contradiction before reusing
      const conflict = detectResumeConflict(prev, resumeText);
      if (conflict) {
        conflicts.push(conflict);
        break;
      }
      reusedAnswers[q.field || q.id] = prev.answer;
      reusedFromUpdate = true;
      break;
    }

    if (reusedFromUpdate) {
      continue;
    }

    questionsToAsk.push(q);
  }

  return { questionsToAsk, reusedAnswers, conflicts };
}

// ── Server-side per-user memory cache + concurrent request coalescing ─────────
const userMemoryStore = new Map<string, VerifiedAnswerRecord[]>();
const inFlightRequests = new Map<string, Promise<any>>();

export function getInMemoryAnswers(userId: string): VerifiedAnswerRecord[] {
  return userMemoryStore.get(userId) || [];
}

export function saveVerifiedAnswersInMemory(
  userId: string,
  newRecords: VerifiedAnswerRecord[]
): VerifiedAnswerRecord[] {
  const existing = userMemoryStore.get(userId) || [];
  const merged = [...existing];
  for (const rec of newRecords) {
    if (!isVerifiedReusableSource(rec.answerSource) || !isConfirmedUserAnswer(rec.answer)) {
      continue;
    }
    const idx = merged.findIndex(
      (e) =>
        e.userId === rec.userId &&
        e.resumeHash === rec.resumeHash &&
        e.jdHash === rec.jdHash &&
        e.questionId === rec.questionId &&
        (e.targetContext || "") === (rec.targetContext || "")
    );
    if (idx >= 0) {
      merged[idx] = rec;
    } else {
      merged.push(rec);
    }
  }
  const capped = merged.slice(-100);
  userMemoryStore.set(userId, capped);
  return capped;
}

export function clearUserMemoryForTest(userId: string): void {
  userMemoryStore.delete(userId);
}

/**
 * Coalesces concurrent pre-check requests for the exact same user + resume + JD
 * so multiple simultaneous requests do not duplicate detection work.
 */
export async function coalesceConcurrentRequest<T>(
  userId: string,
  resumeText: string,
  jobDescription: string,
  fn: () => Promise<T>
): Promise<T> {
  const key = `${userId}:${computeContentHash(resumeText)}:${computeContentHash(jobDescription)}`;
  const existing = inFlightRequests.get(key);
  if (existing) {
    return existing as Promise<T>;
  }
  const promise = fn().finally(() => {
    inFlightRequests.delete(key);
  });
  inFlightRequests.set(key, promise);
  return promise;
}

/**
 * Best-effort load of verified answers from existing DataPreferences.styleProfile
 * (no DB migration required).
 */
export async function loadUserAnswerMemory(admin: any, userId: string): Promise<VerifiedAnswerRecord[]> {
  const cached = getInMemoryAnswers(userId);
  if (!admin || !userId || userId === "guest") return cached;
  try {
    const { data: row } = await admin
      .from("DataPreferences")
      .select("styleProfile")
      .eq("userId", userId)
      .maybeSingle();
    const dbRecords = row?.styleProfile?.verifiedAnswerMemory;
    if (Array.isArray(dbRecords) && dbRecords.length > 0) {
      return saveVerifiedAnswersInMemory(userId, dbRecords);
    }
  } catch {
    // Fallback to in-memory store
  }
  return cached;
}

/**
 * Best-effort persistence of verified answers into existing DataPreferences.styleProfile
 * without modifying DB schema.
 */
export async function persistUserAnswerMemory(
  admin: any,
  userId: string,
  records: VerifiedAnswerRecord[]
): Promise<void> {
  const merged = saveVerifiedAnswersInMemory(userId, records);
  if (!admin || !userId || userId === "guest") return;
  try {
    const { data: row } = await admin
      .from("DataPreferences")
      .select("styleProfile")
      .eq("userId", userId)
      .maybeSingle();
    const nextStyleProfile = {
      ...(row?.styleProfile && typeof row.styleProfile === "object" ? row.styleProfile : {}),
      verifiedAnswerMemory: merged.slice(-50),
    };
    await admin
      .from("DataPreferences")
      .upsert(
        {
          userId,
          styleProfile: nextStyleProfile,
          updatedAt: new Date().toISOString(),
        },
        { onConflict: "userId" }
      );
  } catch {
    // In-memory store remains active if DB write is unavailable
  }
}
