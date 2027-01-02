// RoleFuse AI Apply — Side Panel Controller (MV3)

const avatarBtn = document.getElementById("avatarBtn");
const avatarMenu = document.getElementById("avatarMenu");
const menuName = document.getElementById("menuName");
const menuEmail = document.getElementById("menuEmail");
const menuProfileBtn = document.getElementById("menuProfileBtn");
const menuResumesBtn = document.getElementById("menuResumesBtn");
const menuJobsBtn = document.getElementById("menuJobsBtn");
const signOutBtn = document.getElementById("signOutBtn");

const heroTitle = document.getElementById("heroTitle");
const heroHost = document.getElementById("heroHost");
const heroPill = document.getElementById("heroPill");
const segBar = document.getElementById("segBar");

const authView = document.getElementById("authView");
const noFormView = document.getElementById("noFormView");
const checkAgainBtn = document.getElementById("checkAgainBtn");
const readyView = document.getElementById("readyView");
const resultView = document.getElementById("resultView");
const footerBar = document.getElementById("footerBar");

const apiBaseInput = document.getElementById("apiBaseInput");
const tokenInput = document.getElementById("tokenInput");
const connectBtn = document.getElementById("connectBtn");
const authMsg = document.getElementById("authMsg");

const trackerBanner = document.getElementById("trackerBanner");
const trackerBannerText = document.getElementById("trackerBannerText");

const fillBtn = document.getElementById("fillBtn");
const fillAgainBtn = document.getElementById("fillAgainBtn");
const undoBtn = document.getElementById("undoBtn");
const backReadyBtn = document.getElementById("backReadyBtn");
const analyzeJobBtn = document.getElementById("analyzeJobBtn");
const checkAppBtn = document.getElementById("checkAppBtn");

const resumeName = document.getElementById("resumeName");
const profileEmail = document.getElementById("profileEmail");
const changeResumeBtn = document.getElementById("changeResumeBtn");
const refreshProfileBtn = document.getElementById("refreshProfileBtn");
const resumeSelect = document.getElementById("resumeSelect");
const readyMsg = document.getElementById("readyMsg");

const atsSection = document.getElementById("atsSection");
const atsSummaryPill = document.getElementById("atsSummaryPill");
const atsJobMeta = document.getElementById("atsJobMeta");
const atsScoreBox = document.getElementById("atsScoreBox");
const scoreRingArc = document.getElementById("scoreRingArc");
const scoreRingVal = document.getElementById("scoreRingVal");
const scoreSubLines = document.getElementById("scoreSubLines");
const keywordBox = document.getElementById("keywordBox");
const matchedKws = document.getElementById("matchedKws");
const missingKws = document.getElementById("missingKws");
const manualJdWrap = document.getElementById("manualJdWrap");
const manualJdInput = document.getElementById("manualJdInput");
const scoreManualJdBtn = document.getElementById("scoreManualJdBtn");
const recBox = document.getElementById("recBox");
const recList = document.getElementById("recList");
const optimizeBtn = document.getElementById("optimizeBtn");

const qualitySection = document.getElementById("qualitySection");
const qualityPill = document.getElementById("qualityPill");
const qualityList = document.getElementById("qualityList");

const moreToolsLinkBtn = document.getElementById("moreToolsLinkBtn");

const countsLegend = document.getElementById("countsLegend");
const filledHeading = document.getElementById("filledHeading");
const fieldsList = document.getElementById("fieldsList");
const resultMsg = document.getElementById("resultMsg");
const saveLaterBtn = document.getElementById("saveLaterBtn");
const markAppliedBtn = document.getElementById("markAppliedBtn");

let activeProfile = null;
let currentApiBase = "https://rolefuse.in";
let currentToken = "";
let lastPageMeta = { url: "", title: "", company: "", jobId: "", location: "", jobDescription: "" };
let isFillingActive = false;
let selectedRfId = "";

// Real-time two-way live sync from content.js (actual field progress & manual edits on webpage)
if (chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === "ROLEFUSE_FILL_PROGRESS" && isFillingActive && msg.payload) {
      const { index, total } = msg.payload;
      const lbl = fillBtn.querySelector(".cta-label");
      const prog = fillBtn.querySelector(".cta-progress");
      if (lbl && total > 0) lbl.textContent = `Filling ${index} of ${total}`;
      if (prog && total > 0) prog.style.width = `${Math.round((index / total) * 100)}%`;
      if (index > 0 && segBar.children[index - 1]) {
        segBar.children[index - 1].className =
          msg.payload.status === "missing"
            ? "seg missing"
            : msg.payload.status === "optional"
            ? "seg optional"
            : "seg";
      }
    }
    if (msg?.type === "ROLEFUSE_FORM_STATE" && !isFillingActive && msg.payload) {
      renderResults(msg.payload, true);
    }
  });
}

