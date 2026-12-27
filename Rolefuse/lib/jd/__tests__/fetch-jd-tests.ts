import assert from "node:assert/strict";
import {
  extractFromStaticHtml,
  hashJobUrl,
  htmlToCleanText,
  isSafePublicHttpUrl,
  parseWorkdayUrl,
  passesQualityGate,
} from "../fetcher";

export function runJdFetcherTests() {
  // 1. Workday URL parsing
  const wd = parseWorkdayUrl(
    new URL("https://acme.wd5.myworkdayjobs.com/en-US/External/job/Bengaluru/Senior-Engineer_JR12345")
  );
  assert.ok(wd, "Workday URL should parse");
  assert.equal(wd.tenant, "acme");
  assert.equal(wd.site, "External");
  assert.equal(
    wd.apiUrl,
    "https://acme.wd5.myworkdayjobs.com/wday/cxs/acme/External/job/Bengaluru/Senior-Engineer_JR12345"
  );

  // 2. HTML cleaning preserves bullets and strips nav/script
  const cleaned = htmlToCleanText(
    "<nav>Home Jobs</nav><script>alert(1)</script><p>Responsibilities:</p><ul><li>Build React apps</li><li>Write TypeScript APIs</li></ul><footer>Copyright</footer>"
  );
  assert.ok(cleaned.includes("• Build React apps"), "Bullets must be preserved");
  assert.ok(!cleaned.includes("alert(1)"), "Scripts must be stripped");
  assert.ok(!cleaned.includes("Copyright"), "Footer must be stripped");

  // 3. Quality gate
  assert.equal(passesQualityGate("Short text"), false, "Short text must fail quality gate");
  const sampleJd =
    "Responsibilities: Design and build scalable backend services using Node.js, PostgreSQL, and TypeScript. " +
    "Requirements: 3+ years of experience building REST APIs, distributed systems, and cloud infrastructure on AWS. " +
    "Qualifications: Strong computer science fundamentals, debugging skills, testing discipline, and clear communication with product and engineering teams.";
  assert.equal(passesQualityGate(sampleJd), true, "Genuine JD must pass quality gate");

  // 4. JSON-LD extraction
  const jsonLdHtml = `<html><head><script type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: "Software Engineer",
    hiringOrganization: { name: "Acme Corp" },
    jobLocation: { address: { addressLocality: "Bengaluru" } },
    description: `<p>${sampleJd}</p>`,
  })}</script></head><body></body></html>`;
  const ldRes = extractFromStaticHtml(jsonLdHtml);
  assert.ok(ldRes, "JSON-LD JobPosting should extract");
  assert.equal(ldRes.source, "jsonld");
  assert.equal(ldRes.title, "Software Engineer");
  assert.equal(ldRes.company, "Acme Corp");
  assert.equal(ldRes.location, "Bengaluru");
  assert.equal(ldRes.status, "ok");

  // 5. SSRF protection
  assert.equal(isSafePublicHttpUrl("http://localhost:3000/job"), false);
  assert.equal(isSafePublicHttpUrl("http://169.254.169.254/latest/meta-data/"), false);
  assert.equal(isSafePublicHttpUrl("https://10.0.0.1/job"), false);
  assert.equal(isSafePublicHttpUrl("https://boards.greenhouse.io/acme/jobs/123"), true);

  // 6. URL hashing stability
  assert.equal(hashJobUrl("https://example.com/job/1"), hashJobUrl(" HTTPS://EXAMPLE.COM/job/1 "));

  return {
    workdayParsePassed: true,
    htmlCleanPassed: true,
    qualityGatePassed: true,
    jsonLdPassed: true,
    ssrfPassed: true,
    hashPassed: true,
    status: "ALL_JD_FETCHER_TESTS_PASSED",
  };
}
