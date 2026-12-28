import { localScore, SCORING_VERSION } from "../scorer";
import { validateOptimizedFacts } from "../../resume/fact-validator";

interface RoleFixture {
  role: string;
  required: string[];
  preferred: string[];
  unrelatedSkills: string[];
}

const ROLE_FIXTURES: RoleFixture[] = [
  { role: "Frontend Developer", required: ["React", "TypeScript", "JavaScript", "HTML", "CSS"], preferred: ["Next.js", "Tailwind"], unrelatedSkills: ["SAP", "Kubernetes", "IFRS 9"] },
  { role: "Backend Developer", required: ["Node.js", "PostgreSQL", "REST API", "TypeScript", "Docker"], preferred: ["Redis", "AWS"], unrelatedSkills: ["Photoshop", "Figma", "IFRS 9"] },
  { role: "Full Stack Developer", required: ["React", "Node.js", "PostgreSQL", "TypeScript", "REST API"], preferred: ["Docker", "AWS"], unrelatedSkills: ["CAD", "Nursing", "SAP"] },
  { role: "Java Developer", required: ["Java", "Spring Boot", "MySQL", "REST API", "Git"], preferred: ["Docker", "Kafka"], unrelatedSkills: ["Flutter", "Unity", "Tableau"] },
  { role: "Python Developer", required: ["Python", "Django", "PostgreSQL", "REST API", "Git"], preferred: ["Docker", "FastAPI"], unrelatedSkills: ["Swift", "Kotlin", "SolidWorks"] },
  { role: "Data Analyst", required: ["SQL", "Python", "Power BI", "Excel", "Data Analysis"], preferred: ["Tableau", "EDA"], unrelatedSkills: ["Kubernetes", "Android", "Verilog"] },
  { role: "Data Scientist", required: ["Python", "SQL", "Machine Learning", "Pandas", "NumPy"], preferred: ["scikit-learn", "TensorFlow"], unrelatedSkills: ["WordPress", "Photoshop", "Cisco"] },
  { role: "AI Engineer", required: ["Python", "LLM", "Generative AI", "RAG", "FastAPI"], preferred: ["PyTorch", "Docker"], unrelatedSkills: ["Accounting", "AutoCAD", "SAP"] },
  { role: "Machine Learning Engineer", required: ["Python", "Machine Learning", "TensorFlow", "PyTorch", "SQL"], preferred: ["Docker", "MLOps"], unrelatedSkills: ["WordPress", "SEO", "Excel"] },
  { role: "Generative AI Engineer", required: ["Python", "Generative AI", "LLM", "Prompt Engineering", "RAG"], preferred: ["FastAPI", "Vector Databases"], unrelatedSkills: ["Android", "Java", "SAP"] },
  { role: "DevOps Engineer", required: ["Docker", "Kubernetes", "CI/CD", "AWS", "Linux"], preferred: ["Terraform", "Jenkins"], unrelatedSkills: ["Photoshop", "Excel", "Biology"] },
  { role: "Cloud Engineer", required: ["AWS", "Linux", "Docker", "Terraform", "Python"], preferred: ["Kubernetes", "CI/CD"], unrelatedSkills: ["Figma", "Accounting", "Nursing"] },
  { role: "QA Automation Engineer", required: ["Selenium", "Java", "Test Automation", "API Testing", "Git"], preferred: ["Playwright", "CI/CD"], unrelatedSkills: ["Nursing", "Accounting", "Tableau"] },
  { role: "Cybersecurity Analyst", required: ["SIEM", "Incident Response", "Network Security", "Linux", "Python"], preferred: ["SOC", "Firewall"], unrelatedSkills: ["Photoshop", "React", "Marketing"] },
  { role: "Software Engineer", required: ["Python", "Java", "Data Structures", "Algorithms", "SQL"], preferred: ["Docker", "AWS"], unrelatedSkills: ["Nursing", "Accounting", "Figma"] },
  { role: "Technical Support Engineer", required: ["Troubleshooting", "Linux", "SQL", "Networking", "Customer Support"], preferred: ["Python", "Monitoring"], unrelatedSkills: ["Figma", "Unity", "Photoshop"] },
  { role: "Business Analyst", required: ["SQL", "Excel", "Stakeholder Management", "Requirements Gathering", "Power BI"], preferred: ["Jira", "Tableau"], unrelatedSkills: ["Verilog", "Kubernetes", "C++"] },
  { role: "Data Engineer", required: ["Python", "SQL", "ETL", "Apache Spark", "PostgreSQL"], preferred: ["Airflow", "AWS"], unrelatedSkills: ["Photoshop", "Figma", "CSS"] },
  { role: "Credit Risk Analyst", required: ["SQL", "Python", "Credit Risk", "PD", "LGD"], preferred: ["SAS", "IFRS 9"], unrelatedSkills: ["React", "Photoshop", "Unity"] },
  { role: "Financial Data Analyst", required: ["SQL", "Python", "Excel", "Financial Modeling", "Power BI"], preferred: ["Tableau", "Statistics"], unrelatedSkills: ["Unity", "Kubernetes", "Verilog"] },
];