function getStorage() {
  return new Promise((resolve) =>
    chrome.storage.local.get(["rolefuse_api_base", "rolefuse_token"], resolve)
  );
}

function bufferToBase64(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function getInitials(name, email) {
  const src = (name || email || "RF").trim();
  const parts = src.split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab || null;
}

async function ensureContentScript(tabId) {
  await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] });
}

async function focusField(rfId, kind = "filled") {
  if (!rfId) return;
  const tab = await getActiveTab();
  if (!tab?.id) return;
  chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: (id, k) => window.__rolefuseApply?.focusFieldById?.(id, k),
    args: [rfId, kind],
  });
}

function showNoFormState(pageTitle, hostLabel) {
  const cleanTitle = (pageTitle || "").replace(/\s+/g, " ").trim();
  heroTitle.textContent = cleanTitle ? cleanTitle.slice(0, 60) : "Job application";
  heroHost.textContent = hostLabel || "";
  heroPill.textContent = "No form on this page yet";
  heroPill.className = "hero-pill";
  segBar.classList.add("hidden");
  readyView.classList.add("hidden");
  resultView.classList.add("hidden");
  noFormView.classList.remove("hidden");
}

async function detectActiveTabInfo() {
  try {
    const tab = await getActiveTab();
    if (!tab?.url) {
      showNoFormState(tab?.title || "Job application", "");
      return;
    }
    let host = "";
    try {
      host = new URL(tab.url).hostname;
    } catch {}
    let detected = host || "Job Application";
    if (tab.id && /^https?:\/\//i.test(tab.url)) {
      await ensureContentScript(tab.id);
      const [res] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => ({
          count: window.__rolefuseApply?.countQuestions?.() ?? 0,
          platform: window.__rolefuseApply?.detectPlatform?.() || "",
          meta: window.__rolefuseApply?.detectJobMeta?.() || {},
        }),
      });
      const count = res?.result?.count || 0;
      const platform = res?.result?.platform || "";
      const meta = res?.result?.meta || {};
      lastPageMeta = {
        ...lastPageMeta,
        url: meta.url || tab.url,
        title: meta.title || tab.title || "",
        company: meta.company || "",
        jobId: meta.jobId || "",
        location: meta.location || "",
      };
      if (platform && platform !== "Standard HTML Form") detected = `${platform} • ${host}`;

      // If this tab was already filled using RoleFuse, restore live field state automatically
      const [stateRes] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => window.__rolefuseApply?.scanFormState?.() || null,
      });
      if (stateRes?.result?.hasRun && stateRes.result.counts?.filled > 0) {
        heroTitle.textContent = "Job application";
        heroHost.textContent = detected;
        noFormView.classList.add("hidden");
        await renderResults(stateRes.result, true);
        checkTrackerDuplicate();
        return;
      }

      if (count > 0) {
        heroTitle.textContent = "Job application";
        heroHost.textContent = detected;
        heroPill.textContent = `${count} questions on this form`;
        heroPill.className = "hero-pill";
        noFormView.classList.add("hidden");
        resultView.classList.add("hidden");
        readyView.classList.remove("hidden");
        checkTrackerDuplicate();
        return;
      }

      showNoFormState(meta.title || tab.title || "", detected);
      return;
    }
    showNoFormState(tab.title || "Job application", detected);
  } catch {
    const tab = await getActiveTab().catch(() => null);
    let host = "";
    try {
      if (tab?.url) host = new URL(tab.url).hostname;
    } catch {}
    showNoFormState(tab?.title || "Job application", host);
  }
}

