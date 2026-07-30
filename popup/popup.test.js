/**
 * popup.test.js — Zero-dependency unit tests for popupHelpers.js
 *
 * Run with:  node popup/popup.test.js   (from repo root)
 * No framework, no build step — uses only Node's built-in assert.
 *
 * ANTI-HALLUCINATION: tests only cover pure helpers extracted from popup.js
 * (no DOM/chrome.* access), so they run in plain Node. They assert behavior
 * that already exists in the production code path.
 */
"use strict";

const assert = require("assert");
const H = require("./popupHelpers.js");

let passed = 0;
let failed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failed++;
    failures.push({ name, err: e });
    console.log(`  ✗ ${name}\n      ${e.message}`);
  }
}

console.log("popupHelpers tests\n");

test("formatClassificationBreakdown joins category:count pairs", () => {
  const out = H.formatClassificationBreakdown({
    newsletter: 3,
    promotion: 2,
  });
  assert.strictEqual(out, "newsletter: 3, promotion: 2");
});

test("formatClassificationBreakdown returns empty string for empty map", () => {
  assert.strictEqual(H.formatClassificationBreakdown({}), "");
});

test("formatClassificationBreakdown tolerates undefined/null", () => {
  assert.strictEqual(H.formatClassificationBreakdown(undefined), "");
  assert.strictEqual(H.formatClassificationBreakdown(null), "");
});

test("mergeSettings overlays stored over defaults", () => {
  const merged = H.mergeSettings(
    { autoArchiveEnabled: false, llmModel: "gpt-4o-mini" },
    { llmModel: "gpt-4o" }
  );
  assert.strictEqual(merged.autoArchiveEnabled, false);
  assert.strictEqual(merged.llmModel, "gpt-4o");
});

test("mergeSettings tolerates missing stored", () => {
  const merged = H.mergeSettings({ a: 1 }, undefined);
  assert.strictEqual(merged.a, 1);
});

test("sanitizeScanResults fills defaults for undefined input", () => {
  const s = H.sanitizeScanResults(undefined);
  assert.strictEqual(s.scanned, 0);
  assert.strictEqual(s.labeled, 0);
  assert.strictEqual(s.archived, 0);
  assert.deepStrictEqual(s.classified, {});
  assert.deepStrictEqual(s.errors, []);
});

test("sanitizeScanResults preserves provided values", () => {
  const s = H.sanitizeScanResults({
    scanned: 5,
    labeled: 2,
    archived: 1,
    classified: { work: 5 },
    errors: ["boom"],
  });
  assert.strictEqual(s.scanned, 5);
  assert.strictEqual(s.labeled, 2);
  assert.strictEqual(s.archived, 1);
  assert.deepStrictEqual(s.classified, { work: 5 });
  assert.deepStrictEqual(s.errors, ["boom"]);
});

test("sanitizeScanResults coerces non-array errors to array", () => {
  const s = H.sanitizeScanResults({ errors: "not-an-array" });
  assert.deepStrictEqual(s.errors, []);
});

test("coerceBool accepts truthy variants", () => {
  assert.strictEqual(H.coerceBool(true), true);
  assert.strictEqual(H.coerceBool("true"), true);
  assert.strictEqual(H.coerceBool(1), true);
  assert.strictEqual(H.coerceBool("1"), true);
});

test("coerceBool rejects falsy variants", () => {
  assert.strictEqual(H.coerceBool(false), false);
  assert.strictEqual(H.coerceBool(undefined), false);
  assert.strictEqual(H.coerceBool(0), false);
  assert.strictEqual(H.coerceBool("false"), false);
});

console.log(
  `\n${passed} passed, ${failed} failed\n`
);

if (failed > 0) {
  console.error("FAILED TESTS:");
  for (const f of failures) {
    console.error(`  - ${f.name}: ${f.err.message}`);
  }
  process.exit(1);
}
console.log("ALL TESTS PASSED");
