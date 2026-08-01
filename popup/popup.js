/**
 * popup.js — UI controller for Gmail AI Cleaner
 *
 * HARD CONSTRAINT #3: This file NEVER calls fetch().
 * All network requests go through background.js via chrome.runtime.sendMessage.
 * The popup only sends messages to the background worker.
 */

// ═══════════════════════════════════════════════════════════
//  DOM REFERENCES
// ═══════════════════════════════════════════════════════════

const el = {
  authSection: document.getElementById("auth-section"),
  mainSection: document.getElementById("main-section"),
  loginBtn: document.getElementById("login-btn"),
  logoutBtn: document.getElementById("logout-btn"),
  scanBtn: document.getElementById("scan-btn"),
  undoBtn: document.getElementById("undo-btn"),
  lastScanTime: document.getElementById("last-scan-time"),
  scannedCount: document.getElementById("scanned-count"),
  labeledCount: document.getElementById("labeled-count"),
  archivedCount: document.getElementById("archived-count"),
  skippedCount: document.getElementById("skipped-count"),
  autoLabel: document.getElementById("auto-label"),
  autoArchive: document.getElementById("auto-archive"),
  llmKey: document.getElementById("llm-key"),
  llmModel: document.getElementById("llm-model"),
  labelThresh: document.getElementById("label-thresh"),
  labelThreshVal: document.getElementById("label-thresh-val"),
  archiveThresh: document.getElementById("archive-thresh"),
  archiveThreshVal: document.getElementById("archive-thresh-val"),
  tokensUsed: document.getElementById("tokens-used"),
  estCost: document.getElementById("est-cost"),
  scanHistory: document.getElementById("scan-history"),
  toast: document.getElementById("toast"),
  progressSection: document.getElementById("progress-section"),
  progressBar: document.getElementById("progress-bar"),
  progressText: document.getElementById("progress-text"),
  errorSection: document.getElementById("error-section"),
  errorList: document.getElementById("error-list"),
  dismissErrors: document.getElementById("dismiss-errors"),
  themeToggle: document.getElementById("theme-toggle"),
  themeIcon: document.getElementById("theme-icon"),
  confirmModal: document.getElementById("confirm-modal"),
  confirmText: document.getElementById("confirm-text"),
  confirmOk: document.getElementById("confirm-ok"),
  confirmCancel: document.getElementById("confirm-cancel"),
};

// Keep-alive port for service worker (fixes X1)
let keepAlivePort = null;

// Pending confirm callback (for modal)
let pendingConfirm = null;

// ═══════════════════════════════════════════════════════════
//  MESSAGE HELPER (sends to background.js — never fetches directly)
// ═══════════════════════════════════════════════════════════

/**
 * Send a message to the background worker.
 * @param {string} type - message type
 * @param {Object} data - payload
 * @returns {Promise<Object>} response from background
 */
function sendToBackground(type, data = {}) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ type, data }, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve(response);
      }
    });
  });
}

/**
 * Listen for scan progress updates from background.
 */
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === "scanProgress") {
    updateProgress(message.done, message.total);
  }
});

// ═══════════════════════════════════════════════════════════
//  KEEP-ALIVE (fixes X1: service worker termination during scan)
// ═══════════════════════════════════════════════════════════

function startKeepAlive() {
  if (!keepAlivePort) {
    keepAlivePort = chrome.runtime.connect({ name: "keepalive" });
  }
}

function stopKeepAlive() {
  if (keepAlivePort) {
    keepAlivePort.disconnect();
    keepAlivePort = null;
  }
}

// ═══════════════════════════════════════════════════════════
//  TOAST NOTIFICATIONS
// ═══════════════════════════════════════════════════════════

function showToast(message, duration = 3000) {
  el.toast.textContent = message;
  el.toast.classList.remove("hidden");
  setTimeout(() => el.toast.classList.add("hidden"), duration);
}

// ═══════════════════════════════════════════════════════════
//  CONFIRMATION MODAL (fixes U7: auto-archive confirmation)
// ═══════════════════════════════════════════════════════════

