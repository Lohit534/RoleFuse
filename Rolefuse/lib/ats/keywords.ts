import { STOP_WORDS } from "./stopwords";

// ─── Single-token tech terms ──────────────────────────────────────────────────
const TECH_TERMS = [
  // Languages
  "Python", "Java", "JavaScript", "TypeScript", "Go", "Golang", "Rust", "Ruby",
  "Swift", "Kotlin", "Scala", "C", "C++", "C#", "PHP", "Perl", "Dart", "R",
  "MATLAB", "Bash", "Shell", "PowerShell", "Groovy", "Lua", "Elixir", "Haskell",
  "Julia", "Solidity",

  // Frontend
  "React", "Next.js", "Nextjs", "Vue", "Vue.js", "Angular", "Svelte", "Remix",
  "Nuxt", "Gatsby", "Redux", "Zustand", "MobX", "Tailwind", "TailwindCSS",
  "Bootstrap", "MaterialUI", "Styled-components", "Storybook", "Vite", "Webpack",
  "Babel", "ESLint", "Prettier", "Figma", "HTML", "CSS", "SCSS", "SASS",
  "WebSockets", "WebRTC", "PWA", "SPA", "SSR", "SSG",

  // Backend
  "Node.js", "Nodejs", "Express", "FastAPI", "Django", "Django REST Framework", "Flask", "Spring",
  "Spring Boot", "Spring MVC", "Hibernate", "JPA", "Servlets", "JSP", "Maven", "Tomcat",
  "NestJS", "Laravel", "Rails", "Gin", "Fiber", "gRPC", "REST", "RESTful", "REST API", "REST APIs",
  "GraphQL", "Apollo", "tRPC", "OpenAPI", "Swagger", "OAuth", "JWT", "JWT Authentication",
  "JDBC", "Multithreading", "Concurrency", "WebSockets",

  // Databases
  "PostgreSQL", "MySQL", "SQLite", "MariaDB", "MongoDB", "Redis", "Cassandra",
  "DynamoDB", "Firestore", "Supabase", "PlanetScale", "CockroachDB", "Neo4j",
  "Elasticsearch", "OpenSearch", "Pinecone", "Weaviate", "Qdrant", "Chroma",
  "Snowflake", "BigQuery", "Redshift", "ClickHouse", "Druid", "SQL", "NoSQL",
  "ORM", "Prisma", "SQLAlchemy", "Sequelize", "TypeORM",

  // Cloud & Infrastructure
  "AWS", "GCP", "Azure", "Vercel", "Netlify", "Heroku", "DigitalOcean",
  "Cloudflare", "Lambda", "EC2", "S3", "RDS", "ECS", "EKS", "CloudFormation",
  "Terraform", "Pulumi", "CDK", "Ansible", "Chef", "Puppet",

  // DevOps & CI/CD
  "Docker", "Kubernetes", "Helm", "Istio", "Jenkins", "GitHub Actions",
  "GitLab CI", "CircleCI", "Travis CI", "ArgoCD", "FluxCD", "Prometheus",
  "Grafana", "Datadog", "New Relic", "Sentry", "PagerDuty", "Nginx", "HAProxy",
  "Vault", "Consul", "CI/CD", "DevOps", "SRE", "Linux", "Ubuntu",

  // AI / ML
  "TensorFlow", "PyTorch", "Keras", "scikit-learn", "Scikit-Learn", "Scikitlearn",
  "XGBoost", "LightGBM", "CatBoost", "Hugging Face", "Transformers", "LangChain", "LlamaIndex",
  "OpenAI", "Anthropic", "Claude", "GPT", "LLM", "LLMs", "RAG", "RLHF",
  "Prompt Engineering", "Generative AI", "Large Language Models",
  "Supervised Learning", "Unsupervised Learning", "Classification", "Regression",
  "Model Validation", "Model Evaluation", "Model Training", "Model Tuning", "Model Monitoring",
  "Feature Engineering", "Data Preprocessing", "Data Cleaning", "Data Mining",
  "Exploratory Data Analysis", "EDA", "Cross Validation", "Hyperparameter Tuning",
  "Predictive Modeling", "Statistical Analysis", "Embeddings", "Vector Search", "Semantic Search",
  "Fine-Tuning", "Fine-tuning", "PEFT", "LoRA", "QLoRA", "Kaggle",
  "ChromaDB", "LangGraph", "CrewAI", "Ollama",
  "Stable Diffusion", "Diffusion", "BERT", "T5",
  "FAISS", "Pandas", "NumPy", "Matplotlib", "Seaborn", "Plotly",
  "Spark", "PySpark", "Dask", "Airflow", "MLflow", "DVC", "Weights & Biases",
  "SageMaker", "Vertex AI", "Databricks", "DataRobot", "H2O",
  "Computer Vision", "NLP", "OCR", "ANN", "CNN", "RNN", "LSTM", "SVM", "KNN", "GAN",
  "Data Structures", "Algorithms", "LeetCode",

  // Data
  "Kafka", "RabbitMQ", "Celery", "dbt", "Fivetran", "Stitch", "Airbyte",
  "Tableau", "Power BI", "Looker", "Metabase", "Superset", "Excel",

  // Mobile
  "Flutter", "React Native", "SwiftUI", "Jetpack Compose", "Expo",
  "Android", "iOS", "Xcode",

  // Testing
  "Jest", "Pytest", "Cypress", "Playwright", "Selenium", "Vitest",
  "JUnit", "Mocha", "Chai", "Supertest", "k6", "Locust",

  // Tools & Version Control
  "Git", "GitHub", "GitLab", "Bitbucket", "Jira", "Confluence", "Notion",
  "Postman", "Insomnia", "VS Code", "IntelliJ", "PyCharm",

  // Methodologies
  "Agile", "Scrum", "Kanban", "Waterfall", "TDD", "BDD", "DDD",
  "Microservices", "Serverless", "Event-driven",

  // Security
  "OWASP", "Penetration Testing", "SAST", "DAST", "SOC2", "ISO 27001",
  "Zero Trust", "RBAC", "ABAC",

  // Support, Operations & Networking
  "Incident Management", "Network Monitoring", "System Monitoring", "Technical Troubleshooting",
  "Troubleshooting", "ServiceNow", "Jira Service Management", "ITIL", "ITSM", "SLA",
  "Root Cause Analysis", "RCA", "Escalation Management", "Product Support", "Technical Support",
  "Customer Support", "Remote Support", "Testing", "Validation",
  "Quality Assurance", "QA", "Defect Tracking", "Service Reliability",
  "Networking", "Network Engineering", "Network Protocols", "TCP/IP", "DNS", "DHCP", "VPN", "VLAN", "LAN", "WAN", "SD-WAN",
  "Firewall", "Firewalls", "Routing", "Switching", "Routers", "Switches", "Wireshark", "Packet Capture",
  "BGP", "OSPF", "Cisco", "CCNA", "CCNP", "Juniper", "Load Balancing", "Subnetting", "VoIP", "IPsec",
  "Active Directory", "LDAP", "Windows Server", "VMware", "Virtualization", "Hyper-V",
  "SSH", "Telnet", "SNMP", "Nagios", "Zabbix", "Splunk", "Network Configuration", "System Administration",


  // Risk, Regulatory & Financial Analytics
  "SAS", "IFRS 9", "Credit Risk", "Credit Risk Modelling", "Data Quality Management", "SOP Documentation",
  "PD", "LGD", "EAD", "CCF", "Financial Modeling", "Stakeholder Management", "Requirements Gathering",

  // Blockchain
  "Ethereum", "Web3.js", "Hardhat", "Truffle", "IPFS",
];