function buildJD(f: RoleFixture): string {
  return [
    `Job Title: ${f.role}`,
    `About the Role: We are hiring a ${f.role} to join our team.`,
    `Required Qualifications:`,
    ...f.required.map((s) => `- Hands-on experience with ${s}`),
    `Preferred Qualifications:`,
    ...f.preferred.map((s) => `- Familiarity with ${s}`),
    `Responsibilities:`,
    `- Build, test, and maintain reliable solutions using ${f.required.slice(0, 3).join(", ")}.`,
    `- Collaborate with stakeholders and document workflows clearly.`,
  ].join("\n");
}

function buildResume(opts: {
  role: string;
  summary: string;
  skills: string[];
  expTitle: string;
  expDates: string;
  expBullets: string[];
  projName?: string;
  projBullets?: string[];
  extraLines?: string[];
}): string {
  return [
    `Candidate Sample`,
    `${opts.role}`,
    `candidate@example.com | +91 9000000000`,
    ``,
    `SUMMARY`,
    opts.summary,
    ``,
    `SKILLS`,
    `Core Skills: ${opts.skills.join(", ")}`,
    ``,
    `EXPERIENCE`,
    `${opts.expTitle} | Example Corp | ${opts.expDates}`,
    ...opts.expBullets.map((b) => `- ${b}`),
    ...(opts.projName
      ? [
          ``,
          `PROJECTS`,
          `${opts.projName} | 2025`,
          ...(opts.projBullets || []).map((b) => `- ${b}`),
        ]
      : []),
    ``,
    `EDUCATION`,
    `B.Tech in Computer Science | Example University | 2021 - 2025`,
    ...(opts.extraLines || []),
  ].join("\n");
}

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

