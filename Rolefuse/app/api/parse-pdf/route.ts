import { NextRequest, NextResponse } from "next/server";
import mammoth from "mammoth";
import zlib from "zlib";
import { countWords } from "@/lib/utils";
import { logger } from "@/lib/logger";
import {
  extractStructuredContacts,
  isSafeContactUrl,
  rejoinBrokenUrls,
} from "@/lib/parser/contact-extractor";

export const runtime = "nodejs";
export const maxDuration = 30; // 30s timeout for large PDFs

// Custom Y-coordinate page renderer for pdf-parse to preserve top-to-bottom reading order
function customPageRender(pageData: any) {
  return pageData.getTextContent({ normalizeWhitespace: true }).then((textContent: any) => {
    const items = textContent.items || [];
    // Sort items vertically top-to-bottom (Y descending), then horizontally left-to-right (X ascending)
    items.sort((a: any, b: any) => {
      const yA = a.transform ? a.transform[5] : 0;
      const yB = b.transform ? b.transform[5] : 0;
      const yDiff = yB - yA;
      if (Math.abs(yDiff) > 4) return yDiff;
      const xA = a.transform ? a.transform[4] : 0;
      const xB = b.transform ? b.transform[4] : 0;
      return xA - xB;
    });

    let lastY = -1;
    let pageText = "";
    for (const item of items) {
      let str = item.str || "";
      if (!str.trim()) continue;
      // Normalize symbol/font bullets to standard •
      str = str.replace(/[\uF000-\uF8FF\u25A0\u25AA\u25CF\u25CB\u2023\u2043]/g, "•");
      const currentY = item.transform ? Math.round(item.transform[5]) : 0;
      if (lastY !== -1 && Math.abs(currentY - lastY) > 4) {
        if (Math.abs(currentY - lastY) > 14) {
          pageText += "\n\n";
        } else {
          pageText += "\n";
        }
      } else if (pageText.length > 0 && !pageText.endsWith("\n") && !pageText.endsWith(" ")) {
        pageText += " ";
      }
      pageText += str;
      lastY = currentY;
    }
    return pageText;
  });
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const filename = file.name.toLowerCase();
    let fileType: "pdf" | "docx";

    if (filename.endsWith(".pdf")) {
      fileType = "pdf";
    } else if (filename.endsWith(".docx") || filename.endsWith(".doc")) {
      fileType = "docx";
    } else {
      return NextResponse.json(
        { error: "Unsupported file type. Only PDF, DOCX, and DOC files are allowed." },
        { status: 400 }
      );
    }

    const MAX_SIZE = 10 * 1024 * 1024; // 10 MB limit
    if (file.size > MAX_SIZE) {
      return NextResponse.json(
        { error: "File exceeds maximum size limit of 10MB." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    let extractedText = "";

    logger.info(`[parse-pdf] Extracting exact text from: ${file.name} (${file.size} bytes)`);

    const extractedLinks = new Set<string>();

    if (fileType === "pdf") {
      // Direct raw binary + FlateDecode stream scan for URIs embedded in PDF objects/streams (Canva, Word, Adobe, LaTeX, Overleaf)
      try {
        const bufferStr = buffer.toString("binary");
        const scanForUris = (src: string) => {
          const uriMatches = src.match(/\/URI\s*\(([^)]+)\)/gi);
          if (uriMatches) {
            for (const m of uriMatches) {
              const rawUri = m.replace(/^\/URI\s*\(/i, "").replace(/\)$/, "").replace(/\\([()\\])/g, "$1").trim();
              if (isSafeContactUrl(rawUri)) {
                extractedLinks.add(rawUri);
              }
            }
          }
          // Also decode hex-encoded /URI <...> strings (used by some PDF writers)
          const hexUriMatches = src.match(/\/URI\s*<([0-9A-Fa-f\s]+)>/gi);
          if (hexUriMatches) {
            for (const hm of hexUriMatches) {
              const hex = hm.replace(/^\/URI\s*</i, "").replace(/>$/, "").replace(/\s+/g, "");
              try {
                const buf = Buffer.from(hex, "hex");
                const decoded = hex.toUpperCase().startsWith("FEFF")
                  ? buf.slice(2).swap16().toString("utf16le")
                  : buf.toString("latin1");
                if (/linkedin\.com|github\.com|https?:\/\//i.test(decoded)) {
                  extractedLinks.add(decoded.trim());
                }
              } catch (_e) {}
            }
          }
          const directLinkMatches = src.match(/https?:\/\/(?:www\.)?(?:[a-z]{2,3}\.)?(?:linkedin\.com\/in\/[a-zA-Z0-9\-_./%]+|github\.com\/[a-zA-Z0-9\-_./%]+)/gi);
          if (directLinkMatches) {
            for (const u of directLinkMatches) {
              extractedLinks.add(u.trim());
            }
          }
        };
        scanForUris(bufferStr);

        // Also scan FlateDecode-compressed object/annotation streams for /URI entries
        const streamRegex = /stream[\r\n]+([\s\S]*?)[\r\n]+endstream/g;
        let sm: RegExpExecArray | null;
        while ((sm = streamRegex.exec(bufferStr)) !== null) {
          try {
            const inflated = zlib.inflateSync(Buffer.from(sm[1], "binary")).toString("latin1");
            if (/\/URI|linkedin\.com|github\.com/i.test(inflated)) {
              scanForUris(inflated);
            }
          } catch (_e) {}
        }
      } catch (_bufErr) {}

      // Stage 1: pdfjs-dist (Mozilla PDF.js) — handles modern PDFs with embedded fonts (Canva, Adobe, etc.)
      try {
        const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs").catch(() => null)
          || await import("pdfjs-dist").catch(() => null);

        if (pdfjsLib) {
          // Disable worker in Node.js environment
          (pdfjsLib as any).GlobalWorkerOptions = (pdfjsLib as any).GlobalWorkerOptions || {};
          (pdfjsLib as any).GlobalWorkerOptions.workerSrc = "";

          const loadingTask = (pdfjsLib as any).getDocument({
            data: new Uint8Array(buffer),
            useWorkerFetch: false,
            isEvalSupported: false,
            useSystemFonts: true,
            disableRange: true,
            disableStream: true,
          });

          const pdfDoc = await loadingTask.promise;
          const numPages = pdfDoc.numPages;
          const pageTexts: string[] = [];

          for (let i = 1; i <= numPages; i++) {
            try {
              const page = await pdfDoc.getPage(i);

              // Extract annotations (handles unsafeUrl, url, and named destinations)
              try {
                const annotations = await page.getAnnotations();
                for (const annot of (annotations || [])) {
                  if (annot) {
                    const u = String(annot.unsafeUrl || annot.url || (typeof annot.dest === "string" ? annot.dest : "")).trim();
                    if (isSafeContactUrl(u)) {
                      extractedLinks.add(u);
                    }
                  }
                }
              } catch (_annotErr) {}

              const content = await page.getTextContent({ includeMarkedContent: false } as any);
              const items = content.items as any[];

              // Sort by Y (top to bottom), then X (left to right)
              items.sort((a: any, b: any) => {
                const yA = a.transform ? a.transform[5] : 0;
                const yB = b.transform ? b.transform[5] : 0;
                const yDiff = yB - yA;
                if (Math.abs(yDiff) > 4) return yDiff;
                return (a.transform?.[4] || 0) - (b.transform?.[4] || 0);
              });

              let lastY = -1;
              let pageText = "";
              for (const item of items) {
                let str = item.str || "";
                if (!str.trim()) continue;
                // Normalize symbol/font bullets to standard •
                str = str.replace(/[\uF000-\uF8FF\u25A0\u25AA\u25CF\u25CB\u2023\u2043]/g, "•");
                const y = item.transform ? Math.round(item.transform[5]) : 0;
                if (lastY !== -1 && Math.abs(y - lastY) > 4) {
                  if (Math.abs(y - lastY) > 14) {
                    pageText += "\n\n";
                  } else {
                    pageText += "\n";
                  }
                } else if (pageText && !pageText.endsWith("\n") && !pageText.endsWith(" ")) {
                  pageText += " ";
                }
                pageText += str;
                lastY = y;
              }
              if (pageText.trim()) pageTexts.push(pageText.trim());
            } catch (_pageErr) {}
          }

          let pdfjsText = pageTexts.join("\n\n");

          // Inject any missing LinkedIn / GitHub links discovered in PDF annotations (never prepend before candidate name on line 1)
          if (extractedLinks.size > 0 && pdfjsText.trim().length > 50) {
            const linksArr = Array.from(extractedLinks).map((u) => u.replace(/[,;.\)>\]]+$/, "").trim());
            const liUrl = linksArr.find((u) => /linkedin\.com\/in\//i.test(u)) || linksArr.find((u) => /linkedin\.com/i.test(u));
            const ghUrl =
              linksArr.find((u) => /github\.com\/[^/]+\/?$/i.test(u)) ||
              linksArr.find((u) => /github\.com/i.test(u));

            for (const linkUrl of [liUrl, ghUrl].filter(Boolean) as string[]) {
              if (!pdfjsText.includes(linkUrl)) {
                if (/linkedin\.com/i.test(linkUrl)) {
                  if (/\blinkedin\b/i.test(pdfjsText) && !/linkedin\.com/i.test(pdfjsText)) {
                    pdfjsText = pdfjsText.replace(/\blinkedin\b/i, `LinkedIn: ${linkUrl}`);
                  } else if (!/linkedin\.com/i.test(pdfjsText)) {
                    const firstNl = pdfjsText.indexOf("\n");
                    if (firstNl !== -1) {
                      pdfjsText = pdfjsText.slice(0, firstNl) + `\nLinkedIn: ${linkUrl}` + pdfjsText.slice(firstNl);
                    } else {
                      pdfjsText += `\nLinkedIn: ${linkUrl}`;
                    }
                  }
                } else if (/github\.com/i.test(linkUrl)) {
                  if (/\bgithub\b/i.test(pdfjsText) && !/github\.com/i.test(pdfjsText)) {
                    pdfjsText = pdfjsText.replace(/\bgithub\b/i, `GitHub: ${linkUrl}`);
                  } else if (!/github\.com/i.test(pdfjsText)) {
                    const firstNl = pdfjsText.indexOf("\n");
                    if (firstNl !== -1) {
                      pdfjsText = pdfjsText.slice(0, firstNl) + `\nGitHub: ${linkUrl}` + pdfjsText.slice(firstNl);
                    } else {
                      pdfjsText += `\nGitHub: ${linkUrl}`;
                    }
                  }
                }
              }
            }
          }

          if (pdfjsText.trim().length > 50) {
            extractedText = pdfjsText;
            logger.info(`[parse-pdf] Stage 1 (pdfjs-dist) extracted ${extractedText.length} chars from ${numPages} pages (with ${extractedLinks.size} links)`);
          }
        }
      } catch (pdfjsErr: any) {
        logger.warn("[parse-pdf] Stage 1 (pdfjs-dist) failed:", pdfjsErr?.message);
      }

      // Stage 2: Try pdf-parse with custom Y-coordinate renderer as fallback
      if (!extractedText || extractedText.trim().length < 50) {
        try {
          const pdfParse = require("pdf-parse");
          const result = await pdfParse(buffer, { pagerender: customPageRender });
          const parsed = result?.text || "";
          if (parsed.trim().length > extractedText.trim().length) {
            extractedText = parsed;
            logger.info(`[parse-pdf] Stage 2 (pdf-parse Y-render) extracted ${extractedText.length} chars`);
          }
        } catch (pdfErr: any) {
          logger.warn("[parse-pdf] Stage 2 failed:", pdfErr?.message);
        }
      }

      // Stage 3: Standard pdf-parse default extraction
      if (!extractedText || extractedText.trim().length < 50) {
        try {
          const pdfParse = require("pdf-parse");
          const result = await pdfParse(buffer);
          if (result?.text && result.text.trim().length > extractedText.trim().length) {
            extractedText = result.text;
            logger.info(`[parse-pdf] Stage 3 (pdf-parse default) extracted ${extractedText.length} chars`);
          }
        } catch (_e) {}
      }

      // Stage 4: FlateDecode stream decompressor for Canva/Figma PDFs
      if (!extractedText || extractedText.trim().length < 50) {
        try {
          const contentStr = buffer.toString("binary");
          const streamRegex = /stream[\r\n]+([\s\S]*?)[\r\n]+endstream/g;
          let match: RegExpExecArray | null;
          const streamParts: string[] = [];

          while ((match = streamRegex.exec(contentStr)) !== null) {
            try {
              const decompressed = zlib.inflateSync(Buffer.from(match[1], "binary")).toString("latin1");
              const tjMatches = decompressed.match(/\(([^()]{2,})\)\s*(?:Tj|TJ)/g);
              if (tjMatches) {
                tjMatches.forEach((tm) => {
                  const cleaned = tm
                    .replace(/\\\(|\x5C\)/g, "")
                    .replace(/^\(/, "")
                    .replace(/\)\s*(?:Tj|TJ)$/, "")
                    .trim();
                  if (cleaned.length > 1) streamParts.push(cleaned);
                });
              }
            } catch (_e) {}
          }
          if (streamParts.length > 0) {
            const streamText = streamParts.join("\n");
            if (streamText.length > extractedText.length) {
              extractedText = streamText;
              logger.info(`[parse-pdf] Stage 4 (Decompressor) extracted ${extractedText.length} chars`);
            }
          }
        } catch (_e) {}
      }
    } else {
      // DOCX / DOC
      try {
        const [rawResult, htmlResult] = await Promise.all([
          mammoth.extractRawText({ buffer }).catch(() => ({ value: "" })),
          mammoth.convertToHtml({ buffer }).catch(() => ({ value: "" })),
        ]);
        extractedText = rawResult.value || "";
        const html = htmlResult.value || "";
        const hrefMatches = html.match(/href=["']([^"']+)["']/gi);
        if (hrefMatches) {
          for (const m of hrefMatches) {
            const u = m.replace(/^href=["']/i, "").replace(/["']$/, "").trim();
            if (isSafeContactUrl(u)) {
              extractedLinks.add(u);
            }
            if (/linkedin\.com|github\.com/i.test(u) && !extractedText.includes(u)) {
              if (/linkedin/i.test(u) && /\blinkedin\b/i.test(extractedText)) {
                extractedText = extractedText.replace(/\blinkedin\b/i, `LinkedIn: ${u}`);
              } else if (/github/i.test(u) && /\bgithub\b/i.test(extractedText)) {
                extractedText = extractedText.replace(/\bgithub\b/i, `GitHub: ${u}`);
              } else {
                extractedText = `${u}\n` + extractedText;
              }
            }
          }
        }
      } catch (docxErr: any) {
        logger.warn("[parse-pdf] mammoth failed:", docxErr.message);
      }
    }

    // Inject any discovered LinkedIn / GitHub links into extractedText if missing
    if (fileType === "pdf" && extractedLinks.size > 0 && extractedText.trim().length > 30) {
      const linksArr = Array.from(extractedLinks).map((u) => u.replace(/[,;.\)>\]]+$/, "").trim());
      const liUrl = linksArr.find((u) => /linkedin\.com\/in\//i.test(u)) || linksArr.find((u) => /linkedin\.com/i.test(u));
      const ghUrl =
        linksArr.find((u) => /github\.com\/[^/]+\/?$/i.test(u)) ||
        linksArr.find((u) => /github\.com/i.test(u));

      for (const linkUrl of [liUrl, ghUrl].filter(Boolean) as string[]) {
        if (!extractedText.includes(linkUrl)) {
          if (/linkedin\.com/i.test(linkUrl)) {
            if (/\blinkedin\b/i.test(extractedText) && !/linkedin\.com/i.test(extractedText)) {
              extractedText = extractedText.replace(/\blinkedin\b/i, `LinkedIn: ${linkUrl}`);
            } else if (!/linkedin\.com/i.test(extractedText)) {
              const firstNl = extractedText.indexOf("\n");
              if (firstNl !== -1) {
                extractedText = extractedText.slice(0, firstNl) + ` | LinkedIn: ${linkUrl}` + extractedText.slice(firstNl);
              } else {
                extractedText += `\nLinkedIn: ${linkUrl}`;
              }
            }
          } else if (/github\.com/i.test(linkUrl)) {
            if (/\bgithub\b/i.test(extractedText) && !/github\.com/i.test(extractedText)) {
              extractedText = extractedText.replace(/\bgithub\b/i, `GitHub: ${linkUrl}`);
            } else if (!/github\.com/i.test(extractedText)) {
              const firstNl = extractedText.indexOf("\n");
              if (firstNl !== -1) {
                extractedText = extractedText.slice(0, firstNl) + ` | GitHub: ${linkUrl}` + extractedText.slice(firstNl);
              } else {
                extractedText += `\nGitHub: ${linkUrl}`;
              }
            }
          }
        }
      }
    }

    // Clean up control characters and invalid Unicode from AI-generated/Canva PDFs while preserving exact text
    extractedText = rejoinBrokenUrls(
      extractedText
        .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uD800-\uDFFF\uFFFE\uFFFF]/g, "")
        .replace(/\r\n/g, "\n")
        .replace(/\r/g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
    );

    if (!extractedText || extractedText.length < 5) {
      return NextResponse.json(
        {
          error:
            "No readable text found in your document. Your file may be a scanned image. Please paste your resume text directly into the text box below.",
          ocrRequired: true,
        },
        { status: 422 }
      );
    }

    const wordCount = countWords(extractedText);
    const ocrRequired = wordCount < 45;
    const annotationList = Array.from(extractedLinks).map((url) => ({
      url,
      source: (fileType === "docx" ? "docx_hyperlink" : "pdf_annotation") as "pdf_annotation" | "docx_hyperlink",
    }));
    const contacts = extractStructuredContacts(extractedText, annotationList);

    return NextResponse.json({
      text: extractedText,
      wordCount,
      fileType,
      ocrRequired,
      contacts,
      linksFound: Array.from(extractedLinks),
    });
  } catch (error: any) {
    logger.error("[parse-pdf] Unhandled error:", error?.message);
    return NextResponse.json(
      {
        error:
          "Internal server error during document parsing. You can paste your resume text manually in the text box below.",
      },
      { status: 500 }
    );
  }
}
