import assert from "node:assert/strict";
import { localScore } from "../scorer";
import { analyzeJobDescription } from "../jd-analyzer";

interface RoleBenchmark {
  role: string;
  jd: string;
  strongResume: string;
  partialResume: string;
  adjacentResume: string;
  stuffingResume: string;
  edgeResume: string;
}

const ROLE_BENCHMARKS: RoleBenchmark[] = [
  {
    role: "Frontend Developer",
    jd: "Frontend Developer\nRequired: React, TypeScript, Next.js, Tailwind CSS, REST APIs, Jest.\nPreferred: GraphQL.",
    strongResume: "Alex Kim\nalex@example.com | +1-555-0101\nPROFESSIONAL SUMMARY\nFrontend Developer with 4 years building React, TypeScript, and Next.js web apps.\nTECHNICAL SKILLS\nReact, TypeScript, Next.js, Tailwind, REST APIs, Jest\nWORK EXPERIENCE\nFrontend Developer | Acme Corp | 2022 - Present\n- Built React and TypeScript dashboards using Next.js and Tailwind CSS, cutting load time by 42%.\n- Integrated REST APIs and wrote 120+ Jest unit tests achieving 92% coverage.\nEDUCATION\nB.S. Computer Science",
    partialResume: "Alex Kim\nalex@example.com\nTECHNICAL SKILLS\nJavaScript, HTML, CSS, React\nWORK EXPERIENCE\nWeb Developer | Beta Inc | 2023 - Present\n- Built UI pages with React and CSS.",
    adjacentResume: "Alex Kim\nalex@example.com\nTECHNICAL SKILLS\nAngular, Vue.js, JavaScript\nWORK EXPERIENCE\nUI Developer | Gamma LLC | 2022 - Present\n- Built enterprise portals with Angular and JavaScript.",
    stuffingResume: "Alex Kim\nalex@example.com\nTECHNICAL SKILLS\nReact, React, React, React, React, React, TypeScript, Next.js, Tailwind, Jest\nEDUCATION\nB.A. History",
    edgeResume: "Scanned image resume text too short",
  },
  {
    role: "Backend Developer",
    jd: "Backend Developer\nRequired: Node.js, Express, PostgreSQL, Redis, Docker, REST APIs.",
    strongResume: "Samira Patel\nsamira@example.com | +1-555-0102\nSUMMARY\nBackend Developer specializing in Node.js, Express, PostgreSQL, and Docker.\nSKILLS\nNode.js, Express, PostgreSQL, Redis, Docker, REST APIs\nEXPERIENCE\nBackend Developer | CloudScale | 2021 - Present\n- Engineered Node.js and Express REST APIs serving 50,000+ daily requests with PostgreSQL and Redis caching.\n- Containerized 12 microservices using Docker, reducing deploy time by 55%.\nEDUCATION\nB.Tech Computer Science",
    partialResume: "Samira Patel\nsamira@example.com\nSKILLS\nNode.js, SQL\nEXPERIENCE\nJunior Developer | WebCo | 2023 - Present\n- Maintained Node.js endpoints.",
    adjacentResume: "Samira Patel\nsamira@example.com\nSKILLS\nMySQL, PHP, Laravel\nEXPERIENCE\nBackend Developer | WebCo | 2022 - Present\n- Built MySQL schemas and PHP APIs.",
    stuffingResume: "Samira Patel\nsamira@example.com\nSKILLS\nNode.js Node.js Node.js Node.js Node.js Node.js PostgreSQL Docker\nEDUCATION\nB.Sc.",
    edgeResume: "Backend Developer",
  },
  {
    role: "Java Developer",
    jd: "Java Developer\nRequired: Java, Spring Boot, Microservices, MySQL, Kafka, JUnit.",
    strongResume: "Rohan Verma\nrohan@example.com | +91-9876543210\nSUMMARY\nJava Developer with 3+ years in Spring Boot, Microservices, MySQL, and Kafka.\nSKILLS\nJava, Spring Boot, Microservices, MySQL, Kafka, JUnit\nEXPERIENCE\nJava Developer | FinTech Ltd | 2021 - Present\n- Architected Java Spring Boot microservices processing 100k+ daily events via Kafka and MySQL.\n- Wrote JUnit test suites increasing code coverage to 88%.\nEDUCATION\nB.E. Information Technology",
    partialResume: "Rohan Verma\nrohan@example.com\nSKILLS\nJava, SQL\nEXPERIENCE\nJava Intern | SoftCo | 2024 - 2024\n- Built Java console tools.",
    adjacentResume: "Rohan Verma\nrohan@example.com\nSKILLS\nPython, Django, PostgreSQL\nEXPERIENCE\nPython Developer | DataCo | 2022 - Present\n- Built Python APIs.",
    stuffingResume: "Rohan Verma\nrohan@example.com\nSKILLS\nJava Java Java Java Java Java Spring Boot Kafka\nEDUCATION\nB.Tech",
    edgeResume: "No work dates or bullets listed",
  },
  {
    role: "Python Developer",
    jd: "Python Developer\nRequired: Python, FastAPI, Django, PostgreSQL, Docker, Pytest.",
    strongResume: "Priya Nair\npriya@example.com | +91-9876543211\nSUMMARY\nPython Developer experienced with FastAPI, Django, PostgreSQL, Docker, and Pytest.\nSKILLS\nPython, FastAPI, Django, PostgreSQL, Docker, Pytest\nEXPERIENCE\nPython Developer | APIWorks | 2022 - Present\n- Built FastAPI and Django REST services backed by PostgreSQL, cutting P95 latency by 35%.\n- Automated 200+ Pytest integration tests inside Docker CI pipelines.\nEDUCATION\nB.Tech CSE",
    partialResume: "Priya Nair\npriya@example.com\nSKILLS\nPython, Flask\nEXPERIENCE\nDeveloper | AppCo | 2023 - Present\n- Wrote Python scripts.",
    adjacentResume: "Priya Nair\nalex@example.com\nSKILLS\nRuby, Rails, MySQL\nEXPERIENCE\nRuby Developer | AppCo | 2022 - Present\n- Built Rails apps.",
    stuffingResume: "Priya Nair\npriya@example.com\nSKILLS\nPython Python Python Python Python Python FastAPI Django\nEDUCATION\nB.Sc.",
    edgeResume: "Python Developer minimal text",
  },
  {
    role: "Full Stack Developer",
    jd: "Full Stack Developer\nRequired: React, Node.js, TypeScript, PostgreSQL, Docker, AWS.",
    strongResume: "Jordan Lee\njordan@example.com | +1-555-0103\nSUMMARY\nFull Stack Developer building React, TypeScript, and Node.js apps on AWS.\nSKILLS\nReact, Node.js, TypeScript, PostgreSQL, Docker, AWS\nEXPERIENCE\nFull Stack Developer | LaunchPad | 2021 - Present\n- Delivered React + TypeScript frontend and Node.js + PostgreSQL backend deployed on AWS with Docker, growing active users by 60%.\nEDUCATION\nB.S. Software Engineering",
    partialResume: "Jordan Lee\njordan@example.com\nSKILLS\nReact, JavaScript\nEXPERIENCE\nFrontend Intern | Co | 2024 - 2024\n- Built React components.",
    adjacentResume: "Jordan Lee\njordan@example.com\nSKILLS\nVue.js, PHP, MySQL\nEXPERIENCE\nWeb Developer | Co | 2022 - Present\n- Built PHP sites.",
    stuffingResume: "Jordan Lee\njordan@example.com\nSKILLS\nReact React React React React React AWS Docker\nEDUCATION\nB.S.",
    edgeResume: "Short text",
  },
  {
    role: "Data Analyst",
    jd: "Data Analyst\nRequired: SQL, Python, Power BI, Tableau, Excel, Exploratory Data Analysis.",
    strongResume: "Neha Gupta\nneha@example.com | +91-9876543212\nSUMMARY\nData Analyst skilled in SQL, Python, Power BI, Tableau, and Excel.\nSKILLS\nSQL, Python, Power BI, Tableau, Excel, Exploratory Data Analysis\nEXPERIENCE\nData Analyst | RetailIQ | 2022 - Present\n- Automated SQL and Python ETL reports in Power BI and Tableau for 15+ stakeholders, saving 12 hours weekly.\n- Conducted Exploratory Data Analysis in Excel and Python, lifting retention by 9%.\nEDUCATION\nB.Sc. Statistics",
    partialResume: "Neha Gupta\nneha@example.com\nSKILLS\nExcel, SQL\nEXPERIENCE\nJunior Analyst | Corp | 2023 - Present\n- Built Excel sheets.",
    adjacentResume: "Neha Gupta\nneha@example.com\nSKILLS\nJava, Spring Boot\nEXPERIENCE\nDeveloper | Corp | 2022 - Present\n- Built Java APIs.",
    stuffingResume: "Neha Gupta\nneha@example.com\nSKILLS\nSQL SQL SQL SQL SQL SQL Power BI Tableau\nEDUCATION\nB.Com",
    edgeResume: "Data Analyst",
  },
  {
    role: "Data Scientist",
    jd: "Data Scientist\nRequired: Python, Machine Learning, scikit-learn, Pandas, NumPy, SQL, Model Evaluation.",
    strongResume: "Arjun Mehta\narjun@example.com | +91-9876543213\nSUMMARY\nData Scientist specializing in Python, Machine Learning, scikit-learn, Pandas, and SQL.\nSKILLS\nPython, Machine Learning, scikit-learn, Pandas, NumPy, SQL, Model Evaluation\nEXPERIENCE\nData Scientist | PredictAI | 2021 - Present\n- Trained churn models with Python, scikit-learn, Pandas, and NumPy, achieving 89% F1-score.\n- Built SQL feature pipelines and Model Evaluation dashboards reducing false positives by 22%.\nEDUCATION\nM.Sc. Data Science",
    partialResume: "Arjun Mehta\narjun@example.com\nSKILLS\nPython, Pandas\nEXPERIENCE\nAnalyst | Firm | 2023 - Present\n- Cleaned CSVs with Pandas.",
    adjacentResume: "Arjun Mehta\narjun@example.com\nSKILLS\nExcel, Power BI\nEXPERIENCE\nBI Analyst | Firm | 2022 - Present\n- Built Power BI charts.",
    stuffingResume: "Arjun Mehta\narjun@example.com\nSKILLS\nPython Python Python Python Python Python scikit-learn\nEDUCATION\nB.Sc.",
    edgeResume: "Data Scientist",
  },
  {
    role: "Machine Learning Engineer",
    jd: "Machine Learning Engineer\nRequired: PyTorch, TensorFlow, Python, Docker, Kubernetes, MLflow.",
    strongResume: "Kavya Rao\nkavya@example.com | +91-9876543214\nSUMMARY\nMachine Learning Engineer deploying PyTorch and TensorFlow models on Kubernetes.\nSKILLS\nPyTorch, TensorFlow, Python, Docker, Kubernetes, MLflow\nEXPERIENCE\nMachine Learning Engineer | VisionLabs | 2021 - Present\n- Trained PyTorch and TensorFlow vision models and tracked 40+ experiments in MLflow.\n- Deployed inference containers with Docker and Kubernetes, cutting P99 latency by 45%.\nEDUCATION\nM.Tech AI",
    partialResume: "Kavya Rao\nkavya@example.com\nSKILLS\nPython, scikit-learn\nEXPERIENCE\nML Intern | Lab | 2024 - 2024\n- Trained models in Python.",
    adjacentResume: "Kavya Rao\nkavya@example.com\nSKILLS\nSQL, Tableau\nEXPERIENCE\nData Analyst | Corp | 2022 - Present\n- Built Tableau dashboards.",
    stuffingResume: "Kavya Rao\nkavya@example.com\nSKILLS\nPyTorch PyTorch PyTorch PyTorch PyTorch PyTorch Kubernetes\nEDUCATION\nB.Tech",
    edgeResume: "ML Engineer",
  },
  {
    role: "Generative AI Engineer",
    jd: "Generative AI Engineer\nRequired: Generative AI, LLM, RAG, LangChain, Python, Prompt Engineering, Vector Databases.",
    strongResume: "Devansh Kapoor\ndevansh@example.com | +91-9876543215\nSUMMARY\nGenerative AI Engineer building LLM and RAG applications with LangChain and Python.\nSKILLS\nGenerative AI, LLM, RAG, LangChain, Python, Prompt Engineering, Vector Databases\nEXPERIENCE\nGenerative AI Engineer | SynthAI | 2023 - Present\n- Architected RAG pipelines with LangChain, Python, and Vector Databases indexing 2M+ docs.\n- Optimized Prompt Engineering for enterprise LLM workflows, improving answer precision by 31%.\nEDUCATION\nB.Tech Computer Science",
    partialResume: "Devansh Kapoor\ndevansh@example.com\nSKILLS\nPython, OpenAI\nEXPERIENCE\nDeveloper | Co | 2023 - Present\n- Called OpenAI APIs in Python.",
    adjacentResume: "Devansh Kapoor\ndevansh@example.com\nSKILLS\nReact, CSS\nEXPERIENCE\nFrontend Dev | Co | 2022 - Present\n- Built React UIs.",
    stuffingResume: "Devansh Kapoor\ndevansh@example.com\nSKILLS\nLLM LLM LLM LLM LLM LLM RAG LangChain\nEDUCATION\nB.Tech",
    edgeResume: "GenAI Engineer",
  },
  {
    role: "DevOps Engineer",
    jd: "DevOps Engineer\nRequired: AWS, Docker, Kubernetes, Terraform, CI/CD, Linux, Prometheus.",
    strongResume: "Vikram Singh\nvikram@example.com | +91-9876543216\nSUMMARY\nDevOps Engineer automating AWS, Kubernetes, Terraform, and CI/CD infrastructure.\nSKILLS\nAWS, Docker, Kubernetes, Terraform, CI/CD, Linux, Prometheus\nEXPERIENCE\nDevOps Engineer | InfraCloud | 2021 - Present\n- Provisioned multi-region AWS EKS clusters using Terraform, Docker, and Kubernetes.\n- Built CI/CD pipelines on Linux with Prometheus monitoring, achieving 99.95% uptime.\nEDUCATION\nB.E. Electronics",
    partialResume: "Vikram Singh\nvikram@example.com\nSKILLS\nLinux, Docker\nEXPERIENCE\nSysAdmin | ITCo | 2022 - Present\n- Managed Linux servers.",
    adjacentResume: "Vikram Singh\nvikram@example.com\nSKILLS\nReact, HTML\nEXPERIENCE\nFrontend Dev | Co | 2022 - Present\n- Built UIs.",
    stuffingResume: "Vikram Singh\nvikram@example.com\nSKILLS\nKubernetes Kubernetes Kubernetes Kubernetes Kubernetes Kubernetes AWS\nEDUCATION\nB.Sc.",
    edgeResume: "DevOps",
  },
  {
    role: "QA Automation Engineer",
    jd: "QA Automation Engineer\nRequired: Playwright, Selenium, Cypress, JavaScript, CI/CD, API Testing.",
    strongResume: "Meera Krishnan\nmeera@example.com | +91-9876543217\nSUMMARY\nQA Automation Engineer building Playwright, Selenium, and Cypress test suites.\nSKILLS\nPlaywright, Selenium, Cypress, JavaScript, CI/CD, Quality Assurance\nEXPERIENCE\nQA Automation Engineer | TestGrid | 2021 - Present\n- Automated 450+ E2E tests in Playwright, Selenium, and Cypress with JavaScript inside CI/CD.\n- Reduced regression cycle time by 65% and caught 98% of critical defects pre-release.\nEDUCATION\nB.Tech IT",
    partialResume: "Meera Krishnan\nmeera@example.com\nSKILLS\nSelenium, Manual Testing\nEXPERIENCE\nQA Tester | SoftCo | 2023 - Present\n- Ran Selenium smoke tests.",
    adjacentResume: "Meera Krishnan\nmeera@example.com\nSKILLS\nFigma, UI/UX\nEXPERIENCE\nDesigner | Co | 2022 - Present\n- Designed wireframes.",
    stuffingResume: "Meera Krishnan\nmeera@example.com\nSKILLS\nPlaywright Playwright Playwright Playwright Playwright Playwright Selenium\nEDUCATION\nB.Sc.",
    edgeResume: "QA",
  },
  {
    role: "Cybersecurity Analyst",
    jd: "Cybersecurity Analyst\nRequired: Splunk, SIEM, MITRE ATT&CK, Incident Management, Wireshark, Linux.",
    strongResume: "Siddharth Joshi\nsiddharth@example.com | +91-9876543218\nSUMMARY\nCybersecurity Analyst experienced in Splunk, SIEM, Incident Management, and Wireshark.\nSKILLS\nSplunk, Wireshark, Incident Management, Linux, Vulnerability Assessment\nEXPERIENCE\nCybersecurity Analyst | SecureNet | 2021 - Present\n- Monitored 8,000+ endpoints in Splunk SIEM and analyzed packet captures with Wireshark.\n- Led Incident Management triage on Linux servers, cutting MTTR by 40%.\nEDUCATION\nB.Tech Cybersecurity",
    partialResume: "Siddharth Joshi\nsiddharth@example.com\nSKILLS\nLinux, Networking\nEXPERIENCE\nIT Support | Co | 2023 - Present\n- Handled network tickets.",
    adjacentResume: "Siddharth Joshi\nsiddharth@example.com\nSKILLS\nReact, Node.js\nEXPERIENCE\nWeb Dev | Co | 2022 - Present\n- Built web apps.",
    stuffingResume: "Siddharth Joshi\nsiddharth@example.com\nSKILLS\nSplunk Splunk Splunk Splunk Splunk Splunk Wireshark\nEDUCATION\nB.Sc.",
    edgeResume: "Security",
  },
];

