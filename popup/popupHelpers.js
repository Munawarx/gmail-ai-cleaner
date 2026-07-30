/**
 * popupHelpers.js — Pure, testable helper functions for the Gmail AI Cleaner popup.
 *
 * HARD CONSTRAINT #3-safe: this file contains NO network calls and NO DOM/chrome.*
 * references, so it can be unit-tested in Node without a browser. It is exposed as
 * the global `PopupHelpers` for the popup (classic <script>, no bundler) and also
 * exported via module.exports for Node test runs.
 *
 * ANTI-HALLUCINATION: these functions only re-implement logic already present
 * inline in popup.js (e.g. the classification breakdown formatter). No new
 * behavior, no new data flow.
 */

(function (global) {
  "use strict";

  /**
   * Format the classification breakdown into a human-readable summary string.
   * @param {Object} classified - map of category -> count
   * @returns {string} e.g. "newsletter: 3, promotion: 2" or "" if empty/undefined
   */
  function formatClassificationBreakdown(classified) {
    const map =
      classified && typeof classified === "object" ? classified : {};
    return Object.entries(map)
      .map(([k, v]) => `${k}: ${v}`)
      .join(", ");
  }

  /**
   * Merge user-stored settings over defaults (shallow).
   * Mimics background.js loadSettings merge semantics.
   * @param {Object} defaults
   * @param {Object} stored
   * @returns {Object}
   */
  function mergeSettings(defaults, stored) {
    return { ...(defaults || {}), ...(stored || {}) };
  }

  /**
   * Normalize scan results so consumers never hit undefined/null.
   * @param {Object} results
   * @returns {Object} with numeric counts and arrays/objects guaranteed
   */
  function sanitizeScanResults(results) {
    const num = (v) => {
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 ? n : 0;
    };
    const r = results || {};
    return {
      scanned: num(r.scanned),
      labeled: num(r.labeled),
      archived: num(r.archived),
      classified:
        r.classified && typeof r.classified === "object" ? r.classified : {},
      errors: Array.isArray(r.errors) ? r.errors : [],
    };
  }

  /**
   * Coerce an arbitrary value to a boolean (checkbox-safe).
   * @param {*} value
   * @returns {boolean}
   */
  function coerceBool(value) {
    return (
      value === true ||
      value === "true" ||
      value === 1 ||
      value === "1"
    );
  }

  const helpers = {
    formatClassificationBreakdown,
    mergeSettings,
    sanitizeScanResults,
    coerceBool,
  };

  // Browser global (popup.js uses PopupHelpers.*)
  global.PopupHelpers = helpers;
  // Node export (popup.test.js uses require)
  if (typeof module !== "undefined" && module.exports) {
    module.exports = helpers;
  }
})(typeof window !== "undefined" ? window : globalThis);