// ─── Phrase terms (bigrams / trigrams) ───────────────────────────────────────
// Matched as substrings so they survive tokenisation
const PHRASE_TERMS: string[] = [
  // AI/ML phrases
  "machine learning", "deep learning", "natural language processing",
  "large language model", "large language models", "reinforcement learning", "transfer learning",
  "computer vision", "generative ai", "retrieval augmented generation", "retrieval-augmented generation",
  "prompt engineering", "supervised learning", "unsupervised learning",
  "neural network", "neural networks", "feature engineering", "data pipeline", "data engineering",
  "data science", "data analysis", "data visualization", "data modeling", "data preprocessing",
  "data cleaning", "data mining", "exploratory data analysis", "statistical analysis",
  "time series", "recommendation system", "anomaly detection",
  "model training", "model deployment", "model inference", "model validation", "model evaluation",
  "model monitoring", "hyperparameter tuning", "cross validation", "predictive modeling",
  "vector database", "vector databases", "vector search", "semantic search",
  "fine tuning", "fine-tuning",

  // Cloud phrases
  "cloud computing", "cloud infrastructure", "cloud native", "cloud migration",
  "infrastructure as code", "site reliability", "platform engineering",
  "continuous integration", "continuous deployment", "continuous delivery",
  "ci cd", "ci/cd pipeline",

  // Software engineering phrases
  "full stack", "full-stack", "frontend development", "backend development",
  "software development", "software engineering", "system design",
  "distributed systems", "high availability", "fault tolerant",
  "api development", "rest api", "rest apis", "restful api", "restful apis",
  "microservices architecture",
  "django rest framework", "spring mvc", "data structures", "algorithms",
  "jwt authentication", "event driven", "object oriented", "object oriented programming", "functional programming",
  "test driven development", "unit testing", "integration testing", "agile methodology", "code review",
  "performance optimization", "database design", "schema design",
  "version control",

  // Product phrases
  "product management", "product roadmap", "user experience",
  "a/b testing", "user research", "customer success",

  // Security phrases
  "security engineering", "information security", "network security",
  "application security", "penetration testing", "vulnerability assessment",
  "identity management",

  // Support, Operations & Networking phrases
  "incident management", "network monitoring", "system monitoring", "technical troubleshooting",
  "product support", "network support", "technical support", "customer support", "remote support",
  "root cause analysis", "escalation management", "quality assurance", "service reliability",
  "network engineering", "network protocols", "load balancing", "packet capture", "active directory",
  "jira service management",
];

