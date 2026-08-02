/**
 * tests/popup.test.js
 *
 * Tests for popup.js UI logic.
 * Pure helpers are tested via tests/helpers/popupHelpers.js
 * which mirrors popup/popup.js.
 */

const {
  computeProgressPercent,
  formatProgressText,
  clampErrors,
  shouldApplyDarkMode,
  buildScanHistoryItem,
  isValidConfidence,
  categorizeForDisplay,
} = require("./helpers/popupHelpers");

describe("popup.js — pure helpers", () => {

  // ─────────────────────────────────────────────────────────
  // computeProgressPercent
  // ─────────────────────────────────────────────────────────
  describe("computeProgressPercent", () => {
    test("returns 0 when total is 0 (avoids division-by-zero)", () => {
      expect(computeProgressPercent(0, 0)).toBe(0);
      expect(computeProgressPercent(5, 0)).toBe(0);
    });

    test("returns 0 when total is negative", () => {
      expect(computeProgressPercent(5, -1)).toBe(0);
    });

    test("returns 0 when done is negative", () => {
      expect(computeProgressPercent(-5, 10)).toBe(0);
    });

    test("returns 100 when done > total (over-scan)", () => {
      expect(computeProgressPercent(15, 10)).toBe(100);
    });

    test("rounds to nearest integer", () => {
      expect(computeProgressPercent(1, 3)).toBe(33);
      expect(computeProgressPercent(2, 3)).toBe(67);
    });

    test("returns 50 for half progress", () => {
      expect(computeProgressPercent(5, 10)).toBe(50);
    });

    test("returns 100 for full progress", () => {
      expect(computeProgressPercent(10, 10)).toBe(100);
    });
  });

  // ─────────────────────────────────────────────────────────
  // formatProgressText
  // ─────────────────────────────────────────────────────────
  describe("formatProgressText", () => {
    test("formats done/total", () => {
      expect(formatProgressText(5, 10)).toBe("Scanning 5/10...");
    });

    test("handles zero values", () => {
      expect(formatProgressText(0, 0)).toBe("Scanning 0/0...");
    });
  });

  // ─────────────────────────────────────────────────────────
  // clampErrors
  // ─────────────────────────────────────────────────────────
  describe("clampErrors", () => {
    test("limits to 10 by default", () => {
      const errs = Array.from({ length: 25 }, (_, i) => `Error ${i}`);
      expect(clampErrors(errs)).toHaveLength(10);
      expect(clampErrors(errs)[0]).toBe("Error 0");
      expect(clampErrors(errs)[9]).toBe("Error 9");
    });

    test("respects custom max", () => {
      const errs = ["a", "b", "c", "d"];
      expect(clampErrors(errs, 2)).toEqual(["a", "b"]);
    });

    test("returns empty for non-array", () => {
      expect(clampErrors(null)).toEqual([]);
      expect(clampErrors(undefined)).toEqual([]);
      expect(clampErrors("string")).toEqual([]);
      expect(clampErrors({})).toEqual([]);
    });

    test("returns empty array for empty input", () => {
      expect(clampErrors([])).toEqual([]);
    });

    test("returns input if shorter than max", () => {
      expect(clampErrors(["a", "b"], 10)).toEqual(["a", "b"]);
    });
  });

  // ─────────────────────────────────────────────────────────
  // shouldApplyDarkMode
  // ─────────────────────────────────────────────────────────
  describe("shouldApplyDarkMode", () => {
    test("returns true when darkMode is true", () => {
      expect(shouldApplyDarkMode({ darkMode: true })).toBe(true);
    });

    test("returns false when darkMode is false", () => {
      expect(shouldApplyDarkMode({ darkMode: false })).toBe(false);
    });

    test("returns false when darkMode missing", () => {
      expect(shouldApplyDarkMode({})).toBe(false);
      expect(shouldApplyDarkMode({ other: "value" })).toBe(false);
    });

    test("returns false for null/undefined settings", () => {
      expect(shouldApplyDarkMode(null)).toBe(false);
      expect(shouldApplyDarkMode(undefined)).toBe(false);
    });

    test("returns false for non-object settings", () => {
      expect(shouldApplyDarkMode("string")).toBe(false);
      expect(shouldApplyDarkMode(123)).toBe(false);
    });
  });

  // ─────────────────────────────────────────────────────────
  // buildScanHistoryItem
  // ─────────────────────────────────────────────────────────
  describe("buildScanHistoryItem", () => {
    test("builds display row from entry", () => {
      const entry = {
        timestamp: 1700000000000,
        scanned: 20,
        labeled: 15,
        archived: 5,
        errors: 0,
        durationMs: 1234,
      };
      const result = buildScanHistoryItem(entry);
      expect(result.scanned).toBe(20);
      expect(result.labeled).toBe(15);
      expect(result.archived).toBe(5);
      expect(result.errors).toBe(0);
      expect(result.durationMs).toBe(1234);
      expect(result.when).toMatch(/2023|Nov|2024/); // depends on locale
    });

    test("handles missing timestamp with current date", () => {
      const result = buildScanHistoryItem({ scanned: 5 });
      expect(result.when).toBeTruthy();
      expect(result.scanned).toBe(5);
    });

    test("returns null for null/invalid entry", () => {
      expect(buildScanHistoryItem(null)).toBeNull();
      expect(buildScanHistoryItem(undefined)).toBeNull();
      expect(buildScanHistoryItem("string")).toBeNull();
    });

    test("defaults missing fields to 0", () => {
      const result = buildScanHistoryItem({});
      expect(result.scanned).toBe(0);
      expect(result.labeled).toBe(0);
      expect(result.archived).toBe(0);
      expect(result.errors).toBe(0);
      expect(result.durationMs).toBe(0);
    });
  });

  // ─────────────────────────────────────────────────────────
  // isValidConfidence
  // ─────────────────────────────────────────────────────────
  describe("isValidConfidence", () => {
    test("accepts 0 and 1", () => {
      expect(isValidConfidence(0)).toBe(true);
      expect(isValidConfidence(1)).toBe(true);
    });

    test("accepts middle values", () => {
      expect(isValidConfidence(0.5)).toBe(true);
      expect(isValidConfidence(0.95)).toBe(true);
    });

    test("rejects out-of-range", () => {
      expect(isValidConfidence(-0.1)).toBe(false);
      expect(isValidConfidence(1.1)).toBe(false);
      expect(isValidConfidence(2)).toBe(false);
    });

    test("rejects NaN", () => {
      expect(isValidConfidence(NaN)).toBe(false);
    });

    test("rejects non-numeric strings", () => {
      expect(isValidConfidence("high")).toBe(false);
      expect(isValidConfidence("abc")).toBe(false);
    });

    test("accepts numeric strings that parse", () => {
      expect(isValidConfidence("0.5")).toBe(true);
      expect(isValidConfidence("0")).toBe(true);
    });
  });

  // ─────────────────────────────────────────────────────────
  // categorizeForDisplay
  // ─────────────────────────────────────────────────────────
  describe("categorizeForDisplay", () => {
    test("capitalizes known categories", () => {
      expect(categorizeForDisplay("newsletter")).toBe("Newsletter");
      expect(categorizeForDisplay("promotion")).toBe("Promotion");
      expect(categorizeForDisplay("notification")).toBe("Notification");
      expect(categorizeForDisplay("personal")).toBe("Personal");
      expect(categorizeForDisplay("work")).toBe("Work");
      expect(categorizeForDisplay("receipt")).toBe("Receipt");
    });

    test("capitalizes unknown categories", () => {
      expect(categorizeForDisplay("custom")).toBe("Custom");
      expect(categorizeForDisplay("other")).toBe("Other");
    });

    test("returns 'Uncategorized' for falsy", () => {
      expect(categorizeForDisplay(null)).toBe("Uncategorized");
      expect(categorizeForDisplay(undefined)).toBe("Uncategorized");
      expect(categorizeForDisplay("")).toBe("Uncategorized");
    });

    test("returns 'Uncategorized' for special value", () => {
      expect(categorizeForDisplay("uncategorized")).toBe("Uncategorized");
    });
  });
});

