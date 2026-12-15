# ShowDoc Plugin Rules

- Use the `showdoc` plugin's MCP tools (`showdoc_connection_status`, `showdoc_list_items`, `showdoc_get_page`, `showdoc_get_catalog`, `showdoc_search`, `showdoc_open_panel`) whenever reading or searching ShowDoc documentation (e.g. `https://showdoc.example.com/web/#/<itemId>/<pageId>`).
- Never ask users to paste ShowDoc passwords or session cookies in chat; direct them to sign in inside the `showdoc_open_panel` settings UI (`visibility: ["app"]`) or via the local CLI (`node bin/showdoc-cli.mjs login` inside the plugin directory), where credentials are encrypted locally via Windows DPAPI in `${PLUGIN_DATA}`.
- Never write ShowDoc passwords, cookies, or tokens into any project repository file or echo secrets back in replies.
- If a ShowDoc account or project requires CAPTCHA verification (`error_code` 10206) or a project access password (`error_code` 10307), never attempt to bypass it — call `showdoc_open_panel` (with `view: "settings"` or the target `itemId`) so the user can enter the password and visual CAPTCHA directly in the isolated UI panel.
