# ShowDoc Workbench Plugin for Antigravity

An [Antigravity](https://antigravity.google) plugin that integrates **ShowDoc** directly into your workspace via an MCP Server and an interactive MCP App workbench (`aux_pane`, `global` sidebar, and inline chat cards).

## Features

- **Triple Authentication & Local Secret Storage**
  - Supports **Username + Password** (with automatic visual CAPTCHA handling when required), **Single-Project Access Password + CAPTCHA**, and **Browser Cookie** authorization.
  - Credentials stay out of model context and repository files, stored under `${PLUGIN_DATA}` (Windows uses `CurrentUser` DPAPI encryption).
- **Interactive Documentation & API Runner Workbench**
  - Browse accessible projects, directory trees, recent pages, and publish/update ShowDoc pages (`showdoc_save_page`).
  - Full-text keyword search inside project catalogs and quick jump by ShowDoc URL or `pageId`.
  - **One-Click API Invocation**: Parse endpoints from ShowDoc pages or scan local IDE backend/frontend workspaces (`Spring MVC` / `Axios` / `fetch`), switch **Environment Base URL**, **Gateway Prefix**, and **Multiple DPAPI-Encrypted Authorization Presets** via dropdowns, and send live HTTP requests with formatted JSON response & history.
- **Terminal Fallback CLI**
  - Includes `bin/showdoc-cli.mjs` (`status`, `login`, `items`, `page`, `catalog`, `search`) sharing the same DPAPI-encrypted `${PLUGIN_DATA}` store.

## Installation & Team Sharing

Requires **Node.js `>= 18`** and **Antigravity**.

### Option 1: One-Line Prebuilt Release Install (Recommended, Zero `npm install`)

Every version bump triggers GitHub Actions to publish a self-contained bundle (`dist/server.mjs` + `dist/app.html` with all dependencies bundled).

**Windows (PowerShell):**

```powershell
irm https://raw.githubusercontent.com/huhyge/agy-showdoc-plugin/main/scripts/install.ps1 | iex
```

**macOS / Linux:**

```bash
curl -fsSL https://raw.githubusercontent.com/huhyge/agy-showdoc-plugin/main/scripts/install.sh | bash
```

Or download `agy-showdoc-plugin.zip` directly from [GitHub Releases](https://github.com/huhyge/agy-showdoc-plugin/releases/latest) and extract it to `~/.gemini/config/plugins/showdoc`.

When a new Release is published, the **ShowDoc** workbench top bar automatically notifies you and offers one-click in-place upgrade (preserving your DPAPI-encrypted credentials in `${PLUGIN_DATA}`).

### Option 2: Source Clone (For Development)

```bash
git clone https://github.com/huhyge/agy-showdoc-plugin.git
cd agy-showdoc-plugin
npm ci
npm run build
```

**Mount into Antigravity Global Plugins Directory (Windows PowerShell):**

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
# Bundle frontend (dist/app.html) and zero-dependency MCP server (dist/server.mjs)
npm run build

# Inspect MCP server & UI bundle via stdio
node dist/server.mjs --data-dir=./.local-data
```

After editing `src/app.ts`, `scripts/build-ui.mjs`, or `src/server.mjs`, run `npm run build` and refresh `showdoc_showdoc` from Antigravity's **MCP Servers** settings without restarting the app. Bump `version` in both `plugin.json` and `package.json` and push to `main` to trigger an automated GitHub Release.

## Security Notes

- Never commit `${PLUGIN_DATA}` files, session cookies, passwords, or internal ShowDoc hostnames.
- Auth and session-mutation tools (`showdoc_app_*`) declare `visibility: ["app"]` so they are callable only from the isolated UI frame, never by the LLM.