export function runAtsBenchmarks() {
  for (const item of ROLE_BENCHMARKS) {
    const jdInfo = analyzeJobDescription(item.jd);
    assert.equal(jdInfo.roleFamily, item.role, `Expected roleFamily ${item.role}, got ${jdInfo.roleFamily}`);

    const strong1 = localScore(item.strongResume, item.jd);
    const strong2 = localScore(item.strongResume, item.jd);
    assert.equal(strong1.overall, strong2.overall, `Deterministic score mismatch for ${item.role}`);

    const partial = localScore(item.partialResume, item.jd);
    const adjacent = localScore(item.adjacentResume, item.jd);
    const stuffing = localScore(item.stuffingResume, item.jd);
    const edge = localScore(item.edgeResume, item.jd);

    assert.ok(strong1.overall > partial.overall, `${item.role}: strong (${strong1.overall}) should beat partial (${partial.overall})`);
    assert.ok(strong1.overall > adjacent.overall, `${item.role}: strong (${strong1.overall}) should beat adjacent (${adjacent.overall})`);
    assert.ok((stuffing.keywordStuffingWarnings?.length || 0) > 0, `${item.role}: stuffing should trigger keywordStuffingWarnings`);
    assert.equal(edge.parsingQuality?.needsOcrReview, true, `${item.role}: short/edge resume should flag needsOcrReview`);
  }

  // Alias & Negative-Context tests
  const aliasScore = localScore(
    "Jane Doe\njane@example.com | +1-555-0199\nSUMMARY\nFull stack software developer with 4 years of production experience building web applications using JS, React.js, and Postgres.\nTECHNICAL SKILLS\nJS, React.js, Postgres, HTML, CSS, Git\nWORK EXPERIENCE\nSoftware Developer | Acme Corp | 2021 - Present\n- Engineered customer-facing web portals in JS and React.js backed by Postgres databases, serving 25,000+ monthly active users and reducing page load latency by 35%.\nEDUCATION\nB.S. Computer Science",
    "Required: JavaScript, React, PostgreSQL"
  );
  assert.ok(aliasScore.foundKeywords.includes("JavaScript"), "JS should match JavaScript");
  assert.ok(aliasScore.foundKeywords.includes("React"), "React.js should match React");
  assert.ok(aliasScore.foundKeywords.includes("PostgreSQL"), "Postgres should match PostgreSQL");

  const negScore = localScore(
    "John Doe\njohn@example.com | +1-555-0198\nSUMMARY\nBackend software developer with 3 years of experience building REST services in Node.js and Express, with no experience with Kubernetes or AWS cloud infrastructure.\nTECHNICAL SKILLS\nNode.js, Express, MongoDB, Git\nWORK EXPERIENCE\nBackend Developer | Beta Systems | 2022 - Present\n- Built and maintained Node.js and Express REST APIs serving 10,000+ daily requests with MongoDB persistence and automated integration tests.\nEDUCATION\nB.S. Information Technology",
    "Required: Node.js, Kubernetes, AWS"
  );
  assert.ok(negScore.negativeContextSkills?.includes("Kubernetes"), "Should detect negative context for Kubernetes");
  assert.ok(!negScore.foundKeywords.includes("Kubernetes"), "Negated Kubernetes must not be awarded as found");
  assert.equal(negScore.eligibilityStatus, "FAIL", "Negated mandatory skill should yield eligibilityStatus FAIL");
  assert.ok(["STRONG_MATCH", "GOOD_MATCH"].includes(aliasScore.matchCategory || ""), "Alias match should yield STRONG_MATCH or GOOD_MATCH");
  assert.equal(aliasScore.eligibilityStatus, "PASS", "All mandatory skills matched should yield eligibilityStatus PASS");

  return {
    rolesTested: ROLE_BENCHMARKS.length,
    profilesPerRole: 5,
    totalProfiles: ROLE_BENCHMARKS.length * 5,
    status: "ALL_PASSED",
  };
}
