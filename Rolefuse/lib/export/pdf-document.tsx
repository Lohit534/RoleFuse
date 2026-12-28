import React from "react";
import {
  Font,
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  renderToBuffer,
  Svg,
  Path,
  Link,
} from "@react-pdf/renderer";
import { logger } from "../logger";
import {
  parseResume,
  ParsedResume,
  parseResumeIntoBlocks,
  stripMarkdownAsterisks,
  getCleanExportFilename,
  toSectionTitle,
  splitCertText,
  isRoleOrTitle,
  extractRoleFromResume,
  cleanUrl,
  computeDensityScale,
  isFresherResume,
  getMaxPages,
  ParsedResumeBlock,
  ResumeBlock,
  ContactSegment,
  SkillLine,
  ProjectBlock,
  JobBlock,
  EducationBlock,
  StandaloneLink,
} from "../parser/resume-parser";

// Re-export shared parser utilities for complete backward compatibility across the app
export {
  parseResume,
  parseResumeIntoBlocks,
  stripMarkdownAsterisks,
  getCleanExportFilename,
  toSectionTitle,
  splitCertText,
  isRoleOrTitle,
  extractRoleFromResume,
  cleanUrl,
  computeDensityScale,
  isFresherResume,
  getMaxPages,
};
export type {
  ParsedResume,
  ParsedResumeBlock,
  ResumeBlock,
  ContactSegment,
  SkillLine,
  ProjectBlock,
  JobBlock,
  EducationBlock,
  StandaloneLink,
};

// Register hyphenation callback to prevent word breaks
Font.registerHyphenationCallback((word) => [word]);

// Contact icons (Vector SVGs)
const ContactIcon: React.FC<{ type: string }> = ({ type }) => {
  let path = "";
  if (type === "phone") {
    path =
      "M6.62 10.79a15.053 15.053 0 006.59 6.59l2.2-2.2a1 1 0 011.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 011 1v3.5a1 1 0 01-1 1A19.93 19.93 0 012 3a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.46.57 3.58a1 1 0 01-.24 1.01l-2.21 2.2z";
  } else if (type === "email") {
    path =
      "M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z";
  } else if (type === "linkedin") {
    path =
      "M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 10.9v7.6h2.79v-7.6H6.46M7.86 6.5a1.63 1.63 0 1 0 0 3.26 1.63 1.63 0 0 0 0-3.26z";
  } else if (type === "github") {
    path =
      "M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z";
  } else {
    // portfolio / globe
    path =
      "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z";
  }

  return (
    <Svg width={8.5} height={8.5} viewBox="0 0 24 24" style={{ marginRight: 3, alignSelf: "center" }}>
      <Path d={path} fill="#000000" />
    </Svg>
  );
};

