"use client";

import React, { useEffect, useState, useRef } from "react";
import { Check, FileText, ArrowRight } from "lucide-react";
import {
  computeContentHash,
  extractConfirmedSkillsFromAnswer,
  resolveQuestionsWithMemory,
  type VerifiedAnswerRecord,
} from "@/lib/ats/question-memory";
import { isConfirmedUserAnswer } from "@/lib/resume/fact-validator";

const STEPS = [
  { id: 1, label: "Reading your resume" },
  { id: 2, label: "Parsing the job description" },
  { id: 3, label: "Finding your strongest stories" },
  { id: 4, label: "Rewriting your experience section" },
  { id: 5, label: "Aligning to ATS keywords" },
  { id: 6, label: "Polishing the output" },
  { id: 7, label: "Almost ready" },
];

const FUN_FACTS = [
  "Did you know: recruiters spend about 7 seconds on the first pass of a resume",
  "Did you know: over 75% of resumes are rejected by ATS before a human reads them",
  "Did you know: resumes with quantified metrics are 40% more likely to get callbacks",
  "Did you know: aligning keywords with the job description boosts interview match by 60%",
  "Did you know: single-column resumes parse 3x more accurately in enterprise ATS systems",
];

interface MissingQuestion {
  id?: string;
  questionId?: string;
  field: string;
  section?: string;
  question: string;
  hint?: string;
  originalBullet?: string;
  contextTitle?: string;
  contextSubtitle?: string;
  askedSkills?: string[];
}

interface OptimizingProgressProps {
  onComplete: (result: any) => void;
  onError?: (error: string) => void;
  resumeText: string;
  jobDescription: string;
  instructions?: string;
  lengthOption?: string;
}

const STEP_CEILINGS: Record<number, number> = {
  1: 18,
  2: 34,
  3: 48,
  4: 80,
  5: 89,
  6: 96,
  7: 99,
};

const STEP_FLOORS: Record<number, number> = {
  1: 8,
  2: 20,
  3: 36,
  4: 52,
  5: 82,
  6: 92,
  7: 98,
};

const MEMORY_STORAGE_KEY = "rolefuse_verified_answer_memory_v2";

