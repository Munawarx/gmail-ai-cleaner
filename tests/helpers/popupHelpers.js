/**
 * tests/helpers/popupHelpers.js
 *
 * Pure helpers extracted from popup/popup.js for unit testing.
 * Keep in sync with popup/popup.js.
 */

// ────────────────────────────────────────────────────────────
// computeProgressPercent — used by updateProgress
// ────────────────────────────────────────────────────────────
function computeProgressPercent(done, total) {
  if (!total || total <= 0) return 0;
  if (done < 0) return 0;
  if (done > total) return 100;
  return Math.round((done / total) * 100);
}

// ────────────────────────────────────────────────────────────
// formatProgressText — used by updateProgress
// ────────────────────────────────────────────────────────────
function formatProgressText(done, total) {
  return `Scanning ${done}/${total}...`;
}

// ────────────────────────────────────────────────────────────
// clampErrors — showErrors limits to 10
// ────────────────────────────────────────────────────────────
function clampErrors(errors, max = 10) {
  if (!Array.isArray(errors)) return [];
  return errors.slice(0, max);
}

// ────────────────────────────────────────────────────────────
// shouldApplyDarkMode — pure logic for theme toggle
// ────────────────────────────────────────────────────────────
function shouldApplyDarkMode(settings) {
  if (!settings || typeof settings !== "object") return false;
  return Boolean(settings.darkMode);
}

// ────────────────────────────────────────────────────────────
// buildScanHistoryItem — pure transform for history rows
// ────────────────────────────────────────────────────────────
function buildScanHistoryItem(entry) {
  if (!entry || typeof entry !== "object") return null;
  const date = entry.timestamp ? new Date(entry.timestamp) : new Date();
  return {
    when: date.toLocaleString(),
    scanned: entry.scanned || 0,
    labeled: entry.labeled || 0,
    archived: entry.archived || 0,
    errors: entry.errors || 0,
    durationMs: entry.durationMs || 0,
  };
}

// ────────────────────────────────────────────────────────────
// isValidConfidence — slider value in [0,1]
// ────────────────────────────────────────────────────────────
function isValidConfidence(value) {
  const n = Number(value);
  if (isNaN(n)) return false;
  return n >= 0 && n <= 1;
}

// ────────────────────────────────────────────────────────────
// categorizeScannedEmail — apply display formatting
// ────────────────────────────────────────────────────────────
function categorizeForDisplay(category) {
  if (!category) return "Uncategorized";
  const map = {
    newsletter: "Newsletter",
    promotion: "Promotion",
    notification: "Notification",
    personal: "Personal",
    work: "Work",
    receipt: "Receipt",
    uncategorized: "Uncategorized",
  };
  return map[category] || category.charAt(0).toUpperCase() + category.slice(1);
}

module.exports = {
  computeProgressPercent,
  formatProgressText,
  clampErrors,
  shouldApplyDarkMode,
  buildScanHistoryItem,
  isValidConfidence,
  categorizeForDisplay,
};