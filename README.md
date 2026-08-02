# Gmail AI Cleaner

A Chrome extension that uses AI to help you label and archive emails — safely, reversibly, and privately.

## Trust Promise

- ✅ **Everything is reversible** — we only label and archive, never delete
- ✅ **Off by default** — all mutating actions require explicit opt-in
- ✅ **No third-party servers** — your data only touches Google's API and your own configured LLM API
- ✅ **No auto-send or auto-reply** — ever

## How It Works

1. **Connect Gmail** — uses Google OAuth (secure, no password stored)
2. **Configure your LLM** — enter your own API key (OpenAI, etc.)
3. **Scan Inbox** — the AI reads email headers (From/Subject) and classifies them
4. **Optionally auto-label/auto-archive** — toggle on in settings (OFF by default)

## What It Does NOT Do

- ❌ Never deletes emails (permanent delete is prohibited)
- ❌ Never auto-sends or auto-replies
- ❌ Never sends data to third-party servers
- ❌ Never introduces a backend server
- ❌ Never makes network calls from the popup (all in background worker)

## Installation

### For Users
1. Download or clone this repo
2. Open `chrome://extensions` in Chrome
3. Enable **Developer mode** (top-right toggle)
4. Click **Load unpacked** → select the `gmail-ai-cleaner` folder
5. Click the extension icon in your toolbar
6. Click **Connect Gmail** and authorize
7. Enter your LLM API key in settings
8. Click **Scan Inbox** to start

### Prerequisites
- Google Chrome (or Chromium-based browser)
- A Google account with Gmail
- An LLM API key (OpenAI, or any OpenAI-compatible provider)

## Configuration

### OAuth Setup
Before publishing, you need to create a Google Cloud project:

1. Go to [Google Cloud Console](https://console.cloud.google.com)
2. Create a new project
3. Enable the **Gmail API**
4. Create OAuth credentials (Chrome Extension type)
5. Add your extension's **key** to `manifest.json`
6. Replace `YOUR_CLIENT_ID` in `manifest.json`

### LLM Configuration
The extension supports any OpenAI-compatible API:
- **OpenAI**: `https://api.openai.com/v1/chat/completions`
- **OpenRouter**: `https://openrouter.ai/api/v1/chat/completions`
- **Local LLM**: `http://localhost:1234/v1/chat/completions`

Enter your API key in the popup settings. The key is stored in `chrome.storage.local` and only sent to the endpoint you configure.

## Running the Tests

The popup logic lives in pure, browser-free helpers (`popup/popupHelpers.js`) so it can be unit-tested in Node without a browser:

```bash
node popup/popup.test.js
```

All tests must pass before opening a PR. No framework or build step is required.

## Roadmap

- [x] Core: Gmail OAuth + message listing
- [x] Core: LLM classification (headers only)
- [x] Core: Label creation and application
- [x] Core: Archive (remove INBOX label)
- [x] Core: Popup UI with settings
- [x] Core: Auto-label toggle (OFF by default)
- [x] Core: Auto-archive toggle (OFF by default)
- [x] Test: Dependency-free popup unit tests (popup.popupHelpers + popup.test.js)
- [ ] Feature: Scan scheduling (periodic auto-scan)
- [ ] Feature: Custom category labels
- [ ] Feature: Classification history log
- [ ] Feature: Undo last action (restore INBOX label)
- [ ] Feature: Confidence threshold slider
- [ ] Feature: Multiple LLM provider presets
- [ ] Polish: Animated scan progress
- [ ] Polish: Dark mode
- [ ] Docs: Screenshots and demo GIF
- [ ] Release: Chrome Web Store submission

## Privacy

See [PRIVACY.md](PRIVACY.md) for the full privacy policy.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution guidelines.

## License

MIT — see [LICENSE](LICENSE)
