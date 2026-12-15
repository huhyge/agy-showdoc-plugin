# ShowDoc Workbench Plugin for Antigravity

An [Antigravity](https://antigravity.google) plugin that integrates **ShowDoc** directly into your workspace via an MCP Server and an interactive MCP App workbench (`aux_pane`, `global` sidebar, and inline chat cards).

## Features

- **Triple Authentication & Local Secret Storage**
  - Supports **Username + Password** (with automatic visual CAPTCHA handling when required), **Single-Project Access Password + CAPTCHA**, and **Browser Cookie** authorization.
  - Credentials stay out of model context and repository files, stored under `${PLUGIN_DATA}` (Windows uses `CurrentUser` DPAPI encryption).
- **Interactive Documentation Workbench**
  - Browse accessible projects, directory trees, and recent pages.
  - Full-text keyword search inside project catalogs and quick jump by ShowDoc URL or `pageId`.
  - Clean Markdown rendering for API documentation and one-click citation into Agent chat.
- **Terminal Fallback CLI**
  - Includes `bin/showdoc-cli.mjs` (`status`, `login`, `items`, `page`, `catalog`, `search`) sharing the same DPAPI-encrypted `${PLUGIN_DATA}` store.

## Installation & Team Sharing

Requires **Node.js `>= 18`** and **Antigravity**.

### 1. Clone & Install

```bash
git clone https://github.com/huhyge/agy-showdoc-plugin.git
cd agy-showdoc-plugin
npm install
npm run build:ui
```

### 2. Mount into Antigravity Global Plugins Directory

**Windows (PowerShell — no admin required):**

```powershell
New-Item -ItemType Junction -Path "$HOME\.gemini\config\plugins\showdoc" -Target "E:\Projects\agy-showdoc-plugin"
```

**macOS / Linux:**

```bash
ln -s /path/to/agy-showdoc-plugin ~/.gemini/config/plugins/showdoc
```

Open Antigravity, open **ShowDoc** from the left sidebar or side-pane `+` menu (or ask the agent to read a ShowDoc URL), enter your ShowDoc Server URL and credentials in **授权设置**, and sign in.

## Development & Hot Reload

```bash
# Bundle frontend TypeScript + styles into single-file dist/app.html
npm run build:ui

# Inspect MCP server & UI bundle via stdio
node src/server.mjs --data-dir=./.local-data
```

After editing `src/app.ts`, `scripts/build-ui.mjs`, or `src/server.mjs`, run `npm run build:ui` and refresh `showdoc_showdoc` from Antigravity's **MCP Servers** settings without restarting the app.

## Security Notes

- Never commit `${PLUGIN_DATA}` files, session cookies, passwords, or internal ShowDoc hostnames.
- Auth and session-mutation tools (`showdoc_app_*`) declare `visibility: ["app"]` so they are callable only from the isolated UI frame, never by the LLM.