function getClientMemoryRecords(): VerifiedAnswerRecord[] {
  try {
    const raw = typeof window !== "undefined" && localStorage.getItem(MEMORY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch {}
  return [];
}

function saveClientMemoryRecords(
  questions: MissingQuestion[],
  newAnswers: Record<string, string>,
  resumeText: string,
  jobDescription: string
): void {
  try {
    const resumeHash = computeContentHash(resumeText);
    const jdHash = computeContentHash(jobDescription);
    const ts = new Date().toISOString();
    const snapshot = (resumeText || "").slice(0, 4000);
    const existing = getClientMemoryRecords();
    const next = [...existing];

    for (const [fieldKey, rawVal] of Object.entries(newAnswers)) {
      if (typeof rawVal !== "string" || !isConfirmedUserAnswer(rawVal)) continue;
      const val = rawVal.trim();
      const matchedQ = questions.find((q) => q.field === fieldKey || q.questionId === fieldKey || q.id === fieldKey);
      const qId = matchedQ?.questionId || matchedQ?.id || fieldKey;
      const targetContext = (matchedQ?.originalBullet || matchedQ?.contextTitle || fieldKey).trim();
      const rec: VerifiedAnswerRecord = {
        userId: "client_local",
        resumeHash,
        jdHash,
        questionId: qId,
        answer: val,
        answerSource: "USER_CONFIRMED",
        timestamp: ts,
        targetContext,
        askedSkills: matchedQ?.askedSkills,
        confirmedSkills: qId === "skill_usage_evidence" ? extractConfirmedSkillsFromAnswer(val, matchedQ?.askedSkills) : undefined,
        resumeSnapshot: snapshot,
      };
      const idx = next.findIndex(
        (r) =>
          r.resumeHash === rec.resumeHash &&
          r.jdHash === rec.jdHash &&
          r.questionId === rec.questionId &&
          (r.targetContext || "") === (rec.targetContext || "")
      );
      if (idx >= 0) next[idx] = rec;
      else next.push(rec);
    }

    localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(next.slice(-80)));
  } catch {}
}

/** Filter questions using full resume+JD memory (Scenarios A, B, C, D) */
function filterQuestionsWithClientMemory(
  questions: MissingQuestion[],
  resumeText: string,
  jobDescription: string
) {
  const normalized = questions.map((q) => ({
    ...q,
    id: q.questionId || q.id || q.field,
  }));
  return resolveQuestionsWithMemory({
    userId: "client_local",
    resumeText,
    jobDescription,
    candidateQuestions: normalized,
    storedRecords: getClientMemoryRecords(),
  });
}

export default function OptimizingProgress({
  onComplete,
  onError,
  resumeText,
  jobDescription,
  instructions = "",
  lengthOption = "Auto-detect",
}: OptimizingProgressProps) {
  const [steps, setSteps] = useState<
    { id: number; status: "pending" | "running" | "done"; duration?: string }[]
  >(STEPS.map((s, idx) => ({ id: s.id, status: idx === 0 ? "running" : "pending" })));
  const [currentStepId, setCurrentStepId] = useState(1);
  const [progress, setProgress] = useState(8);
  const [funFact, setFunFact] = useState(FUN_FACTS[0]);

  // Interactive Q&A state (styled matching user Image 2 card modal)
  const [awaitingInput, setAwaitingInput] = useState(false);
  const awaitingInputRef = useRef(false);
  const [missingQuestions, setMissingQuestions] = useState<MissingQuestion[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [userAnswers, setUserAnswers] = useState<Record<string, string>>({});
  const [isApplying, setIsApplying] = useState(false);

  const isMountedRef = useRef(true);
  const currentStepRef = useRef<number>(1);
  const backendResultRef = useRef<any>(null);
  const backendStepDoneRef = useRef<Record<number, boolean>>({});
  const stepTimerRef = useRef<NodeJS.Timeout | null>(null);
  const stepStartTimesRef = useRef<Record<number, number>>({ 1: Date.now() });

  const finishOptimization = (result: any) => {
    setProgress(100);
    const now = Date.now();
    setSteps((prev) =>
      prev.map((s) => {
        const start = stepStartTimesRef.current[s.id];
        const calculatedDuration = start ? `${Math.max(0.8, (now - start) / 1000).toFixed(1)}s` : "1.8s";
        return {
          ...s,
          status: "done",
          duration: s.duration && s.duration !== "running..." ? s.duration : calculatedDuration,
        };
      })
    );
    setTimeout(() => {
      if (isMountedRef.current) onComplete(result);
    }, 450);
  };

  const syncBackendStep = (stepNum: number, status: "running" | "done") => {
    if (!isMountedRef.current || awaitingInputRef.current) return;
    const now = Date.now();
    const prevStep = currentStepRef.current;

    // CRITICAL: Never let a stale/out-of-order SSE event regress the UI step counter.
    // If the timer-driven UI has already advanced past this backend step, only mark
    // earlier steps as "done" — never move currentStepId backward or reset future steps.
    const effectiveStep = Math.max(stepNum, prevStep);
    if (stepNum >= prevStep) {
      currentStepRef.current = stepNum;
      setCurrentStepId(stepNum);
    }

    if (!stepStartTimesRef.current[stepNum]) {
      stepStartTimesRef.current[stepNum] = now;
    }

    const stepTargets: Record<number, number> = {
      1: 15,
      2: 28,
      3: 42,
      4: 64,
      5: 80,
      6: 91,
      7: 96,
    };
    const target = stepTargets[stepNum] || Math.min(96, stepNum * 13);
    setProgress((prev) => Math.max(prev, target));

    setSteps((prev) =>
      prev.map((s) => {
        // Always keep steps that are already "done" as done — never regress a green tick
        if (s.status === "done") return s;

        if (s.id < stepNum) {
          const sStart = stepStartTimesRef.current[s.id];
          const dur = s.duration && s.duration !== "running..." && !s.duration.endsWith("..")
            ? s.duration
            : (sStart ? `${Math.max(1.0, (now - sStart) / 1000).toFixed(1)}s` : "2.4s");
          return { ...s, status: "done", duration: dur };
        }
        if (s.id === stepNum) return { ...s, status };
        // Only mark future steps as pending if we haven't already passed them
        if (s.id > effectiveStep) return { ...s, status: "pending" };
        return s;
      })
    );
  };

  const advanceToNext = (fromStep: number) => {
    if (!isMountedRef.current || awaitingInputRef.current) return;

    const next = fromStep + 1;
    const now = Date.now();
    const fromStart = stepStartTimesRef.current[fromStep] || now;
    const accurateDuration = `${Math.max(1.0, (now - fromStart) / 1000).toFixed(1)}s`;

    if (next > 7) {
      // Step 7 has completed running!
      if (backendResultRef.current) {
        finishOptimization(backendResultRef.current);
      } else {
        // Wait on Step 7 in running state until backend arrives (generous 120s safety window)
        let waited = 0;
        const interval = setInterval(() => {
          waited += 300;
          if (!isMountedRef.current) {
            clearInterval(interval);
            return;
          }
          if (backendResultRef.current) {
            clearInterval(interval);
            finishOptimization(backendResultRef.current);
            return;
          }
          if (waited >= 120000) {
            clearInterval(interval);
            if (isMountedRef.current && onError) {
              onError("Optimization timed out. Please try again.");
            }
          }
        }, 300);
      }
      return;
    }

    stepStartTimesRef.current[next] = now;

    setSteps((prev) =>
      prev.map((s) => {
        if (s.id === fromStep) return { ...s, status: "done", duration: accurateDuration };
        if (s.id === next) return { ...s, status: "running", duration: "0.1s" };
        return s;
      })
    );

    currentStepRef.current = next;
    setCurrentStepId(next);

    // Realistic slow pacing so the user can easily follow each step
    const stepDelays: Record<number, number> = {
      2: 3200,
      3: 3600,
      4: 4200,
      5: 7200, // Experience rewrite is the heaviest step
      6: 4500,
      7: 3800,
    };
    const delay = stepDelays[next] || 3500;
    stepTimerRef.current = setTimeout(() => {
      advanceToNext(next);
    }, delay);
  };

  // 1. Continuous slow smooth progress & live stopwatch ticking per step
  useEffect(() => {
    isMountedRef.current = true;
    stepStartTimesRef.current[1] = Date.now();

    let factIndex = 0;
    const factInterval = setInterval(() => {
      factIndex = (factIndex + 1) % FUN_FACTS.length;
      setFunFact(FUN_FACTS[factIndex]);
    }, 4500);

    // Live stopwatch: ticks accurate elapsed seconds for the currently running step
    const liveStopwatchInterval = setInterval(() => {
      if (awaitingInputRef.current) return;
      const curStep = currentStepRef.current;
      const startTime = stepStartTimesRef.current[curStep];
      if (!startTime) return;
      const elapsedSec = ((Date.now() - startTime) / 1000).toFixed(1) + "s";
      setSteps((prev) =>
        prev.map((s) => (s.id === curStep && s.status === "running" ? { ...s, duration: elapsedSec } : s))
      );
    }, 120);

    // Paced progress strictly connected to the active step's floor & ceiling
    const slowProgressInterval = setInterval(() => {
      if (awaitingInputRef.current) return;
      const curStep = currentStepRef.current;
      const floor = STEP_FLOORS[curStep] ?? 8;
      const ceiling = STEP_CEILINGS[curStep] ?? 96;
      setProgress((prev) => {
        const base = Math.max(prev, floor);
        if (base < ceiling) {
          const increment = base < 40 ? 0.9 : base < 75 ? 0.6 : 0.35;
          return Math.min(ceiling, base + increment);
        }
        return base;
      });
    }, 450);

    // Start Step 1 running, then advance to Step 2
    stepTimerRef.current = setTimeout(() => {
      advanceToNext(1);
    }, 3200);

    return () => {
      isMountedRef.current = false;
      clearInterval(factInterval);
      clearInterval(liveStopwatchInterval);
      clearInterval(slowProgressInterval);
      if (stepTimerRef.current) clearTimeout(stepTimerRef.current);
    };
  }, []);

  // ── PHASE 1: Detection pass ───────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    const abortCtrl = new AbortController();
    // Hard 120s timeout — surface error clearly instead of hanging forever
    const hardTimeout = setTimeout(() => {
      if (!backendResultRef.current && !awaitingInputRef.current) {
        abortCtrl.abort();
        if (isMountedRef.current && onError) {
          onError("Optimization is taking too long. Please try again.");
        }
      }
    }, 120000);

    const startPipeline = async () => {
      try {
        const res = await fetch("/api/optimize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: abortCtrl.signal,
          body: JSON.stringify({
            resumeText,
            jobDescription,
            instructions,
            lengthOption,
          }),
        });

        if (!res.ok) {
          const errJson = await res.json().catch(() => null);
          throw new Error(errJson?.error || errJson?.message || `Optimization failed (HTTP ${res.status}).`);
        }

        if (!res.body) throw new Error("No response body from optimization service.");

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let handledTerminal = false;

        const processLine = (line: string): boolean => {
          if (!line.startsWith("data: ")) return false;
          try {
            const jsonStart = line.indexOf("{");
            if (jsonStart === -1) return false;
            const data = JSON.parse(line.slice(jsonStart));

            if (data.error) {
              handledTerminal = true;
              clearTimeout(hardTimeout);
              if (onError) onError(data.error);
              return true;
            }

            if (data.needsInput && Array.isArray(data.questions) && data.questions.length > 0) {
              handledTerminal = true;
              clearTimeout(hardTimeout);

              // Resolve against client-side resume+JD memory (Scenarios A, B, C, D)
              const memRes = filterQuestionsWithClientMemory(data.questions, resumeText, jobDescription);
              const mergedReused = {
                ...(data.reusedAnswers && typeof data.reusedAnswers === "object" ? data.reusedAnswers : {}),
                ...memRes.reusedAnswers,
              };

              if (memRes.questionsToAsk.length === 0) {
                // All questions already verified for this resume — proceed directly to Groq Improver
                proceedToOptimization(mergedReused);
                return true;
              }

              // Pause step animation and show only genuinely new unanswered questions
              if (stepTimerRef.current) clearTimeout(stepTimerRef.current);
              awaitingInputRef.current = true;
              setAwaitingInput(true);
              setMissingQuestions(memRes.questionsToAsk);
              setCurrentQuestionIndex(0);
              setUserAnswers(mergedReused);
              return true;
            }

            if (data.step) {
              backendStepDoneRef.current[data.step] = data.status === "done";
              syncBackendStep(data.step, data.status || "running");
            }

            if (data.result) {
              handledTerminal = true;
              clearTimeout(hardTimeout);
              backendResultRef.current = data.result;
              finishOptimization(data.result);
            }
          } catch (e) {
            // Ignore incomplete chunks
          }
          return false;
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!isMountedRef.current || cancelled) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            if (processLine(line)) return;
          }
        }

        // Flush any trailing SSE line missing a final newline
        if (buffer.trim() && processLine(buffer.trim())) return;

        if (!handledTerminal && !backendResultRef.current && !awaitingInputRef.current && isMountedRef.current && !cancelled) {
          clearTimeout(hardTimeout);
          if (onError) onError("Optimization stream ended unexpectedly. Please try again.");
        }
      } catch (err: any) {
        clearTimeout(hardTimeout);
        if (err?.name === "AbortError") return; // already handled by hardTimeout
        if (onError) onError(err?.message || "Failed to start optimization.");
      }
    };

    startPipeline();

    return () => {
      cancelled = true;
      clearTimeout(hardTimeout);
      abortCtrl.abort();
    };
  }, [resumeText, jobDescription]);

  // ── PHASE 2: Optimization with collected answers ─────────────────────────────
  const proceedToOptimization = async (collectedAnswers: Record<string, string>) => {
    setIsApplying(true);
    awaitingInputRef.current = false;
    setAwaitingInput(false);

    // Persist confirmed user answers against full resume & JD identity
    const toSave: Record<string, string> = {};
    for (const [k, v] of Object.entries(collectedAnswers)) {
      if (typeof v === "string" && isConfirmedUserAnswer(v)) toSave[k] = v.trim();
    }
    if (Object.keys(toSave).length > 0) {
      saveClientMemoryRecords(missingQuestions, toSave, resumeText, jobDescription);
    }
    const finalAnswers = { ...collectedAnswers, ...toSave };

    // Smoothly resume step progression at Step 4
    setSteps((prev) =>
      prev.map((s) => {
        if (s.id <= 3) return { ...s, status: "done", duration: s.duration || "2.2s" };
        if (s.id === 4) return { ...s, status: "running" };
        return { ...s, status: "pending" };
      })
    );
    currentStepRef.current = 4;
    setCurrentStepId(4);
    setProgress(52);

    if (stepTimerRef.current) clearTimeout(stepTimerRef.current);
    stepTimerRef.current = setTimeout(() => {
      advanceToNext(4);
    }, 2200);

    const abortCtrl2 = new AbortController();
    const hardTimeout2 = setTimeout(() => {
      if (!backendResultRef.current) {
        abortCtrl2.abort();
        if (isMountedRef.current && onError) {
          onError("Optimization is taking too long. Please try again.");
        }
      }
    }, 120000);

    try {
      const res = await fetch("/api/optimize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: abortCtrl2.signal,
        body: JSON.stringify({
          resumeText,
          jobDescription,
          instructions,
          lengthOption,
          userAnswers: finalAnswers,
          skipDetection: true,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        throw new Error(errJson?.error || errJson?.message || `Optimization failed (HTTP ${res.status}).`);
      }

      if (!res.body) throw new Error("No response body from optimization service.");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let handledTerminal = false;

      const processLine2 = (line: string): boolean => {
        if (!line.startsWith("data: ")) return false;
        try {
          const jsonStart = line.indexOf("{");
          if (jsonStart === -1) return false;
          const data = JSON.parse(line.slice(jsonStart));

          if (data.error) {
            handledTerminal = true;
            clearTimeout(hardTimeout2);
            if (onError) onError(data.error);
            return true;
          }

          if (data.step) {
            backendStepDoneRef.current[data.step] = data.status === "done";
            syncBackendStep(data.step, data.status || "running");
          }

          if (data.result) {
            handledTerminal = true;
            clearTimeout(hardTimeout2);
            backendResultRef.current = data.result;
            finishOptimization(data.result);
          }
        } catch (e) {
          // Ignore incomplete chunks
        }
        return false;
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!isMountedRef.current) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (processLine2(line)) return;
        }
      }

      if (buffer.trim() && processLine2(buffer.trim())) return;

      if (!handledTerminal && !backendResultRef.current && isMountedRef.current) {
        clearTimeout(hardTimeout2);
        if (onError) onError("Optimization stream ended unexpectedly. Please try again.");
      }
    } catch (err: any) {
      clearTimeout(hardTimeout2);
      if (err?.name === "AbortError") return; // already handled by hardTimeout2
      if (onError) onError(err?.message || "Failed to complete resume optimization.");
    } finally {
      clearTimeout(hardTimeout2);
      setIsApplying(false);
    }
  };

  const handleApplyAnswers = (skipMode = false) => {
    const answersToSend = skipMode ? {} : { ...userAnswers };
    proceedToOptimization(answersToSend);
  };

  const currentQ = missingQuestions[currentQuestionIndex] || missingQuestions[0];
  const isLast = currentQuestionIndex === missingQuestions.length - 1;

  // ── RENDER COMPACT AI QUESTION BOX ──
  if (awaitingInput && missingQuestions.length > 0 && currentQ) {
    return (
      <div className="w-full max-w-md mx-auto bg-white rounded-2xl p-5 sm:p-6 shadow-lg border border-slate-200 select-none animate-in fade-in zoom-in-95 duration-200 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center text-[#087F6E] shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              {missingQuestions.length === 1
                ? "AI needs one detail"
                : `AI needs a quick detail (${currentQuestionIndex + 1}/${missingQuestions.length})`}
            </h2>
          </div>
        </div>

        <div className="text-left space-y-2">
          <p className="text-sm font-semibold text-slate-900 leading-snug">
            {currentQ.question}
          </p>

          {(currentQ.originalBullet || currentQ.contextTitle || currentQ.contextSubtitle) && (
            <div className="pl-2.5 border-l-2 border-orange-500 bg-orange-50/70 rounded-r py-1.5 pr-2.5 text-left space-y-0.5">
              <div className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-orange-500 shrink-0" />
                <span className="text-[10px] font-bold uppercase tracking-wider text-orange-700">
                  {currentQ.originalBullet
                    ? "Resume Bullet"
                    : currentQ.contextTitle || "Resume Point"}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-700 leading-relaxed pl-3">
                {currentQ.originalBullet
                  ? `“${currentQ.originalBullet}”`
                  : currentQ.contextSubtitle || currentQ.contextTitle}
              </p>
            </div>
          )}

          <input
            autoFocus
            type="text"
            value={userAnswers[currentQ.field] || ""}
            onChange={(e) =>
              setUserAnswers((prev) => ({
                ...prev,
                [currentQ.field]: e.target.value,
              }))
            }
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (!isLast) {
                  setCurrentQuestionIndex((prev) => prev + 1);
                } else {
                  handleApplyAnswers(false);
                }
              }
            }}
            placeholder="Enter your answer"
            className="w-full h-10 px-3 text-sm bg-white border border-slate-300 focus:border-[#087F6E] focus:ring-2 focus:ring-[#087F6E]/20 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none transition-all"
          />
          {currentQ.hint && (
            <p className="text-[11px] text-slate-500 leading-snug">
              {currentQ.hint}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => {
              if (!isLast) {
                setCurrentQuestionIndex((prev) => prev + 1);
              } else {
                handleApplyAnswers(true);
              }
            }}
            className="flex-1 h-10 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold flex items-center justify-center transition-all cursor-pointer"
          >
            <span>Skip</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!isLast) {
                setCurrentQuestionIndex((prev) => prev + 1);
              } else {
                handleApplyAnswers(false);
              }
            }}
            disabled={isApplying}
            className="flex-1 h-10 rounded-md bg-[#087F6E] hover:bg-[#065F53] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
          >
            <span>{isLast ? "Submit" : "Next"}</span>
            {!isLast && <ArrowRight className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
    );
  }

  // ── RENDER REALISTIC PROGRESS CARD (GOLDEN ECLIPSE ORB + SINGLE-STEP STREAM) ──
  const activeStepLabel =
    STEPS.find((s) => s.id === currentStepId)?.label ?? "Parsing the job description";

  return (
    <OptimizationProgressCard
      progress={progress}
      currentStep={currentStepId}
      totalSteps={STEPS.length}
      stepLabel={activeStepLabel}
      subtitle={
        progress >= 100
          ? "Finalizing your optimized resume and ATS score."
          : `Estimated ~${Math.max(1, Math.round((100 - progress) * 0.35))}s remaining — aligning keywords and formatting.`
      }
      funFact={funFact}
    />
  );
}