async function checkTrackerDuplicate() {
  if (!currentToken || !lastPageMeta.url) return;
  try {
    const qs = new URLSearchParams({
      url: lastPageMeta.url,
      company: lastPageMeta.company || "",
      jobId: lastPageMeta.jobId || "",
      title: lastPageMeta.title || "",
    });
    const res = await fetch(`${currentApiBase}/api/apply/jobs?${qs}`, {
      headers: { Authorization: `Bearer ${currentToken}` },
    });
    if (!res.ok) return;
    const data = await res.json();
    if (data.alreadyApplied && data.previousJob) {
      const dt = data.previousJob.appliedAt ? new Date(data.previousJob.appliedAt).toLocaleDateString() : "";
      const rName = data.previousJob.resumeName ? ` • ${data.previousJob.resumeName}` : "";
      trackerBannerText.textContent = `Already applied${dt ? ` on ${dt}` : ""}${rName}`;
      trackerBanner.classList.remove("hidden");
    } else if (data.alreadyTracked && data.previousJob?.status === "saved") {
      trackerBannerText.textContent = "Saved for later in your Job Tracker";
      trackerBanner.classList.remove("hidden");
    } else {
      trackerBanner.classList.add("hidden");
    }
  } catch {}
}

async function fetchResumePdf(apiBase, token, resumeId) {
  const qs = resumeId ? `?resumeId=${encodeURIComponent(resumeId)}` : "";
  const res = await fetch(`${apiBase.replace(/\/$/, "")}/api/apply/resume-file${qs}`, {
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Resume fetch failed (${res.status})`);
  }
  const filename = res.headers.get("X-RoleFuse-Filename") || activeProfile?.baseResumeFilename || "Resume.pdf";
  const buffer = await res.arrayBuffer();
  return { base64: bufferToBase64(buffer), filename, mimeType: "application/pdf" };
}

function updateResumeLabel() {
  const baseName = activeProfile?.baseResumeFilename || "";
  if (baseName) {
    resumeName.textContent = baseName;
    return;
  }
  const selOpt = resumeSelect.options[resumeSelect.selectedIndex];
  resumeName.textContent = selOpt ? selOpt.textContent : "No base resume set";
}

async function loadProfile(apiBase, token, silent = false) {
  const res = await fetch(`${apiBase.replace(/\/$/, "")}/api/apply/profile`, {
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${token}`,
      "X-RoleFuse-Extension": "1",
    },
  });
  if (!res.ok) throw new Error("Session invalid or expired. Please reconnect.");
  const data = await res.json();
  activeProfile = data.profile;
  currentApiBase = apiBase.replace(/\/$/, "");
  currentToken = token;

  const accountEmail = data.account?.email || "";
  const accountName = data.account?.name || activeProfile.fullName || "RoleFuse User";

  avatarBtn.textContent = getInitials(accountName, accountEmail);
  avatarBtn.classList.remove("hidden");
  menuName.textContent = accountName;
  menuEmail.textContent = accountEmail;
  profileEmail.textContent = accountEmail;

  resumeSelect.innerHTML = "";
  const resumes = Array.isArray(data.resumes) ? data.resumes : [];
  for (const r of resumes) {
    const opt = document.createElement("option");
    opt.value = r.id;
    opt.textContent = `${r.jobTitle}${r.company ? ` — ${r.company}` : ""}`;
    if (r.id === activeProfile.defaultResumeId) opt.selected = true;
    resumeSelect.appendChild(opt);
  }
  updateResumeLabel();

  if (!silent) {
    authView.classList.add("hidden");
    resultView.classList.add("hidden");
    footerBar.classList.remove("hidden");
    segBar.classList.add("hidden");
    await detectActiveTabInfo();
  }
}

function renderScoreRing(overall) {
  const clamped = Math.max(0, Math.min(100, Math.round(Number(overall) || 0)));
  const circumference = 207.35;
  scoreRingArc.setAttribute("stroke-dashoffset", String(circumference * (1 - clamped / 100)));
  scoreRingArc.setAttribute("stroke", clamped >= 75 ? "#059669" : clamped >= 55 ? "#d97706" : "#dc2626");
  scoreRingVal.textContent = String(clamped);
  atsSummaryPill.textContent = `${clamped}%`;
  atsSummaryPill.className = `sum-pill ${clamped >= 75 ? "good" : clamped >= 55 ? "warn" : "bad"}`;
}

