# Coding Picker

Public release repository for the `Coding Picker` extension.

The public repo slug and the extension display name are both exported as `Coding Picker`.

## What It Does

- Lets you click a live DOM element on any page
- Builds a structured handoff payload for a coding agent
- Sends the payload through `window.postMessage`
- Stores the last handoff in extension storage
- Optionally forwards the handoff to a webhook endpoint

## Included In This Public Repo

- `manifest.json`
- `src/`
- `public/`
- `tests/`
- `package.json`
- `playwright.config.js`
- `docs/04_Automation_Test_Execution_Guide.md`

## Install As An Unpacked Extension

1. Open `chrome://extensions/`
2. Enable developer mode
3. Click `Load unpacked`
4. Select this repository root

## Run End-To-End Tests

```bash
npm install
npm run test:e2e:install
npm run test:e2e:journey
```

## Notes

- License: `PolyForm Noncommercial 1.0.0`
- Commercial use requires a separate written license
- Branding and logos remain reserved under `TRADEMARK.md`
- Internal session handoff and review-process documents are intentionally excluded from this public repo
- The private monorepo remains the development source of truth