export interface OptimizationProgressCardProps {
  progress: number;
  currentStep: number;
  totalSteps: number;
  stepLabel: string;
  subtitle?: string;
  funFact?: string;
}

export function OptimizationProgressCard({
  progress,
  currentStep,
  totalSteps,
  stepLabel,
  subtitle,
  funFact,
}: OptimizationProgressCardProps) {
  return (
    <div className="w-full max-w-lg mx-auto bg-[#0e0d0b] border border-amber-400/20 rounded-2xl p-7 sm:p-10 shadow-2xl select-none">
      <div className="flex flex-col items-center justify-center text-center">
        {/* Animated Golden Orb with Moving Dark Eclipse Core */}
        <div className="relative w-24 h-24 sm:w-28 sm:h-28 mb-7 flex items-center justify-center shrink-0">
          {/* Warm golden outer aura */}
          <div className="absolute -inset-3 rounded-full bg-amber-400/20 blur-xl animate-pulse pointer-events-none" />
          {/* Orb shell with bright golden lower rim & dark core */}
          <div
            className="relative w-full h-full rounded-full overflow-hidden flex flex-col items-center justify-center shadow-[0_6px_30px_rgba(242,196,100,0.45)]"
            style={{
              background:
                "radial-gradient(circle at 50% 95%, #fef3c7 0%, #f2c464 24%, #5c4012 58%, #0e0d0b 100%)",
            }}
          >
            {/* Rotating dark eclipse core inside */}
            <div
              className="absolute inset-0 rounded-full animate-spin pointer-events-none"
              style={{
                animationDuration: "3.5s",
                background:
                  "radial-gradient(circle at 42% 38%, rgba(14,13,11,0.96) 0%, rgba(14,13,11,0.82) 48%, rgba(242,196,100,0.15) 78%, rgba(254,243,199,0.55) 100%)",
              }}
            />
            <div className="relative z-10 flex flex-col items-center justify-center">
              <span className="text-xl sm:text-2xl font-bold text-white tracking-tight tabular-nums leading-none">
                {Math.round(progress)}%
              </span>
              <span className="text-[9px] sm:text-[10px] text-amber-200/80 font-medium mt-1 tabular-nums uppercase tracking-wider">
                {progress >= 100 ? "Complete" : `Step ${currentStep}/${totalSteps}`}
              </span>
            </div>
          </div>
        </div>

        {/* Sleek Golden Horizontal Progress Bar */}
        <div className="w-full max-w-sm mb-5">
          <div className="w-full h-1.5 rounded-full bg-[#24221d] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#f2c464] transition-all duration-500 ease-out shadow-[0_0_10px_rgba(242,196,100,0.6)]"
              style={{ width: `${Math.min(100, Math.max(4, progress))}%` }}
            />
          </div>
        </div>

        {/* One-after-one active step label + subtitle */}
        <div
          key={currentStep}
          className="min-h-[52px] flex flex-col items-center justify-center w-full max-w-md px-2 animate-in fade-in slide-in-from-bottom-1 duration-300"
        >
          <h2 className="text-base sm:text-lg font-medium text-neutral-100 tracking-tight">
            {stepLabel}...
          </h2>
          {subtitle && (
            <p className="text-neutral-400 text-xs sm:text-sm mt-1.5 font-normal tabular-nums">
              {subtitle}
            </p>
          )}
        </div>

        {/* Rotating trivia */}
        {funFact && (
          <div className="min-h-[36px] flex items-center justify-center text-center mt-5 w-full max-w-md px-2 select-none">
            <p className="text-[11px] sm:text-xs text-neutral-400/90 font-normal leading-relaxed line-clamp-2">
              {funFact}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export interface TimedOptimizationProgressProps {
  steps: { id: number; label: string }[];
  facts?: string[];
  activeSubtitle?: string;
  completionSubtitle?: string;
}

export function TimedOptimizationProgress({
  steps,
  facts = FUN_FACTS,
  activeSubtitle = "aligning keywords and formatting.",
  completionSubtitle = "Finalizing your results.",
}: TimedOptimizationProgressProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [progress, setProgress] = useState(8);
  const [factIdx, setFactIdx] = useState(0);
  const startTimeRef = useRef(Date.now());

  useEffect(() => {
    startTimeRef.current = Date.now();
    const totalDurationMs = 28000;
    const stepIntervalMs = Math.max(3500, Math.floor(totalDurationMs / steps.length));

    const progressTimer = setInterval(() => {
      const elapsed = Date.now() - startTimeRef.current;
      const pct = Math.min(97, 8 + (elapsed / totalDurationMs) * 89);
      setProgress(pct);
    }, 250);

    const stepTimer = setInterval(() => {
      setStepIdx((prev) => (prev < steps.length - 1 ? prev + 1 : prev));
    }, stepIntervalMs);

    const factTimer = setInterval(() => {
      setFactIdx((prev) => (prev + 1) % facts.length);
    }, 4500);

    return () => {
      clearInterval(progressTimer);
      clearInterval(stepTimer);
      clearInterval(factTimer);
    };
  }, [steps.length, facts.length]);

  const activeStep = steps[stepIdx] ?? steps[0];
  const estSeconds = Math.max(1, Math.round(((100 - progress) / 100) * 28));

  return (
    <OptimizationProgressCard
      progress={progress}
      currentStep={activeStep?.id ?? stepIdx + 1}
      totalSteps={steps.length}
      stepLabel={activeStep?.label ?? "Processing"}
      subtitle={
        progress >= 100
          ? completionSubtitle
          : `Estimated ~${estSeconds}s remaining — ${activeSubtitle}`
      }
      funFact={facts[factIdx]}
    />
  );
}