async function runAtsAnalysis(jdText) {
  atsSection.open = true;
  atsSection.scrollIntoView({ behavior: "smooth", block: "nearest" });
  atsSummaryPill.textContent = "Scoring...";
  atsSummaryPill.className = "sum-pill";

  const res = await fetch(`${currentApiBase}/api/apply/analyze`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${currentToken}`,
    },
    body: JSON.stringify({
      jobDescription: jdText,
      resumeId: resumeSelect.value || activeProfile?.defaultResumeId || "",
      compareAllResumes: true,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    atsSummaryPill.textContent = "Error";
    atsSummaryPill.className = "sum-pill bad";
    atsJobMeta.textContent = data.error || "Could not compute ATS match score.";
    return;
  }

  if (data.status === "needs_jd") {
    atsSummaryPill.textContent = "Needs JD";
    atsSummaryPill.className = "sum-pill warn";
    atsJobMeta.textContent = data.message;
    atsScoreBox.classList.add("hidden");
    keywordBox.classList.add("hidden");
    recBox.classList.add("hidden");
    manualJdWrap.classList.remove("hidden");
    atsSection.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }

  if (data.status !== "ok" || !data.score) {
    atsSummaryPill.textContent = "Unavailable";
    atsSummaryPill.className = "sum-pill warn";
    atsJobMeta.textContent = data.message || "Score unavailable.";
    return;
  }

  manualJdWrap.classList.add("hidden");
  renderScoreRing(data.score.overall);

  const lines = [];
  if (typeof data.score.keywords === "number") lines.push(`Keywords: ${Math.round(data.score.keywords)}%`);
  if (typeof data.score.semanticMatch === "number") lines.push(`Relevance: ${Math.round(data.score.semanticMatch)}%`);
  if (typeof data.score.impact === "number") lines.push(`Impact: ${Math.round(data.score.impact)}%`);
  if (typeof data.score.formatting === "number") lines.push(`Formatting: ${Math.round(data.score.formatting)}%`);
  scoreSubLines.innerHTML = lines.join("<br/>");
  atsScoreBox.classList.remove("hidden");

  matchedKws.innerHTML = "";
  missingKws.innerHTML = "";
  for (const k of (data.score.matchedKeywords || []).slice(0, 8)) {
    const chip = document.createElement("span");
    chip.className = "kw-chip";
    chip.textContent = `✓ ${k}`;
    matchedKws.appendChild(chip);
  }
  for (const k of (data.score.missingKeywords || []).slice(0, 8)) {
    const chip = document.createElement("span");
    chip.className = "kw-chip miss";
    chip.textContent = `✕ ${k}`;
    missingKws.appendChild(chip);
  }
  keywordBox.classList.toggle("hidden", !matchedKws.children.length && !missingKws.children.length);

  // Recommended resumes list (never auto-replaces user selection)
  const recs = Array.isArray(data.recommendations) ? data.recommendations : [];
  recList.innerHTML = "";
  for (const r of recs.slice(0, 4)) {
    const row = document.createElement("div");
    row.className = "rec-item";
    const left = document.createElement("span");
    left.textContent = r.filename;
    left.style.cssText = "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;";
    const right = document.createElement("span");
    right.style.cssText = "display:flex;align-items:center;gap:5px;flex-shrink:0;";
    if (r.isRecommended) {
      const b = document.createElement("span");
      b.className = "rec-badge";
      b.textContent = "Best";
      right.appendChild(b);
    }
    const sc = document.createElement("strong");
    sc.textContent = `${r.score}%`;
    right.appendChild(sc);
    row.appendChild(left);
    row.appendChild(right);
    recList.appendChild(row);
  }
  recBox.classList.toggle("hidden", recs.length === 0);
  atsSection.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

async function analyzeCurrentJob() {
  if (!currentToken) return;
  readyMsg.textContent = "Reading job posting...";
  try {
    const tab = await getActiveTab();
    if (!tab?.id) throw new Error("No active tab.");
    await ensureContentScript(tab.id);
    const [res] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => window.__rolefuseApply?.extractJobDetails?.() || {},
    });
    const job = res?.result || {};
    lastPageMeta = { ...lastPageMeta, ...job };
    const summaryParts = [job.title, job.company, job.location, job.workMode, job.employmentType].filter(Boolean);
    atsJobMeta.textContent = summaryParts.join(" • ") || "Job posting scanned.";
    readyMsg.textContent = "";
    await checkTrackerDuplicate();
    await runAtsAnalysis(job.jobDescription || "");
  } catch (err) {
    readyMsg.textContent = err.message || "Could not analyze this page.";
  }
}

async function runQualityCheck() {
  qualitySection.open = true;
  qualitySection.scrollIntoView({ behavior: "smooth", block: "nearest" });
  try {
    const tab = await getActiveTab();
    if (!tab?.id) return;
    await ensureContentScript(tab.id);
    const [res] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => window.__rolefuseApply?.checkApplicationQuality?.() || { issues: [] },
    });
    const out = res?.result || { errorCount: 0, warningCount: 0, issues: [] };
    qualityList.innerHTML = "";
    if (!out.issues.length) {
      qualityPill.textContent = "Passed";
      qualityPill.className = "sum-pill good";
      const ok = document.createElement("div");
      ok.className = "issue-row ok";
      ok.textContent = "No formatting, placeholder, or missing-required issues found.";
      qualityList.appendChild(ok);
      return;
    }
    qualityPill.textContent = `${out.errorCount} err • ${out.warningCount} warn`;
    qualityPill.className = `sum-pill ${out.errorCount > 0 ? "bad" : "warn"}`;
    for (const issue of out.issues) {
      const row = document.createElement("div");
      row.className = `issue-row ${issue.severity === "warn" ? "warn" : ""}`;
      row.innerHTML = `<strong></strong><div></div>`;
      row.querySelector("strong").textContent = issue.label;
      row.querySelector("div").textContent = issue.message;
      if (issue.rfId) row.addEventListener("click", () => focusField(issue.rfId, issue.severity === "warn" ? "optional" : "missing"));
      qualityList.appendChild(row);
    }
    qualitySection.scrollIntoView({ behavior: "smooth", block: "nearest" });
  } catch (err) {
    qualityPill.textContent = "Error";
    qualityList.textContent = err.message || "Could not check this page.";
  }
}

async function refreshLiveState() {
  const tab = await getActiveTab();
  if (!tab?.id) return;
  try {
    await ensureContentScript(tab.id);
    const [res] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => window.__rolefuseApply?.scanFormState?.() || null,
    });
    if (res?.result) await renderResults(res.result, true);
  } catch {}
}

async function selectExtensionField(rfId, status) {
  selectedRfId = rfId || "";
  // Highlight matching row inside the extension panel with a teal rectangular border
  const allRows = fieldsList.querySelectorAll(".field-row");
  allRows.forEach((r) => r.classList.remove("active"));
  const targetRow = fieldsList.querySelector(`[data-rf-id="${rfId}"]`);
  if (targetRow) {
    targetRow.classList.add("active");
    targetRow.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  // Keep matching segmented bar popped up bigger
  const allBars = segBar.querySelectorAll(".seg");
  allBars.forEach((b) => b.classList.remove("active"));
  const targetBar = segBar.querySelector(`[data-rf-id="${rfId}"]`);
  if (targetBar) {
    targetBar.classList.add("active");
  }
  await focusField(rfId, status);
}

async function renderResults(out, instant = false) {
  const counts = out.counts || { filled: out.filledCount || 0, missing: out.reviewCount || 0, optional: 0 };
  const filledItems = out.filledItems || [];
  const optionalItems = (out.items || []).filter((i) => i.status === "optional");
  const missingItems = (out.review || []).map((i) => ({ ...i, status: "missing", value: i.reason }));

  const filledCount = filledItems.length || counts.filled || 0;
  const optionalCount = optionalItems.length || counts.optional || 0;
  const missingCount = missingItems.length || counts.missing || 0;

  // Header segmented bar in ACTUAL form position so missing/optional bars sit at their real field index
  const orderOf = (item) => {
    const m = String(item?.rfId || "").match(/(\d+)$/);
    return m ? Number(m[1]) : 9999;
  };
  const displayForBar = [...filledItems, ...optionalItems, ...missingItems]
    .sort((a, b) => orderOf(a) - orderOf(b));
  while (segBar.children.length > displayForBar.length) segBar.lastChild.remove();
  const barButtons = displayForBar.map((item, idx) => {
    let s = segBar.children[idx];
    if (!s || s.tagName !== "BUTTON") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "seg pending";
      if (s) segBar.replaceChild(btn, s);
      else segBar.appendChild(btn);
      s = btn;
    }
    s.title = `${item.label} (${item.status || "filled"})`;
    if (item.rfId) {
      s.dataset.rfId = item.rfId;
      s.onclick = () => selectExtensionField(item.rfId, item.status || "filled");
    }
    return { el: s, status: item.status || "filled" };
  });
  segBar.classList.remove("hidden");

  for (let i = 0; i < barButtons.length; i++) {
    const { el, status } = barButtons[i];
    el.className = status === "missing" ? "seg missing" : status === "optional" ? "seg optional" : "seg";
  }

  // Single 700ms rainbow shimmer ONLY when ALL fields are green (missing === 0 && optional === 0)
  const totalQ = Math.max(filledCount + optionalCount + missingCount, 1);
  if (missingCount === 0 && optionalCount === 0 && filledCount > 0) {
    if (!segBar.dataset.glowPlayed) {
      segBar.dataset.glowPlayed = "1";
      segBar.classList.remove("all-done");
      void segBar.offsetWidth;
      segBar.classList.add("all-done");
    }
    heroPill.textContent = `All ${filledCount} filled`;
    heroPill.className = "hero-pill ready";
  } else if (missingCount === 0 && filledCount > 0) {
    delete segBar.dataset.glowPlayed;
    segBar.classList.remove("all-done");
    heroPill.textContent = `Ready to submit • ${filledCount} of ${totalQ} filled`;
    heroPill.className = "hero-pill ready";
  } else {
    delete segBar.dataset.glowPlayed;
    segBar.classList.remove("all-done");
    heroPill.textContent = `${filledCount} of ${totalQ} filled`;
    heroPill.className = "hero-pill";
  }

  if (countsLegend) countsLegend.innerHTML = "";
  fillAgainBtn.textContent = missingCount === 0 ? "Fill again" : "Fill remaining";
  filledHeading.textContent = `Filled ${filledCount}`;
  fieldsList.innerHTML = "";

  // 1. Missing required (top, red card matching screenshot style)
  if (missingItems.length > 0) {
    const h = document.createElement("div");
    h.className = "group-heading";
    h.innerHTML = `Required, missing <span>${missingItems.length}</span>`;
    fieldsList.appendChild(h);
    for (const item of missingItems) {
      const row = document.createElement("div");
      row.className = "field-row missing-card";
      if (item.rfId) row.dataset.rfId = item.rfId;
      row.innerHTML = `<div class="src-info"><div class="field-label"></div><div class="field-val"></div></div><span class="row-chevron"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg></span>`;
      row.querySelector(".field-label").textContent = item.label;
      row.querySelector(".field-val").textContent = item.value || "Required";
      if (item.rfId) row.addEventListener("click", () => selectExtensionField(item.rfId, "missing"));
      fieldsList.appendChild(row);
    }
  }

  // 2. Optional, left empty (warm cream-yellow card matching uploaded screenshot)
  if (optionalItems.length > 0) {
    const h = document.createElement("div");
    h.className = "group-heading";
    h.innerHTML = `Optional, left empty <span>${optionalItems.length}</span>`;
    fieldsList.appendChild(h);
    for (const item of optionalItems) {
      const row = document.createElement("div");
      row.className = "field-row optional-card";
      if (item.rfId) row.dataset.rfId = item.rfId;
      row.innerHTML = `<div class="src-info"><div class="field-label"></div><div class="field-val">Optional</div></div><span class="row-chevron"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg></span>`;
      row.querySelector(".field-label").textContent = item.label;
      if (item.rfId) row.addEventListener("click", () => selectExtensionField(item.rfId, "optional"));
      fieldsList.appendChild(row);
    }
  }

  // 3. All Filled fields (both newly filled AND already filled)
  if (filledItems.length > 0) {
    const h = document.createElement("div");
    h.className = "group-heading";
    h.innerHTML = `Filled <span>${filledItems.length}</span>`;
    fieldsList.appendChild(h);
    for (const item of filledItems) {
      const row = document.createElement("div");
      row.className = "field-row filled-flex";
      if (item.rfId) row.dataset.rfId = item.rfId;
      row.innerHTML = `<div class="src-info"><div class="field-label"></div><div class="field-val"></div></div><span class="row-chevron"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg></span>`;
      row.querySelector(".field-label").textContent = item.label;
      row.querySelector(".field-val").textContent = item.value || "";
      if (item.rfId) row.addEventListener("click", () => selectExtensionField(item.rfId, "filled"));
      fieldsList.appendChild(row);
    }
  }

  // Re-apply active highlight if a field was selected before live sync re-rendered
  if (selectedRfId) {
    const r = fieldsList.querySelector(`[data-rf-id="${selectedRfId}"]`);
    if (r) r.classList.add("active");
    const b = segBar.querySelector(`[data-rf-id="${selectedRfId}"]`);
    if (b) b.classList.add("active");
  }

  noFormView.classList.add("hidden");
  readyView.classList.add("hidden");
  resultView.classList.remove("hidden");
  fillBtn.classList.remove("filling");
  fillBtn.innerHTML = `<span class="cta-logo-box"><img src="logo.svg" alt="" width="18" height="18" /></span><span class="cta-label">Fill this form</span><span class="cta-arrow">&rarr;</span>`;
}

async function runFill() {
  if (!currentToken || isFillingActive) return;
  isFillingActive = true;
  fillBtn.disabled = true;
  // Show round circle spinner only inside button while segmented bars above fill color-wise
  heroPill.textContent = "Filling the form";
  heroPill.className = "hero-pill";
  fillBtn.classList.add("filling");
  fillBtn.innerHTML = `<span class="cta-logo-box"><img src="logo.svg" alt="" width="18" height="18" /></span><span class="cta-label">Syncing Base Resume...</span><span class="mini-spinner"></span>`;
  // Keep existing bar visible while syncing, then reveal real color-wise bars ONCE (no reset/flash)
  if (!segBar.children.length) {
    segBar.innerHTML = "";
    for (let i = 0; i < 12; i++) {
      const s = document.createElement("span");
      s.className = "seg pending";
      segBar.appendChild(s);
    }
  }
  segBar.classList.remove("hidden");

  try {
    await loadProfile(currentApiBase, currentToken, true);
  } catch {}
  if (!activeProfile) return;

  const totalEst = 14;
  fillBtn.innerHTML = `<span class="cta-progress" style="width:0%"></span><span class="cta-logo-box"><img src="logo.svg" alt="" width="18" height="18" /></span><span class="cta-label">Filling form...</span><span class="mini-spinner"></span>`;
  readyMsg.textContent = "Please don't type in the form yet.";

  let resumePayload = null;
  try {
    if (activeProfile.defaultResumeId || resumeSelect.value) {
      resumePayload = await fetchResumePdf(
        currentApiBase,
        currentToken,
        activeProfile.defaultResumeId || resumeSelect.value || ""
      );
    }
  } catch {}

  try {
    const tab = await getActiveTab();
    if (!tab?.id) throw new Error("No active tab found.");
    await ensureContentScript(tab.id);
    const [res] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (profile, resumeFile) => window.__rolefuseApply.fillForm(profile, resumeFile),
      args: [activeProfile, resumePayload],
    });
    const out = res?.result || {};
    fillBtn.innerHTML = `<span class="cta-logo-box"><img src="logo.svg" alt="" width="18" height="18" /></span><span class="cta-label">Filled ${out.filledCount || 0} of ${Math.max(out.totalQuestions || totalEst, out.filledCount || 0)}</span><span class="mini-spinner"></span>`;
    lastPageMeta = {
      ...lastPageMeta,
      url: out.url || tab.url || "",
      title: out.pageTitle || tab.title || "",
      company: out.company || lastPageMeta.company,
      jobId: out.jobId || lastPageMeta.jobId,
      location: out.location || lastPageMeta.location,
    };
    readyMsg.textContent = "";
    isFillingActive = false;
    fillBtn.disabled = false;
    await renderResults(out, true);
  } catch (err) {
    isFillingActive = false;
    fillBtn.disabled = false;
    fillBtn.classList.remove("filling");
    fillBtn.innerHTML = `<span class="cta-logo-box"><img src="logo.svg" alt="" width="18" height="18" /></span><span class="cta-label">Fill this form</span><span class="cta-arrow">&rarr;</span>`;
    readyMsg.textContent = err.message || "Could not fill this page.";
  }
}

async function saveJob(status) {
  if (!currentToken) return;
  try {
    const tab = await getActiveTab();
    const selOpt = resumeSelect.options[resumeSelect.selectedIndex];
    const res = await fetch(`${currentApiBase}/api/apply/mark-applied`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${currentToken}`,
      },
      body: JSON.stringify({
        status,
        title: lastPageMeta.title || tab?.title || "Job Application",
        company: lastPageMeta.company || "",
        url: lastPageMeta.url || tab?.url || "",
        jobId: lastPageMeta.jobId || "",
        location: lastPageMeta.location || "",
        resumeId: resumeSelect.value || undefined,
        resumeName: activeProfile?.baseResumeFilename || selOpt?.textContent || "",
      }),
    });
    if (!res.ok) throw new Error("Failed to save");
    const msg = status === "saved" ? "Saved for later in Job Tracker!" : "Marked as applied in Job Tracker!";
    resultMsg.textContent = msg;
    readyMsg.textContent = msg;
    checkTrackerDuplicate();
  } catch (err) {
    resultMsg.textContent = err.message;
  }
}

