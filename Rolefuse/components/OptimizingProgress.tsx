"use client";

import React, { useEffect, useState, useRef } from "react";
import { Check, FileText, ArrowRight } from "lucide-react";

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
  field: string;
  section?: string;
  question: string;
  hint?: string;
  originalBullet?: string;
  contextTitle?: string;
  contextSubtitle?: string;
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

/** Persist user's answered questions per-resume in localStorage so answers never leak across different resumes */
function getResumeFingerprint(resumeText: string): string {
  const norm = (resumeText || "").trim().toLowerCase().replace(/\s+/g, " ").slice(0, 1200);
  let hash = 5381;
  for (let i = 0; i < norm.length; i++) {
    hash = ((hash << 5) + hash + norm.charCodeAt(i)) >>> 0;
  }
  return `rolefuse_saved_resume_answers_${hash.toString(36)}`;
}

function getSavedAnswers(resumeText: string): Record<string, string> {
  try {
    const key = getResumeFingerprint(resumeText);
    const raw = typeof window !== "undefined" && localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as Record<string, string>;
  } catch {}
  return {};
}

function mergeAndSaveAnswers(resumeText: string, newAnswers: Record<string, string>) {
  try {
    const key = getResumeFingerprint(resumeText);
    const existing = getSavedAnswers(resumeText);
    const merged = { ...existing, ...newAnswers };
    localStorage.setItem(key, JSON.stringify(merged));
    return merged;
  } catch {}
  return newAnswers;
}

/** Filter questions: skip those already answered and saved for THIS resume */
function filterUnansweredQuestions(questions: MissingQuestion[], resumeText: string): MissingQuestion[] {
  const saved = getSavedAnswers(resumeText);
  return questions.filter((q) => {
    const key = q.field;
    return !saved[key] || saved[key].trim() === "";
  });
}

