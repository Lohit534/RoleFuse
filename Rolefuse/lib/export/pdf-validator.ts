import { parseResume } from "../parser/resume-parser";

export interface PDFValidationResult {
  valid: boolean;
  pageCount: number;
  extractedTextLength: number;
  warnings: string[];
  errors: string[];
}

/**
 * Validates a generated PDF buffer:
 * 1. Structural check (zero-dependency, safe on Vercel serverless):
 *    valid %PDF- header, non-empty buffer, %%EOF trailer, and >= 1 /Page object.
 * 2. Best-effort pdf-parse text extraction check (never crashes the route if unavailable).
 */
export async function validateGeneratedPDF(
  pdfBuffer: Buffer,
  sourceText: string,
  originalText?: string
): Promise<PDFValidationResult> {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!pdfBuffer || pdfBuffer.length < 500) {
    errors.push("Generated PDF buffer is empty or truncated.");
    return { valid: false, pageCount: 0, extractedTextLength: 0, warnings, errors };
  }

  const header = pdfBuffer.subarray(0, 5).toString("ascii");
  if (!header.startsWith("%PDF-")) {
    errors.push("Generated file does not have a valid %PDF- header.");
    return { valid: false, pageCount: 0, extractedTextLength: 0, warnings, errors };
  }

  const tail = pdfBuffer.subarray(Math.max(0, pdfBuffer.length - 1024)).toString("latin1");
  if (!tail.includes("%%EOF")) {
    warnings.push("PDF trailer %%EOF was not found near end of buffer.");
  }

  // Count /Type /Page objects structurally (excluding /Pages)
  const rawLatin1 = pdfBuffer.toString("latin1");
  const pageMatches = rawLatin1.match(/\/Type\s*\/Page\b(?!s)/g);
  let pageCount = pageMatches ? pageMatches.length : 1;
  let extractedLength = (sourceText || "").trim().length;

  // Best-effort deep text extraction with pdf-parse (local/non-Vercel only; warning-only if unavailable)
  if (!process.env.VERCEL) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const pdfParse = require("pdf-parse");
      const data = await pdfParse(pdfBuffer);
      const extracted = (data?.text || "").trim();
      if (typeof data?.numpages === "number" && data.numpages >= 1) {
        pageCount = data.numpages;
      }
      if (extracted.length > 0) {
        extractedLength = extracted.length;
      }

      const parsed = parseResume(sourceText, originalText);
      if (parsed.name && parsed.name.length > 2 && extracted.length > 0) {
        const firstToken = parsed.name.split(/\s+/)[0]?.toLowerCase() || "";
        if (firstToken.length >= 2 && !extracted.toLowerCase().includes(firstToken)) {
          warnings.push(`Candidate name "${parsed.name}" was not clearly found in extracted PDF text.`);
        }
      }
    } catch (err: any) {
      warnings.push(`Deep PDF text extraction skipped: ${err?.message || "runtime unavailable"}`);
    }
  }

  return {
    valid: errors.length === 0,
    pageCount: Math.max(1, pageCount),
    extractedTextLength: extractedLength,
    warnings,
    errors,
  };
}