async function init() {
  const { rolefuse_api_base, rolefuse_token } = await getStorage();
  const base = rolefuse_api_base || "https://rolefuse.in";
  apiBaseInput.value = base;
  if (rolefuse_token) {
    try {
      await loadProfile(base, rolefuse_token);
    } catch (err) {
      authMsg.textContent = err.message;
    }
  }
}

// Event Listeners
avatarBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  avatarMenu.classList.toggle("hidden");
});
document.addEventListener("click", () => avatarMenu.classList.add("hidden"));
menuProfileBtn.addEventListener("click", () => chrome.tabs.create({ url: `${currentApiBase}/dashboard/apply-profile` }));
menuResumesBtn.addEventListener("click", () => chrome.tabs.create({ url: `${currentApiBase}/dashboard/resumes` }));
menuJobsBtn.addEventListener("click", () => chrome.tabs.create({ url: `${currentApiBase}/dashboard/job-tracker` }));

connectBtn.addEventListener("click", async () => {
  const base = (apiBaseInput.value || "https://rolefuse.in").trim().replace(/\/$/, "");
  const token = (tokenInput.value || "").trim();
  if (!token) {
    authMsg.textContent = "Paste your RoleFuse session token first.";
    return;
  }
  authMsg.textContent = "Connecting...";
  try {
    await loadProfile(base, token);
    chrome.storage.local.set({ rolefuse_api_base: base, rolefuse_token: token });
    authMsg.textContent = "";
  } catch (err) {
    authMsg.textContent = err.message;
  }
});