const TECH_MAP = new Map<string, string>([
  ...TECH_TERMS.map((t) => [t.toLowerCase(), t] as [string, string]),
  ...PHRASE_TERMS.map((p) => [p.toLowerCase(), p.replace(/\b\w/g, (c) => c.toUpperCase())] as [string, string]),
]);

export function extractTechTerms(text: string): string[] {
  if (!text) return [];
  const results = new Map<string, string>(); // lowerKey -> canonicalDisplay

  for (const term of TECH_TERMS) {
    const escaped = term.replace(/[-\/\\^$*+?.()|[\]{}]/g, "\\$&");
    const leadPattern = /^[a-zA-Z0-9]/.test(term) ? "\\b" : `(?:^|\\s|[,.;:!?()"'])`;
    const trailPattern = /[a-zA-Z0-9]$/.test(term) ? "\\b" : `(?:$|\\s|[,.;:!?()"'])`;
    const regex = new RegExp(`${leadPattern}${escaped}${trailPattern}`, "gi");
    if (regex.test(text)) {
      results.set(term.toLowerCase(), term);
    }
  }

  // Also match multi-word phrase terms
  const lowerText = text.toLowerCase();
  for (const phrase of PHRASE_TERMS) {
    const phraseLower = phrase.toLowerCase();
    if (lowerText.includes(phraseLower) && !results.has(phraseLower)) {
      // Canonical display format: prefer existing canonical if available, or Title Case
      const canonical = TECH_MAP.get(phraseLower) || phrase.replace(/\b\w/g, (c) => c.toUpperCase());
      results.set(phraseLower, canonical);
    }
  }

  return Array.from(results.values());
}