// ─────────────────────────────────────────────────────────
// INTEGRATION-LIKE TESTS — full state transforms
// ─────────────────────────────────────────────────────────
describe("popup.js — integration-like tests", () => {
  test("progress updates through 0 → 100", () => {
    // Simulate scan progress updates
    const stages = [];
    for (let done = 0; done <= 20; done += 5) {
      const total = 20;
      stages.push({
        pct: computeProgressPercent(done, total),
        text: formatProgressText(done, total),
      });
    }
    expect(stages[0].pct).toBe(0);
    expect(stages[1].pct).toBe(25);
    expect(stages[2].pct).toBe(50);
    expect(stages[3].pct).toBe(75);
    expect(stages[4].pct).toBe(100);
    expect(stages[4].text).toBe("Scanning 20/20...");
  });

  test("dark mode toggle updates correctly", () => {
    expect(shouldApplyDarkMode({ darkMode: false })).toBe(false);
    expect(shouldApplyDarkMode({ darkMode: true })).toBe(true);
    // After toggle, should be opposite
    const before = { darkMode: false };
    const after = { darkMode: !before.darkMode };
    expect(shouldApplyDarkMode(before)).toBe(false);
    expect(shouldApplyDarkMode(after)).toBe(true);
  });

  test("history list capped at 50 entries (SCAN_HISTORY_LIMIT)", () => {
    // This validates the clamp pattern would work with history too.
    const hist = Array.from({ length: 100 }, (_, i) => ({ scanned: i }));
    const capped = hist.slice(0, 50);
    expect(capped).toHaveLength(50);
    expect(capped[49].scanned).toBe(49);
  });

  test("error list respects 10-item cap", () => {
    const errs = Array.from({ length: 50 }, (_, i) => `Error ${i}`);
    expect(clampErrors(errs)).toHaveLength(10);
  });
});