changeResumeBtn.addEventListener("click", () => {
  chrome.tabs.create({ url: `${currentApiBase}/dashboard/resumes` });
});
refreshProfileBtn.addEventListener("click", async () => {
  if (!currentToken) return;
  readyMsg.textContent = "Refreshing profile...";
  await loadProfile(currentApiBase, currentToken).catch(() => {});
  readyMsg.textContent = "Profile synced.";
});

checkAgainBtn.addEventListener("click", async () => {
  checkAgainBtn.disabled = true;
  checkAgainBtn.textContent = "Checking...";
  await detectActiveTabInfo();
  checkAgainBtn.disabled = false;
  checkAgainBtn.textContent = "Check again";
});

fillBtn.addEventListener("click", runFill);
fillAgainBtn.addEventListener("click", runFill);
analyzeJobBtn.addEventListener("click", analyzeCurrentJob);
checkAppBtn.addEventListener("click", runQualityCheck);
scoreManualJdBtn.addEventListener("click", () => runAtsAnalysis(manualJdInput.value.trim()));
optimizeBtn.addEventListener("click", () => chrome.tabs.create({ url: `${currentApiBase}/dashboard/ats-checker` }));
moreToolsLinkBtn.addEventListener("click", () => chrome.tabs.create({ url: `${currentApiBase}/dashboard` }));

