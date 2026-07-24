/**
 * background.js — Service Worker (ALL network calls live HERE, never in popup)
 *
 * Gmail AI Cleaner — Maintainer Agent (P9 Protocol)
 *
 * HARD CONSTRAINTS enforced in this file:
 *   1. Never permanent delete — only label + archive (remove INBOX label)
 *   2. Never auto-send or auto-reply
 *   3. All network calls (fetch) live HERE ONLY — popup never calls fetch()
 *   4. No backend server — all state in chrome.storage.local
 *   5. All mutating actions default OFF — require explicit user opt-in
 *
 *ANTI-HALLUCINATION NOTE:
 * - Gmail API endpoints used below are the standard, well-documented ones:
 *     GET /gmail/v1/users/me/messages (list)
 *     GET /gmail/v1/users/me/messages/{id} (get)
 *     POST /gmail/v1/users/me/labels (create label)
 *     GET /gmail/v1/users/me/labels (list labels)
 *     POST /gmail/v1/users/me/messages/{id}/modify (add/remove labels)
 *   These are confirmed at https://developers.google.com/gmail/api/reference/rest
 * - LLM API: OpenAI chat completions format (verified standard).
 *   If you switch to a different provider, verify their API format against
 *   their current docs before modifying classifyWithLLM().
 */

// ═══════════════════════════════════════════════════════════
//  STATE MANAGEMENT (chrome.storage.local — no backend)
// ═══════════════════════════════════════════════════════════

const DEFAULT_SETTINGS = {
  // ALL mutating actions default OFF (Hard Constraint #5)
  autoArchiveEnabled: false,
  autoLabelEnabled: false,
  // Read-only scan is safe (no mutation), default ON
  scanEnabled: true,
  // LLM settings — user must configure their own key
  llmApiKey: "",
  llmModel: "gpt-4o-mini",
  llmEndpoint: "https://api.openai.com/v1/chat/completions",
  // Label categories
  categories: ["newsletter", "promotion", "notification", "personal", "work", "receipt"],
  // Scan batch size (how many emails to classify per run)
  batchSize: 20,
  // Gmail token (set after OAuth)
  gmailToken: null,
};

/**
 * Load settings from storage, merged with defaults.
 * @returns {Promise<Object>}
 */
async function loadSettings() {
  const stored = await chrome.storage.local.get("settings");
  return { ...DEFAULT_SETTINGS, ...(stored.settings || {}) };
}

/**
 * Save settings to storage.
 * @param {Object} settings
 */
async function saveSettings(settings) {
  await chrome.storage.local.set({ settings });
}

// ═══════════════════════════════════════════════════════════
//  GMAIL API (read-only + label/archive only)
// ═══════════════════════════════════════════════════════════

/**
 * Get Gmail auth token via chrome.identity.
 * Uses the OAuth2 client_id from manifest.json.
 * @returns {Promise<string>} access token
 */
async function getGmailToken() {
  return new Promise((resolve, reject) => {
    chrome.identity.getAuthToken({ interactive: true }, (token) => {
      if (chrome.runtime.lastError || !token) {
        reject(new Error(chrome.runtime.lastError?.message || "Auth failed"));
      } else {
        resolve(token);
      }
    });
  });
}

/**
 * List recent inbox messages (read-only).
 * @param {string} token - Gmail OAuth token
 * @param {number} max - max results
 * @returns {Promise<Array>} array of {id, threadId}
 */
async function listMessages(token, max = 20) {
  // CONFIRMED: GET /gmail/v1/users/me/messages — standard Gmail API list endpoint
  const resp = await fetch(
    `https://www.googleapis.com/gmail/v1/users/me/messages?maxResults=${max}&labelIds=INBOX`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!resp.ok) throw new Error(`Gmail list failed: ${resp.status}`);
  const data = await resp.json();
  return data.messages || [];
}

/**
 * Get a single message with headers and snippet (read-only).
 * @param {string} token
 * @param {string} messageId
 * @returns {Promise<Object>} message object
 */