export function extractActionVerbs(bulletText: string): string[] {
  if (!bulletText) return [];
  const verbs = [
    "achieved", "accelerated", "architected", "automated", "built", "coached",
    "created", "cut", "delivered", "deployed", "designed", "developed", "drove",
    "engineered", "established", "executed", "generated", "grew", "implemented",
    "improved", "increased", "launched", "led", "managed", "mentored",
    "migrated", "optimized", "reduced", "refactored", "scaled", "shipped",
    "spearheaded", "streamlined", "transformed", "analyzed", "collaborated",
    "coordinated", "constructed", "containerized", "contributed", "debugged",
    "documented", "enhanced", "evaluated", "facilitated", "fine-tuned",
    "integrated", "leveraged", "monitored", "orchestrated", "pioneered",
    "prototyped", "published", "researched", "secured", "trained",
  ];

  const lowerText = bulletText.toLowerCase();
  return verbs.filter((verb) => new RegExp(`\\b${verb}\\b`, "i").test(lowerText));
}

const HR_FILLER_WORDS = new Set([
  "looking", "seeking", "join", "fast-paced", "team", "required", "qualifications",
  "strong", "demonstrated", "candidate", "applicant", "opportunity", "equal", "employer",
  "gender", "race", "benefits", "salary", "experience", "years", "working", "ability",
  "skills", "role", "responsibilities", "duties", "job", "position", "company",
  "apply", "description", "requirements", "preferred", "plus", "environment", "work",
  "day", "closely", "ideal", "passion", "passionate", "drive", "driven", "culture",
  "inclusive", "disability", "veteran", "status", "protected", "sexual", "orientation",
  "location", "remote", "hybrid", "onsite", "office", "san", "francisco", "city", "state",
  "build", "deliver", "seamless", "modern", "knowledge", "equivalent", "practical",
  "overview", "minimum", "maximum", "bachelor", "bachelors", "degree", "master", "masters",
  "high", "collaborate", "teams", "about", "key", "services", "frameworks", "experiences"
]);

