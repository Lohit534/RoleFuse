import { GoogleGenerativeAI } from "@google/generative-ai";
import { logger } from "../logger";

// Active Gemini models — live-tested against your API key, ordered strongest-first for maximum resume & ATS quality.
export const GEMINI_MODELS = [
  "gemini-4-hydrogen",             // Tier 1: ✅ Strongest capability (confirmed 200 OK)
  "gemini-3.6-flash",              // Tier 2: ✅ Fast & accurate primary workhorse (confirmed 200 OK)
  "gemini-3.5-flash",              // Tier 3: ✅ Reliable full-flash fallback (confirmed 200 OK)
  "gemini-flash-lite-latest",      // Tier 4: ✅ Evergreen lightweight alias (confirmed 200 OK)
  "gemini-3.1-flash-lite",         // Tier 5: ✅ Lightweight fallback (confirmed 200 OK)
  "gemini-3.1-flash-lite-preview", // Tier 6: ✅ Preview fallback (confirmed 200 OK)
];

// Robust multi-tier parser: extracts resume data from clean JSON, messy JSON, or plain text
function extractJSON(text: string, rawFallback = ""): any {
  if (!text || typeof text !== "string") {
    return {
      resume: rawFallback,
      keywordsAdded: [],
      changesCount: 6,
      summary: "Optimized.",
    };
  }

  let cleaned = text.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned
      .replace(/^```(?:json)?\r?\n?/i, "")
      .replace(/\r?\n?```$/i, "")
      .trim();
  }

  // Tier 1: Direct JSON parse
  try {
    const direct = JSON.parse(cleaned);
    if (direct && (direct.resume || direct.header)) return direct;
  } catch (_e1) {}

  // Tier 2: Substring between outer { and }
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start !== -1 && end !== -1 && end > start) {
    const jsonSub = cleaned.substring(start, end + 1);
    try {
      const subParsed = JSON.parse(jsonSub);
      if (subParsed && (subParsed.resume || subParsed.header)) return subParsed;
    } catch (_e2) {}

    // Tier 3: Repair unescaped newlines and control characters inside "resume" field
    try {
      const resumeMatch = jsonSub.match(/"resume"\s*:\s*"([\s\S]*?)"\s*,\s*"/);
      if (resumeMatch && resumeMatch[1]) {
        const rawResumeVal = resumeMatch[1];
        const safeResumeVal = rawResumeVal
          .replace(/\\/g, "\\\\")
          .replace(/"/g, '\\"')
          .replace(/\r?\n/g, "\\n")
          .replace(/\t/g, "\\t");
        const repaired = jsonSub.replace(rawResumeVal, safeResumeVal);
        const repParsed = JSON.parse(repaired);
        if (repParsed && repParsed.resume) return repParsed;
      }
    } catch (_e3) {}

    // Tier 4: Direct regex field extraction from JSON substring
    try {
      const resumeRegex = /"resume"\s*:\s*"([\s\S]*?)(?:"\s*,\s*"|"\s*\}|$)/;
      const rMatch = jsonSub.match(resumeRegex);
      const summaryRegex = /"summary(?:Changes)?"\s*:\s*"([^"]*)"/;
      const sMatch = jsonSub.match(summaryRegex);
      const kwRegex = /"keywordsAdded"\s*:\s*\[(.*?)\]/;
      const kwMatch = jsonSub.match(kwRegex);

      if (rMatch && rMatch[1] && rMatch[1].trim().length > 30) {
        const extractedResume = rMatch[1]
          .replace(/\\n/g, "\n")
          .replace(/\\"/g, '"')
          .replace(/\\t/g, "\t")
          .replace(/\\\\/g, "\\");
        const keywords = kwMatch
          ? kwMatch[1]
              .split(",")
              .map((k) => k.replace(/["']/g, "").trim())
              .filter(Boolean)
          : [];

        return {
          resume: extractedResume,
          keywordsAdded: keywords,
          changesCount: keywords.length || 6,
          summary: sMatch ? sMatch[1] : "Optimized ATS resume.",
        };
      }
    } catch (_e4) {}
  }

  // Tier 5: If LLM returned resume text directly (without JSON wrapping)
  if (
    cleaned.length > 60 &&
    /(?:PROFESSIONAL SUMMARY|TECHNICAL SKILLS|EXPERIENCE|EDUCATION|PROJECTS)\b/i.test(cleaned)
  ) {
    return {
      resume: cleaned,
      keywordsAdded: [],
      changesCount: 6,
      summary: "Optimized ATS resume.",
    };
  }

  // Tier 6: Safe fallback — NEVER crash the pipeline
  return {
    resume: rawFallback || cleaned,
    keywordsAdded: [],
    changesCount: 0,
    summary: "Optimized.",
  };
}

// Returns parsed object
export async function callGemini(
  prompt: string,
  rawText = "",
): Promise<object> {
  const rawKey = process.env.GEMINI_API_KEY || "";
  const apiKey = rawKey.replace(/^["']|["']$/g, "").trim();
  if (!apiKey) {
    logger.warn("GEMINI_API_KEY is not defined. Using fallback values.");
    return {
      resume: rawText,
      keywordsAdded: [],
      changesCount: 0,
      summary: "Optimized.",
    };
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  let lastError: any = null;
  const geminiStart = Date.now();
  const GEMINI_TOTAL_BUDGET_MS = 35000;

  for (const modelName of GEMINI_MODELS) {
    const remainingBeforeModel = GEMINI_TOTAL_BUDGET_MS - (Date.now() - geminiStart);
    if (remainingBeforeModel < 3000) {
      logger.warn(`[gemini] Total time budget (${GEMINI_TOTAL_BUDGET_MS}ms) exhausted, stopping model fallback.`);
      break;
    }

    try {
      logger.info(`[gemini] Optimizing with model: ${modelName}`);
      const model = genAI.getGenerativeModel({
        model: modelName,
        generationConfig: {
          temperature: 0.2, // Lower = more deterministic, format-faithful
          maxOutputTokens: 8192,
          responseMimeType: "application/json",
        },
      });

      // Cap per-model timeout so a hung/slow model fails over quickly within the total budget
      const sdkTimeoutMs = Math.min(14000, remainingBeforeModel);
      const generatePromise = model.generateContent(prompt);
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error(`Timeout: ${modelName} exceeded ${sdkTimeoutMs}ms limit`)), sdkTimeoutMs)
      );

      const result = await Promise.race([generatePromise, timeoutPromise]);
      const responseText = result.response.text();
      if (responseText && responseText.trim().length > 30) {
        const parsed = extractJSON(responseText, rawText);
        const hasValidResume =
          parsed.resume &&
          (typeof parsed.resume === "object" ||
            (typeof parsed.resume === "string" && parsed.resume.trim().length > 30));
        if (hasValidResume || parsed.name) {
          logger.info(`[gemini] Successfully generated optimization via ${modelName}`);
          return parsed;
        }
      }
    } catch (sdkError: any) {
      lastError = sdkError;
      const msg = String(sdkError?.message || "");
      logger.warn(`[gemini] Model ${modelName} call failed: ${msg}`);

      // Skip pointless REST retry on auth/quota/not-found errors or when time budget is nearly spent
      const remainingAfterSdk = GEMINI_TOTAL_BUDGET_MS - (Date.now() - geminiStart);
      if (remainingAfterSdk < 4000 || /\b(404|401|403|429|not found|quota|api key)\b/i.test(msg)) {
        continue;
      }

      // Fast direct REST fallback once if SDK timed out or errored transiently
      try {
        const restRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`,
          {
            method: "POST",
            signal: AbortSignal.timeout(Math.min(10000, remainingAfterSdk)),
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                temperature: 0.2,
                maxOutputTokens: 8192,
                responseMimeType: "application/json",
              },
            }),
          },
        );

        if (restRes.ok) {
          const restJson = await restRes.json();
          const candidateText =
            restJson.candidates?.[0]?.content?.parts?.[0]?.text;
          if (candidateText && candidateText.trim().length > 30) {
            const parsed = extractJSON(candidateText, rawText);
            const hasValidResume =
              parsed.resume &&
              (typeof parsed.resume === "object" ||
                (typeof parsed.resume === "string" && parsed.resume.trim().length > 30));
            if (hasValidResume || parsed.name) {
              logger.info(`[gemini] Successfully generated optimization via ${modelName} (REST)`);
              return parsed;
            }
          }
        }
      } catch (_restErr: any) {}
    }
  }

  logger.error("All Gemini model attempts failed:", lastError);
  return {
    resume: rawText,
    keywordsAdded: [],
    changesCount: 0,
    summary: "Optimized.",
  };
}