// Exact PDF Styles matching the ATS resume template specification
const styles = StyleSheet.create({
  page: {
    fontFamily: "Times-Roman",
    fontSize: 10,
    lineHeight: 1.28,
    paddingTop: 24,
    paddingBottom: 24,
    paddingHorizontal: 36,
    color: "#000000",
    backgroundColor: "#FFFFFF",
  },
  watermark: {
    fontFamily: "Times-Bold",
    fontSize: 8.5,
    letterSpacing: 1.5,
    color: "#555555",
    textAlign: "center",
    marginBottom: 5,
    textTransform: "uppercase",
  },
  // 1. Name: Times-Bold 19pt centered
  name: {
    fontFamily: "Times-Bold",
    fontSize: 19,
    textAlign: "center",
    marginBottom: 6,
    color: "#000000",
  },
  // Role: Times-Italic 10.5pt centered marginBottom 4
  role: {
    fontFamily: "Times-Italic",
    fontSize: 10.5,
    textAlign: "center",
    marginBottom: 4,
    color: "#000000",
  },
  // 2. Contact row: centered, icons before each, separated by spaces, all on one line
  contactRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    flexWrap: "wrap",
    marginBottom: 3,
  },
  contactItem: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 5,
    marginVertical: 1,
  },
  contactText: {
    fontFamily: "Times-Roman",
    fontSize: 9.5,
    color: "#000000",
  },
  // SECTION HEADERS: Times-Bold 10.5pt uppercase, borderBottom 0.75pt solid black paddingBottom 1.5, 6pt margin top, 2pt margin bottom
  sectionHeaderWrapper: {
    marginTop: 6,
    marginBottom: 2,
  },
  sectionHeader: {
    fontFamily: "Times-Bold",
    fontSize: 10.5,
    textTransform: "uppercase",
    borderBottomWidth: 0.75,
    borderBottomColor: "#000000",
    paddingBottom: 1.5,
    color: "#000000",
  },
  // Summary
  summaryText: {
    fontFamily: "Times-Roman",
    fontSize: 10,
    lineHeight: 1.28,
    textAlign: "left",
    color: "#000000",
  },
  // Skills: "Bold Label: normal value" on each line, plain lines only (no bullets)
  skillLine: {
    flexDirection: "row",
    marginBottom: 1.5,
  },
  skillLabel: {
    fontFamily: "Times-Bold",
    fontSize: 10,
    color: "#000000",
  },
  skillValue: {
    fontFamily: "Times-Roman",
    fontSize: 10,
    color: "#000000",
  },
  // Experience / Projects / Education common rows
  twoColRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 1,
  },
  leftBold: {
    fontFamily: "Times-Bold",
    fontSize: 10,
    color: "#000000",
    flex: 1,
  },
  rightDate: {
    fontFamily: "Times-Roman",
    fontSize: 10,
    color: "#000000",
    textAlign: "right",
    marginLeft: 8,
  },
  rightDateBold: {
    fontFamily: "Times-Bold",
    fontSize: 10,
    color: "#000000",
    textAlign: "right",
    marginLeft: 8,
  },
  leftItalic: {
    fontFamily: "Times-Italic",
    fontSize: 9.5,
    color: "#000000",
    flex: 1,
  },
  techTagsItalic: {
    fontFamily: "Times-Italic",
    fontSize: 9.5,
    color: "#555555",
  },
  rightGradeItalic: {
    fontFamily: "Times-Roman",
    fontSize: 9.5,
    color: "#000000",
    textAlign: "right",
    marginLeft: 8,
  },
  // Bullets: flex row, • dot 10pt, text flex-1
  bulletRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 1,
    paddingLeft: 6,
  },
  bulletDot: {
    width: 10,
    fontSize: 10,
    fontFamily: "Times-Roman",
    color: "#000000",
  },
  bulletText: {
    flex: 1,
    fontFamily: "Times-Roman",
    fontSize: 10,
    lineHeight: 1.28,
    textAlign: "justify",
    color: "#000000",
  },
  boldInline: {
    fontFamily: "Times-Bold",
  },
  // Education entry spacing: 2.5pt space between entries
  eduEntry: {
    marginBottom: 2.5,
  },
});

import type { ResumeData } from "@/types/resume";

interface ResumePDFProps {
  text: string | ResumeData;
  watermarked?: boolean;
  originalText?: string;
}

function safePdfText(str: unknown): string {
  if (typeof str !== "string") return "";
  return str
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/[\uD800-\uDFFF]/g, "")
    .replace(/[▸►→▪◦\u2023\u25e6\u2219\u25aa\u25ab\u25a0\u25cb\u25a1\u2713\u2714\u2794\u27a4\u25ba\u25c4]/g, "•")
    .replace(/₹/g, "INR ");
}

function safePdfLink(url: string | null | undefined): string | null {
  if (!url || typeof url !== "string") return null;
  const trimmed = url.trim().replace(/\s+/g, "");
  if (!trimmed) return null;
  if (/^(https?:\/\/|mailto:|tel:)[^\s]+$/i.test(trimmed)) return trimmed;
  return null;
}

