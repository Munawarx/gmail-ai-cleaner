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
  lastScanTime: document.getElementById("last-scan-time"),
  scannedCount: document.getElementById("scanned-count"),
  labeledCount: document.getElementById("labeled-count"),
  archivedCount: document.getElementById("archived-count"),
  autoLabel: document.getElementById("auto-label"),
  autoArchive: document.getElementById("auto-archive"),
  llmKey: document.getElementById("llm-key"),
  llmModel: document.getElementById("llm-model"),
  toast: document.getElementById("toast"),
};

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

// ═══════════════════════════════════════════════════════════
//  TOAST NOTIFICATIONS
// ═══════════════════════════════════════════════════════════

function showToast(message, duration = 3000) {
  el.toast.textContent = message;
  el.toast.classList.remove("hidden");
  setTimeout(() => el.toast.classList.add("hidden"), duration);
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

    // Show main section if logged in
    if (settings.gmailToken) {
      el.authSection.classList.add("hidden");
      el.mainSection.classList.remove("hidden");
    }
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
  el.scanBtn.textContent = "Scanning...";
  el.scanBtn.classList.add("scanning");
  try {
    const results = await sendToBackground("scan");
    if (results) {
      el.scannedCount.textContent = results.scanned || 0;
      el.labeledCount.textContent = results.labeled || 0;
      el.archivedCount.textContent = results.archived || 0;
      el.lastScanTime.textContent = new Date().toLocaleTimeString();

      const breakdown = Object.entries(results.classified || {})
        .map(([k, v]) => `${k}: ${v}`)
        .join(", ");
      showToast(`✅ Scanned ${results.scanned} emails. ${breakdown}`, 5000);
    } else {
      showToast("❌ Scan failed");
    }
  } catch (e) {
    showToast("❌ " + e.message);
  } finally {
    el.scanBtn.textContent = "🔍 Scan Inbox";
    el.scanBtn.classList.remove("scanning");
  }
});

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

// LLM Key (saves on blur)
el.llmKey.addEventListener("blur", () => {
  saveSetting("llmApiKey", el.llmKey.value);
  showToast("API Key saved locally");
});

// LLM Model (saves on blur)
el.llmModel.addEventListener("blur", () => {
  saveSetting("llmModel", el.llmModel.value);
});

// ═════════════════════════bones══════════════════════════════
//  INIT
// ═══════════════════════════════════════════════════════════

document.addEventListener("DOMContentLoaded", loadSettingsToUI);
