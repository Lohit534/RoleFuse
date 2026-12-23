import { parseResume } from "../parser/resume-parser";

export interface PDFValidationResult {
  valid: boolean;
  pageCount: number;
  extractedTextLength: number;
  warnings: string[];
  errors: string[];
}

/**
 * Validates a generated PDF buffer using pdf-parse to ensure:
 * 1. Valid %PDF- header and non-empty buffer
 * 2. Extractable, readable text (>= 1 page)
 * 3. Candidate name and core content are present (no blank/clipped PDF)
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

  try {
    // Use pdf-parse/lib/pdf-parse.js to avoid pdf-parse's debug test-file loader
    // @ts-expect-error subpath lacks declaration file in @types/pdf-parse
    const pdfParseMod = await import("pdf-parse/lib/pdf-parse.js");
    const pdfParse = pdfParseMod.default || pdfParseMod;
    const data = await pdfParse(pdfBuffer);
    const extracted = (data?.text || "").trim();
    const pageCount = Number(data?.numpages || 0);

    if (pageCount < 1) {
      errors.push("Generated PDF contains zero pages.");
    }
    if (extracted.length < 40) {
      errors.push("Extracted PDF text is unexpectedly empty or unreadable.");
    }

    const parsed = parseResume(sourceText, originalText);
    if (parsed.name && parsed.name.length > 2) {
      const firstToken = parsed.name.split(/\s+/)[0]?.toLowerCase() || "";
      if (firstToken.length >= 2 && !extracted.toLowerCase().includes(firstToken)) {
        warnings.push(`Candidate name "${parsed.name}" was not clearly found in extracted PDF text.`);
      }
    }

    if (parsed.experience.length > 0 && !/experience|work|intern/i.test(extracted)) {
      warnings.push("Experience section header was not detected in extracted PDF text.");
    }

    return {
      valid: errors.length === 0,
      pageCount,
      extractedTextLength: extracted.length,
      warnings,
      errors,
    };
  } catch (err: any) {
    errors.push(`PDF text extraction failed: ${err?.message || "Unknown error"}`);
    return { valid: false, pageCount: 0, extractedTextLength: 0, warnings, errors };
  }
}
