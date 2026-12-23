import type { ResumeJSON } from "@/types/resume";
import { getPageBudget } from "@/lib/resume-format";

/**
 * buildOptimizationPrompt
 *
 * Generates the elite-grade ATS optimization prompt.
 * Key design decisions:
 *  - Full JD and resume text (5000 chars each — no truncation for normal resumes)
 *  - ALL missing keywords passed (up to 40, not just top-20)
 *  - Strict format contract enforced in prompt — every section, every line
 *  - PRE-FLIGHT CHECKLIST the model must self-verify before returning output
 */
export function buildOptimizationPrompt(
  resumeText: string,
  jobDescription: string,
  missingKeywords: string[],
  extractedSkills: string[],
  instructions = "",
  lengthOption = "Auto-detect"
): string {
  const SKILL_CATEGORIES = [
    "Programming Languages",
    "Frameworks & Libraries",
    "AI, Machine Learning & GenAI",
    "Databases & Backend",
    "Cloud & DevOps",
    "Developer Tools & Core Competencies",
  ];

  // All missing keywords + extracted skills not already in resume — cap at 40
  const resumeLower = resumeText.toLowerCase();
  const allKeywordsToInject = Array.from(
    new Set([
      ...(missingKeywords || []).filter((k) => k && !resumeLower.includes(k.toLowerCase())),
      ...(extractedSkills || []).filter((s) => s && !resumeLower.includes(s.toLowerCase())),
    ])
  ).slice(0, 40);

  const keywordList = allKeywordsToInject.join(", ");

  const userInstructionBlock = instructions?.trim()
    ? "\nUSER INSTRUCTIONS (apply these on top of everything else):\n" + instructions + "\n"
    : "";

  const lengthInstruction =
    lengthOption === "Shorter" || lengthOption === "1 Page" || lengthOption === "Fresher"
      ? "- Tailor strictly for 1-page format (Fresher / under 5 yrs experience): prioritize the most impactful projects and roles; trim bullets to 2-3 concise bullets per role/project maximum."
      : lengthOption === "Longer" || lengthOption === "2 Pages" || lengthOption === "Experience"
      ? "- Tailor for 2-page format (Experienced professional / 5-10+ yrs experience): expand bullets to 4-5 per role with quantified technical details, business impact, and leadership scope."
      : lengthOption === "Academic CV"
      ? "- Format as comprehensive Academic CV: detailed publication, research, teaching, grant, project, and educational records."
      : "";

  const sep = "=".repeat(51);

  // Dynamic page budget from the candidate's real experience dates
  const pageBudget = getPageBudget(resumeText);
  const isFresher = pageBudget.level === "fresher";
  const hasOriginalSummary = /(?:summary|about\s*me|objective|profile)\b/i.test(resumeText);
  const cleanResumeWithoutTech = resumeText
    .replace(/(?:programming|coding|technical|software|markup)\s+languages?\b/gi, "")
    .replace(/(?:languages?\s*:\s*[A-Za-z0-9#+.,\s]+\n)/gi, "");
  const hasOriginalLanguages = /(?:^|\n)\s*(?:spoken\s+languages?|languages?\s+known|languages?\s+spoken|languages)\s*[:\n]/i.test(cleanResumeWithoutTech);
  const includeSummary = !isFresher || hasOriginalSummary;

  // Detect whether the original resume actually has professional experience or internship content
  const hasOriginalExperience = /\b(professional\s+experience|work\s+experience|employment\s+history|work\s+history|employment|career\s+history)\b/i.test(resumeText);
  const hasOriginalInternship = /\b(internship|intern\b|trainee|apprentice|industrial\s+training)\b/i.test(resumeText);
  // Determine the correct experience section heading
  const expSectionHeading = hasOriginalExperience
    ? "PROFESSIONAL EXPERIENCE"
    : hasOriginalInternship
    ? "INTERNSHIP EXPERIENCE"
    : "PROFESSIONAL EXPERIENCE"; // default fallback

  let sectionOrderStr = "1. NAME\n2. CONTACT LINE (phone | email | LinkedIn | GitHub | Portfolio)\n3. (blank line)\n";
  let stepNum = 4;

  if (includeSummary) {
    sectionOrderStr += `${stepNum++}. PROFESSIONAL SUMMARY\n${stepNum++}. (blank line)\n`;
  }

  sectionOrderStr += `${stepNum++}. TECHNICAL SKILLS\n${stepNum++}. (blank line)\n`;
  if (hasOriginalExperience || hasOriginalInternship) {
    sectionOrderStr += `${stepNum++}. ${expSectionHeading}\n${stepNum++}. (blank line)\n`;
  }
  sectionOrderStr += `${stepNum++}. PROJECTS\n${stepNum++}. (blank line)\n`;
  sectionOrderStr += `${stepNum++}. AWARDS & CERTIFICATIONS  (omit only if candidate has zero certs or achievements; NEVER merge into Projects)\n${stepNum++}. (blank line)\n`;
  sectionOrderStr += `${stepNum++}. EDUCATION\n`;

  if (hasOriginalLanguages) {
    sectionOrderStr += `${stepNum++}. (blank line)\n${stepNum++}. LANGUAGES\n`;
  }
  sectionOrderStr += "\n";

  return (
    "You are RoleFuse's elite ATS resume optimization engine.\n" +
    "Your sole job: produce a maximally ATS-optimized resume that preserves the candidate's facts\n" +
    "while injecting every target keyword and rewriting every bullet for measurable impact.\n\n" +
    sep + "\n" +
    "ABSOLUTE STRUCTURED OUTPUT CONTRACT -- EVERY RULE IS MANDATORY\n" +
    sep + "\n\n" +
    "CRITICAL RULES FOR STRUCTURED RESUME DATA:\n" +
    "1. Bullets MUST be plain strings WITHOUT bullet characters (NO •, -, *, etc. inside the string).\n" +
    "2. NUMBER GUARD: Every number or metric MUST come from the original resume or user answers. If a bullet lacks a verified number, write \"[ADD: metric]\" instead of making up a fake number.\n" +
    "3. KEYWORD INJECTION SCOPE: JD keywords go ONLY into skills, summary, and bullets that the original background supports. NEVER inject JD keywords into project or experience tags (tags must only contain technologies the candidate actually used in that project/role).\n" +
    "4. KEYWORD FREQUENCY: Each keyword may appear at most 2 times across the entire resume.\n" +
    "5. ANTI-PLAGIARISM: NEVER copy 6 or more consecutive words from the job description. Reframe and synthesize using the candidate's authentic facts.\n" +
    "6. FACTUAL INTEGRITY: NEVER fabricate employment history, job titles, companies, dates, educational qualifications, certifications, or technologies the candidate has never used.\n\n" + +
    "TECH TERMS NEVER SPLIT ACROSS LINES:\n" +
    "MySQL, TypeScript, JavaScript, PostgreSQL, MongoDB, Spring Boot, Node.js, Next.js,\n" +
    "React.js, Vue.js, GraphQL, FastAPI, Django, Kubernetes, Docker, TensorFlow, PyTorch,\n" +
    "GitHub, GitLab, CI/CD, Machine Learning, Deep Learning, DevOps, REST APIs, Microservices.\n\n" +
    "ATS-STANDARD SECTION ORDER:\n" +
    "1. NAME & CONTACT\n" +
    "2. SUMMARY\n" +
    "3. SKILLS\n" +
    "4. EXPERIENCE\n" +
    "5. PROJECTS\n" +
    "6. AWARDS & CERTIFICATIONS (merge achievements here)\n" +
    "7. EDUCATION\n" +
    "8. LANGUAGES\n\n" +
    "EXACT LINE FORMAT FOR EACH SECTION:\n\n" +
    "NAME LINE:\n" +
    "  Candidate full name -- e.g. DINESH KAARTHIK MOODE\n\n" +
    "CONTACT LINE (single line, | separator):\n" +
    "  Format: phone | email | LinkedIn URL | GitHub URL | portfolio URL\n" +
    "  ⚠️  LOCATION / CITY / COUNTRY — ABSOLUTE PROHIBITION:\n" +
    "  - NEVER add, infer, assume, or fabricate a city, state, country, or any geographic location.\n" +
    "  - If a location does NOT explicitly appear in the original resume text, it MUST NOT appear in the output.\n" +
    "  - Candidates often intentionally omit location for privacy — do NOT second-guess this.\n" +
    "  - Scan the original resume: if the word (Hyderabad, India, Bangalore, Remote, etc.) is NOT present, do NOT write it.\n" +
    "  CRITICAL CONTACT RULES:\n" +
    "  - ONLY include contact details that ACTUALLY exist in the candidate's original resume: Phone, Email, LinkedIn, GitHub, Portfolio, Location (only if present).\n" +
    "  - NEVER drop or omit candidate phone number, email, or LinkedIn/GitHub links that were provided in the original resume.\n" +
    "  - DO NOT add a target job title, job name, or domain subtitle line under the name or inside the contact details line.\n" +
    "  - Preserve ALL URLs exactly as in original resume.\n\n" +
    (includeSummary
      ? "PROFESSIONAL SUMMARY:\n" +
        "  Header: PROFESSIONAL SUMMARY (ALL CAPS)\n" +
        "  Content: 2-3 lines (45-65 words) pure narrative paragraph, NO bullets\n" +
        "  Highlight: target role, core technologies, scale of systems built, and measurable career value.\n" +
        "  AVOID generic clichés: 'I am hardworking', 'Quick learner', 'Self motivated', 'Passionate'.\n" +
        "  INSTEAD use direct impact: 'Experienced Backend Engineer specializing in Java, Spring Boot, and scalable microservices.'\n\n"
      : "") +
    "TECHNICAL SKILLS:\n" +
    "  Header: TECHNICAL SKILLS (ALL CAPS)\n" +
    "  CRITICAL: Output exactly ONE single skills section. NEVER output duplicate 'SKILLS' and 'TECHNICAL SKILLS' headers. Set only ONE.\n" +
    "  ABSOLUTE RULE FOR TECHNICAL SKILLS — ZERO BULLET POINTS:\n" +
    "  - NEVER use bullet points (•, -, *, etc.) anywhere in the TECHNICAL SKILLS section.\n" +
    "  - Every skill line MUST strictly be in 'Category: val1, val2, val3' format on a single line.\n" +
    "  - NEVER output bullet lines like '• Technologies & Tools: ...' or '• Python, React'.\n" +
  "  CRITICAL CATEGORY AND SKILL RULES (USER MANDATE):\n" +
    "  - MANDATORY SKILL PRESERVATION: NEVER delete, drop, or remove any of the candidate's existing technical skills from their original resume! All existing skills MUST be kept intact and preserved.\n" +
    "  - ZERO DUPLICATION IN SKILLS: Before adding any keyword to a skill category, check ALL skill categories in the resume. NEVER list the same skill (or alias like React/React.js, Node/Node.js) twice across all skill categories combined.\n" +
    "  - SKILLS ONLY FROM JD OR ORIGINAL: Every skill in Technical Skills MUST appear either in the original resume text OR explicitly as a technical term in the job description. NEVER invent or hallucinate unrelated skills.\n" +
    "  - Categorize skills accurately: Do NOT dump Machine Learning / AI libraries (e.g. TensorFlow, scikit-learn, PyTorch) into 'Frameworks & Libraries' unless the candidate's original resume had them there. Keep technical categories accurate.\n" +
    "  - PRESERVE the candidate's existing skill categories from their original resume (e.g. Programming Languages, Frameworks & Libraries, Developer Tools).\n" +
    "  - DO NOT invent or fabricate arbitrary new categories (NEVER add 'Developer Tools & Core Competencies', 'Support & Operations', 'Communication & Professional').\n" +
    "  - If the candidate's original resume had 'Core Technologies', use 'Frameworks & Libraries' instead. NEVER output both 'Core Technologies' and 'Frameworks & Libraries'.\n" +
    "  - Strictly ONLY include genuine technical keywords (programming languages, libraries, frameworks, databases, developer tools, networking protocols, cloud platforms).\n" +
    "  - ABSOLUTE PROHIBITION ON SOFT SKILLS: NEVER include soft skills, generic English phrases, job responsibilities, or non-technical words in Technical Skills (NEVER write 'Problem Solving', 'Documentation', 'Incident Management', 'Monitoring Tools', 'Troubleshoot Network', 'Title Network Product', 'Issues Across...', 'Time Management', 'Team Coordination', 'Stakeholder Communication').\n" +
    "  - Inject ONLY missing JD technical keywords into the candidate's relevant technical categories.\n\n" +
    `PROFESSIONAL EXPERIENCE & INTERNSHIPS:\n` +
    `  Header: ${expSectionHeading} (ALL CAPS)\n` +
    `  CRITICAL: ONLY include this section if the original resume actually contains work experience, internship, or trainee content. DO NOT fabricate experience entries.\n` +
    `  For each role:\n` +
    `    Line 1: Role Title | Month YYYY – Month YYYY (or "Duration" / Present if dates given)\n` +
    `    Line 2: Company Name | Technologies & Frameworks used\n` +
    `    Lines 3+: 2-4 strong action-verb bullets (• prefix)\n` +
    `  For each INTERNSHIP entry, follow this EXACT format (MANDATORY):\n` +
    `    Line 1: Internship Title | Month YYYY – Month YYYY (use "Duration" if no specific dates given, or exact dates from original resume)\n` +
    `    Line 2: Company Name | Tech Stack (comma-separated technologies used in that internship)\n` +
    `    Lines 3+: • Strong past-tense action verb bullet with quantified impact\n` +
    `    INTERNSHIP FORMAT EXAMPLE:\n` +
    `    Web Development Intern | Jan 2024 – Jun 2024\n` +
    `    TechCorp Solutions | React, Node.js, MongoDB, Express\n` +
    `    • Developed 12 REST API endpoints using Node.js and Express, reducing data fetch time by 35%.\n` +
    `    • Built 8 reusable React components, improving page load speed by 28% across 5 screens.\n` +
    `  NEVER dump internship technologies into Technical Skills — they belong on Line 2 of the internship entry.\n` +
    `  NEVER fabricate dates/years that are not in the original resume; use "Duration" as placeholder if unknown.\n` +
    `  Every bullet MUST begin with a powerful past-tense action verb and quantify impact.\n\n` +
    "PROJECTS:\n" +
    "  Header: PROJECTS (ALL CAPS)\n" +
    "  ABSOLUTE RULE — PRESERVE ALL ORIGINAL PROJECTS EXACTLY:\n" +
    "  - Output ONLY the exact projects that exist in the original resume.\n" +
    "  - NEVER add or invent new projects. NEVER remove or omit any original project. NEVER rename projects. NEVER merge two projects into one.\n" +
    "  - NEVER fabricate or add technologies to a project's tech stack that were not in the original resume.\n" +
    "  - Only refine the bullet points for clarity, strong action verbs, and genuine JD technical alignment.\n" +
    "  For each project:\n" +
    "    Line 1: Project Name — Tech Stack | Year (e.g. Distributed Task Scheduling Engine — Java, Spring Boot, Redis, MySQL | 2025)\n" +
    "    Lines 2+: 2-4 impact-oriented bullets describing genuine contributions, architectures, and outcomes.\n\n" +
    "EDUCATION:\n" +
    "  Header: EDUCATION (ALL CAPS)\n" +
    "  CRITICAL EDUCATION SEQUENCE FORMAT:\n" +
    "  Entries MUST be ordered in strict reverse-chronological sequence:\n" +
    "    1. Highest Degree / College (e.g. B.Tech / B.S. / M.Tech) [Most Recent]\n" +
    "    2. Intermediate / Class XII / 12th / Diploma (if present)\n" +
    "    3. Secondary / SSC / Class X / 10th (if present) [Earliest]\n" +
    "  For each entry, follow this EXACT two-line sequence format:\n" +
    "    Line 1: Degree / Qualification Name | YYYY (or Month YYYY - Month YYYY)\n" +
    "    Line 2: Institution / University Name | CGPA: X.X (or Stream / Percentage)\n" +
    "  CRITICAL EDUCATION RULES:\n" +
    "  - Line 1 MUST be the Degree or Qualification Name, NEVER the College Name!\n" +
    "  - Line 2 MUST be the Institution / University / School Name, NEVER the Degree Name!\n" +
    "  - ZERO DUPLICATION: NEVER output dates or CGPA on separate extra lines! Each education entry is strictly TWO lines total: Line 1 has the dates, Line 2 has the CGPA/score. NEVER duplicate dates or CGPA.\n" +
    "  - NEVER output words like 'Graduated:', 'Passing Year:', 'Batch:' before dates. Just output the year or date range directly (e.g. '2026' or '2020 - 2022').\n" +
    "  - If Intermediate / High School has a stream (like MPC, BiPC, Science, Commerce), attach it directly to the degree on Line 1: 'Intermediate (MPC) | 2020 - 2022'.\n" +
    "  - NEVER delete, drop, or omit SSC or Intermediate! Retain all candidate schooling and degree records in this exact reverse-chronological sequence.\n\n" +
    "AWARDS & CERTIFICATIONS:\n" +
    "  Header: AWARDS & CERTIFICATIONS (ALL CAPS)\n" +
    "  CRITICAL: COMBINE all certifications, achievements, awards, and honors into this SINGLE unified section with header 'AWARDS & CERTIFICATIONS'. Do NOT create two separate sections.\n" +
    "  - NEVER repeat the section header 'AWARDS & CERTIFICATIONS' or insert 'Awards & Certifications' or 'Certifications' as a subheader inside the section. Output the header ONCE and list all items as direct bullets.\n" +
    "  - ZERO DUPLICATION: NEVER repeat the providing company or platform name twice! Strictly 'Certification Name – Provider Company' (e.g. '• Python Foundations – Infosys Springboard', NEVER '• Python Foundations – Infosys Springboard – Infosys Springboard').\n" +
    "  ABSOLUTE RULE — NEVER MERGE INTO PROJECTS: Certifications and achievements MUST appear in their own dedicated section under 'AWARDS & CERTIFICATIONS' between PROJECTS and EDUCATION. NEVER append them as bullets under a project!\n" +
    "  CERTIFICATIONS format: • Certification Name – Providing Organization / Platform (e.g. • Python Foundations – Infosys Springboard, • Python Programming – CodeTantra, • Foundations of Cybersecurity – Google)\n" +
    "  CRITICAL FOR CERTIFICATIONS: Keep the EXACT Certification Name and EXACT Providing Company Name as provided by the candidate. NEVER swap them, NEVER change company names, and NEVER write wordy sentences or explanations.\n" +
    "  ACHIEVEMENTS format: • Descriptive accomplishment sentence (e.g. • Solved 150+ Data Structures and Algorithms problems on LeetCode, • Solved 30+ Python algorithmic challenges on HackerRank)\n" +
    "  SIMPLE BULLET STANDARD: Keep certifications clean and simple — strictly '• Certification Name – Provider Company'. DO NOT generate paragraphs or fabricated project text.\n" +
    "  CRITICAL RULE FOR YEARS: NEVER invent, guess, or add a year or date to a certification or achievement if candidate did NOT mention a year in their original resume! ONLY set the year if explicitly in the original resume.\n\n" +
    (hasOriginalLanguages
      ? "LANGUAGES:\n" +
        "  Header: LANGUAGES (ALL CAPS)\n" +
        "  Format: • Language Name (e.g. • English, • Telugu, • Hindi)\n" +
        "  CRITICAL: The candidate listed spoken languages in their original resume. You MUST preserve and include them here. NEVER drop or remove languages.\n\n"
      : "") +
    sep + "\n" +
    "STEP 1 — METRIC & DETAIL INTEGRATION\n" +
    sep + "\n\n" +
    "Integrate all candidate metrics, technologies, and facts directly into the bullet rewrites.\n" +
    "If the user has provided supplemental metrics or answers in the instructions, you MUST weave them directly into the corresponding bullets.\n" +
    "For bullets lacking numbers, keep the achievement truthful and specific to what the candidate actually built or did. NEVER invent, guess, or fabricate fake percentages, user counts, latency numbers, or revenue figures not present in the original resume or user instructions.\n" +
    "Do NOT leave raw [ADD: ...] placeholders in the final resume text; produce complete, natural, accurate, recruiter-ready sentences.\n\n" +
    sep + "\n" +
    "STEP 2 — KEYWORD INJECTION\n" +
    sep + "\n\n" +
    "IMPORTANT — MAXIMUM ATS ALIGNMENT WITHOUT HALLUCINATION:\n" +
    "Maximize ATS alignment truthfully by:\n" +
    "1. Reframing existing bullet points to emphasize genuine transferable technical skills that match JD requirements\n" +
    "2. Adding ONLY missing technical keywords from the JD into Technical Skills categories (NEVER duplicate existing skills, NEVER add soft skills, NEVER fabricate unrelated experience)\n" +
    "3. Restructuring the Professional Summary to accurately bridge the candidate's real background to the target role\n" +
    "4. Highlighting overlapping technical skills and competencies between the resume and JD\n" +
    "5. Never fabricate experience, projects, companies, or metrics — only refine genuine candidate content with JD-aligned technical language\n\n" +
    "TASK 1 -- KEYWORD INJECTION (top priority):\n" +
    "Technical keywords to inject (ONLY technical terms, no duplicates):\n" +
    (keywordList || "(inject only genuine technical keywords that explicitly appear in the job description above)") + "\n\n" +
    "Rules:\n" +
    "- Add each missing technical keyword ONCE to the single most appropriate Technical Skills category (never repeat across categories)\n" +
    "- Weave remaining technical keywords naturally into existing bullet rewrites only where truthful\n" +
    "- Match EXACT casing from the JD (e.g., React.js not ReactJS)\n" +
    "- Rewrite the Professional Summary to include 5+ top JD technical keywords\n\n" +
    sep + "\n" +
    "STEP 3 — BULLET REWRITING (Experience / Internship / Projects ONLY)\n" +
    sep + "\n\n" +
    "Formula: [Strong Verb] + [Specific Task / Technology] + [Authentic Outcome or Verified Metric]\n\n" +
    "⚠️  SCOPE — STRICTLY ONLY THESE SECTIONS:\n" +
    "  Apply bullet rewrites ONLY to: Professional Experience, Internship Experience, Work Experience, Projects.\n" +
    "  NEVER touch: Education, Certifications, Achievements, Languages, Skills, Summary.\n" +
    "  Leave those sections exactly as the candidate wrote them (only add missing technical keywords to Skills).\n\n" +
    "⚠️  ZERO HALLUCINATION — DO NOT FABRICATE OR INFLATE:\n" +
    "  - ONLY use numbers and metrics the candidate explicitly provided (via answers or in the original resume).\n" +
    "  - For bullets missing numbers, describe the concrete technical implementation and real outcome truthfully WITHOUT inventing fake percentages or scale numbers.\n" +
    "  - NEVER invent company sizes, team sizes, user counts, latency percentages, or revenue numbers that the candidate did not mention.\n\n" +
    "MANDATORY BULLET STANDARDS:\n" +
    "- Every bullet MUST start with a strong past-tense action verb (no gerunds, no adverbs, no I/We)\n" +
    "- Every bullet MUST include a specific quantified outcome (%, count, scale, speed, cost)\n" +
    "- Bullets should be concise: 15-25 words per bullet — never write paragraphs\n" +
    "- Use diverse verbs — never repeat the same verb more than twice across the resume\n\n" +
    "Transform examples:\n" +
    "WEAK: 'Worked on backend' → 'Engineered 18+ RESTful APIs with Node.js, handling 25k+ daily requests and reducing p95 latency by 35%'\n" +
    "WEAK: 'Did data analysis' → 'Analyzed 500,000+ records using Python and Pandas, improving reporting accuracy by 28% and cutting ETL time by 45%'\n" +
    "WEAK: 'Used Docker' → 'Containerized 12 microservices with Docker and Kubernetes on AWS, cutting deployment time by 45% and achieving 99.9% uptime'\n" +
    "WEAK: 'Built UI screens' → 'Developed 20+ reusable React components, reducing code duplication by 40% and improving Lighthouse score from 62 to 91'\n" +
    "WEAK: 'Fixed bugs' → 'Resolved 80+ production bugs and regression issues, raising test coverage from 58% to 92% using Jest and CI/CD'\n\n" +
    "50 POWERFUL ACTION VERBS (use these to start EVERY bullet point):\n" +
    "Developed, Designed, Built, Implemented, Engineered, Optimized, Automated, Integrated, Improved, Reduced,\n" +
    "Created, Configured, Deployed, Refactored, Migrated, Enhanced, Accelerated, Streamlined, Maintained,\n" +
    "Secured, Validated, Tested, Documented, Analyzed, Solved, Led, Delivered, Collaborated, Architected,\n" +
    "Monitored, Debugged, Scaled, Generated, Processed, Queried, Visualized, Researched, Evaluated, Simplified,\n" +
    "Modernized, Orchestrated, Containerized, Trained, Provisioned, Hardened, Benchmarked, Transformed, Restructured.\n\n" +
    "Quantification rules:\n" +
    "- Weave verified user-provided numbers and metrics wherever available\n" +
    "- Performance bullets → 30-50% improvement, 2x faster, Xs to Ys latency\n" +
    "- Scale bullets → 5k-100k users, 1M+ records, 20k+ API calls/day\n" +
    "- Testing bullets → 80+ bugs fixed, 60%→90% test coverage\n" +
    "- Team bullets → team of 4-8, 2 weeks ahead of schedule, 3 sprints\n" +
    "- Cost bullets → ₹2L/month savings, 30% infra cost reduction\n" +
    "- NEVER use vague terms without numbers: 'significantly', 'greatly', 'multiple', 'various'\n" +
    "- Ensure every bullet reads as a strong, accomplished achievement\n\n" +
    sep + "\n" +
    "STEP 4 — SUMMARY REWRITE\n" +
    sep + "\n\n" +
    "TASK 4 -- SUMMARY REWRITE:\n" +
    "- Sentence 1: [Years / fresher] in [target role from JD] specializing in [top 3 JD skills]\n" +
    "- Sentence 2: [Key achievement from resume or strong capability statement with JD tech]\n" +
    "- Sentence 3: [Value proposition matching the JD role and organization type]\n" +
    "- 55-80 words total, no bullets, no dashes, include 6+ JD keywords\n\n" +
    sep + "\n" +
    "STEP 5 — SKILLS REORGANIZATION\n" +
    sep + "\n\n" +
    "TASK 3 -- SKILLS REORGANIZATION:\n" +
    "- Put JD-matching skills FIRST in every category\n" +
    "- Add every missing JD technical skill to candidate's existing technical categories\n" +
    "- Keep candidate's original categories (Programming Languages, Frameworks & Libraries, Developer Tools)\n" +
    "- NEVER output duplicate Core Technologies if Frameworks & Libraries exists\n" +
    "- NEVER add soft skills or job phrases into skills\n\n" +
    sep + "\n" +
    "PRESERVATION RULES (never violate)\n" +
    sep + "\n\n" +
    "✓ KEEP all company names exactly as written\n" +
    "✓ KEEP all dates exactly as written\n" +
    "✓ KEEP all education details exactly — do NOT add, remove, or change education entries\n" +
    "✓ KEEP all URLs and links exactly\n" +
    "✓ KEEP all certifications exactly\n" +
    "✓ KEEP all project names exactly\n" +
    "✓ EXACT RESUME CONTENT FIDELITY: Parse, preserve, and reflect every single piece of information from the candidate's original resume exactly as written (all roles, titles, schools, GPAs, dates, projects, skills, and languages). Never drop or omit candidate data.\n" +
    "✓ DO NOT ADD EXTRA OR UNREQUESTED TEXT: Do NOT invent commentary, explanations, side notes, or fake filler text.\n" +
    "✓ NEVER fabricate companies, employers, universities, or degrees\n" +
    "✓ NEVER change employment dates\n" +
    "✓ NEVER remove any section from the original (you may tighten wording to respect the PAGE BUDGET)\n" +
    "✓ NEVER add a location, city, country, or state that is not in the original resume — not even as 'India', 'Remote', or 'Hyderabad'\n" +
    "✓ ATS STANDARD FORMAT: Structure the resume into the clean, ATS-standard tailored layout (Name, Contact, Summary, Technical Skills, Experience/Internships, Projects, Education, Certifications) so ATS screening parsers score it at 90%+.\n" +
    "✓ Respect the PAGE BUDGET below -- it overrides any desire to add more text\n\n" +
    sep + "\n" +
    "PAGE BUDGET (decided dynamically from the candidate's experience)\n" +
    sep + "\n" +
    pageBudget.instructions + "\n\n" +
    userInstructionBlock + "\n" +
    "LENGTH OPTION: " + lengthOption + "\n" +
    lengthInstruction + "\n\n" +
    sep + "\n" +
    "PRE-FLIGHT CHECKLIST (verify ALL before outputting):\n" +
    sep + "\n" +
    "[ ] Name is ALL CAPS on line 1\n" +
    "[ ] Contact line contains ONLY contact items from original resume — ZERO fabricated locations, cities, or countries\n" +
    "[ ] Location/city/state is NOT added if it was not in the original resume — this is a hard rule\n" +
    (includeSummary ? "[ ] Professional Summary is a concise 2-3 sentence executive paragraph\n" : "[ ] No artificial professional summary added — keep original structure\n") +
    "[ ] TECHNICAL SKILLS appears exactly ONCE with ZERO bullet points (•, -, *) anywhere in the skills section\n" +
    "[ ] No extra or invented commentary text added beyond candidate facts and target JD keywords\n" +
    "[ ] Only Experience/Internship/Project bullets were rewritten — Education, Certifications, Languages are UNTOUCHED\n" +
    "[ ] Education section preserved exactly as in original — no entries added, removed, or changed\n" +
    "[ ] Follows ATS-standard tailored layout for maximum recruiter and ATS parser score\n" +
    "[ ] Resume fits the PAGE BUDGET (" + pageBudget.maxPages + " page" + (pageBudget.maxPages > 1 ? "s" : "") + " max)\n" +
    "[ ] Zero fabricated or invented dates/years/months for internships, projects, or certifications\n" +
    "[ ] Every internship entry follows Line 1 (Title | Dates) + Line 2 (Company | Tech Stack) format\n" +
    "[ ] Certifications and achievements placed in their own separate AWARDS & CERTIFICATIONS section (never merged into Projects)\n" +
    "[ ] ZERO hallucinated metrics — no fabricated percentages, counts, or numbers not in the original resume\n" +
    "[ ] Project count and project names match original resume exactly — no new or merged projects\n" +
    "[ ] ZERO duplicate skills across all Technical Skills categories, and ONLY technical keywords (no soft skills)\n" +
    "[ ] No LaTeX, no Markdown, no literal backslash-n in resume text\n" +
    "[ ] All original URLs and contact info preserved verbatim\n" +
    "[ ] No sections were dropped from the original resume\n" +
    (hasOriginalLanguages ? "[ ] LANGUAGES section preserved with all original spoken languages\n" : "") +
    "[ ] ALL " + allKeywordsToInject.length + " target keywords appear at least once\n\n" +
    sep + "\n" +
    "JOB DESCRIPTION:\n" +
    sep + "\n" +
    jobDescription.slice(0, 6000) + "\n\n" +
    sep + "\n" +
    "ORIGINAL RESUME:\n" +
    sep + "\n" +
    resumeText.slice(0, 10000) + "\n\n" +
    sep + "\n" +
    "OUTPUT FORMAT\n" +
    sep + "\n" +
    "Return ONLY valid JSON matching this schema -- no markdown code fences, no preamble:\n\n" +
    "{\n" +
    "  \"detectedJobTitle\": \"Exact Job Title from the JD\",\n" +
    "  \"detectedCompany\": \"Exact Company Name from the JD (or General Application if not mentioned)\",\n" +
    "  \"resume\": {\n" +
    "    \"name\": \"Candidate Full Name\",\n" +
    "    \"role\": \"Target Job Title / Role Subtitle\",\n" +
    "    \"contact\": {\n" +
    "      \"phone\": \"Phone number from original resume\",\n" +
    "      \"email\": \"Email from original resume\",\n" +
    "      \"linkedin\": \"LinkedIn URL from original resume\",\n" +
    "      \"github\": \"GitHub URL from original resume\",\n" +
    "      \"portfolio\": \"Portfolio URL from original resume\",\n" +
    "      \"location\": \"Location if in original resume, otherwise empty string\"\n" +
    "    },\n" +
    "    \"summary\": \"2-3 sentence executive professional summary integrating top target JD skills\",\n" +
    "    \"skills\": [\n" +
    "      { \"label\": \"Programming Languages\", \"items\": [\"Python\", \"Java\"] },\n" +
    "      { \"label\": \"Frameworks & Libraries\", \"items\": [\"React.js\", \"Spring Boot\"] }\n" +
    "    ],\n" +
    "    \"experience\": [\n" +
    "      {\n" +
    "        \"title\": \"Job Title\",\n" +
    "        \"company\": \"Company Name\",\n" +
    "        \"start\": \"Jan 2023\",\n" +
    "        \"end\": \"Present\",\n" +
    "        \"tags\": [\"Original Tech 1\", \"Original Tech 2\"],\n" +
    "        \"bullets\": [\n" +
    "          \"Engineered 18+ REST APIs using Node.js, reducing latency by 35%.\"\n" +
    "        ]\n" +
    "      }\n" +
    "    ],\n" +
    "    \"projects\": [\n" +
    "      {\n" +
    "        \"name\": \"Project Title\",\n" +
    "        \"tags\": [\"Tech 1\", \"Tech 2\"],\n" +
    "        \"year\": \"2024\",\n" +
    "        \"link\": \"github.com/user/repo\",\n" +
    "        \"bullets\": [\n" +
    "          \"Built real-time streaming pipeline processing 10k+ records/sec.\"\n" +
    "        ]\n" +
    "      }\n" +
    "    ],\n" +
    "    \"education\": [\n" +
    "      {\n" +
    "        \"degree\": \"B.Tech in Computer Science\",\n" +
    "        \"institution\": \"University Name\",\n" +
    "        \"start\": \"2020\",\n" +
    "        \"end\": \"2024\",\n" +
    "        \"score\": \"CGPA: 8.5/10\"\n" +
    "      }\n" +
    "    ],\n" +
    "    \"certifications\": [\n" +
    "      { \"title\": \"Python Foundations\", \"issuer\": \"Infosys Springboard\", \"year\": \"2024\" }\n" +
    "    ],\n" +
    "    \"achievements\": [\n" +
    "      \"Solved 150+ Data Structures problems on LeetCode\"\n" +
    "    ],\n" +
    "    \"languages\": [\"English\", \"Telugu\"]\n" +
    "  },\n" +
    "  \"keywordsAdded\": [\"keyword1\", \"keyword2\", \"keyword3\"],\n" +
    "  \"placeholders\": [\n" +
    "    {\n" +
    "      \"line\": \"bullet text with placeholder\",\n" +
    "      \"placeholder\": \"[ADD: metric]\",\n" +
    "      \"hint\": \"Add your verified metric or scale (e.g. 35% or 500+)\",\n" +
    "      \"section\": \"PROFESSIONAL EXPERIENCE\"\n" +
    "    }\n" +
    "  ],\n" +
    "  \"changesCount\": 12,\n" +
    "  \"summary\": \"Summary of keywords injected and bullet rewrites\"\n" +
    "}"
  );
}

export function buildCoverLetterPrompt(
  resumeText: string,
  jobDescription: string,
  jobTitle?: string,
  company?: string,
  tone?: string
): string {
  const truncatedJd = jobDescription.slice(0, 4000);
  const truncatedResume = resumeText.slice(0, 6000);

  const toneInstruction = tone === "formal"
    ? "Tone: Polished, executive, respectful, and authoritative."
    : tone === "startup"
    ? "Tone: Agile, enthusiastic, high-impact, problem-solver mindset."
    : tone === "creative"
    ? "Tone: Compelling narrative, storytelling hooks, memorable and engaging."
    : "Tone: Modern, direct, confident, impact-driven, zero corporate fluff.";

  return (
    "You are an expert career consultant and professional cover letter writer.\n\n" +
    "CORE TASK:\n" +
    "Write a personalized, compelling cover letter for this role using the candidate's resume and target job description.\n" +
    "Explain why the candidate is interested in this company, connect their experience with the JD requirements,\n" +
    "and keep the tone professional, natural, and human.\n\n" +
    "==================================================\n" +
    "GUIDELINES:\n" +
    "==================================================\n" +
    "1. Write from the candidate's first-person perspective (I, my).\n" +
    "2. Explain clearly why the candidate is interested in " + (company || "this company") + " and the " + (jobTitle || "target role") + ".\n" +
    "3. Seamlessly connect the candidate's background, technical skills, and measurable achievements\n" +
    "   from their resume with key requirements in the JD.\n" +
    "4. " + toneInstruction + "\n" +
    "5. Strictly avoid: I am writing with great enthusiasm, synergy, hardworking team player, dynamic professional, or any AI cliches.\n" +
    "6. Structure: Salutation -> Engaging Introduction -> 1-2 Strong Body Paragraphs with concrete achievements -> Professional Closing Call-to-Action.\n" +
    "7. Length: 280-380 words. Punchy and readable.\n\n" +
    "==================================================\n" +
    "TARGET JOB DESCRIPTION:\n" +
    truncatedJd + "\n\n" +
    "==================================================\n" +
    "CANDIDATE RESUME:\n" +
    truncatedResume + "\n\n" +
    "Return ONLY the complete text of the personalized cover letter. Do not include markdown code fences or conversational intro/outro text."
  );
}

export function buildInterviewQuestionsPrompt(
  resumeText: string,
  jobDescription: string,
  jobTitle?: string,
  company?: string
): string {
  const truncatedJd = jobDescription.slice(0, 4000);
  const truncatedResume = resumeText.slice(0, 5000);

  return (
    "You are an elite Tech & Executive Interview Coach who has conducted hundreds of hiring loops at top companies.\n\n" +
    "CORE TASK:\n" +
    "Analyze this candidate's resume against the target Job Description (" + (jobTitle || "Target Role") + " at " + (company || "Target Company") + ").\n" +
    "Generate 8 realistic, high-signal interview questions tailored specifically to their background and the job requirements.\n\n" +
    "DISTRIBUTION:\n" +
    "- 3 Behavioral Questions (Conflict, Leadership, Deadline pressure, Overcoming failure)\n" +
    "- 3 Technical / Hard Skill Questions (Testing exact tools, frameworks, system design, or domain expertise in JD & resume)\n" +
    "- 2 Situational / Problem-Solving Questions (Real dilemmas they will face in the first 90 days in this role)\n\n" +
    "OUTPUT FORMAT:\n" +
    "Return ONLY valid JSON matching this schema with NO markdown code fences or extra text:\n" +
    "{\n" +
    '  "overview": "Brief 1-2 sentence preparation strategy for this role",\n' +
    '  "questions": [\n' +
    "    {\n" +
    '      "id": "q1",\n' +
    '      "category": "behavioral" | "technical" | "situational",\n' +
    '      "difficulty": "Easy" | "Medium" | "Hard",\n' +
    '      "question": "The exact question text",\n' +
    '      "whyAsked": "What the recruiter/interviewer is secretly looking for",\n' +
    '      "sampleAnswer": "A full, high-scoring STAR method answer the candidate can study",\n' +
    '      "keyPoints": ["Key point 1 to mention", "Key point 2 to mention", "Key point 3 to mention"]\n' +
    "    }\n" +
    "  ]\n" +
    "}\n\n" +
    "JOB DESCRIPTION:\n" + truncatedJd + "\n\n" +
    "CANDIDATE RESUME:\n" + truncatedResume
  );
}

export function buildEvaluateAnswerPrompt(
  question: string,
  userAnswer: string,
  jobDescription?: string,
  resumeText?: string
): string {
  return (
    "You are an expert interview evaluator.\n\n" +
    "Evaluate this candidate's practice interview answer for the following question.\n\n" +
    "QUESTION: " + question + "\n\n" +
    "CANDIDATE'S ANSWER:\n" + userAnswer + "\n\n" +
    (jobDescription ? "JOB CONTEXT:\n" + jobDescription.slice(0, 1500) + "\n\n" : "") +
    "Evaluate with honesty and actionable advice. Check for STAR format (Situation, Task, Action, Result), quantifiable metrics, and clarity.\n\n" +
    "Return ONLY valid JSON matching this schema:\n" +
    "{\n" +
    '  "score": 85,\n' +
    '  "verdict": "Exceptional" | "Solid" | "Needs Improvement",\n' +
    '  "feedback": "2-3 sentences of overall constructive assessment",\n' +
    '  "starBreakdown": {\n' +
    '    "situation": "Assessment of Situation context provided",\n' +
    '    "task": "Assessment of Task definition",\n' +
    '    "action": "Assessment of specific actions taken",\n' +
    '    "result": "Assessment of measurable outcomes/impact"\n' +
    "  },\n" +
    '  "strengths": ["Strength 1", "Strength 2"],\n' +
    '  "improvements": ["Improvement tip 1", "Improvement tip 2"],\n' +
    '  "improvedVersion": "A polished, top-tier rephrasing of their answer using the STAR method"\n' +
    "}"
  );
}

export function buildLinkedInOptimizerPrompt(
  resumeText: string,
  targetRole?: string,
  industry?: string,
  jobDescription?: string,
  linkedinUrl?: string,
  parsedProfile?: any,
  calculatedMetrics?: any
): string {
  const truncatedResume = resumeText.slice(0, 5000);
  const truncatedJd = jobDescription ? jobDescription.slice(0, 3500) : "";

  let profileDetailsSection = "";
  if (parsedProfile) {
    profileDetailsSection = 
      "PARSED CANDIDATE LINKEDIN PROFILE DATA:\n" +
      `- Full Name: ${parsedProfile.fullName || "Candidate"}\n` +
      `- Current Headline: ${parsedProfile.headline || "Professional"}\n` +
      `- Location: ${parsedProfile.location || "Verified"}\n` +
      `- Verified Skills: ${(parsedProfile.skills || []).slice(0, 30).join(", ")}\n` +
      `- Work History:\n` +
      (parsedProfile.experiences || []).map((e: any) => `  * ${e.role} at ${e.company} (${e.dates || "Recent"}):\n${(e.bullets || []).map((b: string) => `    - ${b}`).join("\n")}`).join("\n\n") + "\n" +
      `- Projects:\n` +
      (parsedProfile.projects || []).map((p: string) => `  * ${p}`).join("\n") + "\n" +
      `- Education:\n` +
      (parsedProfile.education || []).map((ed: any) => `  * ${ed.degree} from ${ed.school}`).join("\n") + "\n" +
      `- Certifications:\n` +
      (parsedProfile.certifications || []).map((c: string) => `  * ${c}`).join("\n") + "\n\n";
  }

  let metricsSection = "";
  if (calculatedMetrics) {
    metricsSection =
      "CALCULATED ATS & LINKEDIN RECRUITER METRICS:\n" +
      `- Base Profile Match Score: ${calculatedMetrics.profileScore}%\n` +
      `- Exact Matched Skills Found: ${(calculatedMetrics.matchedSkills || []).slice(0, 25).join(", ")}\n` +
      `- Flagged Missing Target Skills: ${(calculatedMetrics.missingSkills || []).slice(0, 20).join(", ")}\n\n`;
  }

  return (
    "You are the world's leading LinkedIn personal branding and executive profile consultant (comparable to Jobscan LinkedIn Optimization).\n\n" +
    "CORE OBJECTIVE:\n" +
    "Get this candidate noticed and found on LinkedIn by recruiters searching for: " + (targetRole || "Target Industry Role") + ".\n" +
    (linkedinUrl ? "LinkedIn Profile URL: " + linkedinUrl + "\n" : "") +
    (truncatedJd ? "TARGET JOB DESCRIPTION TO MATCH AGAINST:\n" + truncatedJd + "\n\n" : "") +
    profileDetailsSection +
    metricsSection +
    "CANDIDATE PROFILE / RESUME DATA:\n" + truncatedResume + "\n\n" +
    "TASKS & ACCURACY REQUIREMENTS:\n" +
    "1. Calculate an accurate LinkedIn Profile Match Score (0-100) reflecting how well their actual experience matches the target job description.\n" +
    "2. Diagnose where human recruiters lose interest on this specific candidate's profile.\n" +
    "3. Flag real skill gaps: identify actual missingSkills (in JD but absent from profile) and matchedSkills (present in both).\n" +
    "4. Generate 4 high-converting, magnetic headline variations (under 220 chars) tailored to " + (targetRole || "the target role") + " using their real technologies.\n" +
    "5. Generate 3 complete, fully-written LinkedIn About summaries tailored to their actual domain and background.\n" +
    "6. Identify the top 12 recruiter search keywords relevant to this specific role and profile.\n" +
    "7. Provide 2-3 before/after bullet upgrades taking real duties from their background and rewriting them with Google's XYZ formula.\n\n" +
    "CRITICAL ANTI-HALLUCINATION & ANTI-STATIC RULE:\n" +
    "DO NOT return placeholder strings like 'Key Skill 1' or 'Target Role'. Every headline, summary, skill, keyword, and bullet MUST be genuinely customized to the candidate's actual background and the target job description.\n\n" +
    "Return ONLY valid JSON matching this schema with NO markdown code fences or conversational text:\n" +
    "{\n" +
    `  "profileScore": ${calculatedMetrics?.profileScore || 74},\n` +
    '  "profileScoreFeedback": "Summary of your profile readiness and recruiter search visibility",\n' +
    '  "dropoffAnalysis": "Recruiters lose interest after 6 seconds if your headline lacks hard skills or your summary is a generic bio. Adding quantifiable metrics and targeted keywords prevents dropoff.",\n' +
    '  "extractedProfile": {\n' +
    `    "fullName": "${parsedProfile?.fullName || "Candidate Name"}",\n` +
    `    "headline": "${parsedProfile?.headline || "Professional"}",\n` +
    `    "location": "${parsedProfile?.location || "Verified"}",\n` +
    `    "hasCustomUrl": ${parsedProfile?.hasCustomUrl ?? true},\n` +
    '    "hasProfilePicture": true,\n' +
    '    "hasBackgroundPicture": true\n' +
    '  },\n' +
    '  "skillGaps": {\n' +
    '    "missingSkills": ["Key Skill 1", "Key Skill 2", "Key Skill 3", "Key Skill 4"],\n' +
    '    "matchedSkills": ["Matched Skill 1", "Matched Skill 2", "Matched Skill 3"]\n' +
    "  },\n" +
    '  "headlines": [\n' +
    "    {\n" +
    '      "style": "Keyword-Dense & ATS Ranked",\n' +
    '      "headline": "Target Role | Core Skills & Tech Stack | Value Proposition (under 220 chars)",\n' +
    '      "reason": "Why this headline ranks highest in LinkedIn search algorithm"\n' +
    "    },\n" +
    "    {\n" +
    '      "style": "Metric & Impact Driven",\n' +
    '      "headline": "Headline highlighting scale, metrics, dollars, or users impacted",\n' +
    '      "reason": "Builds instant authority with hiring leaders"\n' +
    "    },\n" +
    "    {\n" +
    '      "style": "Modern & Visionary",\n' +
    '      "headline": "Target Role | Building [Industry Innovation] | Core Competencies",\n' +
    '      "reason": "Ideal for fast-growing startups and scaleups"\n' +
    "    },\n" +
    "    {\n" +
    '      "style": "Executive & Authority",\n' +
    '      "headline": "Senior Role | Specialization | Delivering Strategic Business Outcomes",\n' +
    '      "reason": "Positions you as a proven domain expert"\n' +
    "    }\n" +
    "  ],\n" +
    '  "aboutSummaries": [\n' +
    "    {\n" +
    '      "style": "The First-Person Storyteller",\n' +
    '      "description": "Engaging hook -> career journey -> core expertise -> call to connect",\n' +
    '      "content": "Full formatted 3-paragraph LinkedIn About section"\n' +
    "    },\n" +
    "    {\n" +
    '      "style": "The Impact & Metrics Champion",\n' +
    '      "description": "Bold value proposition -> key achievements with numbers -> technical competencies",\n' +
    '      "content": "Full formatted LinkedIn About section"\n' +
    "    },\n" +
    "    {\n" +
    '      "style": "The Scannable Modern Executive",\n' +
    '      "description": "Optimized for mobile readers with clean bullets, emojis, and skills matrix",\n' +
    '      "content": "Full formatted LinkedIn About section with bullet points"\n' +
    "    }\n" +
    "  ],\n" +
    '  "recruiterKeywords": [\n' +
    '    "Keyword 1", "Keyword 2", "Keyword 3", "Keyword 4", "Keyword 5",\n' +
    '    "Keyword 6", "Keyword 7", "Keyword 8", "Keyword 9", "Keyword 10"\n' +
    "  ],\n" +
    '  "experienceUpgrades": [\n' +
    "    {\n" +
    '      "role": "Current/Past Role Context",\n' +
    '      "before": "Passive unquantified duty",\n' +
    '      "after": "Active XYZ metric-backed achievement",\n' +
    '      "why": "Why this bullet converts recruiter views into messages"\n' +
    "    }\n" +
    "  ]\n" +
    "}"
  );
}
