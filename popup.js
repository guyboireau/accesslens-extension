/* global AccessLensPremium */
"use strict";

// ── DOM refs ────────────────────────────────────────────────────
const $ = (s) => document.querySelector(s);
const viewPrescan = $("#view-prescan");
const viewLoading = $("#view-loading");
const viewResults = $("#view-results");
const viewError   = $("#view-error");

const btnScan    = $("#btn-scan");
const btnRescan  = $("#btn-rescan");
const btnRetry   = $("#btn-retry");
const btnExport  = $("#btn-export");
const btnUpgrade = $("#btn-upgrade");

const scoreArc      = $("#score-arc");
const scoreValue    = $("#score-value");
const scoreLabel    = $("#score-label");
const countCritical = $("#count-critical");
const countWarning  = $("#count-warning");
const countInfo     = $("#count-info");
const pageUrl       = $("#page-url");
const issuesList    = $("#issues-list");
const noIssues      = $("#no-issues");
const premiumBanner = $("#premium-banner");

let lastResults = null;
let currentFilter = "all";

// ── View management ─────────────────────────────────────────────
function showView(view) {
  [viewPrescan, viewLoading, viewResults, viewError].forEach((v) =>
    v.classList.add("hidden")
  );
  view.classList.remove("hidden");
}

// ── Score rendering ─────────────────────────────────────────────
function renderScore(score) {
  const circumference = 2 * Math.PI * 30; // r=30
  const offset = circumference - (score / 100) * circumference;
  scoreArc.style.strokeDashoffset = offset;

  let color, label, cls;
  if (score >= 90)      { color = "#22c55e"; label = "Excellent";  cls = "score-great"; }
  else if (score >= 70) { color = "#a3e635"; label = "Bon";        cls = "score-good"; }
  else if (score >= 50) { color = "#f59e0b"; label = "À améliorer"; cls = "score-ok"; }
  else                  { color = "#ef4444"; label = "Critique";    cls = "score-bad"; }

  scoreArc.setAttribute("stroke", color);
  scoreValue.textContent = score;
  scoreLabel.textContent = `${label} — ${lastResults.stats.total} problème${lastResults.stats.total !== 1 ? "s" : ""}`;

  const wrap = $(".score-ring-wrap");
  wrap.className = "score-ring-wrap " + cls;
}

// ── Issues rendering ────────────────────────────────────────────
function renderIssues(filter) {
  const isPremium = typeof AccessLensPremium !== "undefined" && AccessLensPremium.isActive();
  currentFilter = filter;
  issuesList.innerHTML = "";

  let issues = lastResults.issues;
  if (filter === "premium") {
    issues = issues.filter((i) => i.premium);
  } else if (filter !== "all") {
    issues = issues.filter((i) => i.severity === filter);
  }

  // Hide premium issues details if not premium user
  if (!isPremium && filter !== "premium") {
    issues = issues.filter((i) => !i.premium);
  }

  if (issues.length === 0) {
    noIssues.classList.remove("hidden");
    return;
  }
  noIssues.classList.add("hidden");

  issues.forEach((iss) => {
    const card = document.createElement("div");
    card.className = "issue-card";
    card.setAttribute("role", "listitem");
    card.dataset.severity = iss.severity;
    card.dataset.premium = iss.premium ? "true" : "false";

    card.innerHTML = `
      <div class="issue-header">
        <span class="severity-dot ${iss.severity}" aria-label="${iss.severity}"></span>
        <span class="issue-title">${escapeHtml(iss.title)}</span>
        <span class="issue-wcag">WCAG ${iss.wcag} · ${iss.wcagLevel}</span>
      </div>
      <p class="issue-desc">${escapeHtml(iss.description)}</p>
      ${iss.html ? `<p class="issue-html">${escapeHtml(iss.html)}</p>` : ""}
      <div class="issue-actions">
        ${iss.selector ? `<button class="issue-btn btn-highlight" data-selector="${escapeAttr(iss.selector)}" type="button">Surligner</button>` : ""}
      </div>
    `;
    issuesList.appendChild(card);
  });

  // Show premium banner if user is not premium and there are premium issues
  if (!isPremium && lastResults.issues.some((i) => i.premium)) {
    premiumBanner.classList.remove("hidden");
  } else {
    premiumBanner.classList.add("hidden");
  }
}

