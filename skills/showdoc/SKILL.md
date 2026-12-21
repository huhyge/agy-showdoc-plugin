---
name: showdoc
description: >-
  Read, publish, and one-click invoke ShowDoc & local IDE code APIs through the ShowDoc MCP server and Workbench UI with Windows DPAPI-encrypted auth and multi-environment presets (local/test/prod).
---

# ShowDoc Plugin Skill

Use the `showdoc` MCP server tools whenever the user shares a ShowDoc URL (such as `https://showdoc.example.com/web/#/1/100`), asks to look up API docs, or wants to browse/manage ShowDoc authentication.

## Primary MCP Tools

- `showdoc_connection_status`: Check site URL, DPAPI-encrypted auth status, and current signed-in user (never exposes secrets).
- `showdoc_get_page`: Fetch full Markdown content of a ShowDoc page by full URL (`https://showdoc.example.com/web/#/1/100`) or numeric `pageId`.
- `showdoc_get_catalog`: Fetch the directory tree (`catId` + `path`) and flattened page list for a project (`itemId` or URL, optional `keyword`).
- `showdoc_search`: Search pages within a project by `keyword`.
- `showdoc_save_page` (lazy tool): Create or update a Markdown API documentation page in ShowDoc (`itemIdOrUrl`, optional `pageId`, `title`, `content`, optional `catId` or `catPath` such as `"系统对接 / 产品系统对接"`). Only invoke when the user explicitly requests publishing or updating a ShowDoc page; inspect `showdoc_get_catalog` (and `showdoc_get_page` of a sibling/existing doc) first to match the project's Markdown template and directory structure.
- `showdoc_list_api_envs` (lazy tool): List configured multi-environment API presets (`local`, `test`, `prod`, custom), service routing profiles, and Antigravity projects (tokens masked).
- `showdoc_scan_code_apis` (lazy tool): Scan local Spring MVC Controllers (with automatic `@RequestBody` DTO JSON skeleton generation) and frontend `src/api` files to list callable endpoints.
- `showdoc_call_api` (lazy tool): Invoke an HTTP API directly by `urlOrPath` or `showdocPageId` against `local`/`test`/`prod` using DPAPI-encrypted `Authorization` headers (never prints raw tokens).
- `showdoc_list_items`: List all accessible ShowDoc projects for the signed-in account.
- `showdoc_open_panel`: Open the interactive **ShowDoc** Workbench UI in the side pane (`aux_pane`), left sidebar (`global`), or inline. Supports optional `{ view: "docs" | "settings", url, itemId, pageId, keyword }`.

## Authentication & Project Unlock Workflow

1. Call `showdoc_connection_status` (or directly call `showdoc_get_page` — account `cookie_token` auto-refreshes if expired).
2. If not authenticated (`connected: false`) or a project requires a separate access password (`10307` / `10103`), call `showdoc_open_panel` with `view: "settings"` (or pass `itemId` / `url`) so the user can sign in with **账号密码**、**项目密码+验证码** 或 **浏览器 Cookie** directly inside the isolated MCP App UI (`visibility: ["app"]`).
3. Never ask the user to paste ShowDoc passwords or cookies into chat, and never write secrets into project repositories.

## Terminal Fallback CLI

For shell automation outside MCP tool calls, `node bin/showdoc-cli.mjs <status|login|items|page <url|pageId>|catalog <url|itemId>|search <url|itemId> <keyword>>` inside the plugin directory reuses the exact same DPAPI-encrypted `${PLUGIN_DATA}\config.json`.
