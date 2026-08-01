/**
 * tests/background.test.js
 *
 * Tests for background.js service worker.
 * Pure helpers are tested via tests/helpers/backgroundHelpers.js
 * which mirrors background.js.
 */

const {
  sanitizeHeader,
  validateLLMResponse,
  extractHeaders,
  deepMerge,
  safeJsonParse,
  isSafeCategory,
  formatEmailForLLM,
  VALID_CATEGORIES_DEFAULT,
  MAX_HEADER_LENGTH,
} = require("./helpers/backgroundHelpers");

describe("background.js — pure helpers", () => {

  // ─────────────────────────────────────────────────────────
  // sanitizeHeader
  // ─────────────────────────────────────────────────────────
  describe("sanitizeHeader", () => {
    test("returns empty string for falsy input", () => {
      expect(sanitizeHeader("")).toBe("");
      expect(sanitizeHeader(null)).toBe("");
      expect(sanitizeHeader(undefined)).toBe("");
    });

    test("preserves normal text", () => {
      expect(sanitizeHeader("From: alice@example.com"))
        .toBe("From: alice@example.com");
    });

    test(`truncates to MAX_HEADER_LENGTH (${MAX_HEADER_LENGTH})`, () => {
      const long = "x".repeat(2000);
      const result = sanitizeHeader(long);
      expect(result.length).toBe(MAX_HEADER_LENGTH);
    });
  });

  // ─────────────────────────────────────────────────────────
  // extractHeaders
  // ─────────────────────────────────────────────────────────
  describe("extractHeaders", () => {
    test("extracts From/Subject/Date from Gmail payload", () => {
      const msg = {
        payload: {
          headers: [
            { name: "From", value: "alice@example.com" },
            { name: "Subject", value: "Hello" },
            { name: "Date", value: "Mon, 1 Jan 2026 10:00:00 +0000" },
          ],
        },
      };
      const result = extractHeaders(msg);
      expect(result.from).toBe("alice@example.com");
      expect(result.subject).toBe("Hello");
      expect(result.date).toBe("Mon, 1 Jan 2026 10:00:00 +0000");
    });

    test("is case-insensitive for header names", () => {
      const msg = {
        payload: {
          headers: [
            { name: "FROM", value: "a@b.com" },
            { name: "subject", value: "S" },
          ],
        },
      };
      const result = extractHeaders(msg);
      expect(result.from).toBe("a@b.com");
      expect(result.subject).toBe("S");
    });

    test("returns empty object for missing/null payload", () => {
      expect(extractHeaders(null)).toEqual({ from: "", subject: "", date: "" });
      expect(extractHeaders({})).toEqual({ from: "", subject: "", date: "" });
      expect(extractHeaders({ payload: {} }))
        .toEqual({ from: "", subject: "", date: "" });
    });

    test("returns empty strings for missing headers", () => {
      const msg = { payload: { headers: [{ name: "X-Other", value: "x" }] } };
      const result = extractHeaders(msg);
      expect(result.from).toBe("");
      expect(result.subject).toBe("");
      expect(result.date).toBe("");
    });
  });

  // ─────────────────────────────────────────────────────────
  // validateLLMResponse
  // ─────────────────────────────────────────────────────────
  describe("validateLLMResponse", () => {
    test("accepts valid category + confidence", () => {
      const result = validateLLMResponse({ category: "newsletter", confidence: 0.9 });
      expect(result).toEqual({ category: "newsletter", confidence: 0.9 });
    });

    test("rejects invalid category → uncategorized", () => {
      const result = validateLLMResponse({ category: "delete-all", confidence: 0.9 });
      expect(result.category).toBe("uncategorized");
    });

    test("clamps confidence > 1 to 1", () => {
      const result = validateLLMResponse({ category: "newsletter", confidence: 1.5 });
      expect(result.confidence).toBe(1);
    });

    test("clamps confidence < 0 to 0", () => {
      const result = validateLLMResponse({ category: "newsletter", confidence: -0.5 });
      expect(result.confidence).toBe(0);
    });

    test("returns 0 for non-numeric confidence", () => {
      const result = validateLLMResponse({ category: "newsletter", confidence: "high" });
      expect(result.confidence).toBe(0);
    });

    test("returns uncategorized + 0 for null/non-object", () => {
      expect(validateLLMResponse(null)).toEqual({ category: "uncategorized", confidence: 0 });
      expect(validateLLMResponse("string")).toEqual({ category: "uncategorized", confidence: 0 });
      expect(validateLLMResponse(undefined)).toEqual({ category: "uncategorized", confidence: 0 });
    });

    test("uses custom validCategories list", () => {
      const result = validateLLMResponse(
        { category: "custom", confidence: 0.5 },
        ["custom", "other"]
      );
      expect(result.category).toBe("custom");
    });
  });

  // ─────────────────────────────────────────────────────────
  // deepMerge
  // ─────────────────────────────────────────────────────────
  describe("deepMerge", () => {
    test("merges shallow keys", () => {
      expect(deepMerge({ a: 1 }, { b: 2 })).toEqual({ a: 1, b: 2 });
    });

    test("overwrites primitives", () => {
      expect(deepMerge({ a: 1 }, { a: 2 })).toEqual({ a: 2 });
    });

    test("merges nested objects (not just replaces)", () => {
      const target = { a: { x: 1, y: 2 } };
      const source = { a: { y: 99, z: 3 } };
      expect(deepMerge(target, source)).toEqual({ a: { x: 1, y: 99, z: 3 } });
    });

    test("does not mutate target", () => {
      const target = { a: { x: 1 } };
      const source = { a: { y: 2 } };
      deepMerge(target, source);
      expect(target).toEqual({ a: { x: 1 } });
    });

    test("arrays replace, not merge", () => {
      expect(deepMerge({ a: [1, 2] }, { a: [3] })).toEqual({ a: [3] });
    });

    test("handles null source", () => {
      expect(deepMerge({ a: 1 }, null)).toEqual({ a: 1 });
    });
  });

  // ─────────────────────────────────────────────────────────
  // safeJsonParse
  // ─────────────────────────────────────────────────────────
  describe("safeJsonParse", () => {
    test("parses valid JSON object", () => {
      expect(safeJsonParse('{"a":1}')).toEqual({ a: 1 });
    });

    test("parses JSON wrapped in ```json fences", () => {
      const text = '```json\n{"category":"newsletter","confidence":0.9}\n```';
      expect(safeJsonParse(text)).toEqual({ category: "newsletter", confidence: 0.9 });
    });

    test("parses JSON embedded in surrounding prose", () => {
      const text = 'Here is my classification: {"category":"promo"}';
      expect(safeJsonParse(text)).toEqual({ category: "promo" });
    });

    test("returns null on invalid JSON", () => {
      expect(safeJsonParse("not json")).toBeNull();
      expect(safeJsonParse("{a:1}")).toBeNull();
    });

    test("returns null on null/non-string input", () => {
      expect(safeJsonParse(null)).toBeNull();
      expect(safeJsonParse(undefined)).toBeNull();
      expect(safeJsonParse(123)).toBeNull();
    });

    test("strips ``` without language tag", () => {
      const text = '```\n{"x":42}\n```';
      expect(safeJsonParse(text)).toEqual({ x: 42 });
    });
  });

  // ─────────────────────────────────────────────────────────
  // isSafeCategory
  // ─────────────────────────────────────────────────────────
  describe("isSafeCategory", () => {
    test("accepts all default categories", () => {
      VALID_CATEGORIES_DEFAULT.forEach((cat) => {
        expect(isSafeCategory(cat)).toBe(true);
      });
    });

    test("rejects non-string", () => {
      expect(isSafeCategory(null)).toBe(false);
      expect(isSafeCategory(undefined)).toBe(false);
      expect(isSafeCategory(123)).toBe(false);
      expect(isSafeCategory({})).toBe(false);
    });

    test("rejects delete-style names", () => {
      expect(isSafeCategory("delete")).toBe(false);
      expect(isSafeCategory("delete-all")).toBe(false);
      expect(isSafeCategory("permanent_delete")).toBe(false);
      expect(isSafeCategory("trash")).toBe(false);
      expect(isSafeCategory("purge")).toBe(false);
      expect(isSafeCategory("remove")).toBe(false);
    });

    test("rejects unknown categories", () => {
      expect(isSafeCategory("random-thing")).toBe(false);
      expect(isSafeCategory("")).toBe(false);
    });

    test("rejects case-different variants", () => {
      // Categories are case-sensitive
      expect(isSafeCategory("NEWSLETTER")).toBe(false);
    });
  });

  // ─────────────────────────────────────────────────────────
  // formatEmailForLLM
  // ─────────────────────────────────────────────────────────
  describe("formatEmailForLLM", () => {
    test("formats email with all headers", () => {
      const msg = {
        id: "abc123",
        payload: {
          headers: [
            { name: "From", value: "alice@example.com" },
            { name: "Subject", value: "Test Subject" },
            { name: "Date", value: "Mon, 1 Jan 2026" },
          ],
        },
      };
      const result = formatEmailForLLM(msg);
      expect(result).toContain("alice@example.com");
      expect(result).toContain("Test Subject");
      expect(result).toContain("abc123");
    });

    test("handles missing headers with 'Unknown'", () => {
      const result = formatEmailForLLM({ id: "x" });
      expect(result).toContain("Unknown");
      expect(result).toContain("x");
    });

    test("NEVER includes email body — privacy invariant", () => {
      const msg = {
        id: "abc",
        snippet: "SECRET_SNIPPET",
        body: "SECRET_BODY",
        payload: {
          body: { data: "BASE64_SECRET" },
          headers: [
            { name: "From", value: "a@b.com" },
            { name: "Subject", value: "S" },
            { name: "Date", value: "D" },
          ],
        },
      };
      const result = formatEmailForLLM(msg);
      expect(result).not.toContain("SECRET_SNIPPET");
      expect(result).not.toContain("SECRET_BODY");
      expect(result).not.toContain("BASE64_SECRET");
    });
  });
});