// ── Tab handling ────────────────────────────────────────────────
document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => {
      t.classList.remove("active");
      t.setAttribute("aria-selected", "false");
    });
    tab.classList.add("active");
    tab.setAttribute("aria-selected", "true");
    renderIssues(tab.dataset.filter);
  });
});

// ── Highlight element on page ───────────────────────────────────
issuesList.addEventListener("click", async (e) => {
  const btn = e.target.closest(".btn-highlight");
  if (!btn) return;
  const selector = btn.dataset.selector;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: (sel) => {
      // Remove previous highlights
      document.querySelectorAll("[data-accesslens-highlight]").forEach((el) => {
        el.style.outline = el.dataset.accesslensOldOutline || "";
        el.removeAttribute("data-accesslens-highlight");
        el.removeAttribute("data-accesslens-old-outline");
      });
      const el = document.querySelector(sel);
      if (el) {
        el.dataset.accesslensOldOutline = el.style.outline;
        el.dataset.accesslensHighlight = "true";
        el.style.outline = "3px solid #ef4444";
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    },
    args: [selector],
  });
});

// ── Scan logic ──────────────────────────────────────────────────
async function scan() {
  showView(viewLoading);
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!tab?.id || tab.url?.startsWith("chrome://") || tab.url?.startsWith("chrome-extension://")) {
      throw new Error("Impossible d'analyser les pages internes du navigateur.");
    }

    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content.js"],
    });

    if (!results || !results[0] || !results[0].result) {
      throw new Error("L'audit n'a retourné aucun résultat.");
    }

    lastResults = results[0].result;

    // Update badge
    chrome.action.setBadgeText({ text: String(lastResults.stats.total) });
    chrome.action.setBadgeBackgroundColor({
      color: lastResults.score >= 70 ? "#22c55e" : lastResults.score >= 50 ? "#f59e0b" : "#ef4444",
    });

    // Store last results
    chrome.storage.local.set({ lastResults });

    // Render
    showView(viewResults);
    renderScore(lastResults.score);
    countCritical.textContent = lastResults.stats.critical;
    countWarning.textContent = lastResults.stats.warning;
    countInfo.textContent = lastResults.stats.info;

    try {
      const url = new URL(lastResults.url);
      pageUrl.textContent = url.hostname + url.pathname;
    } catch {
      pageUrl.textContent = lastResults.url?.slice(0, 50) || "";
    }

    // Reset filter to "all"
    document.querySelectorAll(".tab").forEach((t) => {
      t.classList.remove("active");
      t.setAttribute("aria-selected", "false");
    });
    document.querySelector('[data-filter="all"]').classList.add("active");
    document.querySelector('[data-filter="all"]').setAttribute("aria-selected", "true");

    renderIssues("all");
  } catch (err) {
    showView(viewError);
    $("#error-msg").textContent = err.message || "Erreur inconnue.";
  }
}

// ── Export ───────────────────────────────────────────────────────
function exportResults() {
  if (!lastResults) return;
  const blob = new Blob([JSON.stringify(lastResults, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const hostname = (() => {
    try { return new URL(lastResults.url).hostname; } catch { return "audit"; }
  })();
  a.download = `accesslens-${hostname}-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

// ── Utilities ───────────────────────────────────────────────────
function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function escapeAttr(str) {
  return str.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// ── Event bindings ──────────────────────────────────────────────
btnScan.addEventListener("click", scan);
btnRescan.addEventListener("click", scan);
btnRetry.addEventListener("click", scan);
btnExport.addEventListener("click", exportResults);

btnUpgrade.addEventListener("click", () => {
  if (typeof AccessLensPremium !== "undefined") {
    AccessLensPremium.openPaymentPage();
  }
});

// ── Init: check for cached results ─────────────────────────────
chrome.storage.local.get("lastResults", (data) => {
  if (data.lastResults) {
    lastResults = data.lastResults;
  }
});