async function getMessage(token, messageId) {
  // CONFIRMED: GET /gmail/v1/users/me/messages/{id} — standard Gmail API get endpoint
  // Format=metadata gets headers without full body (efficient for classification)
  const resp = await fetch(
    `https://www.googleapis.com/gmail/v1/users/me/messages/${messageId}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!resp.ok) throw new Error(`Gmail get failed: ${resp.status}`);
  return resp.json();
}

/**
 * List all user labels (read-only).
 * @param {string} token
 * @returns {Promise<Array>} labels
 */
async function listLabels(token) {
  const resp = await fetch(
    "https://www.googleapis.com/gmail/v1/users/me/labels",
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!resp.ok) throw new Error(`Gmail labels failed: ${resp.status}`);
  const data = await resp.json();
  return data.labels || [];
}

/**
 * Create a label (mutating, but part of setup — not a mailbox mutation).
 * @param {string} token
 * @param {string} name - label name
 * @returns {Promise<Object>} created label {id, name}
 */
async function createLabel(token, name) {
  const resp = await fetch(
    "https://www.googleapis.com/gmail/v1/users/me/labels",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name, labelListVisibility: "show", messageListVisibility: "show" }),
    }
  );
  if (!resp.ok) throw new Error(`Create label failed: ${resp.status}`);
  return resp.json();
}

/**
 * Ensure a label exists, creating it if necessary.
 * @param {string} token
 * @param {string} labelName
 * @returns {Promise<string>} label ID
 */
async function ensureLabel(token, labelName) {
  const labels = await listLabels(token);
  const existing = labels.find((l) => l.name === labelName);
  if (existing) return existing.id;
  const created = await createLabel(token, labelName);
  return created.id;
}

/**
 * Modify a message's labels (add labels, optionally remove INBOX = archive).
 *
 * HARD CONSTRAINT #1: This only ADDS labels and optionally REMOVES INBOX label.
 * It NEVER deletes messages. Archiving = removing INBOX label. Message stays
 * fully accessible in All Mail and can be returned to INBOX by the user.
 *
 * @param {string} token
 * @param {string} messageId
 * @param {string[]} addLabelIds - labels to add
 * @param {string[]} removeLabelIds - labels to remove (e.g. INBOX for archive)
 * @returns {Promise<Object>}
 */
async function modifyMessage(token, messageId, addLabelIds = [], removeLabelIds = []) {
  // CONFIRMED: POST /gmail/v1/users/me/messages/{id}/modify — standard Gmail API
  // SAFETY: removeLabelIds can include 'INBOX' (archive) but NEVER 'TRASH' or deletion
  const resp = await fetch(
    `https://www.googleapis.com/gmail/v1/users/me/messages/${messageId}/modify`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ addLabelIds, removeLabelIds }),
    }
  );
  if (!resp.ok) throw new Error(`Modify failed: ${resp.status}`);
  return resp.json();
}

// ═══════════════════════════════════════════════════════════
//  LLM CLASSIFICATION (user's own API key, no third-party)
// ═══════════════════════════════════════════════════════════

/**
 * Classify an email using the user's configured LLM API.
 *
 * ANTI-HALLUCINATION: Uses standard OpenAI chat completions format.
 * If using a different provider, verify their API format against their docs.
 * Only sends From/Subject/Date — never sends email body content to LLM.
 *
 * @param {Object} settings - extension settings (contains LLM config)
 * @param {Object} headers - {from, subject, date}
 * @returns {Promise<{category: string, confidence: number}>}
 */
