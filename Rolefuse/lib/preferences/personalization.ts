export interface UserStyleProfile {
  pageMode: "auto" | "one-page" | "multi-page";
  summaryStyle: "concise" | "detailed";
  projectStyle: "short" | "detailed";
  wordingTone: "technical" | "simple";
  layoutOrder: "skills-first" | "projects-first";
  preferredTemplate: "academic" | "modern" | "clean";
}

export interface UserDataPreferences {
  personalizationEnabled: boolean;
  productImprovementEnabled: boolean;
  dataTrainingEnabled: boolean;
  retentionEnabled: boolean;
  styleProfile: UserStyleProfile;
}

export type FeedbackAction =
  | "accept"
  | "reject"
  | "edit"
  | "regenerate"
  | "too_lengthy"
  | "too_generic"
  | "incorrect_info"
  | "missing_info"
  | "wrong_keyword"
  | "wrong_formatting";

export interface FeatureFeedbackEvent {
  userId: string;
  sessionId?: string;
  feature:
    | "optimization"
    | "bullet"
    | "summary"
    | "template"
    | "pdf"
    | "keywords"
    | "questions"
    | "contacts";
  action: FeedbackAction;
  originalText?: string;
  editedText?: string;
  reason?: string;
  createdAt?: string;
}

export const DEFAULT_STYLE_PROFILE: UserStyleProfile = {
  pageMode: "auto",
  summaryStyle: "concise",
  projectStyle: "short",
  wordingTone: "technical",
  layoutOrder: "skills-first",
  preferredTemplate: "academic",
};

export const DEFAULT_USER_PREFERENCES: UserDataPreferences = {
  personalizationEnabled: true,
  productImprovementEnabled: false,
  dataTrainingEnabled: false,
  retentionEnabled: true,
  styleProfile: { ...DEFAULT_STYLE_PROFILE },
};

/**
 * Updates an individual user's presentation preferences from their own feedback.
 * Strictly account-isolated: never mutates preferences when personalizationEnabled is false,
 * and never leaks facts or styles across accounts.
 */
export function learnPreferenceFromFeedback(
  current: UserDataPreferences,
  event: FeatureFeedbackEvent
): UserDataPreferences {
  if (!current.personalizationEnabled) {
    return current;
  }

  const nextStyle: UserStyleProfile = { ...current.styleProfile };

  if (event.action === "too_lengthy") {
    if (event.feature === "summary") nextStyle.summaryStyle = "concise";
    if (event.feature === "optimization" || event.feature === "bullet") {
      nextStyle.projectStyle = "short";
      nextStyle.pageMode = "one-page";
    }
  } else if (event.action === "too_generic") {
    nextStyle.wordingTone = "technical";
    if (event.feature === "summary") nextStyle.summaryStyle = "detailed";
  } else if (event.action === "edit" && event.editedText && event.originalText) {
    if (event.feature === "summary") {
      nextStyle.summaryStyle =
        event.editedText.length < event.originalText.length * 0.85 ? "concise" : "detailed";
    }
    if (event.feature === "bullet") {
      nextStyle.projectStyle =
        event.editedText.length < event.originalText.length * 0.85 ? "short" : "detailed";
    }
  }

  return {
    ...current,
    styleProfile: nextStyle,
  };
}

export function buildPersonalizationPromptHint(prefs?: UserDataPreferences | null): string {
  if (!prefs || !prefs.personalizationEnabled) return "";
  const s = prefs.styleProfile || DEFAULT_STYLE_PROFILE;
  const lines = [
    `USER PRESENTATION PREFERENCES (apply formatting/style only, never alter facts):`,
    `- Page length preference: ${s.pageMode}`,
    `- Professional summary style: ${s.summaryStyle}`,
    `- Project descriptions: ${s.projectStyle}`,
    `- Wording tone: ${s.wordingTone}`,
    `- Section priority: ${s.layoutOrder}`,
  ];
  return lines.join("\n");
}