function cleanWord(w: string): string {
  let cleaned = w.replace(/^[^a-zA-Z0-9+#]+|[^a-zA-Z0-9+#]+$/g, "").trim().toLowerCase();
  // Strip trailing periods if word is not ending in a known dot-extension like .js, .net, .ts
  if (cleaned.endsWith(".") && !cleaned.endsWith(".js") && !cleaned.endsWith(".net") && !cleaned.endsWith(".ts")) {
    cleaned = cleaned.replace(/\.+$/, "");
  }
  // Strip trailing apostrophes (e.g. bachelor's -> bachelor)
  cleaned = cleaned.replace(/'s?$/i, "");
  return cleaned;
}

const SOFT_SKILLS_AND_NORMAL_WORDS = new Set<string>([
  "communication", "stakeholder communication", "team coordination",
  "teamwork", "problem solving", "time management", "process adherence",
  "leadership", "documentation", "interpersonal skills", "multi-tasking",
  "multitasking", "work ethic", "attention to detail", "adaptability",
  "collaboration", "critical thinking", "self starter", "fast learner",
  "hard worker", "presentation skills", "public speaking", "negotiation",
  "conflict resolution", "decision making", "organizational skills",
  "analytical skills", "soft skills", "people skills", "relationship building",
  "emotional intelligence", "active listening", "flexibility", "motivation",
  "creativity", "dedication", "punctuality", "responsibility", "reporting",
  "time-management", "problem-solving", "critical-thinking", "ownership",
  "coordination", "interpersonal", "organizational", "detail oriented",
  "detail-oriented", "strategic thinking", "project management", "verbal communication",
  "written communication", "client relations", "customer service",
]);

const ALL_TECH_LOWER = new Set<string>([
  ...TECH_TERMS.map((t) => t.toLowerCase()),
  ...PHRASE_TERMS.map((p) => p.toLowerCase()),
]);

export function isTechnicalKeyword(term: string): boolean {
  if (!term || typeof term !== "string") return false;
  const clean = term.trim().toLowerCase().replace(/^[•\-\*\s]+/, "").replace(/[,\.]*$/, "");
  if (!clean || clean.length < 2) return false;
  if (/^[\d.,%+\-\/\s]+$/.test(clean)) return false;
  if (STOP_WORDS.has(clean) || HR_FILLER_WORDS.has(clean) || SOFT_SKILLS_AND_NORMAL_WORDS.has(clean)) return false;

  const singular = clean.replace(/s$/, "");
  if (SOFT_SKILLS_AND_NORMAL_WORDS.has(singular)) return false;

  // Direct set match
  if (ALL_TECH_LOWER.has(clean) || TECH_MAP.has(clean)) return true;
  if (PHRASE_TERMS.some((p) => p.toLowerCase() === clean)) return true;

  // Check singular/plural variants (e.g. Microservices -> microservice, APIs -> api, Pipelines -> pipeline)
  if (ALL_TECH_LOWER.has(singular) || TECH_MAP.has(singular)) return true;

  // Well-known tech aliases and abbreviations
  const TECH_ALIASES: Record<string, boolean> = {
    "k8s": true, "postgres": true, "reactjs": true, "nextjs": true, "nodejs": true,
    "vuejs": true, "angularjs": true, "restful api": true, "rest api": true, "rest apis": true, "restful apis": true,
    "microservices": true, "ci/cd": true, "cicd": true, "devops": true,
    "ml": true, "ai": true, "nlp": true, "llm": true, "llms": true, "genai": true,
    "rag": true, "nosql": true, "sql": true, "bi": true, "sre": true, "qa": true,
    "tdd": true, "bdd": true, "oop": true, "api": true, "apis": true,
    "etl": true, "aws lambda": true, "docker container": true, "docker containers": true,
    "scikitlearn": true, "scikit-learn": true, "scitktlearn": true, "sklearn": true, "drf": true, "ann": true, "cnn": true,
    "rnn": true, "lstm": true, "svm": true, "knn": true, "gan": true, "dsa": true,
    "kaggle": true, "fine-tuning": true, "finetuning": true, "fine tuning": true,
    "embeddings": true, "embedding": true, "vector search": true, "semantic search": true,
    "eda": true, "peft": true, "langgraph": true, "ollama": true, "crewai": true,
    "system design": true, "system architecture": true,
    "cross validation": true, "hyperparameter tuning": true,
    "predictive modeling": true, "statistical analysis": true,
    "model monitoring": true, "model evaluation": true, "model validation": true,
    "unit testing": true, "integration testing": true,
    "data cleaning": true, "data mining": true,
    "object oriented programming": true, "object-oriented programming": true,
    "incident management": true, "network monitoring": true, "system monitoring": true,
    "technical troubleshooting": true, "troubleshooting": true, "product support": true,
    "network support": true, "technical support": true, "customer support": true, "remote support": true,
    "root cause analysis": true, "rca": true, "escalation management": true, "quality assurance": true,
    "service reliability": true, "tcp/ip": true, "dns": true, "dhcp": true,
    "vpn": true, "vlan": true, "lan": true, "wan": true, "sd-wan": true, "sdwan": true, "firewall": true, "firewalls": true,
    "routing": true, "switching": true, "routers": true, "switches": true, "wireshark": true,
    "packet capture": true, "ccna": true, "ccnp": true, "cisco": true, "juniper": true,
    "servicenow": true, "itil": true, "itsm": true, "sla": true, "active directory": true, "ldap": true,
    "vmware": true, "virtualization": true, "splunk": true, "nagios": true, "zabbix": true,
    "testing": true, "validation": true, "defect tracking": true,
    "tcp": true, "ip": true, "udp": true, "voip": true, "ipsec": true, "bgp": true, "ospf": true,
    "snmp": true, "ssh": true, "telnet": true, "cli": true, "sdk": true, "mttr": true,
    "siem": true, "iam": true, "rbac": true, "abac": true, "json": true, "xml": true, "yaml": true,
    "http": true, "https": true, "vpc": true, "ec2": true, "s3": true, "rds": true,
    "network configuration": true, "system administration": true, "network infrastructure": true,
    "incident resolution": true, "network protocols": true, "packet analysis": true,
  };

  if (TECH_ALIASES[clean] || TECH_ALIASES[singular]) return true;

  // Normalized alphanumeric match (handles hyphens like scikit-learn vs scikitlearn)
  const normClean = clean.replace(/[^a-z0-9]/g, "");
  if (normClean.length > 2) {
    for (const t of ALL_TECH_LOWER) {
      if (t.replace(/[^a-z0-9]/g, "") === normClean) return true;
    }
  }

  return false;
}

export function extractKeywords(text: string): Set<string> {
  const keywords = new Set<string>();
  if (!text) return keywords;

  // 1. Extract known tech terms and phrases (highest precision)
  const textTechTerms = extractTechTerms(text);
  for (const tech of textTechTerms) keywords.add(tech);

  // 1b. Extract recognized technical acronyms and short identifiers (e.g. BGP, OSPF, TCP/IP, VPN, VLAN, CLI, SDK, SLA)
  const acronymMatches = text.match(/\b[A-Za-z][A-Za-z0-9\-\/]{1,9}\b/g) || [];
  for (const acr of acronymMatches) {
    if (isTechnicalKeyword(acr)) {
      const canonical = TECH_MAP.get(acr.toLowerCase()) || acr.toUpperCase();
      keywords.add(canonical);
    }
  }

  // 2. Parse dedicated SKILLS / TECHNICAL SKILLS section if present in the text
  const skillsSecMatch = text.match(/(?:^|\r?\n)(?:TECHNICAL\s+SKILLS|SKILLS|CORE\s+COMPETENCIES|KEY\s+SKILLS|AREAS\s+OF\s+EXPERTISE)[\s\S]*?(?=\r?\n[A-Z\s&]{4,}[\r\n]|$)/i);
  if (skillsSecMatch) {
    const rawSkillLines = skillsSecMatch[0].split(/\r?\n/).slice(1); // skip header line
    for (const line of rawSkillLines) {
      // Split by colon to separate category label from skills, then by comma/bullet
      const afterColon = line.includes(":") ? line.slice(line.indexOf(":") + 1) : line;
      const tokens = afterColon
        .split(/[,;•\-\*|]+/)
        .map((s) => s.replace(/^[•\-\*\s]+/, "").trim())
        .filter((s) => s.length > 1 && s.length < 45 && !STOP_WORDS.has(s.toLowerCase()) && !HR_FILLER_WORDS.has(s.toLowerCase()) && !SOFT_SKILLS_AND_NORMAL_WORDS.has(s.toLowerCase()));

      for (const token of tokens) {
        if (isTechnicalKeyword(token)) {
          const canonical = TECH_MAP.get(token.toLowerCase()) || token;
          keywords.add(canonical);
        }
      }
    }
  }

  // 2b. Parse JD requirements/qualifications/responsibilities sections for key bullet phrases
  const reqSecMatch = text.match(/(?:^|\r?\n)(?:REQUIREMENTS|QUALIFICATIONS|RESPONSIBILITIES|WHAT\s+YOU(?:'LL|\s+WILL)\s+(?:DO|BRING)|JOB\s+REQUIREMENTS)[\s\S]*?(?=\r?\n[A-Z\s&]{4,}[\r\n]|$)/i);
  if (reqSecMatch) {
    const rawReqLines = reqSecMatch[0].split(/\r?\n/).slice(1);
    for (const line of rawReqLines) {
      const cleanLine = line.replace(/^[•\-\*\u2022▸►→|0-9.)\s]+/, "").trim();
      if (!cleanLine || cleanLine.length < 3) continue;
      const subTokens = cleanLine.split(/[,;]+/).map((s) => s.trim());
      for (const st of subTokens) {
        if (isTechnicalKeyword(st)) {
          keywords.add(TECH_MAP.get(st.toLowerCase()) || st);
        }
      }
    }
  }

  // 3. Extract line-by-line / clause-by-clause, checking single words, bigrams, and trigrams
  const clauses = text.split(/[\r\n,;•\-\*\u2022▸►→|]+/);
  for (const clause of clauses) {
    const rawTokens = clause
      .split(/\s+/)
      .map(cleanWord)
      .filter((w) => w.length > 2 && !STOP_WORDS.has(w) && !HR_FILLER_WORDS.has(w) && !/^\d+$/.test(w));

    // Single words - check recognized technical terms & aliases
    for (const word of rawTokens) {
      if (TECH_MAP.has(word)) {
        keywords.add(TECH_MAP.get(word)!);
      } else if (isTechnicalKeyword(word)) {
        keywords.add(word.replace(/\b\w/g, (c) => c.toUpperCase()));
      }
    }

    // Meaningful bigrams within the same clause
    for (let i = 0; i < rawTokens.length - 1; i++) {
      const w1 = rawTokens[i];
      const w2 = rawTokens[i + 1];
      const bigram = `${w1} ${w2}`;
      if (TECH_MAP.has(bigram)) {
        keywords.add(TECH_MAP.get(bigram)!);
      } else if (PHRASE_TERMS.some((p) => p.toLowerCase() === bigram) || isTechnicalKeyword(bigram)) {
        keywords.add(bigram.replace(/\b\w/g, (c) => c.toUpperCase()));
      }
    }

    // Meaningful trigrams within the same clause (e.g. natural language processing, large language models)
    for (let i = 0; i < rawTokens.length - 2; i++) {
      const trigram = `${rawTokens[i]} ${rawTokens[i + 1]} ${rawTokens[i + 2]}`;
      if (TECH_MAP.has(trigram)) {
        keywords.add(TECH_MAP.get(trigram)!);
      } else if (PHRASE_TERMS.some((p) => p.toLowerCase() === trigram) || isTechnicalKeyword(trigram)) {
        keywords.add(trigram.replace(/\b\w/g, (c) => c.toUpperCase()));
      }
    }
  }

  return keywords;
}

export function canonicalizeSkill(skill: string): string {
  const clean = (skill || "").trim();
  const lower = clean.toLowerCase();
  const compact = lower.replace(/[^a-z0-9]/g, "");

  if (
    /^(?:scitktlearn|scikitlearn|scikit-learn|sklearn|scikit|sci-kit|scikit\s*learn)$/i.test(lower) ||
    /^(?:scitktlearn|scikitlearn|sklearn)$/i.test(compact)
  ) {
    return "scikit-learn";
  }
  if (/^(?:tensorflow|tensor-flow|tf)$/i.test(lower) || compact === "tensorflow") {
    return "TensorFlow";
  }
  if (compact === "django") {
    return "Django";
  }
  if (/^(?:react|reactjs|react\.js)$/i.test(lower) || compact === "reactjs" || compact === "react") {
    return "React";
  }
  if (/^(?:node|nodejs|node\.js)$/i.test(lower) || compact === "nodejs" || compact === "node") {
    return "Node.js";
  }
  if (/^(?:express|expressjs|express\.js)$/i.test(lower) || compact === "expressjs") {
    return "Express.js";
  }
  if (/^(?:postgres|postgresql|postgre\s*sql)$/i.test(lower) || compact === "postgres" || compact === "postgresql") {
    return "PostgreSQL";
  }
  if (/^(?:mongo|mongodb)$/i.test(lower) || compact === "mongodb") {
    return "MongoDB";
  }
  if (/^(?:tailwind|tailwindcss|tailwind\s*css)$/i.test(lower) || compact === "tailwindcss" || compact === "tailwind") {
    return "Tailwind CSS";
  }
  if (/^(?:nextjs|next\.js|next\s*js)$/i.test(lower) || compact === "nextjs") {
    return "Next.js";
  }
  return clean;
}

export function normSkillKey(skill: string): string {
  const canon = canonicalizeSkill(skill);
  return canon.toLowerCase().replace(/[^a-z0-9]/g, "");
}
