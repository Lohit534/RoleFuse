// RoleFuse AI Apply — Intelligent Job Application Assistant (MV3)
// Injected ONLY after explicit user action ("Analyze Job" / "Fill this form" / "Check Application").
// Safety guarantees:
// - Never auto-submits or clicks Next / Apply / Submit.
// - Never overwrites existing non-empty values or existing uploaded resumes.
// - Never auto-answers legal IDs, credentials, OTPs, payment fields, or declarations.
// - Never sends complete page HTML to AI providers.
// - Verifies value retention after events before marking a field green.
// - Undo restores only untouched extension-modified values (preserves subsequent manual edits).

(function () {
  const HARD_BLOCK_PATTERNS = [
    /\b(ssn|social\s+security|aadhaar|pan\s+card|passport|national\s+id|driver'?s?\s+licen[cs]e|otp|cvv|card\s+number|routing\s+number|bank\s+account)\b/i,
    /\b(criminal|felony|conviction|arrest|background\s+check|drug\s+test|agree\s+to\s+terms|declaration|certify|acknowledge|terms\s+and\s+conditions|privacy\s+policy)\b/i,
  ];

  function isHardBlocked(labelText) {
    return HARD_BLOCK_PATTERNS.some((rx) => rx.test(labelText || ""));
  }

  const ATS_ADAPTERS = [
    { name: "Greenhouse", test: (h) => h.includes("greenhouse.io") },
    { name: "Lever", test: (h) => h.includes("lever.co") },
    { name: "Ashby", test: (h) => h.includes("ashbyhq.com") },
    { name: "Workday", test: (h) => h.includes("myworkdayjobs.com") || h.includes("workday.com") },
    { name: "Oracle Recruiting Cloud", test: (h) => h.includes("oraclecloud.com") },
    { name: "SAP SuccessFactors", test: (h) => h.includes("successfactors.com") || h.includes("successfactors.eu") },
    { name: "SmartRecruiters", test: (h) => h.includes("smartrecruiters.com") },
    { name: "Workable", test: (h) => h.includes("workable.com") },
    { name: "iCIMS", test: (h) => h.includes("icims.com") },
    { name: "Taleo", test: (h) => h.includes("taleo.net") },
    { name: "Jobvite", test: (h) => h.includes("jobvite.com") },
    { name: "BambooHR", test: (h) => h.includes("bamboohr.com") },
    { name: "Zoho Recruit", test: (h) => h.includes("zohorecruit.com") || h.includes("zohorecruit.in") },
    { name: "Freshteam", test: (h) => h.includes("freshteam.com") },
    { name: "Darwinbox", test: (h) => h.includes("darwinbox.in") || h.includes("darwinbox.com") },
  ];

  function detectPlatform() {
    const host = (window.location.hostname || "").toLowerCase();
    for (const adapter of ATS_ADAPTERS) {
      if (adapter.test(host)) return adapter.name;
    }
    return "Standard HTML Form";
  }

  function extractJobIdFromPage() {
    const url = window.location.href;
    const urlMatch =
      url.match(/[?&](?:gh_jid|jobId|reqId|postingId|jk)=([a-zA-Z0-9_-]{3,40})/i) ||
      url.match(/\/jobs?\/([a-zA-Z0-9_-]{4,40})(?:\/|$|\?)/i) ||
      url.match(/\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
    if (urlMatch) return urlMatch[1];

    const bodyText = (document.body?.innerText || "").slice(0, 4000);
    const textMatch = bodyText.match(/\b(?:Job\s*ID|Req(?:uisition)?\s*ID|Reference\s*Number|Posting\s*ID)\s*[:#]?\s*([A-Z0-9][A-Z0-9_-]{2,30})/i);
    return textMatch ? textMatch[1] : "";
  }

  function detectJobMeta() {
    const ogTitle = document.querySelector('meta[property="og:title"]')?.getAttribute("content") || "";
    const h1 = document.querySelector("h1")?.textContent?.trim() || "";
    const ogSite = document.querySelector('meta[property="og:site_name"]')?.getAttribute("content") || "";

    // Try JSON-LD JobPosting metadata first (most reliable)
    let ldTitle = "";
    let ldCompany = "";
    let ldLocation = "";
    let ldEmpType = "";
    let ldWorkMode = "";
    let ldDesc = "";
    let ldId = "";
    try {
      const scripts = document.querySelectorAll('script[type="application/ld+json"]');
      for (const s of scripts) {
        const parsed = JSON.parse(s.textContent || "null");
        const items = Array.isArray(parsed) ? parsed : [parsed];
        for (const item of items) {
          if (!item || typeof item !== "object") continue;
          const t = item["@type"];
          if (t === "JobPosting" || (Array.isArray(t) && t.includes("JobPosting"))) {
            ldTitle = ldTitle || String(item.title || "");
            ldCompany = ldCompany || String(item.hiringOrganization?.name || "");
            const addr = item.jobLocation?.address || (Array.isArray(item.jobLocation) ? item.jobLocation[0]?.address : null);
            if (addr) {
              ldLocation = [addr.addressLocality, addr.addressRegion, addr.addressCountry].filter(Boolean).join(", ");
            }
            ldEmpType = ldEmpType || String(item.employmentType || "");
            ldWorkMode = ldWorkMode || String(item.jobLocationType || "");
            if (item.description) {
              const tmp = document.createElement("div");
              tmp.innerHTML = String(item.description);
              ldDesc = tmp.innerText || tmp.textContent || "";
            }
            ldId = ldId || String(item.identifier?.value || "");
          }
        }
      }
    } catch {}

    const hostParts = (window.location.hostname || "").split(".");
    const fallbackCompany =
      hostParts.length >= 2 && !/^(localhost|127|boards|jobs|job-boards|careers)$/.test(hostParts[0])
        ? hostParts[0]
        : hostParts.length >= 3
        ? hostParts[1]
        : "";

    return {
      title: (ldTitle || h1 || ogTitle || document.title || "").replace(/\s+/g, " ").trim().slice(0, 140),
      company: (ldCompany || ogSite || fallbackCompany || "").replace(/\s+/g, " ").trim().slice(0, 120),
      location: ldLocation.replace(/\s+/g, " ").trim().slice(0, 120),
      employmentType: ldEmpType.replace(/\s+/g, " ").trim().slice(0, 60),
      workMode: ldWorkMode.replace(/\s+/g, " ").trim().slice(0, 60),
      jobId: (ldId || extractJobIdFromPage() || "").slice(0, 80),
      url: window.location.href,
      platform: detectPlatform(),
      ldDesc,
    };
  }

  // Extract clean, deduplicated JD text (only on explicit user action)
  function extractJobDetails() {
    const meta = detectJobMeta();
    const selectors = [
      // Greenhouse / Lever / Ashby / Workday / Oracle / SmartRecruiters / Workable / iCIMS / Generic
      '[data-automation-id="jobPostingDescription"]',
      "#content .section-wrapper",
      ".posting-page .section-wrapper",
      '[class*="job-description"]',
      '[class*="jobDescription"]',
      '[id*="job-description"]',
      '[id*="jobDescription"]',
      '[class*="description-content"]',
      '[class*="posting-description"]',
      '[itemprop="description"]',
      ".iCIMS_JobContent",
      "main article",
      "article",
      "main",
    ];

    let rawText = meta.ldDesc || "";
    if (rawText.trim().length < 200) {
      for (const sel of selectors) {
        const el = document.querySelector(sel);
        if (!el) continue;
        const clone = el.cloneNode(true);
        clone.querySelectorAll("nav, header, footer, aside, script, style, form, button, .cookie, [class*='cookie'], [class*='banner'], [class*='ad-']").forEach((n) => n.remove());
        const txt = (clone.innerText || clone.textContent || "").trim();
        if (txt.length >= 200 && /(responsibilit|requirement|qualification|experience|skills|about the role)/i.test(txt)) {
          rawText = txt;
          break;
        }
      }
    }

    // Fallback: deduplicate lines from main text if still short
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.replace(/\s+/g, " ").trim())
      .filter((l) => l.length > 0);
    const seen = new Set();
    const deduped = [];
    for (const line of lines) {
      const key = line.toLowerCase();
      if (key.length > 25 && seen.has(key)) continue;
      if (/^(equal opportunity|privacy policy|cookie settings|share this job|apply now|back to jobs)/i.test(line)) continue;
      seen.add(key);
      deduped.push(line);
    }
    const cleanJd = deduped.join("\n").slice(0, 12000);

    // Infer workMode / employmentType if missing from JSON-LD
    let workMode = meta.workMode;
    if (!workMode) {
      if (/\bhybrid\b/i.test(cleanJd.slice(0, 800))) workMode = "Hybrid";
      else if (/\bremote\b/i.test(cleanJd.slice(0, 800))) workMode = "Remote";
      else if (/\bon-?site\b/i.test(cleanJd.slice(0, 800))) workMode = "On-site";
    }
    let employmentType = meta.employmentType;
    if (!employmentType) {
      if (/\binternship|intern\b/i.test(meta.title)) employmentType = "Internship";
      else if (/\bfull[- ]?time\b/i.test(cleanJd.slice(0, 800))) employmentType = "Full-time";
      else if (/\bpart[- ]?time\b/i.test(cleanJd.slice(0, 800))) employmentType = "Part-time";
      else if (/\bcontract\b/i.test(cleanJd.slice(0, 800))) employmentType = "Contract";
    }

    return {
      company: meta.company,
      title: meta.title,
      location: meta.location,
      workMode,
      employmentType,
      jobId: meta.jobId,
      url: meta.url,
      platform: meta.platform,
      jobDescription: cleanJd,
      hasJd: cleanJd.length >= 120,
    };
  }

  // Collect inputs/textareas/selects across Light DOM AND open Shadow DOMs
  function collectFields(root = document, acc = []) {
    const nodes = root.querySelectorAll("input, textarea, select");
    for (const el of nodes) {
      const type = (el.type || "").toLowerCase();
      if (["hidden", "submit", "button", "reset", "image", "password"].includes(type)) continue;
      if (el.disabled || el.readOnly) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      acc.push(el);
    }
    const all = root.querySelectorAll("*");
    for (const node of all) {
      if (node.shadowRoot) collectFields(node.shadowRoot, acc);
    }
    return acc;
  }

  function getFieldLabel(el) {
    if (!el) return "";
    const parts = [];
    const rootNode = el.getRootNode?.() || document;
    if (el.id && rootNode.querySelector) {
      try {
        const explicit = rootNode.querySelector(`label[for="${CSS.escape(el.id)}"]`);
        if (explicit) parts.push(explicit.textContent || "");
      } catch {}
    }
    const parentLabel = el.closest?.("label");
    if (parentLabel) parts.push(parentLabel.textContent || "");
    if (el.getAttribute("aria-label")) parts.push(el.getAttribute("aria-label"));
    const labelledBy = el.getAttribute("aria-labelledby");
    if (labelledBy && rootNode.getElementById) {
      labelledBy.split(/\s+/).forEach((id) => {
        const node = rootNode.getElementById(id);
        if (node) parts.push(node.textContent || "");
      });
    }
    const fieldsetLegend = el.closest?.("fieldset")?.querySelector?.("legend");
    if (fieldsetLegend) parts.push(fieldsetLegend.textContent || "");
    if (el.placeholder) parts.push(el.placeholder);
    if (el.name) parts.push(el.name.replace(/[_-]+/g, " "));
    if (el.id) parts.push(el.id.replace(/[_-]+/g, " "));
    if (el.autocomplete && el.autocomplete !== "off") parts.push(el.autocomplete);
    return parts.join(" ").replace(/\s+/g, " ").trim();
  }

  function setNativeValue(el, value) {
    const tag = el.tagName.toLowerCase();
    const proto =
      tag === "textarea"
        ? window.HTMLTextAreaElement.prototype
        : tag === "select"
        ? window.HTMLSelectElement.prototype
        : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    if (setter) setter.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    el.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true, composed: true }));
  }

  function selectDropdownOption(selectEl, targetValue) {
    if (!targetValue) return false;
    const norm = String(targetValue).trim().toLowerCase();
    const options = Array.from(selectEl.options || []).filter((o) => {
      const val = (o.value || "").trim().toLowerCase();
      const txt = (o.textContent || "").trim().toLowerCase();
      if (!val && !txt) return false;
      if (/^select\b|^choose\b|^--/.test(txt) && !val) return false;
      return true;
    });

    const exact = options.find(
      (o) =>
        o.value.trim().toLowerCase() === norm ||
        (o.textContent || "").trim().toLowerCase() === norm
    );
    if (exact) {
      setNativeValue(selectEl, exact.value);
      return selectEl.value === exact.value;
    }

    const partial = options.find((o) => {
      const txt = (o.textContent || "").trim().toLowerCase();
      const val = (o.value || "").trim().toLowerCase();
      return (txt && (txt.includes(norm) || norm.includes(txt))) || (val && (val.includes(norm) || norm.includes(val)));
    });
    if (partial) {
      setNativeValue(selectEl, partial.value);
      return selectEl.value === partial.value;
    }

    // Synonym fallback for common company-portal dropdown values (degrees, notice period, Yes/No)
    const SYNONYM_GROUPS = [
      ["b.tech", "btech", "b.e", "b.e.", "bachelor", "bachelor's", "bachelors", "undergraduate", "b.s.", "b.sc"],
      ["m.tech", "mtech", "m.e", "m.s.", "m.sc", "master", "master's", "masters", "postgraduate", "mba"],
      ["phd", "ph.d", "doctorate", "doctoral"],
      ["intermediate", "12th", "hsc", "higher secondary", "high school"],
      ["ssc", "10th", "matriculation", "secondary school"],
      ["immediate", "0 days", "available immediately", "immediately"],
      ["2 weeks", "14 days", "15 days", "two weeks"],
      ["1 month", "30 days", "one month"],
      ["2 months", "60 days", "two months"],
      ["3 months", "90 days", "three months"],
    ];

    for (const group of SYNONYM_GROUPS) {
      if (group.some((g) => norm.includes(g))) {
        const synMatch = options.find((o) => {
          const txt = `${o.value} ${o.textContent || ""}`.toLowerCase();
          return group.some((g) => txt.includes(g));
        });
        if (synMatch) {
          setNativeValue(selectEl, synMatch.value);
          return selectEl.value === synMatch.value;
        }
      }
    }

    return false;
  }

  function matchProfileValue(label, profile) {
    const l = (label || "").toLowerCase();
    if (!l || isHardBlocked(l)) return { value: null, blocked: isHardBlocked(l) };

    // 1. Check exact/normalized saved answers from user's profile first
    if (profile.savedAnswers && typeof profile.savedAnswers === "object") {
      const normL = l.replace(/[^a-z0-9]+/g, " ").trim();
      for (const [k, v] of Object.entries(profile.savedAnswers)) {
        if (!v || !String(v).trim()) continue;
        const normK = k.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
        if (normK && (normL === normK || normL.includes(normK))) {
          return { value: String(v).trim() };
        }
      }
    }

    // 2. Basics & Address
    if (/\bpreferred\s*name\b/.test(l)) return { value: profile.preferredName || "" };
    if (/\bfirst\s*name\b|\bgiven\s*name\b|\bfname\b/.test(l)) return { value: profile.firstName || "" };
    if (/\blast\s*name\b|\bsurname\b|\bfamily\s*name\b|\blname\b/.test(l)) return { value: profile.lastName || "" };
    if (/\bfull\s*name\b|\byour\s*name\b|\bcandidate\s*name\b|\bname\b/.test(l) && !/company|school|college|project|employer|institution/.test(l)) {
      return { value: profile.fullName || "" };
    }
    if (/\bemail\b|\be-mail\b/.test(l)) return { value: profile.email || "" };
    if (/\bcountry\s*code\b|\bcalling\s*code\b|\bdial\s*code\b/.test(l)) return { value: profile.countryCode || "" };
    if (/\bphone\b|\bmobile\b|\btelephone\b|\bcontact\s*number\b|\btel\b/.test(l)) return { value: profile.phone || "" };
    if (/\baddress\s*line\s*2\b/.test(l)) return { value: profile.address?.line2 || "" };
    if (/\baddress\s*line\s*1\b|\bstreet\s*address\b|\bcurrent\s*address\b|\baddress\b/.test(l)) return { value: profile.address?.line1 || "" };
    if (/\bpostal\b|\bzip\s*code\b|\bpincode\b|\bpin\s*code\b/.test(l)) return { value: profile.address?.postalCode || "" };
    if (/\bstate\b|\bprovince\b/.test(l)) return { value: profile.address?.state || "" };
    if (/\bcountry\b/.test(l) && !/code|calling|authorized|citizenship/.test(l)) return { value: profile.address?.country || "" };
    if (/\bpreferred\s*location\b/.test(l)) return { value: profile.jobPreferences?.preferredLocations || "" };
    if (/\blocation\b|\bcity\b|\bcurrent\s*city\b/.test(l)) return { value: profile.address?.city || profile.location || "" };

    // 3. Links
    if (/\blinkedin\b/.test(l)) return { value: profile.linkedin || "" };
    if (/\bgithub\b/.test(l)) return { value: profile.github || "" };
    if (/\bleetcode\b/.test(l)) return { value: profile.leetcode || "" };
    if (/\bportfolio\b/.test(l)) return { value: profile.portfolio || profile.website || "" };
    if (/\bpersonal\s*website\b|\bwebsite\b/.test(l)) return { value: profile.website || profile.portfolio || "" };

    // 4. Work Authorization (ONLY if explicitly set by the user in their profile)
    if (/\bcountry\s+of\s+authorization\b|\bauthorized\s+country\b/.test(l)) return { value: profile.workAuthorization?.country || "" };
    if (/\blegally\s+authorized\b|\bwork\s+authorization\b|\bright\s+to\s+work\b|\bauthorized\s+to\s+work\b/.test(l)) {
      return { value: profile.workAuthorization?.legallyAuthorized || "" };
    }
    if (/\bfuture\b.*\bsponsor/.test(l)) return { value: profile.workAuthorization?.requiresSponsorshipFuture || "" };
    if (/\bsponsor(?:ship)?\b|\brequire\s+visa\b/.test(l)) return { value: profile.workAuthorization?.requiresSponsorshipNow || "" };
    if (/\bvisa\s*type\b/.test(l)) return { value: profile.workAuthorization?.visaType || "" };

    // 5. Job Preferences (ONLY if explicitly set by the user in their profile)
    if (/\bnotice\s*period\b/.test(l)) return { value: profile.jobPreferences?.noticePeriod || "" };
    if (/\bwork\s*mode\b|\bwork\s*preference\b|\bremote\b.*\bhybrid\b/.test(l)) return { value: profile.jobPreferences?.preferredWorkMode || "" };
    if (/\bemployment\s*type\b/.test(l)) return { value: profile.jobPreferences?.preferredEmploymentType || "" };
    if (/\brelocat/.test(l)) return { value: profile.jobPreferences?.willingToRelocate || "" };
    if (/\bexpected\s*(?:annual\s*)?(?:salary|ctc|pay|compensation)\b|\bdesired\s*salary\b/.test(l)) {
      return { value: profile.jobPreferences?.expectedAnnualSalary || "" };
    }
    if (/\bcurrency\b/.test(l)) return { value: profile.jobPreferences?.salaryCurrency || "" };
    if (/\bdesired\s*role\b|\btarget\s*role\b/.test(l)) return { value: profile.jobPreferences?.desiredRoles || profile.headline || "" };

    // 6. Optional About You (ONLY if explicitly selected by the user in their profile)
    if (/\bgender\b|\bsex\b/.test(l)) return { value: profile.aboutYouOptional?.gender || "" };
    if (/\brace\b|\bethnicity\b/.test(l)) return { value: profile.aboutYouOptional?.raceEthnicity || "" };
    if (/\bdisability\b|\bhandicap\b/.test(l)) return { value: profile.aboutYouOptional?.disabilityStatus || "" };
    if (/\bveteran\b/.test(l)) return { value: profile.aboutYouOptional?.veteranStatus || "" };

    // 7. About, Experience, Education, Skills, Languages
    if (/\bheadline\b|\bcurrent\s*title\b|\bjob\s*title\b/.test(l)) return { value: profile.headline || "" };
    if (/\bcurrent\s*company\b|\bcurrent\s*employer\b/.test(l)) return { value: profile.experience?.[0]?.company || "" };
    if (/\bdegree\b|\bqualification\b/.test(l)) return { value: profile.education?.[0]?.degree || "" };
    if (/\binstitution\b|\buniversity\b|\bcollege\s*name\b|\bcollege\b|\bschool\b/.test(l)) {
      return { value: profile.education?.[0]?.institution || "" };
    }
    if (/\bfield\s*of\s*study\b|\bmajor\b|\bbranch\b/.test(l)) return { value: profile.education?.[0]?.fieldOfStudy || "" };
    if (/\bgraduation\s*year\b|\bgrad\s*year\b|\byear\s*of\s*passing\b/.test(l)) {
      return { value: profile.education?.[0]?.graduationYear || "" };
    }
    if (/\bcgpa\b|\bgpa\b/.test(l)) return { value: profile.education?.[0]?.grade || "" };
    if (/\bcareer\s*objective\b/.test(l)) return { value: profile.careerObjective || profile.summary || "" };
    if (/\bsummary\b|\babout\s*you\b|\bcover\s*note\b|\bshort\s*bio\b|\bintroduction\b/.test(l)) {
      return { value: profile.summary || profile.introduction || "" };
    }
    if (/\blanguages?\b/.test(l) && !/programming/.test(l)) {
      return { value: Array.isArray(profile.spokenLanguages) ? profile.spokenLanguages.join(", ") : "" };
    }
    if (/\bskills\b/.test(l)) {
      return { value: Array.isArray(profile.skills) ? profile.skills.slice(0, 15).join(", ") : "" };
    }
    return { value: null, blocked: false };
  }

  function highlightField(el, kind) {
    if (el.dataset.rolefusePrevOutline === undefined) {
      el.dataset.rolefusePrevOutline = el.style.outline || "";
      el.dataset.rolefusePrevBg = el.style.backgroundColor || "";
      el.dataset.rolefusePrevShadow = el.style.boxShadow || "";
    }
    if (kind === "filled") {
      el.style.setProperty("outline", "2.5px solid #059669", "important");
      el.style.setProperty("box-shadow", "0 0 0 4px rgba(16, 185, 129, 0.25)", "important");
      el.style.setProperty("background-color", "rgba(16, 185, 129, 0.08)", "important");
    } else if (kind === "optional" || kind === "manual") {
      el.style.setProperty("outline", "2.5px solid #D97706", "important");
      el.style.setProperty("box-shadow", "0 0 0 4px rgba(245, 158, 11, 0.25)", "important");
      el.style.setProperty("background-color", "rgba(245, 158, 11, 0.08)", "important");
    } else {
      el.style.setProperty("outline", "2.5px solid #DC2626", "important");
      el.style.setProperty("box-shadow", "0 0 0 4px rgba(220, 38, 38, 0.25)", "important");
      el.style.setProperty("background-color", "rgba(220, 38, 38, 0.08)", "important");
    }
  }

  function clearHighlight(el) {
    if (el.dataset.rolefusePrevOutline !== undefined) {
      el.style.outline = el.dataset.rolefusePrevOutline;
      el.style.backgroundColor = el.dataset.rolefusePrevBg || "";
      el.style.boxShadow = el.dataset.rolefusePrevShadow || "";
      delete el.dataset.rolefusePrevOutline;
      delete el.dataset.rolefusePrevBg;
      delete el.dataset.rolefusePrevShadow;
    }
  }

  function base64ToBytes(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  function clearAllHighlights() {
    if (!window.__rolefuseFieldRefs) return;
    for (const el of window.__rolefuseFieldRefs.values()) {
      clearHighlight(el);
    }
  }

  function focusFieldById(rfId, kind = "filled") {
    const el = window.__rolefuseFieldRefs?.get(rfId);
    if (!el) return false;
    try {
      clearAllHighlights();
      highlightField(el, kind);
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.focus({ preventScroll: true });
      return true;
    } catch {
      return false;
    }
  }

  function detectCustomQuestions() {
    window.__rolefuseFieldRefs = window.__rolefuseFieldRefs || new Map();
    const fields = collectFields();
    const questions = [];
    let counter = window.__rolefuseFieldRefs.size;
    for (const el of fields) {
      const tag = el.tagName.toLowerCase();
      const type = (el.type || "").toLowerCase();
      if (tag !== "textarea" && type !== "text") continue;
      const label = getFieldLabel(el);
      if (!label || isHardBlocked(label)) continue;
      if (
        tag === "textarea" ||
        /\b(why|tell\s+us|describe|what\s+makes|cover\s+letter|interest|suitable|challenge|project|about\s+yourself|hire\s+you)\b/i.test(label)
      ) {
        const rfId = el.dataset.rolefuseRefId || `rf_q_${++counter}`;
        el.dataset.rolefuseRefId = rfId;
        window.__rolefuseFieldRefs.set(rfId, el);
        questions.push({
          rfId,
          label: label.slice(0, 140),
          maxChars: el.maxLength > 0 ? el.maxLength : 0,
          hasValue: String(el.value || "").trim().length > 0,
        });
      }
    }
    return questions.slice(0, 12);
  }

  function insertAnswerIntoField(rfId, text) {
    const el = window.__rolefuseFieldRefs?.get(rfId);
    if (!el || !text) return false;
    const prevValue = el.value || "";
    setNativeValue(el, String(text));
    window.__rolefuseUndoSnapshots = window.__rolefuseUndoSnapshots || [];
    window.__rolefuseUndoSnapshots.push({ el, type: el.type || "textarea", prevValue, appliedValue: el.value });
    highlightField(el, "filled");
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    return String(el.value || "").trim().length > 0;
  }

  function undoAutofill() {
    const snapshots = window.__rolefuseUndoSnapshots || [];
    let restored = 0;
    for (const snap of snapshots) {
      if (!snap.el) continue;
      if (snap.type === "file") {
        try { snap.el.value = ""; } catch {}
        clearHighlight(snap.el);
        restored++;
      } else if (snap.type === "checkbox" || snap.type === "radio") {
        if (snap.el.checked === snap.appliedChecked) {
          snap.el.checked = snap.prevChecked;
          clearHighlight(snap.el);
          restored++;
        }
      } else {
        if (snap.el.value === snap.appliedValue) {
          setNativeValue(snap.el, snap.prevValue);
          clearHighlight(snap.el);
          restored++;
        }
      }
    }
    window.__rolefuseUndoSnapshots = [];
    return { restored };
  }

  function checkApplicationQuality() {
    window.__rolefuseFieldRefs = window.__rolefuseFieldRefs || new Map();
    const fields = collectFields();
    const issues = [];
    let refCounter = window.__rolefuseFieldRefs.size;
    let resumeRfId = "";
    let resumeLabel = "Resume Attachment";
    let resumeRequired = false;
    let resumeHasFile = false;
    const checkedRadioGroups = new Set();

    for (const el of fields) {
      const rfId = el.dataset.rolefuseRefId || `rf_c_${++refCounter}`;
      el.dataset.rolefuseRefId = rfId;
      window.__rolefuseFieldRefs.set(rfId, el);
      const tag = el.tagName.toLowerCase();
      const type = (el.type || "").toLowerCase();
      const rawLabel = getFieldLabel(el);
      const label = rawLabel.replace(/\s*\*\s*/g, " ").replace(/\s+/g, " ").trim().slice(0, 55) || el.name || "Field";
      const l = `${label} ${el.name || ""} ${el.id || ""}`.toLowerCase();
      const val = String(el.value || "").trim();
      const required = isFieldRequired(el, rawLabel);

      // 1. File inputs (separate Resume/CV from cover letter / photo / optional attachments)
      if (type === "file") {
        const isPhoto = /\b(photo|avatar|headshot|image|picture)\b/.test(l) && !/\b(resume|cv)\b/.test(l);
        if (isPhoto) continue;
        const isCoverLetter = /\b(cover\s*letter|supporting\s*doc|transcript|certificate|portfolio)\b/.test(l) && !/\b(resume|cv)\b/.test(l);
        const isResume = !isCoverLetter && (/\b(resume|cv|curriculum\s*vitae)\b/.test(l) || !resumeRfId);
        if (isResume && !resumeRfId) {
          resumeRfId = rfId;
          resumeLabel = label;
          resumeRequired = required;
        }
        if (el.files && el.files.length > 0) {
          const file = el.files[0];
          if (isResume) resumeHasFile = true;
          if (!file.size || file.size === 0) {
            issues.push({ rfId, severity: "error", label, message: `Attached file "${file.name}" is empty (0 bytes).` });
          } else if (!/\.(pdf|docx?)$/i.test(file.name)) {
            issues.push({ rfId, severity: "error", label, message: `Unsupported file type (${file.name}). Use PDF, DOC, or DOCX.` });
          } else if (file.size > 5 * 1024 * 1024) {
            issues.push({ rfId, severity: "warn", label, message: `"${file.name}" is ${(file.size / (1024 * 1024)).toFixed(1)} MB — many portals limit uploads to 5 MB.` });
          }
        } else if (isCoverLetter && required) {
          issues.push({ rfId, severity: "error", label, message: "Required document is not attached." });
        }
        continue;
      }

      // 2. Radio groups (deduplicated by group name so one question = one check)
      if (type === "radio") {
        const groupKey = el.name || rfId;
        if (checkedRadioGroups.has(groupKey)) continue;
        checkedRadioGroups.add(groupKey);
        const groupNodes = el.name
          ? Array.from(document.querySelectorAll(`input[type="radio"][name="${CSS.escape(el.name)}"]`))
          : [el];
        const anyChecked = groupNodes.some((n) => n.checked);
        const groupReq = required || groupNodes.some((n) => isFieldRequired(n, rawLabel));
        if (groupReq && !anyChecked) {
          issues.push({ rfId, severity: "error", label, message: "Required option is not selected." });
        }
        continue;
      }

      // 3. Checkboxes
      if (type === "checkbox") {
        if (required && !el.checked) {
          issues.push({ rfId, severity: "error", label, message: "Required confirmation checkbox is unchecked." });
        }
        continue;
      }

      // 4. Required empty check (text, select, textarea, date, number, etc.)
      if (required && !val) {
        issues.push({ rfId, severity: "error", label, message: "Required question is unanswered." });
        continue;
      }

      if (!val) continue;

      // 5. Select placeholder guard (option selected but looks like a placeholder)
      if (tag === "select") {
        const optText = (el.options[el.selectedIndex]?.text || "").trim().toLowerCase();
        if (required && /^(select|choose|pick|please\s+select|--+|n\/a)$/i.test(optText)) {
          issues.push({ rfId, severity: "error", label, message: "Please select a valid option." });
        }
        continue;
      }

      // 6. Email format (by type OR label/name)
      const isEmail = type === "email" || (/\be-?mail\b/.test(l) && !/\b(confirm\s+password)\b/.test(l));
      if (isEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val)) {
        issues.push({ rfId, severity: "error", label, message: "Invalid email format (example: name@domain.com)." });
      }

      // 7. Phone format (by type OR label/name)
      const isPhone = type === "tel" || /\b(phone|mobile|telephone|contact\s*(?:no|number))\b/.test(l);
      if (isPhone) {
        const digits = val.replace(/\D/g, "");
        if (digits.length < 7 || digits.length > 15) {
          issues.push({ rfId, severity: "error", label, message: `Invalid phone number (${digits.length} digits). Expected 7–15 digits.` });
        } else if (digits.length < 10) {
          issues.push({ rfId, severity: "warn", label, message: `Phone number has only ${digits.length} digits — double-check country/area code.` });
        }
      }

      // 8. URL / LinkedIn / GitHub / Portfolio format
      const isUrl = type === "url" || /\b(linkedin|github|portfolio|website|personal\s+site|url|profile\s+link)\b/.test(l);
      if (isUrl) {
        if (!/^https?:\/\/\S+\.\S+/i.test(val)) {
          if (/^[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?$/i.test(val)) {
            issues.push({ rfId, severity: "warn", label, message: "URL is missing https:// at the beginning." });
          } else {
            issues.push({ rfId, severity: "error", label, message: "Enter a valid URL starting with http:// or https://." });
          }
        }
      }

      // 9. Date sanity
      if (type === "date") {
        const parsed = Date.parse(val);
        if (Number.isNaN(parsed)) {
          issues.push({ rfId, severity: "error", label, message: "Invalid date entered." });
        }
      }

      // 10. Character limits (error if exceeded, warn if nearly full)
      if (el.maxLength > 0) {
        if (val.length > el.maxLength) {
          issues.push({ rfId, severity: "error", label, message: `Exceeds character limit (${val.length}/${el.maxLength}).` });
        } else if (el.maxLength >= 20 && val.length >= Math.floor(el.maxLength * 0.95)) {
          issues.push({ rfId, severity: "warn", label, message: `Near character limit (${val.length}/${el.maxLength}).` });
        }
      }

      // 11. Unresolved placeholder text
      if (/(\[\s*(?:ADD|INSERT|TODO|PLACEHOLDER|YOUR\s+\w+)\s*\]|\{\{[^}]+\}\}|\bMM\/YYYY\b|\bXXXX+\b|\bLorem\s+ipsum\b|\bTBD\b)/i.test(val)) {
        issues.push({ rfId, severity: "error", label, message: "Unresolved placeholder text detected." });
      }

      // 12. Short textarea answer warning
      if (tag === "textarea" && val.length > 0 && val.length < 25) {
        issues.push({ rfId, severity: "warn", label, message: "Answer looks very brief — consider adding more detail." });
      }

      // 13. Browser native validation fallback (avoids duplicating already-reported type errors)
      if (el.validity && !el.validity.valid && !isEmail && !isPhone && !isUrl && type !== "date") {
        issues.push({ rfId, severity: "error", label, message: el.validationMessage || "Please check this value." });
      }
    }

    // Resume file check at the top of issues list
    if (resumeRfId && !resumeHasFile) {
      issues.unshift({
        rfId: resumeRfId,
        severity: resumeRequired ? "error" : "warn",
        label: resumeLabel,
        message: resumeRequired ? "Required resume PDF is not attached." : "No resume file attached yet.",
      });
    }

    return {
      totalChecked: fields.length,
      errorCount: issues.filter((i) => i.severity === "error").length,
      warningCount: issues.filter((i) => i.severity === "warn").length,
      issues,
    };
  }

  function countQuestions() {
    return collectFields().length;
  }

  function isFieldRequired(el, label) {
    if (!el) return false;
    if (el.required) return true;
    if (el.getAttribute("aria-required") === "true") return true;
    if (el.dataset?.required === "true") return true;
    if (el.getAttribute("data-automation-id")?.toLowerCase().includes("required")) return true;
    if (el.classList?.contains("required")) return true;
    const rawLabel = String(label || "");
    if (rawLabel.includes("*")) return true;
    if (/\brequired\b/i.test(rawLabel) && !/\bnot\s+required\b/i.test(rawLabel)) return true;
    // Always treat Highest degree / Highest qualification as mandatory
    if (/\bhighest\s+(?:degree|qualification|education)\b/i.test(rawLabel)) return true;
    // Check explicit associated <label> nodes
    if (el.labels && el.labels.length > 0) {
      for (const lbl of el.labels) {
        if (/\*/.test(lbl.textContent || "")) return true;
        if (lbl.querySelector?.(".required, .req, [aria-hidden='true']") && /\*/.test(lbl.innerText || "")) return true;
      }
    }
    // Check sibling / parent wrappers up 2 levels (handles portals wrapping inputs in inner divs)
    const prev = el.previousElementSibling;
    if (prev && /\*/.test(prev.textContent || "")) return true;
    let node = el.parentElement;
    for (let depth = 0; depth < 2 && node; depth++) {
      const lbl = node.querySelector?.("label, legend");
      if (lbl && /\*/.test(lbl.textContent || "")) return true;
      node = node.parentElement;
    }
    return false;
  }

  function scanFormState() {
    window.__rolefuseFieldRefs = window.__rolefuseFieldRefs || new Map();
    const fields = collectFields();
    const filledItems = [];
    const optionalItems = [];
    const review = [];
    let refCounter = 0;

    for (const el of fields) {
      const rfId = el.dataset.rolefuseRefId || `rf_${++refCounter}`;
      el.dataset.rolefuseRefId = rfId;
      window.__rolefuseFieldRefs.set(rfId, el);
      const type = (el.type || "").toLowerCase();
      const label = getFieldLabel(el);
      const required = isFieldRequired(el, label);

      if (type === "file") {
        if (/photo|avatar|headshot|image/i.test(label) && !/resume|cv/i.test(label)) continue;
        if (el.files && el.files.length > 0) {
          filledItems.push({ rfId, status: "filled", label: "Resume PDF", value: el.files[0].name });
        } else if (required) {
          review.push({ rfId, status: "missing", label: label.slice(0, 50) || "Resume PDF", reason: "Attach resume PDF manually." });
        } else {
          optionalItems.push({ rfId, status: "optional", label: label.slice(0, 50) || "Resume PDF", value: "Optional" });
        }
        continue;
      }

      if (type === "checkbox" || type === "radio") {
        if (el.checked) {
          filledItems.push({ rfId, status: "filled", label: label.slice(0, 42) || el.name || "Selected", value: el.value || "Checked" });
        } else if (required) {
          review.push({ rfId, status: "missing", label: label.slice(0, 50) || "Required option", reason: "Required — click to select." });
        }
        continue;
      }

      const val = String(el.value || "").trim();
      if (val.length > 0) {
        const displayVal = el.tagName.toLowerCase() === "select"
          ? (el.options[el.selectedIndex]?.text || val)
          : val.slice(0, 90);
        filledItems.push({ rfId, status: "filled", label: label.slice(0, 42) || el.name || "Field", value: displayVal });
      } else if (required) {
        review.push({ rfId, status: "missing", label: label.slice(0, 50) || "Required field", reason: "This field is required" });
      } else {
        optionalItems.push({ rfId, status: "optional", label: label.slice(0, 50) || "Optional field", value: "Optional" });
      }
    }

    const meta = detectJobMeta();
    if (window.__rolefuseHasRun) bindLiveSyncListeners();
    return {
      hasRun: Boolean(window.__rolefuseHasRun),
      platform: meta.platform,
      url: meta.url,
      pageTitle: meta.title,
      company: meta.company,
      jobId: meta.jobId,
      location: meta.location,
      totalQuestions: fields.length,
      counts: {
        filled: filledItems.length,
        optional: optionalItems.length,
        missing: review.length,
      },
      filledItems,
      items: optionalItems,
      review,
    };
  }

  function emitMessage(type, payload) {
    try {
      chrome.runtime?.sendMessage?.({ type, payload })?.catch?.(() => {});
    } catch {}
  }

  let liveSyncTimer = null;
  function scheduleLiveSync() {
    if (!window.__rolefuseHasRun) return;
    if (liveSyncTimer) clearTimeout(liveSyncTimer);
    liveSyncTimer = setTimeout(() => {
      try {
        emitMessage("ROLEFUSE_FORM_STATE", scanFormState());
      } catch {}
    }, 120);
  }

  function bindLiveSyncListeners() {
    if (window.__rolefuseLiveSyncBound) return;
    window.__rolefuseLiveSyncBound = true;
    document.addEventListener("input", scheduleLiveSync, true);
    document.addEventListener("change", scheduleLiveSync, true);
    document.addEventListener("blur", scheduleLiveSync, true);
    try {
      const obs = new MutationObserver(() => {
        if (window.__rolefuseHasRun) scheduleLiveSync();
      });
      if (document.body) {
        obs.observe(document.body, { childList: true, subtree: true });
      }
      window.__rolefuseMutationObserver = obs;
    } catch {}
  }

  function fillForm(profile, resumeFilePayload) {
    window.__rolefuseUndoSnapshots = window.__rolefuseUndoSnapshots || [];
    window.__rolefuseFieldRefs = new Map();
    window.__rolefuseHasRun = true;
    bindLiveSyncListeners();

    const fields = collectFields();
    const items = [];
    const filledItems = [];
    const review = [];
    const counts = { filled: 0, existing: 0, manual: 0, missing: 0, optional: 0 };
    let resumeFileDetected = false;
    let resumeAttached = false;
    let resumeAttachMessage = "";
    let refCounter = 0;

    for (const el of fields) {
      const rfId = `rf_${++refCounter}`;
      el.dataset.rolefuseRefId = rfId;
      window.__rolefuseFieldRefs.set(rfId, el);
      const type = (el.type || "").toLowerCase();
      const label = getFieldLabel(el);
      const tag = el.tagName.toLowerCase();
      const required = isFieldRequired(el, label);
      emitMessage("ROLEFUSE_FILL_PROGRESS", {
        index: refCounter,
        total: fields.length,
        rfId,
        label: label.slice(0, 42) || "Field",
        status: "pending",
      });

      // Resume / CV file upload (never attach resume to a cover-letter or photo field)
      if (type === "file") {
        if (/cover\s*letter/i.test(label) && !/resume|cv/i.test(label)) continue;
        if (/photo|avatar|headshot|image/i.test(label) && !/resume|cv/i.test(label)) continue;
        resumeFileDetected = true;
        // Preserve manually uploaded files, but allow RoleFuse to update a file IT previously attached when Base Resume changes
        if (el.files && el.files.length > 0 && el.dataset.rolefuseAttached !== "1") {
          resumeAttachMessage = "Existing file preserved (not overwritten).";
          continue;
        }
        if (resumeFilePayload?.base64 && resumeFilePayload?.filename) {
          try {
            const bytes = base64ToBytes(resumeFilePayload.base64);
            const fileObj = new File([bytes], resumeFilePayload.filename, {
              type: resumeFilePayload.mimeType || "application/pdf",
            });
            const dt = new DataTransfer();
            dt.items.add(fileObj);
            el.files = dt.files;
            el.dataset.rolefuseAttached = "1";
            el.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
            el.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
            if (el.files?.length > 0 && el.files[0].size > 0) {
              window.__rolefuseUndoSnapshots.push({ el, type: "file", prevValue: "", appliedValue: "" });
              counts.filled++;
              const entry = { rfId, status: "filled", label: "Resume PDF", value: resumeFilePayload.filename };
              items.push(entry);
              filledItems.push(entry);
              resumeAttached = true;
              resumeAttachMessage = `Attached ${resumeFilePayload.filename}`;
              continue;
            }
          } catch {
            resumeAttachMessage = "Browser blocked automatic attach — upload manually.";
          }
        }
        counts.missing++;
        const miss = { rfId, status: "missing", label: label.slice(0, 50) || "Resume file upload", reason: resumeAttachMessage || "Attach selected resume PDF manually." };
        items.push({ rfId, status: "missing", label: miss.label, value: miss.reason });
        review.push(miss);
        continue;
      }

      // Preserve existing user-entered values AND include them in filledItems so ALL filled fields show
      if ((type === "checkbox" || type === "radio") && el.checked) {
        counts.filled++;
        const entry = { rfId, status: "filled", label: label.slice(0, 42) || "Selected", value: el.value || "Checked" };
        items.push(entry);
        filledItems.push(entry);
        continue;
      }
      if (type !== "checkbox" && type !== "radio" && String(el.value || "").trim().length > 0) {
        counts.filled++;
        const disp = tag === "select" ? (el.options[el.selectedIndex]?.text || el.value) : String(el.value).slice(0, 90);
        const entry = { rfId, status: "filled", label: label.slice(0, 42) || el.name || "Field", value: disp };
        items.push(entry);
        filledItems.push(entry);
        continue;
      }

      const match = matchProfileValue(label, profile);
      if (match.blocked) {
        counts.manual++;
        const man = { rfId, status: "manual", label: label.slice(0, 50) || "Protected field", reason: "Legal ID or declaration — confirm manually." };
        items.push({ rfId, status: "manual", label: man.label, value: man.reason });
        review.push(man);
        continue;
      }

      // Radio button matching (e.g. Yes / No saved in user's profile)
      if (type === "radio" && match.value) {
        const optText = (el.value || getFieldLabel(el) || "").toLowerCase().trim();
        const target = String(match.value).toLowerCase().trim();
        if (optText === target || optText.startsWith(target)) {
          const prevChecked = el.checked;
          el.checked = true;
          el.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
          window.__rolefuseUndoSnapshots.push({ el, type: "radio", prevChecked, appliedChecked: true });
          counts.filled++;
          const entry = { rfId, status: "filled", label: label.slice(0, 42) || el.name || "Option", value: String(match.value) };
          items.push(entry);
          filledItems.push(entry);
          continue;
        }
      }

      // Native <select> dropdown matching
      if (tag === "select" && match.value) {
        const prevValue = el.value;
        if (selectDropdownOption(el, match.value)) {
          window.__rolefuseUndoSnapshots.push({ el, type: "select", prevValue, appliedValue: el.value });
          counts.filled++;
          const entry = { rfId, status: "filled", label: label.slice(0, 42) || el.name || "Dropdown", value: el.options[el.selectedIndex]?.text || el.value };
          items.push(entry);
          filledItems.push(entry);
          continue;
        }
      }

      // Text / email / tel / url / textarea / date / number
      if (tag !== "select" && type !== "checkbox" && type !== "radio" && match.value && String(match.value).trim().length > 0) {
        const prevValue = el.value;
        const targetVal = String(match.value).trim();
        setNativeValue(el, targetVal);
        if (String(el.value || "").trim().length > 0) {
          window.__rolefuseUndoSnapshots.push({ el, type, prevValue, appliedValue: el.value });
          counts.filled++;
          const entry = { rfId, status: "filled", label: label.slice(0, 42) || el.name || "Field", value: el.value.slice(0, 90) };
          items.push(entry);
          filledItems.push(entry);
          continue;
        }
      }

      if (required) {
        counts.missing++;
        const miss = { rfId, status: "missing", label: label.slice(0, 50) || "Required field", reason: "This field is required" };
        items.push({ rfId, status: "missing", label: miss.label, value: miss.reason });
        review.push(miss);
      } else {
        counts.optional++;
        items.push({ rfId, status: "optional", label: label.slice(0, 50) || "Optional field", value: "Optional" });
      }
    }

    const meta = detectJobMeta();
    if (window.__rolefuseHasRun) bindLiveSyncListeners();
    return {
      platform: meta.platform,
      url: meta.url,
      pageTitle: meta.title,
      company: meta.company,
      jobId: meta.jobId,
      location: meta.location,
      totalQuestions: fields.length,
      counts,
      items,
      filledCount: counts.filled,
      filledItems,
      reviewCount: review.length,
      review,
      resumeFileDetected,
      resumeAttached,
      resumeAttachMessage,
    };
  }

  window.__rolefuseApply = {
    fillForm,
    scanFormState,
    undoAutofill,
    detectPlatform,
    detectJobMeta,
    extractJobDetails,
    detectCustomQuestions,
    insertAnswerIntoField,
    checkApplicationQuality,
    countQuestions,
    focusFieldById,
  };
})();
