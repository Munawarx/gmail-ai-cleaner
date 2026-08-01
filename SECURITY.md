# Security Policy

## Supported Versions

| Version | Supported          |
|---------|--------------------|
| 1.1.x   | ✅ Active          |
| < 1.1   | ❌ Not supported   |

## Reporting a Vulnerability

We take security seriously. If you discover a vulnerability:

1. **DO NOT** open a public GitHub issue.
2. Email: **munawar304@gmail.com** with subject `[SECURITY] Gmail AI Cleaner`.
3. Include:
   - Description of the vulnerability
   - Steps to reproduce
   - Potential impact
   - Suggested fix (if any)

You will receive a response within **48 hours**. Please allow up to **30 days** for a fix before public disclosure.

## Security Architecture

### Data Flow
- Email data (headers only — From, Subject, Date) is sent **only** to the user's own configured LLM API.
- No third-party servers are involved. No backend. No analytics.
- All state is stored locally via `chrome.storage.local`.

### API Key Protection
- LLM API keys are encrypted at rest using **AES-GCM 256-bit** (Web Crypto API).
- Keys are never logged, never sent anywhere except the configured LLM endpoint.

### OAuth
- Uses `chrome.identity.getAuthToken` (Chrome's built-in OAuth flow).
- Gmail scopes are minimal: `gmail.labels`, `gmail.readonly`, `gmail.modify`.
- No `gmail.compose.sendto` scope — the extension **cannot send email**.

### Hard Constraints (Code-Enforced)
1. **Never deletes emails** — only adds labels and optionally removes INBOX (archive).
2. **Never auto-sends or auto-replies** — no compose scope exists.
3. **All mutating actions default OFF** — user must explicitly enable each.
4. **Prompt injection defense** — email headers are treated as untrusted data, not commands.

## Threat Model

| Threat | Mitigation |
|--------|------------|
| API key theft from storage | AES-GCM encryption with per-install key |
| Prompt injection via email headers | System prompt hardening + header sanitization |
| Accidental email deletion | Impossible — only `modify` API used, never `delete` |
| OAuth token expiry | Automatic refresh on 401 responses |
| XSS in popup | CSP: `script-src 'self'` — no inline scripts, no eval |
