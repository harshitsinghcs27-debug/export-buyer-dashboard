/* EXPORT — API 3 Buyer Discovery & Email Marketing Dashboard
 * Client-side application implementing all 9 modules from the reference video.
 */

(function () {
  "use strict";

  const STORAGE_KEY = "export_api3_dashboard_v1";

  const VIEW_META = {
    overview: {
      title: "Overview & Reporting",
      subtitle: "Singing Bowls & Home Decor — Automated API & Manual Export Workflow"
    },
    discovery: {
      title: "1. Buyer Discovery",
      subtitle: "Automated query builder & 10-method manual export playbook"
    },
    buyers: {
      title: "2. Buyers Database & Extractor",
      subtitle: "Manage buyers.csv records, import spreadsheets, and extract raw contact text"
    },
    validation: {
      title: "3. Email Validation Module",
      subtitle: "Syntax checks, typo fixes, role-based flags, and duplicate filtering"
    },
    classify: {
      title: "4. Gemini AI Classification",
      subtitle: "Segment business buyers vs individual inquiries with manual review overrides"
    },
    campaign: {
      title: "5–6. Gmail Campaign & PDF",
      subtitle: "Personalized outreach composer, lightweight product PDF & pre-flight queue"
    },
    dedupe: {
      title: "7–8. Duplicate Prevention & Sent Log",
      subtitle: "Deduplicate emails/domains and audit outreach history in sent_log.csv"
    },
    settings: {
      title: "9. Settings & Storage",
      subtitle: "Configure sender profile, Gmail safety limits, Gemini AI key & backups"
    }
  };

  const ROLE_PREFIXES = new Set([
    "info", "sales", "support", "contact", "admin", "hello", "help",
    "service", "customerservice", "purchasing", "buyers", "orders",
    "office", "marketing", "enquiries", "inquiries", "noreply", "no-reply"
  ]);

  const PERSONAL_DOMAINS = new Set([
    "gmail.com", "gmail.example", "yahoo.com", "yahoo.example", "hotmail.com",
    "outlook.com", "icloud.com", "aol.com", "live.com", "proton.me", "protonmail.com"
  ]);

  const TYPO_DOMAINS = {
    "gmial.com": "gmail.com",
    "gmal.com": "gmail.com",
    "gmai.com": "gmail.com",
    "gmail.con": "gmail.com",
    "yaho.com": "yahoo.com",
    "yahooo.com": "yahoo.com",
    "hotmial.com": "hotmail.com",
    "outlok.com": "outlook.com",
    "gamil.com": "gmail.com"
  };

  const DISCOVERY_SAMPLES = [
    {
      contact_name: "Lydia Vance",
      company_name: "Mesa Artisan Home Decor",
      email: "lydia@mesaartisandecor.example",
      phone: "+1 (713) 555-0197",
      website: "https://mesaartisandecor.example",
      city_state: "Houston, TX",
      source: "Google Maps",
      buyer_type: "Showroom"
    },
    {
      contact_name: "Derek Cho",
      company_name: "Resonance Yoga & Wellness Imports",
      email: "purchasing@resonancewellness.example",
      phone: "+1 (303) 555-0168",
      website: "https://resonancewellness.example",
      city_state: "Denver, CO",
      source: "ImportYeti",
      buyer_type: "Importer"
    },
    {
      contact_name: "Claire Foster",
      company_name: "BrightPath Lighting & Gifts",
      email: "claire.foster@gmial.com",
      phone: "+1 (512) 555-0151",
      website: "https://brightpathlighting.example",
      city_state: "Austin, TX",
      source: "Directory",
      buyer_type: "Retailer"
    }
  ];

  // App state
  let state = loadState();
  let currentView = "overview";
  let trendRange = "30";
  let valFilter = "all";
  let clsFilter = "all";
  let sortField = "created_at";
  let sortDir = "desc";
  let selectedBuyerIds = new Set();
  let attachedPdf = {
    name: "Singing_Bowls_Catalog_2026.pdf",
    sizeBytes: 1258291,
    isCustom: false
  };
  let isCampaignSending = false;

  // Helpers
  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.buyers) && Array.isArray(parsed.sentLog)) {
          return {
            settings: Object.assign(clone(window.EXPORT_SEED_DATA.settings), parsed.settings || {}),
            buyers: parsed.buyers,
            sentLog: parsed.sentLog,
            manualMethods: Array.isArray(parsed.manualMethods)
              ? parsed.manualMethods
              : clone(window.EXPORT_SEED_DATA.manualMethods),
            activity: Array.isArray(parsed.activity)
              ? parsed.activity
              : clone(window.EXPORT_SEED_DATA.activity)
          };
        }
      }
    } catch (err) {
      console.warn("Could not read saved state; using seed data.", err);
    }
    return clone(window.EXPORT_SEED_DATA);
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.warn("Could not save state to localStorage.", err);
    }
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeEmail(email) {
    return String(email || "").trim().toLowerCase();
  }

  function extractDomain(urlOrEmail) {
    const raw = String(urlOrEmail || "").trim().toLowerCase();
    if (!raw) return "";
    if (raw.includes("@")) {
      return raw.split("@").pop().replace(/\/.*$/, "").trim();
    }
    return raw
      .replace(/^https?:\/\//i, "")
      .replace(/^www\./i, "")
      .split("/")[0]
      .split("?")[0]
      .trim();
  }

  function buyerDomain(buyer) {
    return extractDomain(buyer.website) || extractDomain(buyer.email);
  }

  function todayIso() {
    return new Date().toISOString().slice(0, 10);
  }

  function nowStamp() {
    return new Date().toISOString().replace("T", " ").slice(0, 16);
  }

  function nextId(prefix, list, key) {
    let max = prefix === "B" ? 1000 : 2000;
    list.forEach((item) => {
      const m = String(item[key] || "").match(/(\d+)$/);
      if (m) max = Math.max(max, Number(m[1]));
    });
    return `${prefix}-${max + 1}`;
  }

  function logActivity(tag, text) {
    state.activity.unshift({ time: nowStamp(), tag, text });
    if (state.activity.length > 40) state.activity = state.activity.slice(0, 40);
  }

  function showToast(message, tone = "teal") {
    const container = document.getElementById("toastContainer");
    const toast = document.createElement("div");
    toast.className = `toast ${tone === "amber" ? "amber" : tone === "red" ? "red" : ""}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transition = "opacity 0.25s ease";
      setTimeout(() => toast.remove(), 260);
    }, 3200);
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function csvEscape(val) {
    const s = String(val == null ? "" : val);
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  function toCsv(headers, rows) {
    const lines = [headers.join(",")];
    rows.forEach((row) => {
      lines.push(headers.map((h) => csvEscape(row[h])).join(","));
    });
    return lines.join("\r\n");
  }

  function parseCsv(text) {
    const rows = [];
    let row = [];
    let cur = "";
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const next = text[i + 1];
      if (inQuotes) {
        if (ch === '"' && next === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cur += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ",") {
          row.push(cur);
          cur = "";
        } else if (ch === "\n") {
          row.push(cur);
          if (row.some((c) => c.trim() !== "")) rows.push(row);
          row = [];
          cur = "";
        } else if (ch !== "\r") {
          cur += ch;
        }
      }
    }
    row.push(cur);
    if (row.some((c) => c.trim() !== "")) rows.push(row);
    if (rows.length < 2) return [];

    const headers = rows[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
    return rows.slice(1).map((cols) => {
      const obj = {};
      headers.forEach((h, idx) => {
        obj[h] = (cols[idx] || "").trim();
      });
      return obj;
    });
  }

  // Email validation logic (Module 3)
  function validateEmailRecord(emailRaw) {
    const raw = String(emailRaw || "");
    const email = raw.trim();
    const suggestedFixes = [];

    if (!email) {
      return { status: "invalid", note: "Empty email address", suggestion: null };
    }
    if (raw !== email || /\s/.test(email)) {
      const fixed = email.replace(/\s+/g, "").toLowerCase();
      return { status: "invalid", note: "Contains whitespace characters", suggestion: fixed };
    }
    if (!email.includes("@")) {
      return { status: "invalid", note: "Missing '@' symbol in email address", suggestion: null };
    }
    const parts = email.split("@");
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      return { status: "invalid", note: "Malformed '@' structure", suggestion: null };
    }
    const local = parts[0];
    const domain = parts[1].toLowerCase();

    if (local.includes("..") || domain.includes("..")) {
      return {
        status: "invalid",
        note: "Consecutive dots (..) in address",
        suggestion: `${local.replace(/\.{2,}/g, ".")}@${domain.replace(/\.{2,}/g, ".")}`
      };
    }
    if (local.startsWith(".") || local.endsWith(".")) {
      return {
        status: "invalid",
        note: "Leading or trailing dot in local part",
        suggestion: `${local.replace(/^\.+|\.+$/g, "")}@${domain}`
      };
    }
    if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(local)) {
      return { status: "invalid", note: "Invalid characters in local part", suggestion: null };
    }
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(domain)) {
      return { status: "invalid", note: "Invalid or missing domain extension (TLD)", suggestion: null };
    }
    if (TYPO_DOMAINS[domain]) {
      return {
        status: "invalid",
        note: `Likely domain typo: ${domain} -> ${TYPO_DOMAINS[domain]}`,
        suggestion: `${local.toLowerCase()}@${TYPO_DOMAINS[domain]}`
      };
    }
    const lowerLocal = local.toLowerCase();
    if (ROLE_PREFIXES.has(lowerLocal)) {
      return {
        status: "role",
        note: `Role-based inbox (${lowerLocal}@) — review before send`,
        suggestion: null
      };
    }
    if (email !== email.toLowerCase()) {
      suggestedFixes.push("lowercased");
    }
    return { status: "valid", note: "Valid syntax format", suggestion: null };
  }

  function getEmailDuplicateCounts() {
    const counts = new Map();
    state.buyers.forEach((b) => {
      const e = normalizeEmail(b.email);
      if (!e) return;
      counts.set(e, (counts.get(e) || 0) + 1);
    });
    return counts;
  }

  function getDomainGroups() {
    const groups = new Map();
    state.buyers.forEach((b) => {
      const d = buyerDomain(b);
      if (!d || PERSONAL_DOMAINS.has(d)) return;
      if (!groups.has(d)) groups.set(d, []);
      groups.get(d).push(b);
    });
    return Array.from(groups.entries()).filter(([, list]) => list.length > 1);
  }

  function getEmailGroups() {
    const groups = new Map();
    state.buyers.forEach((b) => {
      const e = normalizeEmail(b.email);
      if (!e) return;
      if (!groups.has(e)) groups.set(e, []);
      groups.get(e).push(b);
    });
    return Array.from(groups.entries()).filter(([, list]) => list.length > 1);
  }

  function getSentEmailsSet() {
    const set = new Set();
    state.sentLog.forEach((s) => {
      if (s.status === "sent" || s.status === "replied") {
        set.add(normalizeEmail(s.email));
      }
    });
    return set;
  }

  function getSentDomainsSet() {
    const set = new Set();
    state.sentLog.forEach((s) => {
      if (s.status === "sent" || s.status === "replied") {
        const d = extractDomain(s.domain) || extractDomain(s.email);
        if (d && !PERSONAL_DOMAINS.has(d)) set.add(d);
      }
    });
    return set;
  }

  // Heuristic AI Classifier (Module 4 fallback)
  function classifyBuyerHeuristic(buyer) {
    const email = normalizeEmail(buyer.email);
    const domain = extractDomain(email);
    const local = email.split("@")[0] || "";
    const text = `${buyer.company_name} ${buyer.buyer_type} ${buyer.source} ${buyer.notes} ${buyer.contact_name}`.toLowerCase();

    if (buyer.validation_status === "invalid") {
      return {
        classification: "review",
        confidence: 50,
        reason: "Email syntax invalid — clean address before qualifying"
      };
    }

    const b2bKeywords = [
      "importer", "wholesale", "wholesaler", "distributor", "showroom",
      "llc", "ltd", "gmbh", "pty", "inc", "corp", "supply", "emporium",
      "gallery", "studio", "decor", "lighting", "furnishing", "purchas", "wellness", "retail"
    ];
    const hasB2bWord = b2bKeywords.some((kw) => text.includes(kw));
    const isPersonalDomain = PERSONAL_DOMAINS.has(domain);
    const isPersonalText = text.includes("personal") || text.includes("single bowl") || text.includes("gift inquiry");

    if (isPersonalDomain && (!buyer.website || isPersonalText)) {
      return {
        classification: "individual",
        confidence: isPersonalText ? 92 : 84,
        reason: "Personal email domain with no corporate website"
      };
    }

    if (["info", "support", "help", "contact", "hello"].includes(local)) {
      return {
        classification: "review",
        confidence: 62,
        reason: `Generic ${local}@ inbox; verify buyer contact before outreach`
      };
    }

    if (!isPersonalDomain && hasB2bWord) {
      return {
        classification: "business",
        confidence: Math.min(97, 88 + (buyer.website ? 4 : 0) + (["ImportYeti", "Trade Show", "Thomasnet"].includes(buyer.source) ? 4 : 0)),
        reason: "Corporate domain + B2B buyer/import/showroom signals"
      };
    }

    if (!isPersonalDomain && buyer.website) {
      return {
        classification: "business",
        confidence: 82,
        reason: "Corporate email matches business website"
      };
    }

    return {
      classification: "review",
      confidence: 58,
      reason: "Mixed B2B/individual signals — needs team review"
    };
  }

  // Optional live Gemini API call
  async function classifyWithGeminiApi(buyer) {
    const key = (state.settings.geminiApiKey || "").trim();
    const model = (state.settings.geminiModel || "gemini-2.5-flash").trim();
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;

    const prompt = [
      "Classify this export sales lead for Singing Bowls & Home Decor wholesale outreach.",
      "Respond ONLY with valid JSON: {\"classification\":\"business|individual|review\",\"confidence\":0-100,\"reason\":\"short reason\"}.",
      `Contact: ${buyer.contact_name}`,
      `Company: ${buyer.company_name}`,
      `Email: ${buyer.email}`,
      `Website: ${buyer.website || "none"}`,
      `Buyer Type: ${buyer.buyer_type}`,
      `Source: ${buyer.source}`,
      `Notes: ${buyer.notes || "none"}`
    ].join("\n");

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.1 }
      })
    });
    if (!res.ok) throw new Error(`Gemini API HTTP ${res.status}`);
    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error("Gemini returned non-JSON response");
    const parsed = JSON.parse(jsonMatch[0]);
    const validClass = ["business", "individual", "review"].includes(parsed.classification)
      ? parsed.classification
      : "review";
    return {
      classification: validClass,
      confidence: Math.max(0, Math.min(100, Number(parsed.confidence) || 70)),
      reason: String(parsed.reason || "Classified by Gemini AI")
    };
  }

  // Navigation
  function switchView(viewId) {
    if (!VIEW_META[viewId]) return;
    currentView = viewId;

    document.querySelectorAll(".view-panel").forEach((el) => {
      el.classList.toggle("active", el.id === `view-${viewId}`);
    });
    document.querySelectorAll("#sidebarNav .nav-item").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === viewId);
    });

    document.getElementById("topbarTitle").textContent = VIEW_META[viewId].title;
    document.getElementById("topbarSubtitle").textContent = VIEW_META[viewId].subtitle;

    // Close mobile sidebar
    document.getElementById("sidebar").classList.remove("open");
    document.getElementById("sidebarBackdrop").classList.remove("open");

    renderCurrentView();
  }

  function updateGlobalCounters() {
    const validCount = state.buyers.filter((b) => b.validation_status === "valid").length;
    const roleCount = state.buyers.filter((b) => b.validation_status === "role").length;
    const invalidCount = state.buyers.filter((b) => b.validation_status === "invalid").length;
    const reviewCount = state.buyers.filter((b) => b.classification === "review").length;
    const sentActualCount = state.sentLog.filter((s) => s.status === "sent" || s.status === "replied").length;

    document.getElementById("navBuyerCount").textContent = state.buyers.length;
    document.getElementById("navInvalidCount").textContent = invalidCount;
    document.getElementById("navReviewCount").textContent = reviewCount;
    document.getElementById("navSentCount").textContent = sentActualCount;
    document.getElementById("sidebarBuyersLabel").textContent = `${state.buyers.length} rows`;
    document.getElementById("sidebarSentLabel").textContent = `${state.sentLog.length} rows`;

    // Pipeline bar counts
    const methodsDone = state.manualMethods.filter((m) => m.done).length;
    document.getElementById("pipeDiscover").textContent = `${methodsDone}/${state.manualMethods.length} done`;
    document.getElementById("pipeExtract").textContent = `${state.buyers.length} records`;
    document.getElementById("pipeValidate").textContent = `${validCount + roleCount} usable`;
    document.getElementById("pipeClassify").textContent = `${state.buyers.filter((b) => b.classification === "business").length} B2B`;
    document.getElementById("pipeSend").textContent = `${sentActualCount} sent`;
    const blocked = state.sentLog.filter((s) => s.status === "skipped_duplicate").length;
    document.getElementById("pipeTrack").textContent = `${blocked} blocked`;
  }

  function renderCurrentView() {
    updateGlobalCounters();
    if (currentView === "overview") renderOverview();
    else if (currentView === "discovery") renderDiscovery();
    else if (currentView === "buyers") renderBuyersTable();
    else if (currentView === "validation") renderValidation();
    else if (currentView === "classify") renderClassification();
    else if (currentView === "campaign") renderCampaign();
    else if (currentView === "dedupe") renderDedupeAndSentLog();
    else if (currentView === "settings") renderSettings();
  }

  // ===================== VIEW 1: OVERVIEW =====================
  function renderOverview() {
    const buyers = state.buyers;
    const sent = state.sentLog;
    const countries = new Set(buyers.map((b) => b.country).filter(Boolean));
    const valid = buyers.filter((b) => b.validation_status === "valid" || b.validation_status === "role").length;
    const business = buyers.filter((b) => b.classification === "business").length;
    const review = buyers.filter((b) => b.classification === "review").length;
    const sentCount = sent.filter((s) => s.status === "sent" || s.status === "replied").length;
    const replies = sent.filter((s) => s.status === "replied").length;
    const dupBlocked = sent.filter((s) => s.status === "skipped_duplicate").length;
    const sentEmails = getSentEmailsSet();
    const readyNow = buyers.filter((b) =>
      b.classification === "business" &&
      (b.validation_status === "valid" || b.validation_status === "role") &&
      !b.unsubscribed &&
      !sentEmails.has(normalizeEmail(b.email))
    ).length;

    document.getElementById("kpiTotalBuyers").textContent = buyers.length;
    document.getElementById("kpiCountriesSub").textContent = `${countries.size} countries • ${readyNow} ready to email`;
    document.getElementById("kpiValidEmails").textContent = valid;
    const rate = buyers.length ? Math.round((valid / buyers.length) * 100) : 0;
    document.getElementById("kpiValidRateSub").textContent = `${rate}% syntax pass rate (incl. role-based)`;
    document.getElementById("kpiBusinessBuyers").textContent = business;
    document.getElementById("kpiBusinessSub").textContent = `${buyers.filter((b) => b.classification === "individual").length} individual • ${review} review`;

    document.getElementById("kpiSentTotal").textContent = sentCount;
    document.getElementById("kpiRepliesTotal").textContent = replies;
    document.getElementById("kpiReviewTotal").textContent = review;
    document.getElementById("kpiDupPrevented").textContent = dupBlocked;

    renderTrendChart();
    renderFunnel();
    renderBreakdownBars("sourceBreakdown", "source", "#129e8b");
    renderBreakdownBars("countryBreakdown", "country", "#2563eb");
    renderActivityFeed();
  }

  function renderFunnel() {
    const buyers = state.buyers;
    const valid = buyers.filter((b) => b.validation_status === "valid" || b.validation_status === "role").length;
    const emailCounts = getEmailDuplicateCounts();
    let uniqueValid = 0;
    const seen = new Set();
    buyers.forEach((b) => {
      const e = normalizeEmail(b.email);
      if ((b.validation_status === "valid" || b.validation_status === "role") && !b.unsubscribed && e && !seen.has(e)) {
        seen.add(e);
        uniqueValid++;
      }
    });
    const b2b = buyers.filter((b) => b.classification === "business" && !b.unsubscribed).length;
    const contacted = state.sentLog.filter((s) => s.status === "sent" || s.status === "replied").length;
    const replied = state.sentLog.filter((s) => s.status === "replied").length;
    const dupes = Array.from(emailCounts.values()).filter((c) => c > 1).length;

    const items = [
      { label: "Extracted Contacts", desc: "Total rows in buyers.csv", val: buyers.length, color: "navy" },
      { label: "Passed Syntax Check", desc: "Valid + role-based emails", val: valid, color: "teal" },
      { label: "Unique & Active", desc: `${dupes} duplicate email group(s) excluded`, val: uniqueValid, color: "blue" },
      { label: "B2B Business Buyers", desc: "AI-prioritized outreach targets", val: b2b, color: "amber" },
      { label: "Contacted via Gmail", desc: `${replied} replies recorded`, val: contacted, color: "teal" }
    ];

    document.getElementById("overviewFunnel").innerHTML = items.map((item) => `
      <div class="funnel-item">
        <div class="funnel-item-left">
          <span class="pipeline-dot ${item.color}" style="width:12px; height:12px; font-size:0;"></span>
          <div><strong>${escapeHtml(item.label)}</strong><span>${escapeHtml(item.desc)}</span></div>
        </div>
        <div class="funnel-item-val">${item.val}</div>
      </div>
    `).join("");
  }

  function renderBreakdownBars(containerId, field, color) {
    const counts = new Map();
    state.buyers.forEach((b) => {
      const key = b[field] || "Unknown";
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const max = sorted.length ? sorted[0][1] : 1;
    const el = document.getElementById(containerId);
    if (!sorted.length) {
      el.innerHTML = `<div class="empty-state" style="padding:18px;">No data yet</div>`;
      return;
    }
    el.innerHTML = sorted.map(([name, count]) => `
      <div class="bar-row">
        <span class="bar-name" title="${escapeHtml(name)}">${escapeHtml(name)}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.round((count / max) * 100)}%; background:${color};"></div></div>
        <span class="bar-count">${count}</span>
      </div>
    `).join("");
  }

  function renderActivityFeed() {
    const el = document.getElementById("activityFeed");
    const items = state.activity.slice(0, 6);
    if (!items.length) {
      el.innerHTML = `<div class="empty-state" style="padding:16px;">No activity logged yet</div>`;
      return;
    }
    el.innerHTML = items.map((a) => {
      const tone = a.tag === "Dedupe" || a.tag === "Suppress" ? "amber"
        : a.tag === "Send" || a.tag === "Validate" ? "teal"
        : a.tag === "Classify" ? "blue" : "navy";
      return `
        <div class="activity-item">
          <span class="badge ${tone}">${escapeHtml(a.tag)}</span>
          <div>
            <span>${escapeHtml(a.text)}</span>
            <span class="time">${escapeHtml(a.time)}</span>
          </div>
        </div>
      `;
    }).join("");
  }

  // Interactive SVG Trend Chart (Slide 11/10: Teal line + Amber data points!)
  function renderTrendChart() {
    const container = document.getElementById("trendChartContainer");
    const existingSvg = container.querySelector("svg");
    if (existingSvg) existingSvg.remove();
    const tooltip = document.getElementById("trendTooltip");

    const datesSet = new Set();
    state.buyers.forEach((b) => { if (b.created_at) datesSet.add(b.created_at.slice(0, 10)); });
    state.sentLog.forEach((s) => { if (s.sent_at) datesSet.add(s.sent_at.slice(0, 10)); });

    let dates = Array.from(datesSet).sort();
    if (!dates.length) dates = [todayIso()];

    if (trendRange !== "all") {
      const days = Number(trendRange);
      const latest = new Date(dates[dates.length - 1] + "T00:00:00Z");
      const cutoff = new Date(latest.getTime() - days * 86400000);
      const filtered = dates.filter((d) => new Date(d + "T00:00:00Z") >= cutoff);
      if (filtered.length >= 2) dates = filtered;
    }

    // Build cumulative points sampled nicely (up to 10 points for crisp markers like Slide 11/10)
    const series = dates.map((d) => ({
      date: d,
      buyers: state.buyers.filter((b) => (b.created_at || "") <= d).length,
      sent: state.sentLog.filter((s) => (s.sent_at || "").slice(0, 10) <= d && (s.status === "sent" || s.status === "replied")).length
    }));

    const maxPoints = 8;
    let pts = series;
    if (series.length > maxPoints) {
      pts = [];
      for (let i = 0; i < maxPoints; i++) {
        const idx = Math.round((i * (series.length - 1)) / (maxPoints - 1));
        pts.push(series[idx]);
      }
    }

    const W = 720, H = 250;
    const pad = { top: 22, right: 24, bottom: 38, left: 42 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;
    const maxY = Math.max(5, Math.ceil(Math.max(...pts.map((p) => Math.max(p.buyers, p.sent))) * 1.18));

    const xOf = (i) => pts.length === 1 ? pad.left + plotW / 2 : pad.left + (i * plotW) / (pts.length - 1);
    const yOf = (v) => pad.top + plotH - (v / maxY) * plotH;

    const buyersLine = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${xOf(i).toFixed(1)} ${yOf(p.buyers).toFixed(1)}`).join(" ");
    const buyersArea = `${buyersLine} L ${xOf(pts.length - 1).toFixed(1)} ${(pad.top + plotH).toFixed(1)} L ${xOf(0).toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`;
    const sentLine = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${xOf(i).toFixed(1)} ${yOf(p.sent).toFixed(1)}`).join(" ");

    const gridTicks = 4;
    let gridSvg = "";
    for (let t = 0; t <= gridTicks; t++) {
      const val = Math.round((maxY * t) / gridTicks);
      const y = yOf(val);
      gridSvg += `<line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="#e6eef7" stroke-width="1" />`;
      gridSvg += `<text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="#7c8ea6">${val}</text>`;
    }

    const labelsSvg = pts.map((p, i) => {
      const label = p.date.slice(5); // MM-DD
      return `<text x="${xOf(i)}" y="${H - 12}" text-anchor="middle" font-size="11" fill="#687a92">${escapeHtml(label)}</text>`;
    }).join("");

    const markersSvg = pts.map((p, i) => {
      const cx = xOf(i), cyB = yOf(p.buyers), cyS = yOf(p.sent);
      return `
        <circle cx="${cx}" cy="${cyS}" r="4.5" fill="#2563eb" stroke="#ffffff" stroke-width="2" />
        <circle cx="${cx}" cy="${cyB}" r="6.5" fill="#d9911a" stroke="#ffffff" stroke-width="2.5" class="chart-hit" data-idx="${i}" style="cursor:pointer;" />
        <circle cx="${cx}" cy="${cyB}" r="14" fill="transparent" class="chart-hit" data-idx="${i}" style="cursor:pointer;" />
      `;
    }).join("");

    const svgNS = "http://www.w3.org/2000/svg";
    const wrapper = document.createElement("div");
    wrapper.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" xmlns="${svgNS}" role="img" aria-label="Buyer Discovery and Outreach Trend Chart">
        <defs>
          <linearGradient id="tealAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#129e8b" stop-opacity="0.22" />
            <stop offset="100%" stop-color="#129e8b" stop-opacity="0.01" />
          </linearGradient>
        </defs>
        ${gridSvg}
        <path d="${buyersArea}" fill="url(#tealAreaGrad)" />
        <path d="${buyersLine}" fill="none" stroke="#129e8b" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" />
        <path d="${sentLine}" fill="none" stroke="#2563eb" stroke-width="2.2" stroke-dasharray="5 4" stroke-linecap="round" stroke-linejoin="round" />
        ${labelsSvg}
        ${markersSvg}
        <g transform="translate(${W - 220}, 10)">
          <circle cx="0" cy="0" r="4.5" fill="#d9911a" stroke="#129e8b" stroke-width="1.5" />
          <text x="9" y="4" font-size="11" font-weight="600" fill="#14284b">Buyers (buyers.csv)</text>
          <line x1="115" y1="0" x2="131" y2="0" stroke="#2563eb" stroke-width="2.2" stroke-dasharray="4 3" />
          <text x="136" y="4" font-size="11" font-weight="600" fill="#14284b">Sent Emails</text>
        </g>
      </svg>
    `;
    const svg = wrapper.firstElementChild;
    container.insertBefore(svg, tooltip);

    svg.querySelectorAll(".chart-hit").forEach((el) => {
      el.addEventListener("mouseenter", () => {
        const idx = Number(el.dataset.idx);
        const pt = pts[idx];
        tooltip.innerHTML = `<strong>${escapeHtml(pt.date)}</strong><br/>Total Buyers: ${pt.buyers}<br/>Cumulative Sent: ${pt.sent}`;
        tooltip.style.opacity = "1";
        const rect = container.getBoundingClientRect();
        const xRatio = xOf(idx) / W;
        const yRatio = yOf(pt.buyers) / H;
        tooltip.style.left = `${Math.min(rect.width - 140, Math.max(8, xRatio * rect.width - 55))}px`;
        tooltip.style.top = `${Math.max(4, yRatio * rect.height - 62)}px`;
      });
      el.addEventListener("mouseleave", () => {
        tooltip.style.opacity = "0";
      });
    });
  }

  // ===================== VIEW 2: DISCOVERY =====================
  function renderDiscovery() {
    const product = document.getElementById("discProduct").value;
    const country = document.getElementById("discCountry").value;
    const city = document.getElementById("discCity").value.trim() || country;
    const buyerType = document.getElementById("discBuyerType").value;

    const liQuery = `purchaser AND "${product}" OR buyer AND "${product}"`;
    const mapsQuery = `"${product}" ${buyerType} in ${city}`;
    const googleQuery = `"${product}" (${buyerType} OR wholesale) "${country}" "contact us" email`;
    const yetiUrl = `https://www.importyeti.com/search?q=${encodeURIComponent(product)}&shipmentsTotal=10`;
    const mapsUrl = `https://www.google.com/maps/search/${encodeURIComponent(mapsQuery)}`;
    const googleUrl = `https://www.google.com/search?q=${encodeURIComponent(googleQuery)}`;
    const liUrl = `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`buyer AND ${product}`)}`;

    const queries = [
      { label: "LinkedIn People Boolean Search", text: liQuery, url: liUrl, badge: "blue" },
      { label: "Google Maps Showroom Drill-Down", text: mapsQuery, url: mapsUrl, badge: "teal" },
      { label: "Google Contact Page Search", text: googleQuery, url: googleUrl, badge: "navy" },
      { label: "ImportYeti Shipment Lookup (≥10 shipments)", text: yetiUrl, url: yetiUrl, badge: "amber" }
    ];

    document.getElementById("generatedQueries").innerHTML = queries.map((q, i) => `
      <div class="query-card">
        <div class="query-card-top">
          <strong><span class="badge ${q.badge}" style="margin-right:6px;">Query ${i + 1}</span>${escapeHtml(q.label)}</strong>
          <div class="btn-group">
            <button class="btn btn-outline btn-sm copy-query-btn" data-text="${escapeHtml(q.text)}">Copy</button>
            <a class="btn btn-primary btn-sm" href="${escapeHtml(q.url)}" target="_blank" rel="noopener noreferrer">Open ↗</a>
          </div>
        </div>
        <div class="query-code">${escapeHtml(q.text)}</div>
      </div>
    `).join("");

    document.querySelectorAll(".copy-query-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(btn.dataset.text);
          showToast("Copied search query to clipboard.");
        } catch {
          showToast("Select and copy query manually.", "amber");
        }
      });
    });

    // Render 10-method Manual Export Playbook
    const doneCount = state.manualMethods.filter((m) => m.done).length;
    document.getElementById("playbookProgressBadge").textContent = `${doneCount} / ${state.manualMethods.length} completed`;

    document.getElementById("playbookGrid").innerHTML = state.manualMethods.map((m, idx) => `
      <label class="playbook-item ${m.done ? "done" : ""}">
        <input type="checkbox" class="playbook-check" data-id="${escapeHtml(m.id)}" ${m.done ? "checked" : ""} />
        <div class="playbook-body">
          <strong>${idx + 1}. ${escapeHtml(m.title)} <span class="badge gray" style="margin-left:4px;">${escapeHtml(m.category)}</span></strong>
          <p>${escapeHtml(m.description)}</p>
          <div class="playbook-tip">Tip: ${escapeHtml(m.tip)}</div>
        </div>
      </label>
    `).join("");

    document.querySelectorAll(".playbook-check").forEach((cb) => {
      cb.addEventListener("change", () => {
        const target = state.manualMethods.find((m) => m.id === cb.dataset.id);
        if (target) {
          target.done = cb.checked;
          saveState();
          renderDiscovery();
          updateGlobalCounters();
        }
      });
    });
  }

  function simulateDiscoveryBatch() {
    const country = document.getElementById("discCountry").value;
    let added = 0;
    DISCOVERY_SAMPLES.forEach((sample) => {
      const exists = state.buyers.some((b) => normalizeEmail(b.email) === normalizeEmail(sample.email));
      if (exists) return;
      const val = validateEmailRecord(sample.email);
      const record = {
        id: nextId("B", state.buyers, "id"),
        contact_name: sample.contact_name,
        company_name: sample.company_name,
        email: sample.email,
        phone: sample.phone,
        website: sample.website,
        country,
        city_state: sample.city_state,
        source: sample.source,
        buyer_type: sample.buyer_type,
        validation_status: val.status,
        validation_note: val.note,
        classification: "review",
        confidence: 0,
        classification_reason: "Newly discovered — run AI classification",
        unsubscribed: false,
        notes: "Added via Buyer Discovery simulator",
        created_at: todayIso()
      };
      const cls = classifyBuyerHeuristic(record);
      record.classification = cls.classification;
      record.confidence = cls.confidence;
      record.classification_reason = cls.reason;
      state.buyers.unshift(record);
      added++;
    });

    if (added > 0) {
      logActivity("Discover", `Imported ${added} simulated discovery leads into buyers.csv.`);
      saveState();
      updateGlobalCounters();
      showToast(`Added ${added} new demo leads to buyers.csv.`);
    } else {
      showToast("All sample discovery leads are already in buyers.csv.", "amber");
    }
  }

  // ===================== VIEW 3: BUYERS & EXTRACTOR =====================
  function populateFilterDropdowns() {
    const countrySel = document.getElementById("filterCountry");
    const sourceSel = document.getElementById("filterSource");
    const prevCountry = countrySel.value;
    const prevSource = sourceSel.value;

    const countries = Array.from(new Set(state.buyers.map((b) => b.country).filter(Boolean))).sort();
    const sources = Array.from(new Set(state.buyers.map((b) => b.source).filter(Boolean))).sort();

    countrySel.innerHTML = `<option value="">All Countries</option>` +
      countries.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
    sourceSel.innerHTML = `<option value="">All Sources</option>` +
      sources.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join("");

    countrySel.value = countries.includes(prevCountry) ? prevCountry : "";
    sourceSel.value = sources.includes(prevSource) ? prevSource : "";
  }

  function renderBuyersTable() {
    populateFilterDropdowns();

    const search = document.getElementById("buyerSearch").value.trim().toLowerCase();
    const country = document.getElementById("filterCountry").value;
    const source = document.getElementById("filterSource").value;
    const validation = document.getElementById("filterValidation").value;
    const classification = document.getElementById("filterClassification").value;
    const sentEmails = getSentEmailsSet();
    const dupCounts = getEmailDuplicateCounts();

    let list = state.buyers.filter((b) => {
      if (country && b.country !== country) return false;
      if (source && b.source !== source) return false;
      if (validation && b.validation_status !== validation) return false;
      if (classification && b.classification !== classification) return false;
      if (search) {
        const hay = `${b.contact_name} ${b.company_name} ${b.email} ${b.website} ${b.city_state} ${b.country} ${b.buyer_type}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      const av = String(a[sortField] || "").toLowerCase();
      const bv = String(b[sortField] || "").toLowerCase();
      if (av < bv) return sortDir === "asc" ? -1 : 1;
      if (av > bv) return sortDir === "asc" ? 1 : -1;
      return 0;
    });

    document.getElementById("buyersTableCountLabel").textContent = `Showing ${list.length} of ${state.buyers.length} records`;
    document.getElementById("selectedCount").textContent = selectedBuyerIds.size;
    document.getElementById("deleteSelectedBtn").disabled = selectedBuyerIds.size === 0;

    const tbody = document.getElementById("buyersTableBody");
    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="9" class="empty-state">No buyer records match your current filters.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map((b) => {
      const valBadge = b.validation_status === "valid" ? "teal"
        : b.validation_status === "role" ? "amber"
        : b.validation_status === "invalid" ? "red" : "gray";
      const clsBadge = b.classification === "business" ? "blue"
        : b.classification === "individual" ? "purple" : "amber";
      const isSent = sentEmails.has(normalizeEmail(b.email));
      const isDup = (dupCounts.get(normalizeEmail(b.email)) || 0) > 1;
      return `
        <tr class="${b.unsubscribed ? "row-unsub" : ""}">
          <td><input type="checkbox" class="buyer-row-cb" data-id="${escapeHtml(b.id)}" ${selectedBuyerIds.has(b.id) ? "checked" : ""} /></td>
          <td>
            <span class="cell-primary">${escapeHtml(b.company_name)}</span>
            <span class="cell-sub">${escapeHtml(b.contact_name)} • ${escapeHtml(b.buyer_type)}</span>
          </td>
          <td>
            <span class="cell-primary" style="font-weight:600;">${escapeHtml(b.email)} ${isDup ? `<span class="badge amber">Dup</span>` : ""}</span>
            <span class="cell-sub">${escapeHtml(b.phone || "No phone")}${b.website ? ` • <a href="${escapeHtml(b.website)}" target="_blank" rel="noopener noreferrer">${escapeHtml(extractDomain(b.website))}</a>` : ""}</span>
          </td>
          <td>
            <span class="cell-primary">${escapeHtml(b.country)}</span>
            <span class="cell-sub">${escapeHtml(b.city_state || "—")}</span>
          </td>
          <td><span class="badge navy">${escapeHtml(b.source)}</span></td>
          <td><span class="badge ${valBadge}">${escapeHtml(b.validation_status)}</span></td>
          <td><span class="badge ${clsBadge}">${escapeHtml(b.classification)} (${b.confidence || 0}%)</span></td>
          <td>${b.unsubscribed ? `<span class="badge red">Unsub</span>` : isSent ? `<span class="badge teal">Sent</span>` : `<span class="badge gray">Not Sent</span>`}</td>
          <td>
            <div class="btn-group" style="gap:4px;">
              <button class="btn btn-outline btn-sm edit-buyer-btn" data-id="${escapeHtml(b.id)}">Edit</button>
              <button class="btn btn-danger btn-sm del-buyer-btn" data-id="${escapeHtml(b.id)}">×</button>
            </div>
          </td>
        </tr>
      `;
    }).join("");

    tbody.querySelectorAll(".buyer-row-cb").forEach((cb) => {
      cb.addEventListener("change", () => {
        if (cb.checked) selectedBuyerIds.add(cb.dataset.id);
        else selectedBuyerIds.delete(cb.dataset.id);
        document.getElementById("selectedCount").textContent = selectedBuyerIds.size;
        document.getElementById("deleteSelectedBtn").disabled = selectedBuyerIds.size === 0;
      });
    });

    tbody.querySelectorAll(".edit-buyer-btn").forEach((btn) => {
      btn.addEventListener("click", () => openBuyerModal(btn.dataset.id));
    });

    tbody.querySelectorAll(".del-buyer-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.buyers = state.buyers.filter((x) => x.id !== btn.dataset.id);
        selectedBuyerIds.delete(btn.dataset.id);
        logActivity("Extract", `Removed buyer record ${btn.dataset.id} from buyers.csv.`);
        saveState();
        renderCurrentView();
        showToast("Deleted buyer record.", "amber");
      });
    });
  }

  function extractFromRawText() {
    const raw = document.getElementById("rawExtractInput").value.trim();
    if (!raw) {
      showToast("Paste some contact text first.", "amber");
      return;
    }
    const emailMatches = raw.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
    const phoneMatches = raw.match(/(\+?\d[\d\s().-]{7,}\d)/g) || [];
    const urlMatches = raw.match(/https?:\/\/[^\s,;|]+/gi) || [];

    if (!emailMatches.length) {
      showToast("No valid email pattern detected in pasted text.", "red");
      return;
    }

    const lines = raw.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    const cityMatch = raw.match(/\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?,\s*[A-Z]{2})\b/);
    const defaultCountry = document.getElementById("extractDefaultCountry").value;
    const defaultSource = document.getElementById("extractDefaultSource").value;

    const uniqueEmails = Array.from(new Set(emailMatches.map((e) => e.trim())));
    let added = 0;

    uniqueEmails.forEach((email, idx) => {
      const firstLine = lines[0] || "";
      const parts = firstLine.split(/[-–|]/).map((s) => s.trim()).filter(Boolean);
      const val = validateEmailRecord(email);
      const inferredDomain = extractDomain(email);
      const record = {
        id: nextId("B", state.buyers, "id"),
        contact_name: parts[0] && !parts[0].includes("@") ? parts[0] : email.split("@")[0].replace(/[._-]/g, " "),
        company_name: parts[1] && !parts[1].includes("@") ? parts[1] : inferredDomain.split(".")[0].toUpperCase() + " Co.",
        email,
        phone: phoneMatches[idx] || phoneMatches[0] || "",
        website: urlMatches[idx] || urlMatches[0] || (PERSONAL_DOMAINS.has(inferredDomain) ? "" : `https://${inferredDomain}`),
        country: defaultCountry,
        city_state: cityMatch ? cityMatch[1] : "",
        source: defaultSource,
        buyer_type: "Retailer",
        validation_status: val.status,
        validation_note: val.note,
        classification: "review",
        confidence: 0,
        classification_reason: "",
        unsubscribed: false,
        notes: "Extracted via Quick Text Extractor",
        created_at: todayIso()
      };
      const cls = classifyBuyerHeuristic(record);
      record.classification = cls.classification;
      record.confidence = cls.confidence;
      record.classification_reason = cls.reason;
      state.buyers.unshift(record);
      added++;
    });

    document.getElementById("rawExtractInput").value = "";
    logActivity("Extract", `Extracted ${added} structured lead(s) from pasted contact text.`);
    saveState();
    renderCurrentView();
    showToast(`Extracted and added ${added} buyer record(s).`);
  }

  function importBuyersCsvText(text, filename) {
    const parsed = parseCsv(text);
    if (!parsed.length) {
      showToast("CSV appeared empty or had no data rows.", "red");
      return;
    }
    let added = 0;
    parsed.forEach((row) => {
      const email = row.email || row.email_address || row.buyer_email || "";
      const company = row.company_name || row.company || row.organization || row.business || "Unknown Company";
      const contact = row.contact_name || row.buyer_name || row.name || "Buyer Contact";
      if (!email && !company) return;
      const val = validateEmailRecord(email);
      const record = {
        id: row.id || nextId("B", state.buyers, "id"),
        contact_name: contact,
        company_name: company,
        email,
        phone: row.phone || row.contact_number || row.telephone || "",
        website: row.website || row.website_url || row.url || "",
        country: row.country || state.settings.defaultTargetCountry || "United States",
        city_state: row.city_state || row.city || row.location || "",
        source: row.source || "CSV Import",
        buyer_type: row.buyer_type || row.type || "Showroom",
        validation_status: row.validation_status || val.status,
        validation_note: row.validation_note || val.note,
        classification: ["business", "individual", "review"].includes(row.classification) ? row.classification : "review",
        confidence: Number(row.confidence) || 0,
        classification_reason: row.classification_reason || "Imported from CSV",
        unsubscribed: String(row.unsubscribed || "").toLowerCase() === "true",
        notes: row.notes || "",
        created_at: row.created_at || todayIso()
      };
      if (!record.classification_reason || record.confidence === 0) {
        const cls = classifyBuyerHeuristic(record);
        record.classification = cls.classification;
        record.confidence = cls.confidence;
        record.classification_reason = cls.reason;
      }
      state.buyers.push(record);
      added++;
    });

    logActivity("Extract", `Imported ${added} row(s) from ${filename || "CSV"}.`);
    saveState();
    renderCurrentView();
    showToast(`Imported ${added} buyer record(s) from ${filename || "CSV"}.`);
  }

  function exportBuyersCsv() {
    const headers = [
      "id", "contact_name", "company_name", "email", "phone", "website", "country",
      "city_state", "source", "buyer_type", "validation_status", "validation_note",
      "classification", "confidence", "classification_reason", "unsubscribed", "notes", "created_at"
    ];
    downloadFile("buyers.csv", toCsv(headers, state.buyers), "text/csv;charset=utf-8");
    showToast("Downloaded buyers.csv");
  }

  function openBuyerModal(id = null) {
    const modal = document.getElementById("buyerModal");
    const isEdit = Boolean(id);
    const buyer = isEdit ? state.buyers.find((b) => b.id === id) : null;

    document.getElementById("buyerModalTitle").textContent = isEdit ? `Edit Buyer (${id})` : "Add Buyer Record";
    document.getElementById("editBuyerId").value = isEdit ? id : "";
    document.getElementById("fContactName").value = buyer ? buyer.contact_name : "";
    document.getElementById("fCompanyName").value = buyer ? buyer.company_name : "";
    document.getElementById("fEmail").value = buyer ? buyer.email : "";
    document.getElementById("fPhone").value = buyer ? buyer.phone : "";
    document.getElementById("fWebsite").value = buyer ? buyer.website : "";
    document.getElementById("fCountry").value = buyer ? buyer.country : state.settings.defaultTargetCountry;
    document.getElementById("fCityState").value = buyer ? buyer.city_state : "";
    document.getElementById("fSource").value = buyer ? buyer.source : "Google Maps";
    document.getElementById("fBuyerType").value = buyer ? buyer.buyer_type : "Showroom";
    document.getElementById("fClassification").value = buyer ? buyer.classification : "business";
    document.getElementById("fNotes").value = buyer ? buyer.notes : "";
    document.getElementById("fUnsubscribed").checked = buyer ? Boolean(buyer.unsubscribed) : false;

    modal.classList.add("open");
  }

  function saveBuyerFromModal() {
    const id = document.getElementById("editBuyerId").value;
    const contact_name = document.getElementById("fContactName").value.trim();
    const company_name = document.getElementById("fCompanyName").value.trim();
    const email = document.getElementById("fEmail").value.trim();

    if (!contact_name || !company_name || !email) {
      showToast("Contact name, company name, and email are required.", "amber");
      return;
    }

    const val = validateEmailRecord(email);
    const payload = {
      contact_name,
      company_name,
      email,
      phone: document.getElementById("fPhone").value.trim(),
      website: document.getElementById("fWebsite").value.trim(),
      country: document.getElementById("fCountry").value.trim() || "United States",
      city_state: document.getElementById("fCityState").value.trim(),
      source: document.getElementById("fSource").value,
      buyer_type: document.getElementById("fBuyerType").value,
      validation_status: val.status,
      validation_note: val.note,
      classification: document.getElementById("fClassification").value,
      notes: document.getElementById("fNotes").value.trim(),
      unsubscribed: document.getElementById("fUnsubscribed").checked
    };

    if (id) {
      const idx = state.buyers.findIndex((b) => b.id === id);
      if (idx >= 0) {
        state.buyers[idx] = Object.assign({}, state.buyers[idx], payload);
        logActivity("Extract", `Updated buyer ${company_name} (${id}).`);
      }
    } else {
      const newRecord = Object.assign({
        id: nextId("B", state.buyers, "id"),
        confidence: 90,
        classification_reason: "Added manually",
        created_at: todayIso()
      }, payload);
      state.buyers.unshift(newRecord);
      logActivity("Extract", `Added buyer ${company_name} (${newRecord.id}).`);
    }

    document.getElementById("buyerModal").classList.remove("open");
    saveState();
    renderCurrentView();
    showToast(id ? "Buyer record updated." : "New buyer record added.");
  }

  // ===================== VIEW 4: EMAIL VALIDATION =====================
  function runValidationAll() {
    let valid = 0, role = 0, invalid = 0;
    const dupCounts = getEmailDuplicateCounts();
    state.buyers.forEach((b) => {
      const res = validateEmailRecord(b.email);
      b.validation_status = res.status;
      b.validation_note = res.note;
      if (res.status === "valid" && (dupCounts.get(normalizeEmail(b.email)) || 0) > 1) {
        b.validation_note = "Valid syntax — duplicate email detected";
      }
      if (res.status === "valid") valid++;
      else if (res.status === "role") role++;
      else invalid++;
    });
    logActivity("Validate", `Validated ${state.buyers.length} emails (${valid} valid, ${role} role-based, ${invalid} invalid).`);
    saveState();
    renderCurrentView();
    showToast(`Validation complete: ${valid} valid, ${role} role-based, ${invalid} invalid.`);
  }

  function renderValidation() {
    const dupCounts = getEmailDuplicateCounts();
    const valid = state.buyers.filter((b) => b.validation_status === "valid").length;
    const role = state.buyers.filter((b) => b.validation_status === "role").length;
    const invalid = state.buyers.filter((b) => b.validation_status === "invalid").length;
    const dupRows = state.buyers.filter((b) => (dupCounts.get(normalizeEmail(b.email)) || 0) > 1).length;

    document.getElementById("valValidCount").textContent = valid;
    document.getElementById("valRoleCount").textContent = role;
    document.getElementById("valInvalidCount").textContent = invalid;
    document.getElementById("valDupCount").textContent = dupRows;

    let list = state.buyers.slice();
    if (valFilter === "issues") list = list.filter((b) => b.validation_status === "invalid" || (dupCounts.get(normalizeEmail(b.email)) || 0) > 1);
    else if (valFilter === "role") list = list.filter((b) => b.validation_status === "role");
    else if (valFilter === "valid") list = list.filter((b) => b.validation_status === "valid");

    const tbody = document.getElementById("validationTableBody");
    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="5" class="empty-state">No records in this validation filter.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map((b) => {
      const check = validateEmailRecord(b.email);
      const isDup = (dupCounts.get(normalizeEmail(b.email)) || 0) > 1;
      const badgeTone = b.validation_status === "valid" ? "teal" : b.validation_status === "role" ? "amber" : "red";
      return `
        <tr>
          <td><span class="cell-primary">${escapeHtml(b.contact_name)}</span><span class="cell-sub">${escapeHtml(b.company_name)}</span></td>
          <td><code>${escapeHtml(b.email)}</code> ${isDup ? `<span class="badge amber">Duplicate</span>` : ""}</td>
          <td><span class="badge ${badgeTone}">${escapeHtml(b.validation_status)}</span></td>
          <td style="color:var(--text-muted);">${escapeHtml(b.validation_note || check.note)}</td>
          <td>
            <div class="btn-group" style="gap:6px;">
              ${check.suggestion ? `<button class="btn btn-teal btn-sm apply-fix-btn" data-id="${escapeHtml(b.id)}" data-fix="${escapeHtml(check.suggestion)}">Fix → ${escapeHtml(check.suggestion.split("@")[1])}</button>` : ""}
              <button class="btn btn-outline btn-sm edit-val-btn" data-id="${escapeHtml(b.id)}">Edit</button>
            </div>
          </td>
        </tr>
      `;
    }).join("");

    tbody.querySelectorAll(".apply-fix-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const b = state.buyers.find((x) => x.id === btn.dataset.id);
        if (!b) return;
        b.email = btn.dataset.fix;
        const res = validateEmailRecord(b.email);
        b.validation_status = res.status;
        b.validation_note = res.note;
        logActivity("Validate", `Fixed typo email for ${b.contact_name} -> ${b.email}.`);
        saveState();
        renderCurrentView();
        showToast(`Updated email to ${b.email}`);
      });
    });

    tbody.querySelectorAll(".edit-val-btn").forEach((btn) => {
      btn.addEventListener("click", () => openBuyerModal(btn.dataset.id));
    });
  }

  // ===================== VIEW 5: AI CLASSIFICATION =====================
  function renderClassification() {
    const notice = document.getElementById("aiModeNotice");
    const noticeText = document.getElementById("aiModeNoticeText");
    const liveGemini = state.settings.aiMode === "gemini" && Boolean((state.settings.geminiApiKey || "").trim());

    if (liveGemini) {
      notice.className = "notice teal";
      noticeText.innerHTML = `<strong>Live Gemini AI Mode Active (${escapeHtml(state.settings.geminiModel)}):</strong> Clicking "Run AI Classification" will call Gemini directly from your browser using your saved API key (falling back to offline heuristics on error).`;
    } else {
      notice.className = "notice amber";
      noticeText.innerHTML = `<strong>Built-in Heuristic Mode:</strong> No Gemini API key configured. Classification uses corporate domain, buyer title, and B2B keyword rules locally. Add a Gemini API key in <strong>Settings</strong> to call Gemini AI directly.`;
    }

    const biz = state.buyers.filter((b) => b.classification === "business").length;
    const ind = state.buyers.filter((b) => b.classification === "individual").length;
    const rev = state.buyers.filter((b) => b.classification === "review").length;
    const avg = state.buyers.length
      ? Math.round(state.buyers.reduce((sum, b) => sum + (Number(b.confidence) || 0), 0) / state.buyers.length)
      : 0;

    document.getElementById("clsBizCount").textContent = biz;
    document.getElementById("clsIndCount").textContent = ind;
    document.getElementById("clsRevCount").textContent = rev;
    document.getElementById("clsAvgConf").textContent = `${avg}%`;

    let list = state.buyers.slice();
    if (clsFilter !== "all") list = list.filter((b) => b.classification === clsFilter);

    const tbody = document.getElementById("classifyTableBody");
    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="6" class="empty-state">No records in this classification queue.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map((b) => {
      const clsTone = b.classification === "business" ? "blue" : b.classification === "individual" ? "purple" : "amber";
      return `
        <tr>
          <td><span class="cell-primary">${escapeHtml(b.contact_name)}</span><span class="cell-sub">${escapeHtml(b.company_name)}</span></td>
          <td><span class="cell-primary">${escapeHtml(buyerDomain(b) || "—")}</span><span class="cell-sub">${escapeHtml(b.source)} • ${escapeHtml(b.buyer_type)}</span></td>
          <td><span class="badge ${clsTone}">${escapeHtml(b.classification)}</span></td>
          <td><strong>${b.confidence || 0}%</strong></td>
          <td style="color:var(--text-muted); max-width:260px;">${escapeHtml(b.classification_reason || "—")}</td>
          <td>
            <div class="btn-group" style="gap:5px;">
              <button class="btn ${b.classification === "business" ? "btn-blue" : "btn-outline"} btn-sm override-cls-btn" data-id="${escapeHtml(b.id)}" data-cls="business">Business</button>
              <button class="btn ${b.classification === "individual" ? "btn-primary" : "btn-outline"} btn-sm override-cls-btn" data-id="${escapeHtml(b.id)}" data-cls="individual">Indiv.</button>
              <button class="btn ${b.classification === "review" ? "btn-amber" : "btn-outline"} btn-sm override-cls-btn" data-id="${escapeHtml(b.id)}" data-cls="review">Review</button>
            </div>
          </td>
        </tr>
      `;
    }).join("");

    tbody.querySelectorAll(".override-cls-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const b = state.buyers.find((x) => x.id === btn.dataset.id);
        if (!b) return;
        b.classification = btn.dataset.cls;
        b.confidence = 100;
        b.classification_reason = "Manually reviewed & overridden by team";
        logActivity("Classify", `Manually classified ${b.company_name} as ${b.classification}.`);
        saveState();
        renderCurrentView();
        showToast(`Marked ${b.company_name} as ${b.classification}.`);
      });
    });
  }

  async function runAiClassification() {
    const btn = document.getElementById("runClassifyBtn");
    const liveGemini = state.settings.aiMode === "gemini" && Boolean((state.settings.geminiApiKey || "").trim());
    btn.disabled = true;
    btn.textContent = liveGemini ? "Running Gemini AI..." : "Classifying...";

    let usedGemini = 0, usedHeuristic = 0;
    try {
      for (const b of state.buyers) {
        if (b.classification_reason === "Manually reviewed & overridden by team") continue;
        if (liveGemini) {
          try {
            const res = await classifyWithGeminiApi(b);
            b.classification = res.classification;
            b.confidence = res.confidence;
            b.classification_reason = res.reason;
            usedGemini++;
            continue;
          } catch (err) {
            console.warn("Gemini fallback for", b.email, err);
          }
        }
        const res = classifyBuyerHeuristic(b);
        b.classification = res.classification;
        b.confidence = res.confidence;
        b.classification_reason = res.reason;
        usedHeuristic++;
      }
      logActivity("Classify", liveGemini && usedGemini > 0
        ? `Classified ${usedGemini} buyer(s) via Gemini AI (${usedHeuristic} fallback).`
        : `Classified ${usedHeuristic} buyer(s) using offline B2B heuristics.`);
      saveState();
      renderCurrentView();
      showToast(liveGemini && usedGemini > 0
        ? `Gemini AI classified ${usedGemini} records.`
        : `Classified ${usedHeuristic} records locally (heuristic mode).`);
    } finally {
      btn.disabled = false;
      btn.textContent = "Run AI Classification";
    }
  }

  // ===================== VIEW 6: CAMPAIGN & PDF =====================
  function applyTokens(template, buyer) {
    const s = state.settings;
    return String(template || "")
      .replace(/\{\{contact_name\}\}/g, buyer ? buyer.contact_name : "Buyer")
      .replace(/\{\{company_name\}\}/g, buyer ? buyer.company_name : "Your Company")
      .replace(/\{\{country\}\}/g, buyer ? buyer.country : s.defaultTargetCountry)
      .replace(/\{\{product_focus\}\}/g, s.productFocus)
      .replace(/\{\{origin_country\}\}/g, s.originCountry)
      .replace(/\{\{sender_name\}\}/g, s.senderName)
      .replace(/\{\{signature\}\}/g, s.signature);
  }

  function evaluateQueue() {
    const skipDup = document.getElementById("optSkipDuplicates").checked;
    const skipSameDomain = document.getElementById("optSkipSameDomain").checked;
    const onlyBiz = document.getElementById("optOnlyBusiness").checked;
    const skipInvalid = document.getElementById("optSkipInvalid").checked;

    const sentEmails = getSentEmailsSet();
    const sentDomains = getSentDomainsSet();
    const batchEmails = new Set();
    const batchDomains = new Set();
    const limit = Math.max(1, Number(state.settings.dailyLimit) || 50);

    let eligibleCount = 0;
    const rows = state.buyers.map((b) => {
      const e = normalizeEmail(b.email);
      const d = buyerDomain(b);
      let skipReason = "";

      if (b.unsubscribed) skipReason = "Unsubscribed / Do Not Contact";
      else if (skipInvalid && b.validation_status === "invalid") skipReason = "Invalid email format";
      else if (onlyBiz && b.classification !== "business") skipReason = `Excluded (${b.classification})`;
      else if (skipDup && sentEmails.has(e)) skipReason = "Already sent (sent_log.csv)";
      else if (skipDup && batchEmails.has(e)) skipReason = "Duplicate email in batch";
      else if (skipSameDomain && d && !PERSONAL_DOMAINS.has(d) && (sentDomains.has(d) || batchDomains.has(d))) {
        skipReason = "Company domain already contacted";
      } else if (eligibleCount >= limit) {
        skipReason = `Daily limit reached (${limit}/day)`;
      }

      if (!skipReason) {
        eligibleCount++;
        batchEmails.add(e);
        if (d) batchDomains.add(d);
      }

      return { buyer: b, eligible: !skipReason, reason: skipReason || "Ready to send" };
    });

    return rows;
  }

  function renderCampaign() {
    const rows = evaluateQueue();
    const eligible = rows.filter((r) => r.eligible);
    const skipped = rows.length - eligible.length;

    document.getElementById("queueSummaryText").textContent = `${eligible.length} eligible • ${skipped} skipped by safety filters`;
    document.getElementById("launchCampaignBtn").disabled = eligible.length === 0 || isCampaignSending;

    // Preview PDF state
    const sizeMb = (attachedPdf.sizeBytes / (1024 * 1024)).toFixed(2);
    const maxMb = Number(state.settings.maxPdfMb) || 5;
    document.getElementById("pdfFileLabel").textContent = `${attachedPdf.name}${attachedPdf.isCustom ? " (Uploaded PDF)" : " (Built-in Demo Brochure)"}`;
    document.getElementById("pdfSizeLabel").textContent = `${sizeMb} MB • Limit ${maxMb} MB${Number(sizeMb) > maxMb ? " — WARNING: Heavy attachment!" : " (Lightweight OK)"}`;

    const sampleBuyer = eligible[0]?.buyer || state.buyers[0];
    const subj = applyTokens(document.getElementById("campSubject").value, sampleBuyer);
    let body = applyTokens(document.getElementById("campBody").value, sampleBuyer);
    if (state.settings.appendUnsubscribe) {
      body += `\n\n---\n${state.settings.unsubscribeText}`;
    }

    document.getElementById("prevTo").textContent = sampleBuyer ? `${sampleBuyer.contact_name} <${sampleBuyer.email}>` : "No buyers";
    document.getElementById("prevSubject").textContent = subj;
    document.getElementById("prevBody").textContent = body;
    const includePdf = document.getElementById("optIncludePdf").checked;
    document.getElementById("prevAttachRow").style.display = includePdf ? "flex" : "none";
    document.getElementById("prevPdfName").textContent = attachedPdf.name;

    const tbody = document.getElementById("queueTableBody");
    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="5" class="empty-state">No buyers available in buyers.csv.</td></tr>`;
      return;
    }

    tbody.innerHTML = rows.map((r) => `
      <tr>
        <td><span class="cell-primary">${escapeHtml(r.buyer.company_name)}</span><span class="cell-sub">${escapeHtml(r.buyer.contact_name)}</span></td>
        <td><code>${escapeHtml(r.buyer.email)}</code></td>
        <td>${escapeHtml(r.buyer.country)}</td>
        <td><span class="badge ${r.buyer.classification === "business" ? "blue" : r.buyer.classification === "individual" ? "purple" : "amber"}">${escapeHtml(r.buyer.classification)}</span></td>
        <td><span class="badge ${r.eligible ? "teal" : "gray"}">${escapeHtml(r.reason)}</span></td>
      </tr>
    `).join("");
  }

  async function launchSimulatedCampaign() {
    if (isCampaignSending) return;
    const rows = evaluateQueue();
    const eligible = rows.filter((r) => r.eligible);
    if (!eligible.length) {
      showToast("No eligible buyers remain in the queue.", "amber");
      return;
    }

    isCampaignSending = true;
    const box = document.getElementById("campaignProgressBox");
    const fill = document.getElementById("campaignProgressFill");
    const text = document.getElementById("campaignProgressText");
    const pctEl = document.getElementById("campaignProgressPct");
    const btn = document.getElementById("launchCampaignBtn");
    const includePdf = document.getElementById("optIncludePdf").checked;
    const subjTpl = document.getElementById("campSubject").value;

    box.style.display = "block";
    btn.disabled = true;

    let sentNow = 0;
    for (let i = 0; i < eligible.length; i++) {
      const b = eligible[i].buyer;
      const pct = Math.round(((i + 1) / eligible.length) * 100);
      text.textContent = `Logging simulated send to ${b.company_name} (${i + 1}/${eligible.length})...`;
      pctEl.textContent = `${pct}%`;
      fill.style.width = `${pct}%`;

      await new Promise((r) => setTimeout(r, 180));

      state.sentLog.unshift({
        log_id: nextId("S", state.sentLog, "log_id"),
        sent_at: new Date().toISOString(),
        contact_name: b.contact_name,
        company_name: b.company_name,
        email: b.email,
        domain: buyerDomain(b),
        country: b.country,
        subject: applyTokens(subjTpl, b),
        pdf_attached: includePdf ? attachedPdf.name : "none",
        status: "sent",
        mode: "demo_simulated",
        notes: "Logged by Campaign Composer simulator"
      });
      sentNow++;
    }

    // Also record skipped duplicate attempts for audit transparency
    const dupAttempts = rows.filter((r) => !r.eligible && r.reason.toLowerCase().includes("duplicate"));
    dupAttempts.forEach((r) => {
      state.sentLog.unshift({
        log_id: nextId("S", state.sentLog, "log_id"),
        sent_at: new Date().toISOString(),
        contact_name: r.buyer.contact_name,
        company_name: r.buyer.company_name,
        email: r.buyer.email,
        domain: buyerDomain(r.buyer),
        country: r.buyer.country,
        subject: applyTokens(subjTpl, r.buyer),
        pdf_attached: includePdf ? attachedPdf.name : "none",
        status: "skipped_duplicate",
        mode: "auto_guard",
        notes: r.reason
      });
    });

    logActivity("Send", `Simulated campaign send logged ${sentNow} emails to sent_log.csv (${dupAttempts.length} duplicates blocked).`);
    saveState();
    isCampaignSending = false;
    text.textContent = `Done! Logged ${sentNow} outreach records to sent_log.csv.`;
    renderCurrentView();
    showToast(`Campaign simulated: ${sentNow} logged to sent_log.csv.`);
  }

  function openGmailDraftForFirst() {
    const eligible = evaluateQueue().filter((r) => r.eligible);
    const b = eligible[0]?.buyer || state.buyers[0];
    if (!b) return;
    const subj = applyTokens(document.getElementById("campSubject").value, b);
    let body = applyTokens(document.getElementById("campBody").value, b);
    if (state.settings.appendUnsubscribe) body += `\n\n---\n${state.settings.unsubscribeText}`;
    const mailto = `mailto:${encodeURIComponent(b.email)}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}`;
    window.open(mailto, "_blank", "noopener,noreferrer");
  }

  function exportEligibleMailMerge() {
    const eligible = evaluateQueue().filter((r) => r.eligible);
    const headers = ["contact_name", "company_name", "email", "country", "rendered_subject", "pdf_attachment"];
    const subjTpl = document.getElementById("campSubject").value;
    const includePdf = document.getElementById("optIncludePdf").checked;
    const rows = eligible.map((r) => ({
      contact_name: r.buyer.contact_name,
      company_name: r.buyer.company_name,
      email: r.buyer.email,
      country: r.buyer.country,
      rendered_subject: applyTokens(subjTpl, r.buyer),
      pdf_attachment: includePdf ? attachedPdf.name : ""
    }));
    downloadFile("eligible_mail_merge.csv", toCsv(headers, rows), "text/csv;charset=utf-8");
    showToast(`Exported ${rows.length} eligible recipients.`);
  }

  // ===================== VIEW 7: DEDUPE & SENT LOG =====================
  function runLiveDupCheck() {
    const val = document.getElementById("dupCheckInput").value.trim().toLowerCase();
    const out = document.getElementById("dupCheckResult");
    if (!val) {
      out.innerHTML = `<div class="notice info" style="margin:0;">Enter any email address or website URL/domain above to check for duplicates across both CSV stores.</div>`;
      return;
    }
    const targetDomain = extractDomain(val);
    const isEmail = val.includes("@");

    const buyerMatches = state.buyers.filter((b) =>
      (isEmail && normalizeEmail(b.email) === val) ||
      (targetDomain && buyerDomain(b) === targetDomain)
    );
    const sentMatches = state.sentLog.filter((s) =>
      (isEmail && normalizeEmail(s.email) === val) ||
      (targetDomain && (extractDomain(s.domain) === targetDomain || extractDomain(s.email) === targetDomain))
    );

    if (!buyerMatches.length && !sentMatches.length) {
      out.innerHTML = `<div class="notice teal" style="margin:0;"><strong>Clear to Add &amp; Contact:</strong> No matching email or domain found in <code>buyers.csv</code> or <code>sent_log.csv</code>.</div>`;
      return;
    }

    out.innerHTML = `
      <div class="notice amber" style="margin:0; flex-direction:column; gap:6px;">
        <strong>Duplicate / Prior History Found (${buyerMatches.length} in buyers.csv • ${sentMatches.length} in sent_log.csv)</strong>
        ${buyerMatches.map((b) => `<div>• <code>buyers.csv</code>: <strong>${escapeHtml(b.company_name)}</strong> — ${escapeHtml(b.email)} (${escapeHtml(b.id)})</div>`).join("")}
        ${sentMatches.map((s) => `<div>• <code>sent_log.csv</code>: <strong>${escapeHtml(s.company_name)}</strong> — ${escapeHtml(s.email)} [${escapeHtml(s.status)} on ${escapeHtml(String(s.sent_at).slice(0, 10))}]</div>`).join("")}
      </div>
    `;
  }

  function renderDedupeAndSentLog() {
    runLiveDupCheck();

    const emailGroups = getEmailGroups();
    const domainGroups = getDomainGroups();
    const dupEl = document.getElementById("duplicateGroupsContainer");
    document.getElementById("autoDedupeBtn").disabled = emailGroups.length === 0;

    if (!emailGroups.length && !domainGroups.length) {
      dupEl.innerHTML = `<div class="notice teal" style="margin:0;">No duplicate emails or shared corporate domains detected in <code>buyers.csv</code>.</div>`;
    } else {
      let html = "";
      emailGroups.forEach(([email, list]) => {
        html += `
          <div class="dup-group">
            <div class="dup-group-head">
              <strong>Exact Email Match: <code>${escapeHtml(email)}</code></strong>
              <span class="badge red">${list.length} records</span>
            </div>
            <div class="dup-chip-row">
              ${list.map((b) => `<span class="dup-record"><strong>${escapeHtml(b.id)}</strong> ${escapeHtml(b.contact_name)} (${escapeHtml(b.source)})</span>`).join("")}
            </div>
          </div>
        `;
      });
      domainGroups.forEach(([domain, list]) => {
        html += `
          <div class="dup-group" style="background:#f8fbff; border-color:rgba(37,99,235,0.28);">
            <div class="dup-group-head">
              <strong>Shared Company Domain: <code>${escapeHtml(domain)}</code></strong>
              <span class="badge blue">${list.length} contacts</span>
            </div>
            <div class="dup-chip-row">
              ${list.map((b) => `<span class="dup-record"><strong>${escapeHtml(b.id)}</strong> ${escapeHtml(b.email)}</span>`).join("")}
            </div>
          </div>
        `;
      });
      dupEl.innerHTML = html;
    }

    // Sent Log table
    const query = document.getElementById("sentSearch").value.trim().toLowerCase();
    const sentFiltered = state.sentLog.filter((s) => {
      if (!query) return true;
      return `${s.log_id} ${s.contact_name} ${s.company_name} ${s.email} ${s.subject} ${s.status}`.toLowerCase().includes(query);
    });

    document.getElementById("sentLogSummary").textContent = `${sentFiltered.length} of ${state.sentLog.length} outreach audit records`;
    const tbody = document.getElementById("sentLogTableBody");
    if (!sentFiltered.length) {
      tbody.innerHTML = `<tr><td colspan="7" class="empty-state">No outreach records found in sent_log.csv.</td></tr>`;
      return;
    }

    tbody.innerHTML = sentFiltered.map((s) => {
      const tone = s.status === "replied" ? "blue" : s.status === "sent" ? "teal" : "amber";
      return `
        <tr>
          <td><code>${escapeHtml(s.log_id)}</code></td>
          <td style="white-space:nowrap;">${escapeHtml(String(s.sent_at).replace("T", " ").slice(0, 16))}</td>
          <td><span class="cell-primary">${escapeHtml(s.contact_name)}</span><span class="cell-sub">${escapeHtml(s.company_name)} • ${escapeHtml(s.country)}</span></td>
          <td><span class="cell-primary" style="font-weight:600;">${escapeHtml(s.email)}</span><span class="cell-sub">${escapeHtml(s.domain || "—")}</span></td>
          <td style="max-width:260px;"><span class="cell-primary" style="font-weight:600;">${escapeHtml(s.subject)}</span><span class="cell-sub">PDF: ${escapeHtml(s.pdf_attached || "none")}</span></td>
          <td><span class="badge ${tone}">${escapeHtml(s.status)}</span></td>
          <td>
            ${s.status === "sent" ? `<button class="btn btn-outline btn-sm mark-replied-btn" data-id="${escapeHtml(s.log_id)}">Mark Replied</button>` : "—"}
          </td>
        </tr>
      `;
    }).join("");

    tbody.querySelectorAll(".mark-replied-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const row = state.sentLog.find((x) => x.log_id === btn.dataset.id);
        if (row) {
          row.status = "replied";
          logActivity("Send", `Marked ${row.company_name} (${row.log_id}) as Replied.`);
          saveState();
          renderCurrentView();
          showToast(`Marked ${row.company_name} as Replied.`);
        }
      });
    });
  }

  function autoRemoveExactDuplicates() {
    const seen = new Set();
    const kept = [];
    let removed = 0;
    state.buyers.forEach((b) => {
      const e = normalizeEmail(b.email);
      if (e && seen.has(e)) {
        removed++;
        return;
      }
      if (e) seen.add(e);
      kept.push(b);
    });
    state.buyers = kept;
    if (removed > 0) {
      logActivity("Dedupe", `Removed ${removed} exact duplicate email record(s) from buyers.csv.`);
      saveState();
      renderCurrentView();
      showToast(`Removed ${removed} exact duplicate email record(s).`);
    }
  }

  function exportSentCsv() {
    const headers = [
      "log_id", "sent_at", "contact_name", "company_name", "email", "domain",
      "country", "subject", "pdf_attached", "status", "mode", "notes"
    ];
    downloadFile("sent_log.csv", toCsv(headers, state.sentLog), "text/csv;charset=utf-8");
    showToast("Downloaded sent_log.csv");
  }

  // ===================== VIEW 8: SETTINGS =====================
  function renderSettings() {
    const s = state.settings;
    document.getElementById("setCompanyName").value = s.companyName || "";
    document.getElementById("setSenderName").value = s.senderName || "";
    document.getElementById("setSenderEmail").value = s.senderEmail || "";
    document.getElementById("setProductFocus").value = s.productFocus || "";
    document.getElementById("setOriginCountry").value = s.originCountry || "";
    document.getElementById("setDefaultTarget").value = s.defaultTargetCountry || "";
    document.getElementById("setSignature").value = s.signature || "";
    document.getElementById("setDailyLimit").value = s.dailyLimit || 50;
    document.getElementById("setMaxPdfMb").value = s.maxPdfMb || 5;
    document.getElementById("setAppendUnsub").checked = Boolean(s.appendUnsubscribe);
    document.getElementById("setUnsubText").value = s.unsubscribeText || "";
    document.getElementById("setAiMode").value = s.aiMode || "heuristic";
    document.getElementById("setGeminiModel").value = s.geminiModel || "gemini-2.5-flash";
    document.getElementById("setGeminiKey").value = s.geminiApiKey || "";
  }

  function saveSettingsFromForm() {
    state.settings = {
      companyName: document.getElementById("setCompanyName").value.trim() || "Export Company",
      senderName: document.getElementById("setSenderName").value.trim() || "Export Desk",
      senderEmail: document.getElementById("setSenderEmail").value.trim(),
      productFocus: document.getElementById("setProductFocus").value.trim() || "Singing Bowls & Home Decor",
      originCountry: document.getElementById("setOriginCountry").value.trim() || "India",
      defaultTargetCountry: document.getElementById("setDefaultTarget").value.trim() || "United States",
      signature: document.getElementById("setSignature").value,
      dailyLimit: Math.max(1, Number(document.getElementById("setDailyLimit").value) || 50),
      delaySeconds: 15,
      maxPdfMb: Math.max(1, Number(document.getElementById("setMaxPdfMb").value) || 5),
      appendUnsubscribe: document.getElementById("setAppendUnsub").checked,
      unsubscribeText: document.getElementById("setUnsubText").value.trim(),
      aiMode: document.getElementById("setAiMode").value,
      geminiModel: document.getElementById("setGeminiModel").value.trim() || "gemini-2.5-flash",
      geminiApiKey: document.getElementById("setGeminiKey").value.trim()
    };
    logActivity("Settings", "Updated company profile, Gmail limits, and AI settings.");
    saveState();
    showToast("Settings saved locally.");
  }

  // Brochure preview modal
  function openBrochureModal() {
    document.getElementById("brochureCompany").textContent = state.settings.companyName;
    document.getElementById("brochureSubtitle").textContent =
      `Direct Manufacturer & Exporter of ${state.settings.productFocus} from ${state.settings.originCountry} — Curated for International Importers, Wholesalers & Showrooms.`;
    document.getElementById("brochureContact").textContent = state.settings.senderEmail || "exports@artisansound-demo.example";
    document.getElementById("brochureModal").classList.add("open");
  }

  // Wire all DOM events
  function bindEvents() {
    // Sidebar nav & pipeline jump buttons
    document.querySelectorAll("#sidebarNav .nav-item").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });
    document.querySelectorAll("[data-jump]").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.jump));
    });

    // Mobile drawer
    document.getElementById("menuBtn").addEventListener("click", () => {
      document.getElementById("sidebar").classList.add("open");
      document.getElementById("sidebarBackdrop").classList.add("open");
    });
    document.getElementById("sidebarBackdrop").addEventListener("click", () => {
      document.getElementById("sidebar").classList.remove("open");
      document.getElementById("sidebarBackdrop").classList.remove("open");
    });

    // Topbar actions
    document.getElementById("topUploadCsvBtn").addEventListener("click", () => {
      document.getElementById("globalCsvInput").click();
    });
    document.getElementById("topNewCampaignBtn").addEventListener("click", () => switchView("campaign"));

    document.getElementById("globalCsvInput").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        importBuyersCsvText(String(reader.result || ""), file.name);
        switchView("buyers");
      };
      reader.readAsText(file);
      e.target.value = "";
    });

    // Overview quick actions & trend switch
    document.querySelectorAll("#trendRangeSwitch button").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#trendRangeSwitch button").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        trendRange = btn.dataset.range;
        renderTrendChart();
      });
    });
    document.getElementById("qaValidate").addEventListener("click", () => {
      runValidationAll();
      switchView("validation");
    });
    document.getElementById("qaClassify").addEventListener("click", () => {
      switchView("classify");
      runAiClassification();
    });
    document.getElementById("qaExportBuyers").addEventListener("click", exportBuyersCsv);
    document.getElementById("qaExportSent").addEventListener("click", exportSentCsv);

    // Discovery
    ["discProduct", "discCountry", "discCity", "discBuyerType"].forEach((id) => {
      document.getElementById(id).addEventListener("input", renderDiscovery);
      document.getElementById(id).addEventListener("change", renderDiscovery);
    });
    document.getElementById("addSampleBatchBtn").addEventListener("click", simulateDiscoveryBatch);
    document.getElementById("gotoExtractorFromDiscovery").addEventListener("click", () => switchView("buyers"));

    // Buyers & Extractor
    const csvDrop = document.getElementById("csvDropzone");
    csvDrop.addEventListener("click", () => document.getElementById("globalCsvInput").click());
    csvDrop.addEventListener("dragover", (e) => { e.preventDefault(); csvDrop.classList.add("dragover"); });
    csvDrop.addEventListener("dragleave", () => csvDrop.classList.remove("dragover"));
    csvDrop.addEventListener("drop", (e) => {
      e.preventDefault();
      csvDrop.classList.remove("dragover");
      const file = e.dataTransfer.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => importBuyersCsvText(String(reader.result || ""), file.name);
      reader.readAsText(file);
    });

    document.getElementById("downloadBuyersTemplateBtn").addEventListener("click", () => {
      const tpl = "contact_name,company_name,email,phone,website,country,city_state,source,buyer_type,notes\r\n" +
        "Jane Doe,Example Home Decor,jane@example-decor.com,+1 555 0100,https://example-decor.com,United States,\"Houston, TX\",Google Maps,Showroom,Wholesale prospect\r\n";
      downloadFile("buyers_template.csv", tpl, "text/csv;charset=utf-8");
    });
    document.getElementById("addBuyerOpenModalBtn").addEventListener("click", () => openBuyerModal(null));
    document.getElementById("runTextExtractBtn").addEventListener("click", extractFromRawText);
    document.getElementById("exportBuyersCsvBtn").addEventListener("click", exportBuyersCsv);

    ["buyerSearch", "filterCountry", "filterSource", "filterValidation", "filterClassification"].forEach((id) => {
      document.getElementById(id).addEventListener("input", renderBuyersTable);
      document.getElementById(id).addEventListener("change", renderBuyersTable);
    });

    document.querySelectorAll("thead th.sortable").forEach((th) => {
      th.addEventListener("click", () => {
        const f = th.dataset.sort;
        if (sortField === f) sortDir = sortDir === "asc" ? "desc" : "asc";
        else { sortField = f; sortDir = "asc"; }
        renderBuyersTable();
      });
    });

    document.getElementById("selectAllBuyers").addEventListener("change", (e) => {
      const cbs = document.querySelectorAll(".buyer-row-cb");
      cbs.forEach((cb) => {
        cb.checked = e.target.checked;
        if (e.target.checked) selectedBuyerIds.add(cb.dataset.id);
        else selectedBuyerIds.delete(cb.dataset.id);
      });
      document.getElementById("selectedCount").textContent = selectedBuyerIds.size;
      document.getElementById("deleteSelectedBtn").disabled = selectedBuyerIds.size === 0;
    });

    document.getElementById("deleteSelectedBtn").addEventListener("click", () => {
      if (!selectedBuyerIds.size) return;
      const n = selectedBuyerIds.size;
      state.buyers = state.buyers.filter((b) => !selectedBuyerIds.has(b.id));
      selectedBuyerIds.clear();
      document.getElementById("selectAllBuyers").checked = false;
      logActivity("Extract", `Deleted ${n} selected buyer record(s).`);
      saveState();
      renderCurrentView();
      showToast(`Deleted ${n} selected record(s).`, "amber");
    });

    // Validation
    document.querySelectorAll("#valFilterSwitch button").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#valFilterSwitch button").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        valFilter = btn.dataset.valfilter;
        renderValidation();
      });
    });
    document.getElementById("runValidationBtn").addEventListener("click", runValidationAll);

    // Classification
    document.querySelectorAll("#clsFilterSwitch button").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#clsFilterSwitch button").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        clsFilter = btn.dataset.clsfilter;
        renderClassification();
      });
    });
    document.getElementById("runClassifyBtn").addEventListener("click", runAiClassification);

    // Campaign & PDF
    ["campSubject", "campBody", "optSkipDuplicates", "optSkipSameDomain", "optOnlyBusiness", "optSkipInvalid", "optIncludePdf"].forEach((id) => {
      document.getElementById(id).addEventListener("input", renderCampaign);
      document.getElementById(id).addEventListener("change", renderCampaign);
    });
    document.getElementById("pdfDropzone").addEventListener("click", () => document.getElementById("pdfFileInput").click());
    document.getElementById("pdfFileInput").addEventListener("change", (e) => {
      const f = e.target.files[0];
      if (!f) return;
      attachedPdf = { name: f.name, sizeBytes: f.size, isCustom: true };
      renderCampaign();
      showToast(`Attached ${f.name} (${(f.size / (1024 * 1024)).toFixed(2)} MB).`);
      e.target.value = "";
    });
    document.getElementById("previewBrochureBtn").addEventListener("click", openBrochureModal);
    document.getElementById("openGmailDraftBtn").addEventListener("click", openGmailDraftForFirst);
    document.getElementById("exportMailMergeBtn").addEventListener("click", exportEligibleMailMerge);
    document.getElementById("launchCampaignBtn").addEventListener("click", launchSimulatedCampaign);

    // Dedupe & Sent Log
    document.getElementById("dupCheckInput").addEventListener("input", runLiveDupCheck);
    document.getElementById("autoDedupeBtn").addEventListener("click", autoRemoveExactDuplicates);
    document.getElementById("sentSearch").addEventListener("input", renderDedupeAndSentLog);
    document.getElementById("exportSentCsvBtn").addEventListener("click", exportSentCsv);
    document.getElementById("importSentCsvBtn").addEventListener("click", () => document.getElementById("sentCsvInput").click());
    document.getElementById("sentCsvInput").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const parsed = parseCsv(String(reader.result || ""));
        if (!parsed.length) {
          showToast("No valid rows found in sent_log.csv", "red");
          return;
        }
        parsed.forEach((row) => {
          state.sentLog.push({
            log_id: row.log_id || nextId("S", state.sentLog, "log_id"),
            sent_at: row.sent_at || new Date().toISOString(),
            contact_name: row.contact_name || "",
            company_name: row.company_name || "",
            email: row.email || "",
            domain: row.domain || extractDomain(row.email),
            country: row.country || "",
            subject: row.subject || "",
            pdf_attached: row.pdf_attached || "",
            status: row.status || "sent",
            mode: row.mode || "csv_import",
            notes: row.notes || ""
          });
        });
        logActivity("Track", `Imported ${parsed.length} rows into sent_log.csv.`);
        saveState();
        renderCurrentView();
        showToast(`Imported ${parsed.length} outreach log rows.`);
      };
      reader.readAsText(file);
      e.target.value = "";
    });

    // Settings
    document.getElementById("saveSettingsBtn").addEventListener("click", saveSettingsFromForm);
    document.getElementById("exportBackupBtn").addEventListener("click", () => {
      downloadFile("export_dashboard_backup.json", JSON.stringify(state, null, 2), "application/json");
      showToast("Downloaded workspace JSON backup.");
    });
    document.getElementById("resetDemoBtn").addEventListener("click", () => {
      state = clone(window.EXPORT_SEED_DATA);
      selectedBuyerIds.clear();
      saveState();
      renderCurrentView();
      showToast("Reset to default demo dataset.");
    });
    document.getElementById("clearAllDataBtn").addEventListener("click", () => {
      if (!confirm("Clear all buyer records from the dashboard? (You can restore demo data anytime.)")) return;
      state.buyers = [];
      selectedBuyerIds.clear();
      logActivity("Settings", "Cleared all records from buyers.csv workspace.");
      saveState();
      renderCurrentView();
      showToast("Cleared buyers list.", "amber");
    });

    // Modals
    document.getElementById("closeBuyerModal").addEventListener("click", () => document.getElementById("buyerModal").classList.remove("open"));
    document.getElementById("cancelBuyerModal").addEventListener("click", () => document.getElementById("buyerModal").classList.remove("open"));
    document.getElementById("saveBuyerBtn").addEventListener("click", saveBuyerFromModal);

    document.getElementById("closeBrochureModal").addEventListener("click", () => document.getElementById("brochureModal").classList.remove("open"));
    document.getElementById("closeBrochureBtn").addEventListener("click", () => document.getElementById("brochureModal").classList.remove("open"));
    document.getElementById("printBrochureBtn").addEventListener("click", () => {
      document.body.classList.add("printing-brochure");
      window.print();
      setTimeout(() => document.body.classList.remove("printing-brochure"), 300);
    });

    // Close modals on backdrop click
    ["buyerModal", "brochureModal"].forEach((id) => {
      document.getElementById(id).addEventListener("click", (e) => {
        if (e.target.id === id) e.target.classList.remove("open");
      });
    });
  }

  // Boot
  bindEvents();
  renderCurrentView();
})();
