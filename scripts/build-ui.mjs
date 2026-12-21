import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

async function build() {
  const result = await esbuild.build({
    entryPoints: [path.join(ROOT, 'src', 'app.ts')],
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    target: ['es2020'],
    minify: true,
    define: {
      'process.env.NODE_ENV': '"production"',
    },
  });

  const bundledJs = result.outputFiles[0].text;
  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ShowDoc Workbench</title>
  <style>
    :root {
      color-scheme: light dark;
      --bg-1: var(--color-background-primary, #ffffff);
      --bg-2: var(--color-background-secondary, #f5f7fa);
      --bg-3: var(--color-background-tertiary, #ebeff5);
      --fg-1: var(--color-text-primary, #172b4d);
      --fg-2: var(--color-text-secondary, #5e6c84);
      --fg-3: var(--color-text-tertiary, #7a869a);
      --bd-1: var(--color-border-primary, #dfe1e6);
      --bd-2: var(--color-border-secondary, #c1c7d0);
      --info-bg: var(--color-background-info, #e8f1ff);
      --info-fg: var(--color-text-info, #1d55bc);
      --ok-bg: var(--color-background-success, #e6f6ee);
      --ok-fg: var(--color-text-success, #166534);
      --warn-bg: var(--color-background-warning, #fff6e0);
      --warn-fg: var(--color-text-warning, #9a5b13);
      --err-bg: var(--color-background-danger, #fdecec);
      --err-fg: var(--color-text-danger, #b42318);
      --accent: #245bc5;
      --accent-hover: #1748a3;
      --font: var(--font-sans, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif);
      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }
    [data-theme="dark"] {
      --bg-1: var(--color-background-primary, #161a1d);
      --bg-2: var(--color-background-secondary, #1d2125);
      --bg-3: var(--color-background-tertiary, #282e33);
      --fg-1: var(--color-text-primary, #dee4ea);
      --fg-2: var(--color-text-secondary, #9fadbc);
      --fg-3: var(--color-text-tertiary, #738496);
      --bd-1: var(--color-border-primary, #2c333a);
      --bd-2: var(--color-border-secondary, #38414a);
      --info-bg: var(--color-background-info, #1c2b41);
      --info-fg: var(--color-text-info, #7db4ff);
      --ok-bg: var(--color-background-success, #163329);
      --ok-fg: var(--color-text-success, #4bce97);
      --warn-bg: var(--color-background-warning, #332e1b);
      --warn-fg: var(--color-text-warning, #f5cd47);
      --err-bg: var(--color-background-danger, #3a201d);
      --err-fg: var(--color-text-danger, #f87168);
      --accent: #579dff;
      --accent-hover: #85b8ff;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      height: 100%;
      background: var(--bg-1);
      color: var(--fg-1);
      font-family: var(--font);
      font-size: 13px;
      line-height: 1.5;
    }
    button, input, select, textarea { font-family: inherit; font-size: 12.5px; color: var(--fg-1); }
    .shell { display: flex; flex-direction: column; height: 100vh; min-height: 440px; overflow: hidden; }
    .topbar {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 8px 12px; background: var(--bg-2); border-bottom: 1px solid var(--bd-1); flex-wrap: wrap; flex-shrink: 0;
    }
    .brand { display: flex; align-items: center; gap: 7px; font-weight: 700; font-size: 13.5px; }
    .brand-badge {
      display: inline-flex; align-items: center; justify-content: center;
      width: 24px; height: 24px; border-radius: 6px; background: var(--accent); color: #fff; font-size: 11px; font-weight: 700;
    }
    .user-chip {
      padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600;
    }
    .user-chip.ok { background: var(--ok-bg); color: var(--ok-fg); }
    .user-chip.warn { background: var(--warn-bg); color: var(--warn-fg); }
    .jump-form { display: flex; align-items: center; gap: 6px; flex: 1; min-width: 180px; max-width: 420px; }
    .jump-input { flex: 1; }
    .nav-tabs { display: flex; align-items: center; gap: 4px; }
    .nav-tab {
      border: 1px solid transparent; background: transparent; padding: 5px 10px; border-radius: 6px; cursor: pointer; font-weight: 600; color: var(--fg-2);
    }
    .nav-tab:hover { background: var(--bg-3); color: var(--fg-1); }
    .nav-tab.active { background: var(--info-bg); color: var(--info-fg); border-color: var(--bd-1); }
    .input {
      height: 30px; padding: 0 9px; border: 1px solid var(--bd-1); border-radius: 6px; background: var(--bg-1); outline: none;
    }
    .input:focus { border-color: var(--accent); }
    .textarea { height: auto; padding: 8px 9px; width: 100%; resize: vertical; }
    .select-grow { flex: 1; min-width: 0; }
    .btn {
      height: 30px; padding: 0 10px; border: 1px solid var(--bd-1); border-radius: 6px; cursor: pointer;
      background: var(--bg-1); color: var(--fg-1); font-weight: 600; white-space: nowrap;
    }
    .btn:hover { background: var(--bg-3); }
    .btn-primary { background: var(--accent); border-color: var(--accent); color: #fff; }
    .btn-primary:hover { background: var(--accent-hover); border-color: var(--accent-hover); }
    .btn-secondary { background: var(--bg-2); }
    .btn-danger { background: var(--err-bg); color: var(--err-fg); border-color: transparent; }
    .btn-icon { width: 30px; padding: 0; display: inline-flex; align-items: center; justify-content: center; }
    .row-inline { display: flex; align-items: center; gap: 6px; }
    .toast {
      margin: 8px 12px 0; padding: 7px 11px; border-radius: 6px; font-size: 12px; font-weight: 600;
    }
    .toast-info { background: var(--info-bg); color: var(--info-fg); }
    .toast-ok { background: var(--ok-bg); color: var(--ok-fg); }
    .toast-err { background: var(--err-bg); color: var(--err-fg); }
    .main-body { flex: 1; min-height: 0; overflow: hidden; display: flex; flex-direction: column; }
    .docs-layout { flex: 1; min-height: 0; display: grid; grid-template-columns: 260px minmax(0, 1fr); }
    @media (max-width: 680px) {
      .docs-layout { grid-template-columns: 1fr; grid-template-rows: 220px minmax(0, 1fr); }
      .sidebar { border-right: none; border-bottom: 1px solid var(--bd-1); }
    }
    .sidebar {
      display: flex; flex-direction: column; min-height: 0; border-right: 1px solid var(--bd-1); background: var(--bg-2);
    }
    .sidebar-controls { padding: 8px; display: flex; flex-direction: column; gap: 6px; border-bottom: 1px solid var(--bd-1); }
    .tree-scroll { flex: 1; overflow: auto; padding: 6px; }
    .tree-cat-btn, .tree-page {
      width: 100%; display: flex; align-items: center; gap: 6px; text-align: left;
      border: none; background: transparent; padding: 5px 6px 5px calc(8px + var(--depth, 0) * 14px);
      border-radius: 5px; cursor: pointer;
    }
    .tree-cat-btn { font-weight: 600; color: var(--fg-2); }
    .tree-cat-btn:hover, .tree-page:hover { background: var(--bg-3); color: var(--fg-1); }
    .tree-page.active { background: var(--info-bg); color: var(--info-fg); font-weight: 600; }
    .caret { width: 12px; flex: none; opacity: 0.75; }
    .cat-name, .page-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }
    .cat-count { font-size: 11px; color: var(--fg-3); }
    .page-dot { opacity: 0.55; flex: none; }
    .empty-tree { padding: 18px 10px; text-align: center; color: var(--fg-3); font-size: 12px; }
    .recent-box { border-top: 1px solid var(--bd-1); padding: 8px; display: flex; flex-direction: column; gap: 3px; }
    .recent-title { font-size: 11px; font-weight: 700; color: var(--fg-3); margin-bottom: 2px; }
    .recent-item {
      border: none; background: transparent; text-align: left; padding: 4px 6px; border-radius: 5px;
      cursor: pointer; font-size: 12px; color: var(--fg-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .recent-item:hover { background: var(--bg-3); color: var(--fg-1); }
    .doc-pane { display: flex; flex-direction: column; min-width: 0; min-height: 0; overflow: hidden; }
    .doc-header {
      padding: 12px 16px; border-bottom: 1px solid var(--bd-1); display: flex; align-items: flex-start;
      justify-content: space-between; gap: 10px; flex-wrap: wrap; background: var(--bg-1); flex-shrink: 0;
    }
    .doc-title { margin: 0; font-size: 16px; font-weight: 700; line-height: 1.35; }
    .doc-meta { margin-top: 4px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 11.5px; color: var(--fg-2); }
    .pill { background: var(--bg-2); border: 1px solid var(--bd-1); padding: 1px 6px; border-radius: 4px; font-family: var(--mono); font-size: 11px; }
    .doc-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .doc-body { flex: 1; overflow: auto; padding: 16px 20px 28px; }
    .raw-md {
      margin: 0; padding: 12px; border-radius: 8px; background: var(--bg-2); border: 1px solid var(--bd-1);
      font-family: var(--mono); font-size: 12px; white-space: pre-wrap; word-break: break-word;
    }
    .md-article { max-width: 920px; }
    .md-h { margin: 16px 0 8px; font-weight: 700; line-height: 1.35; }
    .md-h1 { font-size: 19px; padding-bottom: 6px; border-bottom: 1px solid var(--bd-1); }
    .md-h2 { font-size: 16px; }
    .md-h3 { font-size: 14px; }
    .md-h4 { font-size: 13px; }
    .md-p { margin: 0 0 10px; }
    .md-list { margin: 0 0 10px; padding-left: 20px; }
    .md-list li { margin-bottom: 4px; }
    .md-quote { margin: 0 0 12px; padding: 8px 12px; border-left: 3px solid var(--accent); background: var(--bg-2); color: var(--fg-2); border-radius: 0 6px 6px 0; }
    .md-hr { border: none; border-top: 1px solid var(--bd-1); margin: 14px 0; }
    .md-pre {
      position: relative; margin: 0 0 12px; padding: 10px 12px; border-radius: 8px;
      background: var(--bg-2); border: 1px solid var(--bd-1); overflow: auto;
      font-family: var(--mono); font-size: 12px; line-height: 1.45;
    }
    .md-lang { font-size: 10.5px; color: var(--fg-3); margin-bottom: 4px; text-transform: uppercase; }
    .md-article code {
      font-family: var(--mono); font-size: 12px; background: var(--bg-2); padding: 1px 4px; border-radius: 4px;
    }
    .md-pre code { background: transparent; padding: 0; }
    .md-table-wrap { overflow: auto; margin: 0 0 14px; }
    .md-table { width: 100%; border-collapse: collapse; font-size: 12px; }
    .md-table th, .md-table td { border: 1px solid var(--bd-1); padding: 6px 8px; text-align: left; vertical-align: top; }
    .md-table th { background: var(--bg-2); font-weight: 600; color: var(--fg-2); }
    .md-article a { color: var(--info-fg); text-decoration: none; }
    .md-article a:hover { text-decoration: underline; }
    .center-msg { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 24px; color: var(--fg-2); text-align: center; }
    .error-box { max-width: 480px; padding: 10px 12px; border-radius: 6px; background: var(--err-bg); color: var(--err-fg); font-size: 12px; }
    .unlock-inline { padding: 12px; border-radius: 8px; background: var(--bg-1); border: 1px solid var(--bd-1); display: flex; flex-direction: column; gap: 8px; }
    .unlock-title { font-weight: 700; }
    .settings-wrap { flex: 1; overflow: auto; padding: 14px 16px 24px; display: flex; flex-direction: column; gap: 14px; max-width: 760px; width: 100%; margin: 0 auto; }
    .card { background: var(--bg-2); border: 1px solid var(--bd-1); border-radius: 10px; padding: 14px 16px; display: flex; flex-direction: column; gap: 12px; }
    .card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
    .card h3 { margin: 0; font-size: 14.5px; }
    .muted { margin: 2px 0 0; color: var(--fg-2); font-size: 12px; }
    .status-badge { padding: 3px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 700; white-space: nowrap; }
    .status-ok { background: var(--ok-bg); color: var(--ok-fg); }
    .status-warn { background: var(--warn-bg); color: var(--warn-fg); }
    .kv-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 8px; }
    .kv-grid > div { background: var(--bg-1); border: 1px solid var(--bd-1); border-radius: 6px; padding: 7px 9px; display: flex; flex-direction: column; gap: 2px; }
    .kv-k { font-size: 11px; color: var(--fg-3); }
    .kv-v { font-size: 12.5px; font-weight: 600; word-break: break-all; }
    .subtabs { display: flex; gap: 6px; flex-wrap: wrap; border-bottom: 1px solid var(--bd-1); padding-bottom: 8px; }
    .subtab { border: 1px solid var(--bd-1); background: var(--bg-1); padding: 5px 10px; border-radius: 6px; cursor: pointer; font-weight: 600; color: var(--fg-2); }
    .subtab.active { background: var(--info-bg); color: var(--info-fg); border-color: var(--accent); }
    .form-field { display: flex; flex-direction: column; gap: 5px; margin-bottom: 10px; }
    .form-field label { font-size: 12px; font-weight: 600; }
    .btn-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .captcha-img { height: 32px; border-radius: 5px; border: 1px solid var(--bd-1); cursor: pointer; background: #fff; }
    .btn-accent-run { background: #16a34a; border-color: #16a34a; color: #fff; }
    .btn-accent-run:hover { background: #15803d; border-color: #15803d; }
    .btn-sm { height: 26px; padding: 0 8px; font-size: 11.5px; }
    .method-tag {
      display: inline-flex; align-items: center; justify-content: center; min-width: 44px; padding: 1px 5px;
      border-radius: 4px; font-family: var(--mono); font-size: 10.5px; font-weight: 700; flex: none;
    }
    .m-GET { background: var(--ok-bg); color: var(--ok-fg); }
    .m-POST { background: var(--info-bg); color: var(--info-fg); }
    .m-PUT, .m-PATCH { background: var(--warn-bg); color: var(--warn-fg); }
    .m-DELETE { background: var(--err-bg); color: var(--err-fg); }
    .m-OTHER { background: var(--bg-3); color: var(--fg-2); }
    .env-bar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; padding: 8px 12px; background: var(--bg-2); border-bottom: 1px solid var(--bd-1); flex-shrink: 0; }
    .env-pill {
      border: 1px solid var(--bd-1); background: var(--bg-1); color: var(--fg-2);
      padding: 4px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 700; cursor: pointer;
    }
    .env-pill:hover { background: var(--bg-3); color: var(--fg-1); }
    .env-pill.active.env-local { background: var(--ok-bg); color: var(--ok-fg); border-color: var(--ok-fg); }
    .env-pill.active.env-test { background: var(--info-bg); color: var(--info-fg); border-color: var(--info-fg); }
    .env-pill.active.env-prod { background: var(--err-bg); color: var(--err-fg); border-color: var(--err-fg); }
    .env-pill.active.env-pre, .env-pill.active.env-custom { background: var(--warn-bg); color: var(--warn-fg); border-color: var(--warn-fg); }
    .runner-layout { flex: 1; min-height: 0; display: grid; grid-template-columns: 300px minmax(0, 1fr); }
    @media (max-width: 760px) {
      .runner-layout { grid-template-columns: 1fr; grid-template-rows: 220px minmax(0, 1fr); }
    }
    .runner-pane { display: flex; flex-direction: column; min-width: 0; min-height: 0; overflow: hidden; background: var(--bg-1); }
    .runner-scroll { flex: 1; overflow: auto; padding: 10px 14px 20px; display: flex; flex-direction: column; gap: 10px; }
    .url-bar { display: flex; align-items: center; gap: 6px; flex-wrap: nowrap; }
    .url-bar select { width: 88px; flex: none; font-family: var(--mono); font-weight: 700; }
    .url-bar input { flex: 1; min-width: 0; font-family: var(--mono); }
    .resolved-preview {
      padding: 6px 10px; border-radius: 6px; background: var(--bg-2); border: 1px solid var(--bd-1);
      font-family: var(--mono); font-size: 11.5px; color: var(--fg-2); word-break: break-all; display: flex; flex-wrap: wrap; gap: 8px; align-items: center;
    }
    .resolved-preview strong { color: var(--fg-1); }
    .path-vars-bar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 6px 8px; border: 1px solid var(--bd-1); border-radius: 6px; background: var(--bg-2); }
    .path-vars-label { font-size: 11px; font-weight: 700; color: var(--fg-2); }
    .path-var-chip { display: inline-flex; align-items: center; gap: 5px; font-size: 11.5px; color: var(--fg-1); }
    .path-var-input { width: 110px; height: 24px; padding: 2px 6px; font-size: 11.5px; }
    .code-ep-item {
      width: 100%; border: 1px solid transparent; background: transparent; text-align: left;
      padding: 6px 8px; border-radius: 6px; cursor: pointer; display: flex; flex-direction: column; gap: 2px;
    }
    .code-ep-item:hover { background: var(--bg-3); }
    .code-ep-item.active { background: var(--info-bg); border-color: var(--accent); }
    .code-ep-top { display: flex; align-items: center; gap: 6px; min-width: 0; }
    .code-ep-path { font-family: var(--mono); font-size: 11.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; color: var(--fg-1); }
    .code-ep-sub { font-size: 11px; color: var(--fg-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding-left: 50px; }
    .ctrl-group-title { font-size: 11px; font-weight: 700; color: var(--fg-3); padding: 8px 6px 3px; text-transform: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .resp-box { border: 1px solid var(--bd-1); border-radius: 8px; overflow: hidden; display: flex; flex-direction: column; }
    .resp-head {
      padding: 7px 10px; background: var(--bg-2); border-bottom: 1px solid var(--bd-1);
      display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
    }
    .resp-pre {
      margin: 0; padding: 10px 12px; background: var(--bg-1); font-family: var(--mono); font-size: 12px;
      line-height: 1.45; max-height: 360px; overflow: auto; white-space: pre-wrap; word-break: break-word;
    }
    .env-card { border: 1px solid var(--bd-1); border-radius: 8px; padding: 10px 12px; background: var(--bg-1); display: flex; flex-direction: column; gap: 8px; }
    .grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 8px; }
    .preset-bar {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 6px;
      padding: 8px 10px; border-radius: 8px; background: var(--bg-2); border: 1px solid var(--bd-1);
    }
    .preset-cell { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
    .preset-cell label { font-size: 11px; font-weight: 700; color: var(--fg-2); }
    .preset-cell select, .preset-cell input { width: 100%; height: 28px; font-size: 12px; }
    .inline-row-grid { display: grid; grid-template-columns: 110px 1fr 1.4fr auto; gap: 6px; align-items: center; }
    .prefix-row-grid { display: grid; grid-template-columns: 1fr 1fr auto; gap: 6px; align-items: center; }
    .mono { font-family: var(--mono); }
    .hint-warn { padding: 8px 10px; border-radius: 6px; background: var(--warn-bg); color: var(--warn-fg); font-size: 12px; font-weight: 600; }
    .ep-switcher { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; padding: 6px 10px; background: var(--info-bg); border-radius: 6px; font-size: 12px; }
  </style>
</head>
<body>
  <div id="app"></div>
  <script>${bundledJs}</script>
</body>
</html>`;

  const distDir = path.join(ROOT, 'dist');
  fs.mkdirSync(distDir, { recursive: true });
  const outPath = path.join(distDir, 'app.html');
  fs.writeFileSync(outPath, html, 'utf8');
  console.log(`Built ${outPath} (${html.length} bytes)`);

  await esbuild.build({
    entryPoints: [path.join(ROOT, 'src', 'server.mjs')],
    bundle: true,
    outfile: path.join(distDir, 'server.mjs'),
    format: 'esm',
    platform: 'node',
    target: ['node18'],
    minify: true,
    banner: {
      js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);",
    },
  });
  const srvSize = fs.statSync(path.join(distDir, 'server.mjs')).size;
  console.log(`Built dist/server.mjs (${srvSize} bytes)`);
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