export function runAtsV3Benchmark() {
  console.log(`\n=== RoleFuse ATS v3 Benchmark (${SCORING_VERSION}) ===`);
  let totalCases = 0;
  let passedCases = 0;
  const failures: string[] = [];

  for (const f of ROLE_FIXTURES) {
    const jd = buildJD(f);

    const strong = buildResume({
      role: f.role,
      summary: `${f.role} experienced in ${f.required.join(", ")} and ${f.preferred.join(", ")}.`,
      skills: [...f.required, ...f.preferred],
      expTitle: f.role,
      expDates: "Jan 2022 - Present",
      expBullets: [
        `Engineered production solutions using ${f.required.slice(0, 3).join(", ")}, improving reliability by 30%.`,
        `Delivered scalable workflows leveraging ${f.required.slice(3).join(", ")} and ${f.preferred.join(", ")}, reducing latency by 25%.`,
        `Collaborated with cross-functional teams to resolve 40+ stakeholder issues on schedule.`,
      ],
      projName: `${f.role} Platform`,
      projBullets: [`Built end-to-end automation with ${f.required.slice(0, 2).join(", ")} serving 500+ users.`],
    });

    const partial = buildResume({
      role: f.role,
      summary: `Candidate with foundational exposure to ${f.required[0]}.`,
      skills: [f.required[0], f.required[1]],
      expTitle: "Associate Engineer",
      expDates: "Jun 2023 - Present",
      expBullets: [`Supported team tasks involving ${f.required[0]}.`],
    });

    const weak = buildResume({
      role: "Generalist",
      summary: `Hardworking professional seeking growth opportunities.`,
      skills: [f.unrelatedSkills[0]],
      expTitle: "Operations Assistant",
      expDates: "2022 - 2023",
      expBullets: [`Assisted with daily office coordination and scheduling.`],
    });

    const unrelated = buildResume({
      role: "Chef",
      summary: `Culinary specialist experienced in pastry preparation and kitchen hygiene.`,
      skills: f.unrelatedSkills,
      expTitle: "Sous Chef",
      expDates: "2021 - 2024",
      expBullets: [`Managed kitchen prep schedules for restaurant service.`],
    });

    const stuffed = buildResume({
      role: f.role,
      summary: f.required.join(" "),
      skills: [...f.required, ...f.required, ...f.required],
      expTitle: "Intern",
      expDates: "Jan 2025 - Mar 2025",
      expBullets: [`Observed team meetings and learned general concepts.`],
    });

    const missingMandatory = buildResume({
      role: f.role,
      summary: `Developer familiar with ${f.preferred.join(", ")}.`,
      skills: f.preferred,
      expTitle: "Junior Associate",
      expDates: "2024 - 2025",
      expBullets: [`Worked on minor updates using ${f.preferred[0]}.`],
    });

    const fresher = buildResume({
      role: f.role,
      summary: `Recent graduate interested in ${f.required.slice(0, 2).join(" and ")}.`,
      skills: f.required.slice(0, 3),
      expTitle: `${f.role} Intern`,
      expDates: "Jan 2025 - May 2025",
      expBullets: [`Developed practice modules using ${f.required[0]} and ${f.required[1]}.`],
      projName: `Academic ${f.role} Project`,
      projBullets: [`Implemented a prototype using ${f.required[0]} and ${f.required[2]}.`],
    });

    const experienced = buildResume({
      role: `Senior ${f.role}`,
      summary: `Senior ${f.role} with 6+ years building enterprise systems in ${f.required.join(", ")}.`,
      skills: [...f.required, ...f.preferred],
      expTitle: `Senior ${f.role}`,
      expDates: "Jan 2019 - Present",
      expBullets: [
        `Architected core platforms using ${f.required.slice(0, 3).join(", ")}, improving throughput by 45%.`,
        `Led 6 engineers delivering ${f.required.slice(3).join(", ")} initiatives across 3 regions.`,
      ],
    });

    const duplicatePlaceholder = buildResume({
      role: f.role,
      summary: `${f.role} skilled in ${f.required.join(", ")}.`,
      skills: [...f.required, ...f.preferred],
      expTitle: f.role,
      expDates: "Duration",
      expBullets: [
        `Engineered production solutions using ${f.required.slice(0, 3).join(", ")}, improving reliability by 30%.`,
        `Delivered scalable workflows leveraging ${f.required.slice(3).join(", ")} and ${f.preferred.join(", ")}, reducing latency by 25%.`,
      ],
      extraLines: [
        `Developer Tools: Git, GitHub, VS Code`,
        `Tools: Git, GitHub, VS Code`,
        `[ADD] additional project summary`,
        `TalentShine | TalentShine | Duration`,
      ],
    });

    const negated = buildResume({
      role: f.role,
      summary: `Candidate with no experience with ${f.required[0]} and not familiar with ${f.required[1]}.`,
      skills: f.required.slice(2),
      expTitle: "Analyst",
      expDates: "2023 - 2024",
      expBullets: [`Worked with no hands-on experience in ${f.required[0]}.`],
    });

    const cases: Array<[string, string]> = [
      ["strong", strong],
      ["partial", partial],
      ["weak", weak],
      ["unrelated", unrelated],
      ["stuffed", stuffed],
      ["missing_mandatory", missingMandatory],
      ["fresher", fresher],
      ["experienced", experienced],
      ["duplicate_placeholder", duplicatePlaceholder],
      ["negated", negated],
    ];

    const scores: Record<string, ReturnType<typeof localScore>> = {};
    for (const [label, resume] of cases) {
      totalCases++;
      try {
        const res = localScore(resume, jd);
        assert(res.overall >= 0 && res.overall <= 100, `${f.role}/${label} overall out of bounds: ${res.overall}`);
        assert(res.keywordMatch >= 0 && res.keywordMatch <= 100, `${f.role}/${label} keywordMatch out of bounds`);
        assert(res.semanticMatch >= 0 && res.semanticMatch <= 100, `${f.role}/${label} semanticMatch out of bounds`);
        assert(res.impactBullets >= 0 && res.impactBullets <= 100, `${f.role}/${label} impactBullets out of bounds`);
        assert(res.formatting >= 0 && res.formatting <= 100, `${f.role}/${label} formatting out of bounds`);
        assert(res.scoringVersion === SCORING_VERSION, `version mismatch`);
        scores[label] = res;
        passedCases++;
      } catch (e: any) {
        failures.push(`${f.role}/${label}: ${e.message}`);
      }
    }

    // Invariant assertions per role
    try {
      assert(scores.strong.overall > scores.weak.overall, `${f.role}: strong (${scores.strong.overall}) must beat weak (${scores.weak.overall})`);
      assert(scores.strong.overall > scores.unrelated.overall, `${f.role}: strong (${scores.strong.overall}) must beat unrelated (${scores.unrelated.overall})`);
      assert(scores.strong.overall > scores.stuffed.overall, `${f.role}: strong (${scores.strong.overall}) must beat keyword-stuffed (${scores.stuffed.overall})`);
      assert(scores.strong.overall > scores.negated.overall, `${f.role}: strong (${scores.strong.overall}) must beat negated (${scores.negated.overall})`);
      assert(scores.duplicate_placeholder.formatting <= scores.strong.formatting, `${f.role}: duplicate/placeholder formatting must be <= clean strong`);
      // Determinism check (repeat 5 times)
      const baseline = localScore(strong, jd);
      for (let r = 0; r < 5; r++) {
        const again = localScore(strong, jd);
        assert(again.overall === baseline.overall && again.keywordMatch === baseline.keywordMatch, `${f.role}: non-deterministic score`);
      }
    } catch (e: any) {
      failures.push(`INVARIANT ${f.role}: ${e.message}`);
    }
  }

  // Société Générale Credit Risk regression fixture (anonymized)
  const sgJd = [
    `Job Title: Regulatory Credit Risk Modelling & Monitoring Database Developer`,
    `Required Qualifications:`,
    `- Strong hands-on experience in SQL, Python, PySpark, and SAS`,
    `- Experience in data quality management, modelling databases, and monitoring databases`,
    `- Knowledge of credit risk modelling: PD, LGD, EAD, CCF, and IFRS 9`,
    `- Root cause analysis, solution architecture, SOP documentation, client requirements, and process enhancement`,
    `Equal opportunity employer. Diversity and inclusion statement.`,
  ].join("\n");

  const sgResume = [
    `Sample Graduate`,
    `Computer Science Undergraduate`,
    `sample@example.com | +91 9000000001`,
    ``,
    `SUMMARY`,
    `Computer Science graduate with hands-on experience in Python, SQL, Django, and Machine Learning.`,
    ``,
    `SKILLS`,
    `Languages: Python, SQL, Java`,
    `Data: PySpark, Pandas, NumPy`,
    `Tools: Git, GitHub, VS Code, Postman`,
    `Developer Tools: Git, GitHub, VS Code, Postman`,
    ``,
    `EXPERIENCE`,
    `Generative AI Intern | ExampleTech | ExampleTech | Duration`,
    `- Worked on Generative AI concepts and automation workflows using Python.`,
    ``,
    `PROJECTS`,
    `Cloud Cyber-Attack Detection System | Python, Django, TensorFlow`,
    `- Built a threat detection platform using Python and machine learning preprocessing pipelines.`,
    `Customer Churn Prediction | Python, SQL`,
    `- Performed data preprocessing and model evaluation on customer churn dataset.`,
    ``,
    `EDUCATION`,
    `B.Tech in Computer Science | Example College | 2022 - 2026`,
  ].join("\n");

  const sgResult = localScore(sgResume, sgJd);
  const sgHallucinated = sgResume + "\n- Reduced malware incidents by 60% using IFRS 9 and SAS models in production.";
  const sgFactCheck = validateOptimizedFacts(sgResume, sgHallucinated);

  console.log(`Société Générale fixture score: overall=${sgResult.overall} (kw=${sgResult.keywordMatch}, sem=${sgResult.semanticMatch}, imp=${sgResult.impactBullets}, fmt=${sgResult.formatting})`);
  console.log(`SG eligibility=${sgResult.eligibilityStatus} | evidenceCoverage=${sgResult.evidenceCoverage}% | missing=${sgResult.missingKeywords.slice(0, 8).join(", ")}`);
  console.log(`SG duplicate/placeholder warnings=${sgResult.parsingQuality?.warnings.length || 0}:`, sgResult.parsingQuality?.warnings);
  console.log(`SG hallucination check: consistent=${sgFactCheck.isFactuallyConsistent} | unverifiedMetrics=${sgFactCheck.unverifiedMetrics.join(", ")} | unverifiedSkills=${sgFactCheck.unverifiedSkills.join(", ")}`);

  assert(sgResult.overall < 78, `SG candidate missing SAS/IFRS 9/PD/LGD/EAD/CCF must not be inflated >= 78 (got ${sgResult.overall})`);
  assert(!sgFactCheck.isFactuallyConsistent, `SG hallucinated 60%/SAS/IFRS 9 claim must fail fact validation`);
  assert((sgResult.parsingQuality?.warnings || []).length >= 2, `SG duplicate tools + Duration placeholder must be flagged`);

  console.log(`BENCHMARK_SUMMARY: ${passedCases}/${totalCases} cases passed | failures=${failures.length}`);
  if (failures.length > 0) {
    console.error("FAILURES:", failures);
    process.exit(1);
  }
}

runAtsV3Benchmark();