export const ResumePDFDocument: React.FC<ResumePDFProps> = ({ text, watermarked = false, originalText }) => {
  const safeInput = typeof text === "string" ? safePdfText(text) : text;
  const safeOrig = typeof originalText === "string" ? safePdfText(originalText) : originalText;
  const parsed = parseResume(safeInput, safeOrig);
  const docTitle = typeof safeInput === "string" ? getCleanExportFilename(safeInput, ".pdf") : `${parsed.name || "Resume"}_Optimized.pdf`;
  const plainForDensity =
    typeof safeInput === "string"
      ? safeInput
      : [
          parsed.name,
          parsed.summary,
          ...parsed.experience.flatMap((e) => [`${e.title} ${e.dateRange}`, ...e.bullets]),
          ...parsed.projects.flatMap((p) => [`${p.name} ${p.year}`, ...p.bullets]),
          ...parsed.education.map((ed) => `${ed.degree} ${ed.institution} ${ed.yearOrDates}`),
        ]
          .filter(Boolean)
          .join("\n");
  const density = computeDensityScale(plainForDensity);
  const dynamicPageStyle = {
    ...styles.page,
    fontSize: Number((10 * density).toFixed(2)),
    lineHeight: Number((1.28 * Math.max(0.95, density)).toFixed(2)),
    paddingTop: Math.round(Math.max(20, Math.min(34, 24 * density))),
    paddingBottom: Math.round(Math.max(20, Math.min(34, 24 * density))),
    paddingHorizontal: Math.round(Math.max(28, Math.min(40, 36 * density))),
  };

  return (
    <Document title={docTitle} author={parsed.name}>
      <Page size="A4" style={dynamicPageStyle}>
        {/* Free Tier Watermark */}
        {watermarked && (
          <Text style={styles.watermark}>
            ROLEFUSE AI
          </Text>
        )}

        {/* 1. Name — large centered bold (19pt) */}
        {parsed.name ? <Text style={styles.name}>{parsed.name}</Text> : null}

        {/* Role — Times-Italic 10.5pt centered marginBottom 2 */}
        {parsed.role ? <Text style={styles.role}>{parsed.role}</Text> : null}

        {/* 2. Contact row — centered, icons before each, separated by spaces, all on one line */}
        {parsed.contacts.length > 0 && (
          <View style={styles.contactRow}>
            {parsed.contacts
              .filter((c, idx, arr) => arr.findIndex(x => x.type === c.type) === idx)
              .map((c, i) => {
                let displayText = c.text;
                if (c.type === "phone") {
                  const cleaned = c.text.trim();
                  if (/^(\+)?91\s*\d{10}$/.test(cleaned)) {
                    displayText = cleaned.replace(/^(\+)?91\s*/, "+91 ");
                  } else if (/^91\s*\d+/.test(cleaned)) {
                    displayText = `+${cleaned}`;
                  }
                } else if (c.type === "linkedin") {
                  displayText = c.text || "LinkedIn";
                } else if (c.type === "github") {
                  displayText = c.text || "GitHub";
                } else if (c.type === "portfolio") {
                  displayText = c.text || "Portfolio";
                }

                let linkUrl = c.url || null;
                if (!linkUrl) {
                  if (c.type === "email") {
                    linkUrl = `mailto:${c.text.trim()}`;
                  } else if (c.type === "phone") {
                    linkUrl = `tel:${displayText.replace(/[^+\d]/g, "")}`;
                  } else if (c.type === "linkedin" && /linkedin\.com/i.test(c.text)) {
                    linkUrl = c.text.startsWith("http") ? c.text : `https://${c.text}`;
                  } else if (c.type === "github" && /github\.com/i.test(c.text)) {
                    linkUrl = c.text.startsWith("http") ? c.text : `https://${c.text}`;
                  } else if (c.type === "portfolio" && /\.[a-z]{2,}/i.test(c.text)) {
                    linkUrl = c.text.startsWith("http") ? c.text : `https://${c.text}`;
                  }
                } else if ((c.type === "linkedin" || c.type === "github" || c.type === "portfolio") && !/^https?:\/\//i.test(linkUrl)) {
                  linkUrl = `https://${linkUrl}`;
                }

                const validLink = safePdfLink(linkUrl);
                return (
                  <View key={i} style={styles.contactItem}>
                    <ContactIcon type={c.type} />
                    {validLink ? (
                      <Link src={validLink} style={{ ...styles.contactText, textDecoration: 'none' }}>
                        {safePdfText(displayText)}
                      </Link>
                    ) : (
                      <Text style={styles.contactText}>{safePdfText(displayText)}</Text>
                    )}
                  </View>
                );
              })}
          </View>
        )}

        {/* 3. Sections in strict order:
            SUMMARY → SKILLS → EXPERIENCE → PROJECTS → AWARDS & CERTIFICATIONS → EDUCATION → LANGUAGES */}

        {/* SECTION 1: SUMMARY */}
        {parsed.summary ? (
          <View>
            <View style={styles.sectionHeaderWrapper}>
              <Text style={styles.sectionHeader}>SUMMARY</Text>
            </View>
            <Text style={styles.summaryText}>{parsed.summary}</Text>
          </View>
        ) : null}

        {/* SECTION 2: SKILLS */}
        {parsed.skills.length > 0 && (
          <View>
            <View style={styles.sectionHeaderWrapper}>
              <Text style={styles.sectionHeader}>SKILLS</Text>
            </View>
            {parsed.skills.map((s, i) => (
              <View key={i} style={styles.skillLine} wrap={false}>
                <Text>
                  <Text style={styles.skillLabel}>{s.label}: </Text>
                  <Text style={styles.skillValue}>{s.skills}</Text>
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* SECTION 3: EXPERIENCE */}
        {parsed.experience.length > 0 && (
          <View>
            <View style={styles.sectionHeaderWrapper}>
              <Text style={styles.sectionHeader}>EXPERIENCE</Text>
            </View>
            {parsed.experience.map((exp, i) => {
              const cleanExpTitle = exp.title.replace(/[\s|–—\-,:]+$/, "").replace(/^[\s|–—\-,:]+/, "").trim();
              const cleanExpComp = exp.company.replace(/[\s|–—\-,:]+$/, "").replace(/^[\s|–—\-,:]+/, "").trim();
              const fullTitle = cleanExpComp && !cleanExpTitle.includes(cleanExpComp)
                ? `${cleanExpTitle} – ${cleanExpComp}`
                : cleanExpTitle;
              const cleanTech = (exp.techTags || "").replace(/[\s|–—\-,:]+$/, "").replace(/^[\s|–—\-,:]+/, "").trim();

              return (
                <View key={i} style={{ marginBottom: 2.5 }} wrap={false}>
                  {/* Line 1: "Job Title – Company" LEFT + "Date Range" RIGHT */}
                  <View style={styles.twoColRow}>
                    <Text style={styles.leftBold}>{fullTitle}</Text>
                    {exp.dateRange ? <Text style={styles.rightDate}>{exp.dateRange}</Text> : null}
                  </View>

                  {/* Line 2: "Tech stack tags" left in gray italic */}
                  {cleanTech ? (
                    <View style={{ marginBottom: 1.5 }}>
                      <Text style={styles.techTagsItalic}>{cleanTech}</Text>
                    </View>
                  ) : null}

                  {/* Bullet points below */}
                  {exp.bullets.map((b, bi) => (
                    <View key={bi} style={styles.bulletRow}>
                      <Text style={styles.bulletDot}>•</Text>
                      <Text style={styles.bulletText}>{b}</Text>
                    </View>
                  ))}
                </View>
              );
            })}
          </View>
        )}

        {/* SECTION 4: PROJECTS */}
        {parsed.projects.length > 0 && (
          <View>
            <View style={styles.sectionHeaderWrapper}>
              <Text style={styles.sectionHeader}>PROJECTS</Text>
            </View>
            {parsed.projects.map((proj, i) => {
              const cleanProjName = proj.name.replace(/[\s|–—\-,:]+$/, "").replace(/^[\s|–—\-,:]+/, "").trim();
              const cleanProjTech = proj.techStack.replace(/[\s|–—\-,:]+$/, "").replace(/^[\s|–—\-,:]+/, "").trim();
              const projectTitle = cleanProjTech
                ? `${cleanProjName} — ${cleanProjTech}`
                : cleanProjName;

              return (
                <View key={i} style={{ marginBottom: 2.5 }} wrap={false}>
                  {/* Line 1: "Project Name — Tech Stack" LEFT + "Year" RIGHT */}
                  <View style={styles.twoColRow}>
                    <Text style={styles.leftBold}>{projectTitle}</Text>
                    {proj.year ? <Text style={styles.rightDateBold}>{proj.year}</Text> : null}
                  </View>

                  {/* Bullet points below */}
                  {proj.bullets.map((b, bi) => (
                    <View key={bi} style={styles.bulletRow}>
                      <Text style={styles.bulletDot}>•</Text>
                      <Text style={styles.bulletText}>{b}</Text>
                    </View>
                  ))}
                </View>
              );
            })}
          </View>
        )}

        {/* SECTION 5: AWARDS & CERTIFICATIONS */}
        {parsed.certifications.filter(c => {
          const raw = c.raw.replace(/^[#*•\-\u2022\s]+/, '').replace(/[:\-_|]+$/, '').trim();
          return raw.length > 0 && !/^(?:&?\s*(?:ACHIEVEMENTS?|CERTIFICATIONS?|AWARDS?)|awards?\s*(?:&|and)\s*certifications?|certifications?\s*(?:&|and)\s*awards?|certifications?\s*(?:&|and)\s*achievements?|achievements?\s*(?:&|and)\s*certifications?|certifications?|achievements?|awards?|certificates?|licenses?)$/i.test(raw);
        }).length > 0 && (
          <View>
            <View style={styles.sectionHeaderWrapper}>
              <Text style={styles.sectionHeader}>AWARDS & CERTIFICATIONS</Text>
            </View>
            {parsed.certifications
              .filter(c => {
                const raw = c.raw.replace(/^[#*•\-\u2022\s]+/, '').replace(/[:\-_|]+$/, '').trim();
                return raw.length > 0 && !/^(?:&?\s*(?:ACHIEVEMENTS?|CERTIFICATIONS?|AWARDS?)|awards?\s*(?:&|and)\s*certifications?|certifications?\s*(?:&|and)\s*awards?|certifications?\s*(?:&|and)\s*achievements?|achievements?\s*(?:&|and)\s*certifications?|certifications?|achievements?|awards?|certificates?|licenses?)$/i.test(raw);
              })
              .map((cert, i) => (
                <View key={i} style={styles.bulletRow} wrap={false}>
                  <Text style={styles.bulletDot}>•</Text>
                  <Text style={styles.bulletText}>
                    {cert.boldPrefix ? (
                      <Text style={styles.boldInline}>{cert.boldPrefix}</Text>
                    ) : null}
                    <Text>{cert.rest}</Text>
                  </Text>
                </View>
              ))}
          </View>
        )}

        {/* SECTION 6: EDUCATION */}
        {parsed.education.length > 0 && (
          <View>
            <View style={styles.sectionHeaderWrapper}>
              <Text style={styles.sectionHeader}>EDUCATION</Text>
            </View>
            {parsed.education.map((edu, i) => {
              let cleanDegree = edu.degree.replace(/[\s|–—\-,:]+$/, "").replace(/^[\s|–—\-,:]+/, "").trim();
              let cleanInst = edu.institution.replace(/[\s|–—\-,:]+$/, "").replace(/^[\s|–—\-,:]+/, "").trim();

              // Strip dates from cleanDegree if attached (prevents duplicate dates)
              const dateInDegree = cleanDegree.match(/\s*\|\s*(\b(?:19|20)\d{2}\b(?:\s*[-–—\s]+\s*(?:(?:19|20)\d{2}|Present|Current))?)\s*$/i);
              if (dateInDegree) {
                cleanDegree = cleanDegree.replace(dateInDegree[0], "").trim();
              }

              // Strip CGPA/score from cleanInst if attached (prevents duplicate CGPA)
              const scoreInInst = cleanInst.match(/\s*\|\s*((?:CGPA|GPA|Percentage|Score)?\s*:?\s*[\d.]+(?:\s*\/\s*[\d.]+)?%?)\s*$/i);
              if (scoreInInst) {
                cleanInst = cleanInst.replace(scoreInInst[0], "").trim();
              }

              cleanDegree = cleanDegree.replace(/[\s|–—\-,:]+$/, "").trim();
              cleanInst = cleanInst.replace(/[\s|–—\-,:]+$/, "").trim();

              return (
                <View key={i} style={styles.eduEntry} wrap={false}>
                  {/* Line 1: "Degree" LEFT + "Year" RIGHT */}
                  <View style={styles.twoColRow}>
                    <Text style={styles.leftBold}>{cleanDegree}</Text>
                    {edu.yearOrDates ? <Text style={styles.rightDate}>{edu.yearOrDates}</Text> : null}
                  </View>

                  {/* Line 2: "Institution" LEFT + "CGPA/GPA" RIGHT */}
                  <View style={styles.twoColRow}>
                    <Text style={styles.leftItalic}>{cleanInst}</Text>
                    {edu.grade ? <Text style={styles.rightGradeItalic}>{edu.grade}</Text> : null}
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {/* SECTION 7: LANGUAGES */}
        {parsed.languages.length > 0 && (
          <View>
            <View style={styles.sectionHeaderWrapper}>
              <Text style={styles.sectionHeader}>LANGUAGES</Text>
            </View>
            {parsed.languages.map((lang, i) => (
              <View key={i} style={styles.bulletRow} wrap={false}>
                <Text style={styles.bulletDot}>•</Text>
                <Text style={styles.bulletText}>{lang}</Text>
              </View>
            ))}
          </View>
        )}
      </Page>
    </Document>
  );
};

export async function generatePDF(
  resumeInput: string | ResumeData,
  watermarked = false,
  originalText?: string,
): Promise<Buffer> {
  try {
    logger.info(`Generating PDF matching ATS resume template (watermarked=${watermarked})...`);
    const docElement = (
      <ResumePDFDocument
        text={resumeInput}
        watermarked={watermarked}
        originalText={originalText}
      />
    );
    const buffer = await renderToBuffer(docElement);
    logger.info("PDF generation completed successfully.");
    return buffer;
  } catch (error: any) {
    console.error("[pdf-document] Full template failed, using safe fallback:", error?.name, error?.message);
    logger.error("Failed to generate PDF with @react-pdf/renderer full template, trying safe plain-text fallback:", error);
    try {
      const fallbackData = resumeInput as any;
      const plainText =
        typeof resumeInput === "string"
          ? safePdfText(resumeInput)
          : safePdfText(
              [
                fallbackData?.name || fallbackData?.header?.name,
                fallbackData?.summary,
                ...(Array.isArray(fallbackData?.experience) ? fallbackData.experience : []).flatMap((e: any) => [
                  `${e?.title || e?.role || ""} - ${e?.company || ""}`,
                  ...(Array.isArray(e?.bullets) ? e.bullets : []),
                ]),
                ...(Array.isArray(fallbackData?.projects) ? fallbackData.projects : []).flatMap((p: any) => [
                  p?.name || "",
                  ...(Array.isArray(p?.bullets) ? p.bullets : []),
                ]),
                ...(Array.isArray(fallbackData?.education) ? fallbackData.education : []).map(
                  (ed: any) => `${ed?.degree || ""} - ${ed?.institution || ""}`
                ),
              ]
                .filter(Boolean)
                .join("\n\n")
            );

      const lines = (plainText || "Resume")
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      const fallbackDoc = (
        <Document>
          <Page size="A4" style={styles.page}>
            {watermarked && (
              <Text style={styles.watermark}>ROLEFUSE AI</Text>
            )}
            {lines.map((line, i) => (
              <Text
                key={i}
                style={{ fontFamily: "Times-Roman", fontSize: 10, lineHeight: 1.32, marginBottom: 3.5, color: "#000000" }}
              >
                {line}
              </Text>
            ))}
          </Page>
        </Document>
      );
      const fallbackBuffer = await renderToBuffer(fallbackDoc);
      logger.info("Safe plain-text fallback PDF generation succeeded.");
      return fallbackBuffer;
    } catch (fallbackErr) {
      logger.error("Fallback PDF generation also failed:", fallbackErr);
      throw fallbackErr;
    }
  }
}