function showConfirm(text) {
  return new Promise((resolve) => {
    el.confirmText.textContent = text;
    el.confirmModal.classList.remove("hidden");
    pendingConfirm = resolve;

    const onOk = () => {
      cleanup();
      resolve(true);
    };
    const onCancel = () => {
      cleanup();
      resolve(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") onCancel();
      else if (e.key === "Enter") onOk();
    };

    function cleanup() {
      el.confirmModal.classList.add("hidden");
      el.confirmOk.removeEventListener("click", onOk);
      el.confirmCancel.removeEventListener("click", onCancel);
      document.removeEventListener("keydown", onKey);
      pendingConfirm = null;
    }

    el.confirmOk.addEventListener("click", onOk);
    el.confirmCancel.addEventListener("click", onCancel);
    document.addEventListener("keydown", onKey);
  });
}

// ═══════════════════════════════════════════════════════════
//  PROGRESS BAR (fixes U1: no scan progress indicator)
// ═══════════════════════════════════════════════════════════

function showProgress() {
  el.progressSection.classList.remove("hidden");
  updateProgress(0, 0);
}

function updateProgress(done, total) {
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  el.progressBar.style.width = pct + "%";
  el.progressText.textContent = `Scanning ${done}/${total}...`;
}

function hideProgress() {
  el.progressSection.classList.add("hidden");
}

// ═══════════════════════════════════════════════════════════
//  ERROR DISPLAY (fixes U3: errors only in toast, easy to miss)
// ═══════════════════════════════════════════════════════════

function showErrors(errors) {
  if (!errors || !errors.length) return;
  el.errorList.innerHTML = "";
  for (const err of errors.slice(0, 10)) {
    const li = document.createElement("li");
    li.textContent = err;
    el.errorList.appendChild(li);
  }
  el.errorSection.classList.remove("hidden");
}

function hideErrors() {
  el.errorSection.classList.add("hidden");
  el.errorList.innerHTML = "";
}

// ═══════════════════════════════════════════════════════════
//  DARK MODE (fixes F8: no dark theme)
// ═══════════════════════════════════════════════════════════

async function loadTheme() {
  const settings = await sendToBackground("getSettings").catch(() => ({}));
  const dark = settings.darkMode || false;
  applyTheme(dark);
}

function applyTheme(dark) {
  if (dark) {
    document.body.classList.add("dark");
    el.themeIcon.textContent = "☀️";
  } else {
    document.body.classList.remove("dark");
    el.themeIcon.textContent = "🌙";
  }
}

async function toggleTheme() {
  const dark = !document.body.classList.contains("dark");
  applyTheme(dark);
  await saveSetting("darkMode", dark);
}

// ═══════════════════════════════════════════════════════════
//  SETTINGS MANAGEMENT
// ═══════════════════════════════════════════════════════════

/**
 * Load settings from background and populate UI.
 */
async function loadSettingsToUI() {
  try {
    const settings = await sendToBackground("getSettings");

    // Toggle switches
    el.autoLabel.checked = settings.autoLabelEnabled || false;
    el.autoArchive.checked = settings.autoArchiveEnabled || false;

    // LLM config
    el.llmKey.value = settings.llmApiKey || "";
    el.llmModel.value = settings.llmModel || "gpt-4o-mini";

    // Confidence thresholds
    const labelThresh = settings.labelConfidence ?? 0.7;
    const archiveThresh = settings.archiveConfidence ?? 0.8;
    el.labelThresh.value = labelThresh;
    el.labelThreshVal.textContent = labelThresh.toFixed(2);
    el.archiveThresh.value = archiveThresh;
    el.archiveThreshVal.textContent = archiveThresh.toFixed(2);

    // Token budget
    const budget = settings.tokenBudget || {};
    el.tokensUsed.textContent = (budget.used || 0).toLocaleString();
    el.estCost.textContent = "$" + (budget.estimatedCost || 0).toFixed(4);

    // Theme
    applyTheme(settings.darkMode || false);

    // Show main section if logged in
    if (settings.gmailToken) {
      el.authSection.classList.add("hidden");
      el.mainSection.classList.remove("hidden");
    }

    // Load scan history
    await loadScanHistory();

    // Load token budget
    await loadTokenBudget();
  } catch (e) {
    showToast("Failed to load settings: " + e.message);
  }
}

/**
 * Save a single setting when user changes it.
 * @param {string} key
 * @param {any} value
 */
async function saveSetting(key, value) {
  try {
    const settings = await sendToBackground("getSettings");
    settings[key] = value;
    await sendToBackground("saveSettings", { settings });
  } catch (e) {
    showToast("Save failed: " + e.message);
  }
}

/**
 * Load and display scan history.
 */
async function loadScanHistory() {
  try {
    const resp = await sendToBackground("getScanHistory");
    if (!resp?.success || !resp.history?.length) {
      el.scanHistory.innerHTML = '<p class="hint">No scans yet.</p>';
      return;
    }
    el.scanHistory.innerHTML = "";
    for (const entry of resp.history.slice(0, 10)) {
      const div = document.createElement("div");
      div.className = "history-entry";
      const date = new Date(entry.timestamp).toLocaleString();
      const cats = Object.entries(entry.classified || {})
        .map(([k, v]) => `${k}:${v}`)
        .join(", ");
      div.innerHTML = `
        <div class="hist-date">${date}${entry.undone ? " (undone)" : ""}</div>
        <div class="hist-stats">📊 ${entry.scanned} scanned, 🏷️ ${entry.labeled} labeled, 📦 ${entry.archived} archived</div>
        ${cats ? `<div class="hist-cats">${cats}</div>` : ""}
      `;
      el.scanHistory.appendChild(div);
    }
  } catch {
    el.scanHistory.innerHTML = '<p class="hint">No scans yet.</p>';
  }
}

/**
 * Load and display token budget.
 */
async function loadTokenBudget() {
  try {
    const resp = await sendToBackground("getTokenBudget");
    if (resp?.success && resp.budget) {
      el.tokensUsed.textContent = (resp.budget.used || 0).toLocaleString();
      el.estCost.textContent = "$" + (resp.budget.estimatedCost || 0).toFixed(4);
    }
  } catch {
    // non-critical
  }
}

// ═══════════════════════════════════════════════════════════
//  EVENT LISTENERS
// ═══════════════════════════════════════════════════════════

// Login
el.loginBtn.addEventListener("click", async () => {
  el.loginBtn.textContent = "Connecting...";
  el.loginBtn.classList.add("loading");
  try {
    const response = await sendToBackground("login");
    if (response?.success) {
      showToast("✅ Gmail connected!");
      loadSettingsToUI();
    } else {
      showToast("❌ " + (response?.error || "Login failed"));
    }
  } catch (e) {
    showToast("❌ " + e.message);
  } finally {
    el.loginBtn.textContent = "Connect Gmail";
    el.loginBtn.classList.remove("loading");
  }
});

// Logout
el.logoutBtn.addEventListener("click", async () => {
  try {
    await sendToBackground("logout");
    el.mainSection.classList.add("hidden");
    el.authSection.classList.remove("hidden");
    showToast("Disconnected");
  } catch (e) {
    showToast("Logout failed: " + e.message);
  }
});

// Scan
el.scanBtn.addEventListener("click", async () => {
  // Confirm before scan if auto-archive is ON (fixes U7)
  if (el.autoArchive.checked) {
    const confirmed = await showConfirm(
      "Auto-Archive is ON. This will remove newsletters/promotions from your inbox. Continue?"
    );
    if (!confirmed) return;
  }

  el.scanBtn.textContent = "Scanning...";
  el.scanBtn.classList.add("scanning");
  el.scanBtn.disabled = true;
  el.undoBtn.classList.add("hidden");
  hideErrors();
  showProgress();
  startKeepAlive();

  try {
    const results = await sendToBackground("scan");
    if (results) {
      el.scannedCount.textContent = results.scanned || 0;
      el.labeledCount.textContent = results.labeled || 0;
      el.archivedCount.textContent = results.archived || 0;
      el.skippedCount.textContent = results.skipped || 0;
      el.lastScanTime.textContent = new Date().toLocaleTimeString();

      // Show undo button if actions were taken
      if (results.actions && results.actions.length > 0) {
        el.undoBtn.classList.remove("hidden");
      }

      // Show errors persistently
      if (results.errors && results.errors.length > 0) {
        showErrors(results.errors);
      }

      // Update token budget display
      if (results.tokenUsage) {
        el.tokensUsed.textContent = results.tokenUsage.used.toLocaleString();
        el.estCost.textContent = "$" + results.tokenUsage.estimatedCost.toFixed(4);
      }

      const breakdown = Object.entries(results.classified || {})
        .map(([k, v]) => `${k}: ${v}`)
        .join(", ");
      showToast(`✅ Scanned ${results.scanned} emails. ${breakdown}`, 5000);

      // Refresh scan history
      await loadScanHistory();
    } else {
      showToast("❌ Scan failed");
    }
  } catch (e) {
    showToast("❌ " + e.message);
  } finally {
    el.scanBtn.textContent = "🔍 Scan Inbox";
    el.scanBtn.classList.remove("scanning");
    el.scanBtn.disabled = false;
    hideProgress();
    stopKeepAlive();
  }
});

// Undo Last Scan (fixes F5/E7)
el.undoBtn.addEventListener("click", async () => {
  el.undoBtn.disabled = true;
  el.undoBtn.textContent = "Undoing...";
  try {
    const result = await sendToBackground("undoLastScan");
    if (result.undone > 0) {
      showToast(`✅ Undid ${result.undone} actions`);
      el.undoBtn.classList.add("hidden");
      await loadScanHistory();
    } else if (result.errors?.length) {
      showToast("❌ " + result.errors[0]);
    } else {
      showToast("Nothing to undo");
    }
  } catch (e) {
    showToast("❌ " + e.message);
  } finally {
    el.undoBtn.disabled = false;
    el.undoBtn.textContent = "↩️ Undo Last Scan";
  }
});

// Dismiss errors
el.dismissErrors.addEventListener("click", hideErrors);

// Theme toggle
el.themeToggle.addEventListener("click", toggleTheme);

// Toggle: Auto-Label (OFF by default — Hard Constraint #5)
el.autoLabel.addEventListener("change", () => {
  saveSetting("autoLabelEnabled", el.autoLabel.checked);
  showToast(el.autoLabel.checked ? "Auto-Label ON" : "Auto-Label OFF");
});

// Toggle: Auto-Archive (OFF by default — Hard Constraint #5)
el.autoArchive.addEventListener("change", () => {
  saveSetting("autoArchiveEnabled", el.autoArchive.checked);
  showToast(el.autoArchive.checked ? "Auto-Archive ON" : "Auto-Archive OFF");
});

// Confidence threshold sliders (fixes F6)
el.labelThresh.addEventListener("input", () => {
  el.labelThreshVal.textContent = parseFloat(el.labelThresh.value).toFixed(2);
});
el.labelThresh.addEventListener("change", () => {
  saveSetting("labelConfidence", parseFloat(el.labelThresh.value));
});
el.archiveThresh.addEventListener("input", () => {
  el.archiveThreshVal.textContent = parseFloat(el.archiveThresh.value).toFixed(2);
});
el.archiveThresh.addEventListener("change", () => {
  saveSetting("archiveConfidence", parseFloat(el.archiveThresh.value));
});

// LLM Key (saves on blur)
el.llmKey.addEventListener("blur", () => {
  saveSetting("llmApiKey", el.llmKey.value);
  showToast("API Key saved (encrypted)");
});

// LLM Model (saves on blur)
el.llmModel.addEventListener("blur", () => {
  saveSetting("llmModel", el.llmModel.value);
});

// ═══════════════════════════════════════════════════════════
//  INIT
// ═══════════════════════════════════════════════════════════

document.addEventListener("DOMContentLoaded", loadSettingsToUI);
