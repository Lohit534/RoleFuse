export type PlanId = "free" | "premium" | "promax";

export interface PlanLimits {
  label: string;
  optimizationsPerMonth: number;
  resumeDownloads: number;
  coverLettersPerMonth: number;
  coverLetterDownloads: number;
  skillRoadmapsPerMonth: number;
  maxSavedResumes: number;
  aiBuilderImprove: boolean;
  aiResumeImport: boolean;
  historyRetentionMonths: number;
  historyMaxRecords: number;
  linkedinOptimizer: boolean;
  mockInterviewCoach: boolean;
  jobTracker: boolean;
}

export const PLAN_LIMITS: Record<PlanId, PlanLimits> = {
  free: {
    label: "Free Career Tier",
    optimizationsPerMonth: 2,
    resumeDownloads: 1,
    coverLettersPerMonth: 1,
    coverLetterDownloads: 1,
    skillRoadmapsPerMonth: 0,
    maxSavedResumes: 2,
    aiBuilderImprove: false,
    aiResumeImport: false,
    historyRetentionMonths: 0,
    historyMaxRecords: 0,
    linkedinOptimizer: false,
    mockInterviewCoach: false,
    jobTracker: true,
  },
  premium: {
    label: "Premium Pro",
    optimizationsPerMonth: 20,
    resumeDownloads: Infinity,
    coverLettersPerMonth: 5,
    coverLetterDownloads: Infinity,
    skillRoadmapsPerMonth: 5,
    maxSavedResumes: 20,
    aiBuilderImprove: true,
    aiResumeImport: true,
    historyRetentionMonths: 2,
    historyMaxRecords: 20,
    linkedinOptimizer: false,
    mockInterviewCoach: false,
    jobTracker: true,
  },
  promax: {
    label: "Pro Max",
    optimizationsPerMonth: 90,
    resumeDownloads: Infinity,
    coverLettersPerMonth: 15,
    coverLetterDownloads: Infinity,
    skillRoadmapsPerMonth: 15,
    maxSavedResumes: 40,
    aiBuilderImprove: true,
    aiResumeImport: true,
    historyRetentionMonths: 4,
    historyMaxRecords: Infinity,
    linkedinOptimizer: true,
    mockInterviewCoach: true,
    jobTracker: true,
  },
};

export function normalizePlanId(plan?: string | null): PlanId {
  if (plan === "promax" || plan === "owner") return "promax";
  if (plan === "premium" || plan === "pro") return "premium";
  return "free";
}

export function getPlanLimits(plan?: string | null): PlanLimits {
  return PLAN_LIMITS[normalizePlanId(plan)];
}
