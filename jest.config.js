module.exports = {
  testEnvironment: "jsdom",
  testMatch: ["**/tests/**/*.test.js"],
  collectCoverageFrom: [
    "background.js",
    "popup/popup.js",
  ],
  coverageThreshold: {
    global: {
      branches: 40,
      functions: 40,
      lines: 40,
      statements: 40,
    },
  },
  moduleNameMapper: {
    "^../background$": "<rootDir>/background.js",
  },
  setupFilesAfterEnv: ["<rootDir>/tests/setup.js"],
};
