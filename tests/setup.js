/**
 * tests/setup.js — Jest test setup
 * Mocks chrome.* APIs that don't exist in Node/jsdom
 */

// ── chrome.storage.local mock ──
const storageData = {};

global.chrome = {
  storage: {
    local: {
      get: jest.fn((keys) => {
        if (typeof keys === "string") {
          return Promise.resolve(keys in storageData ? { [keys]: storageData[keys] } : {});
        }
        if (Array.isArray(keys)) {
          const result = {};
          for (const k of keys) if (k in storageData) result[k] = storageData[k];
          return Promise.resolve(result);
        }
        return Promise.resolve({ ...storageData });
      }),
      set: jest.fn((obj) => {
        Object.assign(storageData, obj);
        return Promise.resolve();
      }),
    },
  },
  identity: {
    getAuthToken: jest.fn((opts, cb) => {
      cb("mock-token-123");
    }),
    removeCachedAuthToken: jest.fn((opts, cb) => {
      if (cb) cb();
    }),
  },
  runtime: {
    lastError: null,
    onMessage: {
      addListener: jest.fn(),
    },
    onConnect: {
      addListener: jest.fn(),
    },
    sendMessage: jest.fn((msg, cb) => {
      if (cb) cb({});
    }),
  },
};

// ── crypto.subtle mock ──
global.crypto = global.crypto || {};
if (!global.crypto.subtle) {
  global.crypto.subtle = {
    generateKey: jest.fn(() => Promise.resolve({})),
    importKey: jest.fn(() => Promise.resolve({})),
    exportKey: jest.fn(() =>
      Promise.resolve({ kty: "oct", k: "mock-key", alg: "A256GCM", ext: true })
    ),
    encrypt: jest.fn((_alg, _key, data) =>
      Promise.resolve(new ArrayBuffer(data.byteLength || data.length))
    ),
    decrypt: jest.fn((_alg, _key, data) => {
      // Return original-like data
      const arr = new Uint8Array(data.byteLength || 12);
      return Promise.resolve(arr.buffer);
    }),
  };
}

if (!global.crypto.getRandomValues) {
  global.crypto.getRandomValues = jest.fn((arr) => {
    for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
    return arr;
  });
}

// ── fetch mock ──
global.fetch = jest.fn(() =>
  Promise.resolve({
    ok: true,
    status: 200,
    json: () => Promise.resolve({ messages: [], labels: [] }),
  })
);

// ── TextEncoder/TextDecoder (jsdom may not have them) ──
if (typeof global.TextEncoder === "undefined") {
  global.TextEncoder = require("util").TextEncoder;
}
if (typeof global.TextDecoder === "undefined") {
  global.TextDecoder = require("util").TextDecoder;
}

// ── Helper to reset storage between tests ──
global.__resetStorage = () => {
  Object.keys(storageData).forEach((k) => delete storageData[k]);
};

module.exports = { storageData };