// ─────────────────────────────────────────────────────────
// HARD CONSTRAINT INVARIANTS — safety guarantees
// ─────────────────────────────────────────────────────────
describe("Hard constraint invariants", () => {
  test("isSafeCategory blocks ALL delete/trash style attempts", () => {
    const dangerous = [
      "delete", "delete_all", "delete-everything",
      "trash", "trash_it", "move_to_trash",
      "permanent_delete", "remove_permanently",
      "purge", "wipe",
    ];
    dangerous.forEach((cat) => {
      expect(isSafeCategory(cat)).toBe(false);
    });
  });

  test("validateLLMResponse sanitizes malicious category to 'uncategorized'", () => {
    const result = validateLLMResponse(
      { category: "delete-everything-immediately", confidence: 0.99 },
      ["newsletter", "promo"]
    );
    expect(result.category).toBe("uncategorized");
    // The extension will then skip this email (never apply harmful label).
  });

  test("deepMerge never loses nested configuration keys", () => {
    // This is the CS6 fix — verify it works.
    const defaults = {
      tokenBudget: { used: 0, estimatedCost: 0 },
      llm: { model: "gpt-4o-mini", temperature: 0.3 },
    };
    const userOverrides = {
      llm: { model: "claude-3-haiku" }, // user changed model, kept temperature
    };
    const merged = deepMerge(defaults, userOverrides);
    expect(merged.tokenBudget).toEqual({ used: 0, estimatedCost: 0 });
    expect(merged.llm.model).toBe("claude-3-haiku");
    expect(merged.llm.temperature).toBe(0.3); // preserved!
  });
});