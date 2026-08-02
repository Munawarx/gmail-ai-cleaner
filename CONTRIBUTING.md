# Contributing to Gmail AI Cleaner

Thank you for your interest in contributing! This extension has strict trust and safety constraints. Please read this document carefully before submitting a pull request.

## Tone Rules

- Write commit messages and PR descriptions that **state plainly what changed and why**
- No marketing language ("revolutionary", "game-changing")
- No overstated claims about what the tool does
- Speak in the interface's own voice: factual, humble, safety-first

## Hard Constraints (Never Violate)

Before contributing, you **must** understand these constraints. Any PR that violates them will be rejected:

1. **No permanent delete** — only labeling and archiving (removing INBOX label) are allowed mutating actions
2. **No auto-send or auto-reply** — of any kind, ever
3. **No network calls outside background.js** — the popup may only message the background worker via `chrome.runtime.sendMessage`. The popup must **never** call `fetch()` directly
4. **No backend server** — all state lives in `chrome.storage.local` or in memory
5. **Mutating actions default OFF** — any new action beyond read/classify/label must default to OFF and require explicit user opt-in in Settings

## Anti-Hallucination Rules

- Do not invent Gmail API endpoints, fields, or scopes. If unsure, verify against [Google's Gmail API reference](https://developers.google.com/gmail/api/reference/rest)
- Do not assume an LLM provider's API supports something. Verify against their current docs
- If a feature is ambiguous, state your assumption in a code comment AND in your PR description
- If you are not confident a change is safe within the Hard Constraints, **ask in an issue** before coding

## Development Setup

```bash
# Clone the repo
git clone https://github.com/your-username/gmail-ai-cleaner.git
cd gmail-ai-cleaner

# Load in Chrome
# 1. Open chrome://extensions
# 2. Enable Developer mode
# 3. Click "Load unpacked"
# 4. Select the gmail-ai-cleaner folder
```

## Pull Request Checklist

Before submitting a PR:

- [ ] Feature works end-to-end when loaded unpacked in `chrome://extensions`
- [ ] No violation of any Hard Constraint
- [ ] No new capability is default-on if it mutates the user's inbox
- [ ] `README.md` roadmap checklist updated if a listed item is completed
- [ ] `PRIVACY.md` updated if the change alters what data leaves the user's machine
- [ ] Commit messages are plain and factual (no marketing language)
- [ ] No `fetch()` calls added to `popup/` — all network calls in `background.js` only

## Commit Message Format

```
type: short description

Optional longer explanation. Wrap at 72 characters.
```

Types: `feat`, `fix`, `refactor`, `docs`, `test`, `ci`, `chore`, `perf`

Examples:
```
feat: add confidence threshold slider in settings

fix: ensure auto-archive only fires for newsletter/promotion categories

docs: update PRIVACY.md to reflect LLM endpoint configurability
```

## Code Style

- **JavaScript**: ES2020+, 2-space indent, semicolons required
- **HTML/CSS**: BEM-ish naming, responsive-first
- **Comments**: Explain WHY, not WHAT. Note any assumptions per Anti-Hallucination Rules

## Branch Naming

- `feat/description` — new features
- `fix/description` — bug fixes
- `docs/description` — documentation
- `refactor/description` — code restructuring

## Testing

The popup's pure logic is extracted into `popup/popupHelpers.js` (no DOM, no `chrome.*`, no `fetch`) and covered by dependency-free Node tests:

```bash
node popup/popup.test.js
```

All tests must pass before submitting a PR. Currently the extension is also tested manually:
1. Load unpacked in Chrome
2. Connect Gmail
3. Run a scan
4. Verify labels appear
5. Verify archive works (and is reversible)

## License

By contributing, you agree your contributions are licensed under the MIT License.
