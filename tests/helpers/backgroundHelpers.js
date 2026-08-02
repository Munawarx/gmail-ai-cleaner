/**
 * tests/helpers/backgroundHelpers.js
 *
 * Pure helpers extracted from background.js for unit testing.
 * Mirrors the function signatures in background.js exactly.
 *
 * IMPORTANT: Keep this in sync with background.js. Any change to the
 * pure helpers there MUST be reflected here.
 */

// ────────────────────────────────────────────────────────────
// CONSTANTS (mirror background.js)
// ────────────────────────────────────────────────────────────
const MAX_HEADER_LENGTH = 500;
const VALID_CATEGORIES_DEFAULT = [
  "newsletter", "promotion", "notification", "personal", "work", "receipt"
];

// ────────────────────────────────────────────────────────────
// sanitizeHeader — sanitize header value before sending to LLM
// ────────────────────────────────────────────────────────────
function sanitizeHeader(value) {
  if (!value) return "";
  return String(value).slice(0, MAX_HEADER_LENGTH);
}

// ────────────────────────────────────────────────────────────
// validateLLMResponse — validate parsed LLM JSON output
// ────────────────────────────────────────────────────────────
function validateLLMResponse(parsed, validCategories = VALID_CATEGORIES_DEFAULT) {
  if (!parsed || typeof parsed !== "object") {
    return { category: "uncategorized", confidence: 0 };
  }
  const category =
    typeof parsed.category === "string" && validCategories.includes(parsed.category)
      ? parsed.category
      : "uncategorized";
  const rawConf = Number(parsed.confidence);
  const confidence = isNaN(rawConf) ? 0 : Math.max(0, Math.min(1, rawConf));
  return { category, confidence };
}

// ────────────────────────────────────────────────────────────
// extractHeaders — extract {from, subject, date} from Gmail payload
// ────────────────────────────────────────────────────────────
function extractHeaders(message) {
  const headers = (message && message.payload && message.payload.headers) || [];
  const get = (name) => {
    const h = headers.find((x) => x.name.toLowerCase() === name.toLowerCase());
    return (h && h.value) || "";
  };
  return {
    from: get("From"),
    subject: get("Subject"),
    date: get("Date"),
  };
}

// ────────────────────────────────────────────────────────────
// deepMerge — merge nested objects without losing nested keys
// ────────────────────────────────────────────────────────────
function deepMerge(target, source) {
  const out = { ...target };
  for (const key of Object.keys(source || {})) {
    if (
      source[key] &&
      typeof source[key] === "object" &&
      !Array.isArray(source[key]) &&
      target[key] &&
      typeof target[key] === "object"
    ) {
      out[key] = deepMerge(target[key], source[key]);
    } else {
      out[key] = source[key];
    }
  }
  return out;
}

// ────────────────────────────────────────────────────────────
// safeJsonParse — extract JSON from LLM response (handles fences, prose)
// ────────────────────────────────────────────────────────────
function safeJsonParse(text) {
  if (!text || typeof text !== "string") return null;

  // Try direct parse first
  try {
    return JSON.parse(text);
  } catch (_) { /* fall through */ }

  // Try to extract from ```json ... ``` fences
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
  if (fenceMatch) {
    try {
      return JSON.parse(fenceMatch[1]);
    } catch (_) { /* fall through */ }
  }

  // Try to find a JSON object substring
  const objMatch = text.match(/\{[\s\S]*\}/);
  if (objMatch) {
    try {
      return JSON.parse(objMatch[0]);
    } catch (_) { /* fall through */ }
  }

  return null;
}

// ────────────────────────────────────────────────────────────
// isSafeCategory — reject any "delete"/"trash" type values
// ────────────────────────────────────────────────────────────
function isSafeCategory(cat) {
  if (typeof cat !== "string") return false;
  const blacklist = ["delete", "trash", "remove", "purge"];
  const lower = cat.toLowerCase();
  for (const b of blacklist) {
    if (lower.includes(b)) return false;
  }
  return VALID_CATEGORIES_DEFAULT.includes(cat);
}

// ────────────────────────────────────────────────────────────
// formatEmailForLLM — produce a header-only string (no body!)
// ────────────────────────────────────────────────────────────
function formatEmailForLLM(msg) {
  const headers = extractHeaders(msg);
  return [
    `From: ${headers.from || "Unknown"}`,
    `Subject: ${headers.subject || "(no subject)"}`,
    `Date: ${headers.date || "Unknown"}`,
    `ID: ${msg.id || "unknown"}`,
  ].join("\n");
}

// ────────────────────────────────────────────────────────────
// module.exports
// ────────────────────────────────────────────────────────────
module.exports = {
  // constants
  MAX_HEADER_LENGTH,
  VALID_CATEGORIES_DEFAULT,
  // helpers
  sanitizeHeader,
  validateLLMResponse,
  extractHeaders,
  deepMerge,
  safeJsonParse,
  isSafeCategory,
  formatEmailForLLM,
};