backReadyBtn.addEventListener("click", () => {
  resultView.classList.add("hidden");
  readyView.classList.remove("hidden");
});

undoBtn.addEventListener("click", async () => {
  try {
    const tab = await getActiveTab();
    if (!tab?.id) return;
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => window.__rolefuseApply?.undoAutofill?.(),
    });
    resultView.classList.add("hidden");
    readyView.classList.remove("hidden");
    segBar.classList.add("hidden");
    detectActiveTabInfo();
  } catch {}
});

saveLaterBtn.addEventListener("click", () => saveJob("saved"));
markAppliedBtn.addEventListener("click", () => saveJob("applied"));

signOutBtn.addEventListener("click", () => {
  chrome.storage.local.remove(["rolefuse_token"], () => {
    activeProfile = null;
    currentToken = "";
    tokenInput.value = "";
    avatarBtn.classList.add("hidden");
    avatarMenu.classList.add("hidden");
    segBar.classList.add("hidden");
    footerBar.classList.add("hidden");
    trackerBanner.classList.add("hidden");
    noFormView.classList.add("hidden");
    readyView.classList.add("hidden");
    resultView.classList.add("hidden");
    authView.classList.remove("hidden");
    heroTitle.textContent = "Job application";
    heroHost.textContent = "RoleFuse AI Apply";
    heroPill.textContent = "Connect to autofill";
  });
});

init();
