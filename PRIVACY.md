# Privacy Policy — Gmail AI Cleaner

**Last updated: July 25, 2026**

## Summary

Your email data only ever touches two places:
1. **Google's Gmail API** (to read, label, and archive)
2. **Your own configured LLM API** (to classify email headers)

No third-party server ever sees your data. There is no backend server. All state lives in your browser's local storage.

## What Data Is Accessed

### From Gmail (via Google API)
- **Email headers** (From, Subject, Date) — sent to your LLM for classification
- **Message IDs** — used to apply labels
- **Label list** — used to create/find AI category labels

### What Is NOT Accessed
- ❌ Email body content is **never** read or sent to any API
- ❌ Attachments are **never** accessed
- ❌ Contact lists are **never** accessed
- ❌ No data is sent to any server other than Google and your LLM API

## Where Data Goes

| Data | Destination | Purpose |
|------|------------|---------|
| Email headers (From/Subject/Date) | Your configured LLM API | Classification |
| Email IDs, label operations | Google Gmail API | Label/archive actions |
| Settings, API keys | `chrome.storage.local` | Local persistence |

## What Is Stored

All data is stored locally in `chrome.storage.local`:
- Your LLM API key
- Your settings (toggles, model name)
- Gmail OAuth token (managed by `chrome.identity`)

**No data is ever transmitted to a server controlled by the extension authors.**

## Data Retention

- Data in `chrome.storage.local` persists until you uninstall the extension or click "Disconnect"
- Clicking "Disconnect" revokes the Gmail OAuth token and clears the stored token
- Uninstalling the extension removes all local data

## Permissions Explained

| Permission | Why |
|-----------|-----|
| `identity` | Google OAuth login |
| `storage` | Store settings and API key locally |
| `gmail.labels` | Create and apply AI category labels |
| `gmail.readonly` | Read email headers for classification |
| `gmail.modify` | Apply labels and archive (remove INBOX label) |

## Mutating Actions

All actions that modify your inbox are **OFF by default**:
- **Auto-Label**: Applies category labels (OFF by default, requires opt-in)
- **Auto-Archive**: Removes INBOX label for newsletters/promotions (OFF by default, requires opt-in)

**No action is irreversible:**
- Labeled emails can be un-labeled
- Archived emails can be found in All Mail and moved back to INBOX
- **No emails are ever deleted**

## Third-Party Services

This extension integrates with:
1. **Google Gmail API** — governed by [Google's Privacy Policy](https://policies.google.com/privacy)
2. **Your configured LLM provider** — governed by that provider's privacy policy

You are responsible for reviewing the privacy policy of your chosen LLM provider.

## Changes to This Policy

## Changes to This Policy

If a code change alters what data leaves your machine or who it's sent to, this document will be updated and the change will be noted in the commit message. (Adding local-only unit tests or refactoring UI logic does not change data flow and does not require a policy update.)

## Contact

Open an issue on GitHub for privacy-related questions.