async function classifyWithLLM(settings, headers) {
  if (!settings.llmApiKey) {
    return { category: "uncategorized", confidence: 0 };
  }

  // ASSUMPTION: OpenAI-compatible endpoint. If provider differs, verify format.
  const resp = await fetch(settings.llmEndpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${settings.llmApiKey}`,
    },
    body: JSON.stringify({
      model: settings.llmModel,
      messages: [
        {
          role: "system",
          content: `You are an email classifier. Classify the email into exactly one category from: ${settings.categories.join(
            ", "
          )}. Respond ONLY with JSON: {"category": "...", "confidence": 0.0-1.0}`,
        },
        {
          role: "user",
          content: `From: ${headers.from}\nSubject: ${headers.subject}\nDate: ${headers.date}`,
        },
      ],
      temperature: 0.1,
      max_tokens: 100,
    }),
  });

  if (!resp.ok) {
    console.error("LLM classify failed:", resp.status);
    return { category: "uncategorized", confidence: 0 };
  }

  const data = await resp.json();
  try {
    const content = data.choices[0].message.content;
    return JSON.parse(content);
  } catch {
    return { category: "uncategorized", confidence: 0 };
  }
}

// ═══════════════════════════════════════════════════════════
//  SCAN PIPELINE
// ═══════════════════════════════════════════════════════════

/**
 * Run a scan: list inbox → classify → optionally label/archive.
 *
 * Safety gates:
 *   - Classification always runs (read-only)
 *   - Labeling only if autoLabelEnabled is ON
 *   - Archiving only if autoArchiveEnabled is ON
 *   - Both require explicit user opt-in (Hard Constraint #5)
 *
 * @param {Object} settings
 * @returns {Promise<Object>} scan results
 */
async function runScan(settings) {
  const results = {
    scanned: 0,
    classified: {},
    labeled: 0,
    archived: 0,
    errors: [],
  };

  try {
    const token = await getGmailToken();

    // 1. List inbox messages
    const messages = await listMessages(token, settings.batchSize);
    results.scanned = messages.length;

    // 2. Build label ID cache (if labeling enabled)
    let labelCache = {};
    if (settings.autoLabelEnabled) {
      // Create/find labels for each category
      for (const cat of settings.categories) {
        const labelName = `AI-Cleaner/${cat}`;
        try {
          labelCache[cat] = await ensureLabel(token, labelName);
        } catch (e) {
          results.errors.push(`Label setup failed for ${cat}: ${e.message}`);
        }
      }
    }

    // 3. Process each message
    for (const msg of messages) {
      try {
        const full = await getMessage(token, msg.id);
        const headers = extractHeaders(full);

        // 4. Classify
        const { category, confidence } = await classifyWithLLM(settings, headers);
        results.classified[category] = (results.classified[category] || 0) + 1;

        // 5. Label (if enabled AND confident)
        if (settings.autoLabelEnabled && confidence >= 0.7 && labelCache[category]) {
          await modifyMessage(token, msg.id, [labelCache[category]], []);
          results.labeled++;
        }

        // 6. Archive newsletters/promotions (if enabled AND confident)
        // HARD CONSTRAINT #1: Archive = remove INBOX label, NOT delete
        // HARD CONSTRAINT #2: No auto-send or auto-reply
        if (
          settings.autoArchiveEnabled &&
          confidence >= 0.8 &&
          (category === "newsletter" || category === "promotion")
        ) {
          await modifyMessage(token, msg.id, [], ["INBOX"]);
          results.archived++;
        }
      } catch (e) {
        results.errors.push(`Message ${msg.id} failed: ${e.message}`);
      }
    }
  } catch (e) {
    results.errors.push(`Scan failed: ${e.message}`);
  }

  return results;
}

/**
 * Extract From, Subject, Date from a Gmail API message.
 * @param {Object} message - Gmail API message object
 * @returns {{from: string, subject: string, date: string}}
 */
function extractHeaders(message) {
  const headers = message.payload?.headers || [];
  const get = (name) =>
    headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || "";
  return {
    from: get("From"),
    subject: get("Subject"),
    date: get("Date"),
  };
}

// ═══════════════════════════════════════════════════════════
//  MESSAGE LISTENER (popup → background communication)
// ═══════════════════════════════════════════════════════════

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const handle = (type, handler) => {
    if (message.type === type) {
      handler(message.data || {}, sendResponse);
      return true; // keep channel open for async sendResponse
    }
    return false;
  };

  // scan handler
  handle("scan", async (data, sendResponse) => {
    const settings = await loadSettings();
    const results = await runScan(settings);
    sendResponse(results);
  });

  // getSettings handler
  handle("getSettings", async (data, sendResponse) => {
    const settings = await loadSettings();
    sendResponse(settings);
  });

    // saveSettings handler
    handle("saveSettings", async (data, sendResponse) => {
      await saveSettings(data.settings);
      sendResponse({ success: true });
    });

    // getLabels handler (read-only)
    handle("getLabels", async (data, sendResponse) => {
      try {
        const token = await getGmailToken();
        const labels = await listLabels(token);
        sendResponse({ success: true, labels });
      } catch (e) {
        sendResponse({ success: false, error: e.message });
      }
    });

    // login handler (OAuth)
    handle("login", async (data, sendResponse) => {
      try {
        const token = await getGmailToken();
        const settings = await loadSettings();
        settings.gmailToken = token;
        await saveSettings(settings);
        sendResponse({ success: true });
      } catch (e) {
        sendResponse({ success: false, error: e.message });
      }
    });

    // logout handler
    handle("logout", async (data, sendResponse) => {
      try {
        const token = await new Promise((resolve) => {
          chrome.identity.getAuthToken({ interactive: false }, (t) => resolve(t));
        });
        if (token) {
          await fetch(
            `https://accounts.google.com/o/oauth2/revoke?token=${token}`
          );
          chrome.identity.removeCachedAuthToken({ token });
        }
        const settings = await loadSettings();
        settings.gmailToken = null;
        await saveSettings(settings);
        sendResponse({ success: true });
      } catch (e) {
        sendResponse({ success: false, error: e.message });
      }
    });
  }
);
