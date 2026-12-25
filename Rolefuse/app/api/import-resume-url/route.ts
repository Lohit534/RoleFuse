import { NextRequest, NextResponse } from "next/server";
import * as cheerio from "cheerio";
import { logger } from "@/lib/logger";
import { POST as parsePdfPost } from "@/app/api/parse-pdf/route";
import { countWords } from "@/lib/utils";
import {
  assertDnsIsPublic,
  detectFileSignature,
  resolveGoogleDriveDownloadUrl,
  validateLinkedInProfileUrl,
  validateSafeHttpsUrl,
} from "@/lib/validation/safe-url";

export const runtime = "nodejs";
export const maxDuration = 25;

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB limit
const MAX_REDIRECTS = 5;
const FETCH_TIMEOUT_MS = 12000;

function extractFileNameFromResponse(url: string, contentDisposition: string | null, fileType: "pdf" | "docx" | "doc"): string {
  if (contentDisposition) {
    const match = contentDisposition.match(/filename\*?=(?:UTF-8''|")?([^";\r\n]+)/i);
    if (match?.[1]) {
      const cleaned = decodeURIComponent(match[1].replace(/["']/g, "").trim());
      if (cleaned) {
        return cleaned.toLowerCase().endsWith(`.${fileType}`) ? cleaned : `${cleaned}.${fileType}`;
      }
    }
  }
  try {
    const seg = new URL(url).pathname.split("/").filter(Boolean).pop() || "";
    if (seg && /\.(pdf|docx|doc)$/i.test(seg)) {
      return decodeURIComponent(seg);
    }
  } catch {}
  return `imported-resume.${fileType}`;
}

function extractPortfolioText(html: string): { text: string; looksLikeLogin: boolean } {
  const $ = cheerio.load(html);
  const title = $("title").text().toLowerCase();
  const hasPasswordInput = $('input[type="password"]').length > 0;
  const looksLikeLogin =
    hasPasswordInput ||
    /sign in|log in|access denied|request access|permission required|captcha/i.test(title);

  $("script, style, noscript, nav, header, footer, aside, iframe, svg, button, form, input, meta, link").remove();
  const container = $("main").length > 0 ? $("main") : $("article").length > 0 ? $("article") : $("body");
  const text = container
    .text()
    .replace(/[\r\n\t]+/g, "\n")
    .replace(/[ ]{2,}/g, " ")
    .replace(/^\s+/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 12000);

  return { text, looksLikeLogin };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const rawUrl = typeof body?.url === "string" ? body.url.trim() : "";

    // 1. Check if the user pasted a LinkedIn URL (must NOT be scraped)
    const liCheck = validateLinkedInProfileUrl(rawUrl);
    if (liCheck.isLinkedIn) {
      return NextResponse.json(
        {
          error:
            "LinkedIn profile URLs cannot be scraped directly. To import your genuine LinkedIn profile, go to your LinkedIn profile → More → Save to PDF, and upload that PDF (or paste your profile text).",
          sourceType: "LINKEDIN_REQUIRES_PDF",
          normalizedUrl: liCheck.normalizedUrl,
        },
        { status: 422 }
      );
    }

    // 2. Validate HTTPS + block localhost / private IPs / cloud metadata
    const initialValidation = validateSafeHttpsUrl(rawUrl);
    if (!initialValidation.valid || !initialValidation.url) {
      return NextResponse.json({ error: initialValidation.error || "Invalid URL." }, { status: 400 });
    }

    let currentUrl = initialValidation.url.toString();
    let suggestedName: string | undefined;

    // 3. Resolve Google Drive / Google Docs share links securely
    const driveResolved = resolveGoogleDriveDownloadUrl(initialValidation.url);
    if (driveResolved) {
      currentUrl = driveResolved.downloadUrl;
      suggestedName = driveResolved.suggestedFileName;
    }

    // 4. Download with manual redirect validation & DNS SSRF protection
    let response: Response | null = null;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const hopCheck = validateSafeHttpsUrl(currentUrl);
      if (!hopCheck.valid || !hopCheck.url) {
        return NextResponse.json(
          { error: hopCheck.error || "Redirect target blocked for security." },
          { status: 400 }
        );
      }

      try {
        await assertDnsIsPublic(hopCheck.url.hostname);
      } catch (dnsErr: any) {
        return NextResponse.json(
          { error: dnsErr?.message || "Could not verify URL host safety." },
          { status: 400 }
        );
      }

      const res = await fetch(currentUrl, {
        method: "GET",
        redirect: "manual",
        headers: {
          "User-Agent": "RoleFuseBot/1.0 (+https://rolefuse.in)",
          Accept: "application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword,text/html;q=0.8,*/*;q=0.5",
        },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });

      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        if (!loc) {
          return NextResponse.json({ error: "URL returned an invalid redirect." }, { status: 422 });
        }
        currentUrl = new URL(loc, currentUrl).toString();
        continue;
      }

      response = res;
      break;
    }

    if (!response) {
      return NextResponse.json({ error: "Too many redirects while fetching the document URL." }, { status: 422 });
    }

    if (response.status === 401 || response.status === 403) {
      return NextResponse.json(
        {
          error: "This link is private or requires permission. Make the file publicly viewable ('Anyone with the link can view') or upload the PDF/DOCX directly.",
        },
        { status: 422 }
      );
    }

    if (!response.ok) {
      return NextResponse.json(
        { error: `Could not download the document (HTTP ${response.status}). Check that the link is public and valid.` },
        { status: 422 }
      );
    }

    const contentLengthHeader = response.headers.get("content-length");
    if (contentLengthHeader && Number(contentLengthHeader) > MAX_BYTES) {
      return NextResponse.json(
        { error: "File exceeds maximum allowed size of 10MB." },
        { status: 400 }
      );
    }

    const arrayBuffer = await response.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_BYTES) {
      return NextResponse.json(
        { error: "File exceeds maximum allowed size of 10MB." },
        { status: 400 }
      );
    }
    if (arrayBuffer.byteLength < 16) {
      return NextResponse.json(
        { error: "The downloaded file is empty or corrupted." },
        { status: 422 }
      );
    }

    const buffer = Buffer.from(arrayBuffer);
    const contentType = response.headers.get("content-type") || "";
    const fileType = detectFileSignature(buffer, contentType);

    // 5. Handle PDF / DOCX / DOC by reusing the EXISTING /api/parse-pdf parser
    if (fileType === "pdf" || fileType === "docx" || fileType === "doc") {
      const fileName =
        suggestedName && suggestedName.toLowerCase().endsWith(`.${fileType}`)
          ? suggestedName
          : extractFileNameFromResponse(currentUrl, response.headers.get("content-disposition"), fileType);

      const mimeType =
        fileType === "pdf"
          ? "application/pdf"
          : fileType === "docx"
          ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          : "application/msword";

      const fileObj = new File([new Uint8Array(buffer)], fileName, { type: mimeType });
      const formData = new FormData();
      formData.append("file", fileObj);

      const parseReq = new NextRequest("http://internal/api/parse-pdf", {
        method: "POST",
        body: formData,
      });
      const parseRes = await parsePdfPost(parseReq);
      const parseData = await parseRes.json().catch(() => ({}));

      if (!parseRes.ok || !parseData?.text) {
        return NextResponse.json(
          {
            error:
              parseData?.error ||
              "Could not extract readable text from this document. It may be scanned/image-only or corrupted.",
          },
          { status: 422 }
        );
      }

      logger.info(`[import-resume-url] Parsed ${fileType.toUpperCase()} (${countWords(parseData.text)} words)`);
      return NextResponse.json({
        text: parseData.text,
        wordCount: parseData.wordCount ?? countWords(parseData.text),
        fileName,
        sourceUrl: currentUrl,
        sourceType: "PUBLIC_DOCUMENT_URL",
        confidence: "high",
        contacts: parseData.contacts || null,
        links: parseData.links || [],
      });
    }

    // 6. Handle public HTML portfolio pages honestly (reject login/error pages)
    if (fileType === "html") {
      const html = buffer.toString("utf8");
      const { text, looksLikeLogin } = extractPortfolioText(html);

      if (looksLikeLogin) {
        return NextResponse.json(
          {
            error:
              "This URL returned a login, access-denied, or verification page instead of a resume file. Make the link public or upload the PDF/DOCX directly.",
          },
          { status: 422 }
        );
      }

      if (text.length < 150) {
        return NextResponse.json(
          {
            error:
              "This webpage did not contain enough public resume or portfolio text. Try a direct PDF/DOCX URL or paste your resume text.",
          },
          { status: 422 }
        );
      }

      return NextResponse.json({
        text,
        wordCount: countWords(text),
        fileName: new URL(currentUrl).hostname,
        sourceUrl: currentUrl,
        sourceType: "PUBLIC_PORTFOLIO_PAGE",
        confidence: "medium",
        warning:
          "Imported from a public webpage (not a PDF/DOCX resume). Please review and verify every detail before optimizing.",
      });
    }

    return NextResponse.json(
      {
        error:
          "Unsupported file format at this URL. Only public PDF, DOCX, DOC files, Google Drive/Docs links, or public portfolio pages are supported.",
      },
      { status: 422 }
    );
  } catch (err: any) {
    logger.warn("[import-resume-url] Error:", err?.message);
    if (err?.name === "TimeoutError" || err?.name === "AbortError") {
      return NextResponse.json(
        { error: "Timed out while downloading from that URL. Please try uploading the file directly." },
        { status: 504 }
      );
    }
    return NextResponse.json(
      { error: err?.message || "Failed to import resume from URL." },
      { status: 500 }
    );
  }
}