/** Build a combined answers object for THIS resume */
function buildFinalAnswers(collectedAnswers: Record<string, string>, resumeText: string): Record<string, string> {
  const saved = getSavedAnswers(resumeText);
  return { ...saved, ...collectedAnswers };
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

        if (!res.body) throw new Error("No response body from optimization service.");

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!isMountedRef.current || cancelled) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            try {
              const jsonStart = line.indexOf("{");
              if (jsonStart === -1) continue;
              const data = JSON.parse(line.slice(jsonStart));

              if (data.error) {
                clearTimeout(hardTimeout);
                if (onError) onError(data.error);
                return;
              }

              if (data.needsInput && Array.isArray(data.questions) && data.questions.length > 0) {
                clearTimeout(hardTimeout);

                // FIX: Filter out questions whose answers were already saved in a previous run
                const unanswered = filterUnansweredQuestions(data.questions, resumeText);

                if (unanswered.length === 0) {
                  // All questions already answered for THIS resume — skip Q&A and proceed immediately
                  const savedAnswers = getSavedAnswers(resumeText);
                  proceedToOptimization(savedAnswers);
                  return;
                }

                // Pause step animation and show only the NEW unanswered questions
                if (stepTimerRef.current) clearTimeout(stepTimerRef.current);
                awaitingInputRef.current = true;
                setAwaitingInput(true);
                setMissingQuestions(unanswered);
                setCurrentQuestionIndex(0);
                setUserAnswers({});
                return; // stop reading this stream — proceedToOptimization will start a new one
              }

              if (data.step) {
                backendStepDoneRef.current[data.step] = data.status === "done";
                syncBackendStep(data.step, data.status || "running");
              }

              if (data.result) {
                clearTimeout(hardTimeout);
                backendResultRef.current = data.result;
                finishOptimization(data.result);
              }
            } catch (e) {
              // Ignore incomplete chunks
            }
          }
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

    // FIX: Merge new answers with saved answers for THIS specific resume only
    const finalAnswers = buildFinalAnswers(collectedAnswers, resumeText);
    const toSave: Record<string, string> = {};
    for (const [k, v] of Object.entries(collectedAnswers)) {
      if (typeof v === "string" && v.trim()) toSave[k] = v.trim();
    }
    if (Object.keys(toSave).length > 0) {
      mergeAndSaveAnswers(resumeText, toSave);
    }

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

      if (!res.body) throw new Error("No response body from optimization service.");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!isMountedRef.current) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const jsonStart = line.indexOf("{");
            if (jsonStart === -1) continue;
            const data = JSON.parse(line.slice(jsonStart));

            if (data.error) {
              clearTimeout(hardTimeout2);
              if (onError) onError(data.error);
              return;
            }

            if (data.step) {
              backendStepDoneRef.current[data.step] = data.status === "done";
              syncBackendStep(data.step, data.status || "running");
            }

            if (data.result) {
              clearTimeout(hardTimeout2);
              backendResultRef.current = data.result;
              finishOptimization(data.result);
            }
          } catch (e) {
            // Ignore incomplete chunks
          }
        }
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
    const answersToSend = skipMode ? getSavedAnswers(resumeText) : { ...getSavedAnswers(resumeText), ...userAnswers };
    proceedToOptimization(answersToSend);
  };

  const currentQ = missingQuestions[currentQuestionIndex] || missingQuestions[0];
  const isLast = currentQuestionIndex === missingQuestions.length - 1;

  // ── RENDER AI QUESTION BOX (STRICTLY STYLED MATCHING RECTANGLE BOX WITH INPUT CLARITY) ──
  if (awaitingInput && missingQuestions.length > 0 && currentQ) {
    return (
      <div className="w-full max-w-lg mx-auto bg-white rounded-2xl p-4 sm:p-7 shadow-xl border border-slate-200 max-h-[88vh] overflow-y-auto select-none animate-in fade-in zoom-in-95 duration-200">
        {/* Top Icon Badge */}
        <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-[#087F6E] mx-auto mb-3 sm:mb-4">
          <FileText className="w-5 h-5 stroke-[2]" />
        </div>

        {/* Headline */}
        <h2 className="text-lg sm:text-2xl font-bold text-slate-900 tracking-tight text-center mb-1.5 leading-tight">
          Missing Details Detected
        </h2>

        {/* Clean explanatory description */}
        <p className="text-slate-600 text-xs sm:text-sm font-normal text-center mb-4 sm:mb-5 leading-relaxed max-w-sm mx-auto">
          We found a few missing values in your resume. Answering them helps tailor your resume and maximize your ATS match score.
        </p>

        {/* Question & Target Context Box */}
        <div className="bg-slate-50 border border-slate-200 rounded-md p-4 mb-4 text-left">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-md bg-teal-50 text-[#087F6E] border border-teal-200">
              {currentQ.section || "DETAILS"}
            </span>
            <span className="text-[11px] sm:text-xs text-slate-500 font-semibold">
              Question {currentQuestionIndex + 1} of {missingQuestions.length}
            </span>
          </div>

          {/* 2-Line Reference Context Box (What internship / project / bullet is being asked about) */}
          {(currentQ.contextTitle || currentQ.contextSubtitle || currentQ.originalBullet) && (
            <div className="bg-white border border-teal-200/90 rounded-lg p-3 mb-3 shadow-2xs space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#087F6E]">
                Target Resume Reference
              </div>
              <div className="text-xs sm:text-sm font-bold text-slate-900 leading-snug">
                {currentQ.contextTitle || (currentQ.originalBullet ? "Target Resume Bullet" : currentQ.field)}
              </div>
              {currentQ.contextSubtitle && (
                <div className="text-[11px] sm:text-xs text-slate-600 leading-relaxed">
                  {currentQ.contextSubtitle}
                </div>
              )}
              {currentQ.originalBullet && (
                <div className="pl-2.5 border-l-2 border-teal-500 bg-teal-50/40 rounded-r py-1.5 pr-2">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-teal-700">
                    From Your Resume
                  </span>
                  <p className="text-[11px] sm:text-xs text-slate-700 italic leading-relaxed">
                    &ldquo;{currentQ.originalBullet}&rdquo;
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="text-[11px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
            {currentQ.field}
          </div>

          <div className="text-sm sm:text-base font-bold text-slate-900 mb-1.5 leading-snug">
            {currentQ.question}
          </div>
        </div>

        {/* Input Field with Maximum Visibility and Rectangle Shape */}
        <div className="mb-4 sm:mb-5 text-left">
          <label className="text-xs font-bold text-slate-800 block mb-1.5">
            Your Input:
          </label>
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
            placeholder={currentQ.hint || `Type your answer for ${currentQ.field}...`}
            className="w-full h-11 sm:h-12 px-3.5 text-sm font-medium bg-white border-2 border-slate-300 focus:border-[#087F6E] focus:ring-2 focus:ring-[#087F6E]/20 rounded-md text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none transition-all shadow-2xs"
          />
          <p className="text-[11px] text-slate-500 mt-1.5">
            Press <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-[10px] font-mono font-semibold text-slate-700">Enter ↵</kbd> to save and proceed.
          </p>
        </div>

        {/* Dual Action Buttons - Rectangle Box Style */}
        <div className="flex flex-col sm:flex-row items-center gap-2.5 sm:gap-3">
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
            className="w-full sm:flex-1 h-11 rounded-md bg-[#087F6E] hover:bg-[#065F53] active:scale-[0.98] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer disabled:opacity-50"
          >
            <span className="flex items-center gap-1.5">
              {isLast ? "Finish & Optimize" : (
                <>
                  Save &amp; Next <ArrowRight className="w-4 h-4 ml-0.5" />
                </>
              )}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!isLast) {
                setCurrentQuestionIndex((prev) => prev + 1);
              } else {
                handleApplyAnswers(true);
              }
            }}
            className="w-full sm:flex-1 h-11 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold flex items-center justify-center transition-all cursor-pointer shadow-2xs"
          >
            <span>{isLast ? "Skip All & Optimize" : "Skip this question"}</span>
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
