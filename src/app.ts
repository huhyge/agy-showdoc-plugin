import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';

interface ShowDocViewer {
  uid?: string;
  username?: string;
  name?: string;
}

interface ShowDocPublicConfig {
  siteUrl: string;
  authType: string;
  username: string;
  hasSecret: boolean;
  hasSessionCookie: boolean;
  updatedAt?: string | null;
  configPath?: string;
}

interface ShowDocItem {
  itemId: string;
  name: string;
  description: string;
  url: string;
}

interface ShowDocPageNode {
  pageId: string;
  title: string;
  catId?: string;
  path?: string;
}

interface ShowDocCatalogNode {
  catId: string;
  name: string;
  pages: ShowDocPageNode[];
  catalogs: ShowDocCatalogNode[];
}

interface ShowDocCatalog {
  itemId: string;
  itemName: string;
  url: string;
  tree: {
    pages: ShowDocPageNode[];
    catalogs: ShowDocCatalogNode[];
  };
  pages: ShowDocPageNode[];
}

interface ShowDocPageDetail {
  pageId: string;
  itemId: string;
  title: string;
  author: string;
  updatedAt: string;
  content: string;
  url: string;
}

interface RecentPage {
  itemId: string;
  pageId: string;
  title: string;
  itemName: string;
  url: string;
  visitedAt: string;
}

interface PanelState {
  connected: boolean;
  needsAuth: boolean;
  view: 'docs' | 'settings';
  defaultSiteUrl: string;
  publicConfig: ShowDocPublicConfig;
  preferences?: {
    lastItemId?: string;
    lastPageId?: string;
    recentPages?: RecentPage[];
  };
  viewer: ShowDocViewer | null;
  items: ShowDocItem[];
  selectedItemId: string;
  catalog: ShowDocCatalog | null;
  selectedPage: ShowDocPageDetail | null;
  keyword: string;
  itemPasswordRequired?: boolean;
  pluginVersion?: string;
  updateInfo?: {
    ok?: boolean;
    repoSlug?: string;
    currentVersion?: string;
    latestVersion?: string;
    tagName?: string;
    hasUpdate?: boolean;
    downloadUrl?: string;
    releaseUrl?: string;
    releaseNotes?: string;
    isGitRepo?: boolean;
    checkedAt?: number;
    error?: string;
  } | null;
  error?: string;
  message?: string;
}

const app = new App({ name: 'ShowDoc Workbench', version: '1.2.0' }, {});

let state: PanelState = {
  connected: false,
  needsAuth: true,
  view: 'docs',
  defaultSiteUrl: '',
  publicConfig: {
    siteUrl: '',
    authType: '',
    username: '',
    hasSecret: false,
    hasSessionCookie: false,
  },
  viewer: null,
  items: [],
  selectedItemId: '',
  catalog: null,
  selectedPage: null,
  keyword: '',
  error: '',
};

let loading = true;
let loadingPage = false;
let toast: { type: 'info' | 'ok' | 'err'; text: string } | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;
let renderMode: 'rendered' | 'raw' = 'rendered';
let settingsTab: 'account' | 'cookie' | 'unlock' = 'account';
let captchaDataUrl = '';
let showAccountCaptcha = false;
let collapsedCats = new Set<string>();
let canMessage = false;
let canUpdateContext = false;
let canOpenLinks = false;
let updateDismissed = false;
let checkingUpdate = false;
let applyingUpdate = false;
let updateAppliedVersion = '';
let updateCheckStarted = false;

const root = document.getElementById('app')!;

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(text: string, type: 'info' | 'ok' | 'err' = 'info') {
  toast = { text, type };
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast = null;
    renderToastOnly();
  }, 4200);
  renderToastOnly();
}

function renderToastOnly() {
  const host = document.getElementById('toast-slot');
  if (!host) return;
  if (!toast) {
    host.innerHTML = '';
    return;
  }
  host.innerHTML = `<div class="toast toast-${toast.type}">${esc(toast.text)}</div>`;
}

function formatInlineMarkdown(raw: string): string {
  let s = esc(raw);
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" data-ext-link="$2">$1</a>');
  return s;
}

function renderMarkdown(md: string): string {
  if (!md || !md.trim()) {
    return '<div class="empty-doc">该文档内容为空。</div>';
  }
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    const fence = line.match(/^```([\w-]*)\s*$/);
    if (fence) {
      const lang = fence[1] || '';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      out.push(
        `<pre class="md-pre">${lang ? `<div class="md-lang">${esc(lang)}</div>` : ''}<code>${esc(codeLines.join('\n'))}</code></pre>`
      );
      continue;
    }

    // Blank line
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line.trim())) {
      out.push('<hr class="md-hr" />');
      i += 1;
      continue;
    }

    // Headings
    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      const level = heading[1].length;
      out.push(`<h${level} class="md-h md-h${level}">${formatInlineMarkdown(heading[2].trim())}</h${level}>`);
      i += 1;
      continue;
    }

    // Table
    if (line.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])) {
      const splitRow = (r: string) =>
        r
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
      const headers = splitRow(line);
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        bodyRows.push(splitRow(lines[i]));
        i += 1;
      }
      out.push(
        `<div class="md-table-wrap"><table class="md-table"><thead><tr>${headers
          .map((h) => `<th>${formatInlineMarkdown(h)}</th>`)
          .join('')}</tr></thead><tbody>${bodyRows
          .map(
            (r) =>
              `<tr>${headers
                .map((_, idx) => `<td>${formatInlineMarkdown(r[idx] ?? '')}</td>`)
                .join('')}</tr>`
          )
          .join('')}</tbody></table></div>`
      );
      continue;
    }

    // Blockquote
    if (line.trim().startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      out.push(`<blockquote class="md-quote">${quoteLines.map((l) => formatInlineMarkdown(l)).join('<br/>')}</blockquote>`);
      continue;
    }

    // Unordered list
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*+]\s+/, ''));
        i += 1;
      }
      out.push(`<ul class="md-list">${items.map((it) => `<li>${formatInlineMarkdown(it)}</li>`).join('')}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i += 1;
      }
      out.push(`<ol class="md-list">${items.map((it) => `<li>${formatInlineMarkdown(it)}</li>`).join('')}</ol>`);
      continue;
    }

    // Paragraph
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].startsWith('```') &&
      !lines[i].match(/^#{1,6}\s+/) &&
      !lines[i].trim().startsWith('>') &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i])
    ) {
      para.push(lines[i]);
      i += 1;
    }
    out.push(`<p class="md-p">${para.map((l) => formatInlineMarkdown(l)).join('<br/>')}</p>`);
  }

  return out.join('\n');
}

async function checkPluginUpdate(force = false) {
  if (!force && updateCheckStarted) return;
  updateCheckStarted = true;
  if (force) {
    checkingUpdate = true;
    render();
  }
  try {
    const sc = await callTool('showdoc_app_check_update', { force });
    if (sc.updateInfo) {
      state.updateInfo = sc.updateInfo as PanelState['updateInfo'];
      if (force) {
        const u = state.updateInfo;
        if (u?.hasUpdate) {
          updateDismissed = false;
          showToast(`发现新版本 v${u.latestVersion}（当前 v${state.pluginVersion || '1.2.0'}）`, 'info');
        } else if (u?.ok === false) {
          showToast(`检查更新失败: ${u.error || '网络异常'}`, 'err');
        } else {
          showToast(`当前已是最新版本 v${state.pluginVersion || '1.2.0'}`, 'ok');
        }
      }
    }
  } catch (err) {
    if (force) showToast(err instanceof Error ? err.message : String(err), 'err');
  } finally {
    checkingUpdate = false;
    render();
  }
}

async function applyPluginUpdate() {
  if (!state.updateInfo?.downloadUrl || applyingUpdate) return;
  applyingUpdate = true;
  render();
  try {
    const sc = await callTool('showdoc_app_apply_update', {
      downloadUrl: state.updateInfo.downloadUrl,
    });
    updateAppliedVersion = String(sc.updatedVersion || state.updateInfo.latestVersion || '');
    if (sc.updateInfo) state.updateInfo = sc.updateInfo as PanelState['updateInfo'];
    showToast(`已更新至 v${updateAppliedVersion}，请在 MCP Servers 中刷新 showdoc 服务或重启生效`, 'ok');
  } catch (err) {
    showToast(err instanceof Error ? err.message : String(err), 'err');
  } finally {
    applyingUpdate = false;
    render();
  }
}

function renderUpdateBanner(): string {
  if (updateAppliedVersion) {
    return `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 14px;background:var(--ok-bg);color:var(--ok-fg);border-bottom:1px solid var(--bd-1);font-size:12px;">
        <span>✅ 插件已更新至 <strong>v${esc(updateAppliedVersion)}</strong>，请在 Antigravity 的 <strong>MCP Servers</strong> 刷新 <code>showdoc</code> 服务或重启应用生效。</span>
        <button type="button" class="btn btn-secondary" id="btn-dismiss-update">关闭</button>
      </div>
    `;
  }
  const u = state.updateInfo;
  if (!u?.hasUpdate || updateDismissed) return '';
  return `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 14px;background:var(--info-bg);color:var(--info-fg);border-bottom:1px solid var(--bd-1);font-size:12px;">
      <span>
        🆕 发现新版本 <strong>v${esc(u.latestVersion)}</strong>（当前 v${esc(u.currentVersion || state.pluginVersion || '1.2.0')}）
        ${u.isGitRepo ? ' · 当前为 Git 源码挂载，请在仓库目录执行 <code>git pull && npm run build</code>' : ''}
      </span>
      <div class="btn-row" style="flex-shrink:0;">
        ${!u.isGitRepo && u.downloadUrl ? `<button type="button" class="btn btn-primary" id="btn-apply-update" ${applyingUpdate ? 'disabled' : ''}>${applyingUpdate ? '更新中...' : '立即更新'}</button>` : ''}
        ${u.releaseUrl ? `<button type="button" class="btn btn-secondary" id="btn-open-release" data-release-url="${esc(u.releaseUrl)}">查看更新</button>` : ''}
        <button type="button" class="btn btn-secondary" id="btn-dismiss-update">稍后</button>
      </div>
    </div>
  `;
}

function applyIncomingState(next: Partial<PanelState> | undefined) {
  if (!next) return;
  state = {
    ...state,
    ...next,
    publicConfig: next.publicConfig || state.publicConfig,
    items: Array.isArray(next.items) ? next.items : state.items,
  };
  if (next.message) {
    showToast(next.message, 'ok');
  } else if (next.error && state.view === 'settings') {
    showToast(next.error, 'err');
  }
  loading = false;
  render();
}

async function callTool(name: string, args: Record<string, unknown> = {}) {
  const res = await app.callServerTool({ name, arguments: args });
  const sc = (res?.structuredContent || {}) as Record<string, unknown>;
  if (res?.isError || sc.ok === false) {
    const err = new Error(String(sc.error || res?.content?.[0]?.type === 'text' ? (res.content[0] as { text?: string }).text : '调用失败'));
    (err as Error & { details?: Record<string, unknown> }).details = sc;
    throw err;
  }
  return sc;
}

async function bootstrap(args: Record<string, unknown> = {}) {
  loading = true;
  render();
  try {
    const sc = await callTool('showdoc_app_bootstrap', args);
    applyIncomingState(sc as unknown as PanelState);
  } catch (err) {
    loading = false;
    showToast(err instanceof Error ? err.message : String(err), 'err');
    render();
  }
}

async function loadProject(itemId: string, keyword = '') {
  if (!itemId) return;
  state.selectedItemId = itemId;
  state.keyword = keyword;
  state.itemPasswordRequired = false;
  state.error = '';
  loading = true;
  render();
  try {
    const sc = await callTool('showdoc_app_bootstrap', { view: 'docs', itemId, keyword });
    applyIncomingState(sc as unknown as PanelState);
  } catch (err) {
    loading = false;
    showToast(err instanceof Error ? err.message : String(err), 'err');
    render();
  }
}

async function loadPage(pageId: string) {
  if (!pageId) return;
  loadingPage = true;
  render();
  try {
    const sc = await callTool('showdoc_get_page', { urlOrPageId: pageId });
    const page = sc.page as ShowDocPageDetail | undefined;
    if (page) {
      state.selectedPage = page;
      state.error = '';
    }
  } catch (err) {
    showToast(err instanceof Error ? err.message : String(err), 'err');
  } finally {
    loadingPage = false;
    render();
  }
}

async function jumpToUrl(urlInput: string) {
  const trimmed = urlInput.trim();
  if (!trimmed) return;
  loading = true;
  render();
  try {
    const sc = await callTool('showdoc_app_bootstrap', { view: 'docs', url: trimmed });
    applyIncomingState(sc as unknown as PanelState);
  } catch (err) {
    loading = false;
    showToast(err instanceof Error ? err.message : String(err), 'err');
    render();
  }
}

async function refreshCaptcha() {
  try {
    const siteInput = document.getElementById('cfg-site-url') as HTMLInputElement | null;
    const sc = await callTool('showdoc_app_get_captcha', {
      siteUrl: siteInput?.value.trim() || state.publicConfig.siteUrl || state.defaultSiteUrl,
    });
    captchaDataUrl = String(sc.dataUrl || '');
    render();
  } catch (err) {
    showToast(err instanceof Error ? err.message : String(err), 'err');
  }
}

async function citePageToModel() {
  const page = state.selectedPage;
  if (!page || !canUpdateContext) return;
  const text = `ShowDoc 接口文档《${page.title}》\nURL: ${page.url}\n项目ID: ${page.itemId} | 页面ID: ${page.pageId} | 更新时间: ${page.updatedAt}\n\n${page.content}`;
  await app.updateModelContext({
    content: [
      {
        type: 'text',
        text,
        // @ts-expect-error Antigravity UI label extension
        _meta: { 'com.google.antigravity/ui': { label: `ShowDoc: ${page.title}` } },
      },
    ],
  });
  showToast(`已将《${page.title}》附加到下一条对话上下文`, 'ok');
}

async function sendPageToChat() {
  const page = state.selectedPage;
  if (!page || !canMessage) return;
  await app.sendMessage({
    role: 'user',
    content: [
      {
        type: 'text',
        text: `请参考这份 ShowDoc 接口文档《${page.title}》（${page.url}，pageId: ${page.pageId}）并结合当前项目代码进行分析或对接。`,
      },
    ],
  });
  showToast(`已发送《${page.title}》到当前对话`, 'ok');
}

function renderCatalogNodes(catalogs: ShowDocCatalogNode[], depth = 0): string {
  if (!catalogs || !catalogs.length) return '';
  return catalogs
    .map((cat) => {
      const key = `${state.selectedItemId}:${cat.catId}`;
      const collapsed = collapsedCats.has(key);
      const childCount = (cat.pages?.length || 0) + (cat.catalogs?.length || 0);
      return `
        <div class="tree-cat" style="--depth:${depth}">
          <button type="button" class="tree-cat-btn" data-toggle-cat="${esc(key)}">
            <span class="caret">${collapsed ? '▸' : '▾'}</span>
            <span class="cat-name">${esc(cat.name)}</span>
            <span class="cat-count">${childCount}</span>
          </button>
          ${
            collapsed
              ? ''
              : `<div class="tree-children">
                  ${renderPageLinks(cat.pages || [], depth + 1)}
                  ${renderCatalogNodes(cat.catalogs || [], depth + 1)}
                </div>`
          }
        </div>
      `;
    })
    .join('');
}

function renderPageLinks(pages: ShowDocPageNode[], depth = 0): string {
  if (!pages || !pages.length) return '';
  return pages
    .map((p) => {
      const active = state.selectedPage && String(state.selectedPage.pageId) === String(p.pageId);
      return `
        <button type="button" class="tree-page ${active ? 'active' : ''}" style="--depth:${depth}" data-open-page="${esc(p.pageId)}" title="${esc(p.title)}">
          <span class="page-dot">•</span>
          <span class="page-title">${esc(p.title)}</span>
        </button>
      `;
    })
    .join('');
}

function renderDocsView(): string {
  const recentPages = state.preferences?.recentPages || [];
  const itemOptions = state.items
    .map(
      (it) =>
        `<option value="${esc(it.itemId)}" ${it.itemId === state.selectedItemId ? 'selected' : ''}>${esc(it.name)} (#${esc(it.itemId)})</option>`
    )
    .join('');

  const page = state.selectedPage;

  return `
    <div class="docs-layout">
      <aside class="sidebar">
        <div class="sidebar-controls">
          <div class="row-inline">
            <select id="project-select" class="input select-grow" aria-label="选择 ShowDoc 项目">
              ${itemOptions || '<option value="">暂无已加载项目</option>'}
            </select>
            <button type="button" class="btn btn-icon" id="btn-refresh-project" title="刷新当前项目目录">↻</button>
          </div>
          <form id="catalog-search-form" class="row-inline">
            <input id="catalog-search-input" class="input" type="search" placeholder="搜索当前项目文档..." value="${esc(state.keyword)}" />
            <button type="submit" class="btn btn-secondary">搜</button>
          </form>
        </div>

        <div class="tree-scroll">
          ${
            state.itemPasswordRequired
              ? `<div class="unlock-inline">
                  <div class="unlock-title">项目 #${esc(state.selectedItemId)} 需要访问密码</div>
                  <p class="muted">请输入项目访问密码与验证码，通过后会话将 DPAPI 加密持久化。</p>
                  <button type="button" class="btn btn-primary" id="btn-go-unlock">去输入项目密码解锁</button>
                </div>`
              : state.catalog
              ? `${renderPageLinks(state.catalog.tree?.pages || [], 0)}${renderCatalogNodes(state.catalog.tree?.catalogs || [], 0)}${
                  !state.catalog.pages?.length ? '<div class="empty-tree">未找到匹配文档</div>' : ''
                }`
              : `<div class="empty-tree">${loading ? '正在加载目录...' : '请选择项目或粘贴 ShowDoc 链接'}</div>`
          }
        </div>

        ${
          recentPages.length
            ? `<div class="recent-box">
                <div class="recent-title">最近查看</div>
                ${recentPages
                  .slice(0, 4)
                  .map(
                    (rp) => `<button type="button" class="recent-item" data-open-page="${esc(rp.pageId)}" title="${esc(rp.title)}">${esc(rp.title || `#${rp.pageId}`)}</button>`
                  )
                  .join('')}
              </div>`
            : ''
        }
      </aside>

      <main class="doc-pane">
        ${
          loadingPage
            ? '<div class="center-msg">正在加载文档内容...</div>'
            : page
            ? `
              <div class="doc-header">
                <div class="doc-header-main">
                  <h2 class="doc-title">${esc(page.title)}</h2>
                  <div class="doc-meta">
                    <span class="pill">项目 #${esc(page.itemId)}</span>
                    <span class="pill">页面 #${esc(page.pageId)}</span>
                    ${page.author ? `<span>作者：${esc(page.author)}</span>` : ''}
                    ${page.updatedAt ? `<span>更新：${esc(page.updatedAt)}</span>` : ''}
                  </div>
                </div>
                <div class="doc-actions">
                  ${canUpdateContext ? '<button type="button" class="btn btn-primary" id="btn-cite-doc">引用到对话</button>' : ''}
                  ${canMessage ? '<button type="button" class="btn btn-secondary" id="btn-send-doc">发给助手</button>' : ''}
                  <button type="button" class="btn btn-secondary" id="btn-toggle-mode">${renderMode === 'rendered' ? '原文' : '渲染'}</button>
                  <button type="button" class="btn btn-secondary" id="btn-copy-md">复制</button>
                  ${canOpenLinks && page.url ? `<button type="button" class="btn btn-secondary" id="btn-open-ext" data-url="${esc(page.url)}">浏览器打开</button>` : ''}
                </div>
              </div>
              <div class="doc-body">
                ${
                  renderMode === 'raw'
                    ? `<pre class="raw-md"><code>${esc(page.content)}</code></pre>`
                    : `<article class="md-article">${renderMarkdown(page.content)}</article>`
                }
              </div>
            `
            : `<div class="center-msg">
                <div class="empty-hero">从左侧目录选择接口文档，或在顶部直接粘贴 ShowDoc 链接跳转。</div>
                ${state.error ? `<div class="error-box">${esc(state.error)}</div>` : ''}
              </div>`
        }
      </main>
    </div>
  `;
}

function renderSettingsView(): string {
  const cfg = state.publicConfig;
  const connectedBadge = state.connected
    ? `<span class="status-badge status-ok">已授权 · ${esc(state.viewer?.name || state.viewer?.username || cfg.authType)}</span>`
    : `<span class="status-badge status-warn">未授权</span>`;

  return `
    <div class="settings-wrap">
      <section class="card">
        <div class="card-head">
          <div>
            <h3>当前 ShowDoc 连接状态</h3>
            <p class="muted">凭据与会话通过 Windows DPAPI (CurrentUser) 加密保存在本地插件目录，不会暴露给对话上下文或代码仓库。</p>
          </div>
          ${connectedBadge}
        </div>
        <div class="kv-grid">
          <div><span class="kv-k">站点地址</span><span class="kv-v">${esc(cfg.siteUrl || state.defaultSiteUrl)}</span></div>
          <div><span class="kv-k">授权方式</span><span class="kv-v">${esc(cfg.authType || '未配置')}</span></div>
          <div><span class="kv-k">登录账号</span><span class="kv-v">${esc(state.viewer?.name ? `${state.viewer.name} (${state.viewer.username})` : cfg.username || '—')}</span></div>
          <div><span class="kv-k">更新时间</span><span class="kv-v">${esc(cfg.updatedAt ? cfg.updatedAt.replace('T', ' ').slice(0, 19) : '—')}</span></div>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn-secondary" id="btn-test-conn">刷新并测试连接</button>
          <button type="button" class="btn btn-secondary" id="btn-check-update" ${checkingUpdate ? 'disabled' : ''}>${checkingUpdate ? '检查中...' : `检查更新 (v${esc(state.pluginVersion || '1.2.0')})`}</button>
          ${state.updateInfo?.hasUpdate && !state.updateInfo.isGitRepo && state.updateInfo.downloadUrl ? `<button type="button" class="btn btn-primary" id="btn-settings-apply-update" ${applyingUpdate ? 'disabled' : ''}>${applyingUpdate ? '更新中...' : `更新到 v${esc(state.updateInfo.latestVersion)}`}</button>` : ''}
          ${
            cfg.hasSecret || cfg.hasSessionCookie
              ? '<button type="button" class="btn btn-danger" id="btn-logout">清除本地授权</button>'
              : ''
          }
        </div>
      </section>

      <section class="card">
        <div class="subtabs">
          <button type="button" class="subtab ${settingsTab === 'account' ? 'active' : ''}" data-settings-tab="account">账号密码登录（推荐）</button>
          <button type="button" class="subtab ${settingsTab === 'unlock' ? 'active' : ''}" data-settings-tab="unlock">项目密码解锁</button>
          <button type="button" class="subtab ${settingsTab === 'cookie' ? 'active' : ''}" data-settings-tab="cookie">浏览器 Cookie 授权</button>
        </div>

        <div class="form-field">
          <label for="cfg-site-url">ShowDoc 地址</label>
          <input id="cfg-site-url" class="input" type="url" value="${esc(cfg.siteUrl || state.defaultSiteUrl)}" placeholder="https://showdoc.example.com" />
        </div>

        ${
          settingsTab === 'account'
            ? `
              <form id="form-account-auth">
                <div class="form-field">
                  <label for="cfg-username">用户名</label>
                  <input id="cfg-username" class="input" type="text" value="${esc(cfg.username || '')}" placeholder="输入 ShowDoc 用户名" autocomplete="username" />
                </div>
                <div class="form-field">
                  <label for="cfg-password">密码 ${cfg.authType === 'account' && cfg.hasSecret ? '<span class="muted">（留空则沿用已加密保存的密码）</span>' : ''}</label>
                  <input id="cfg-password" class="input" type="password" placeholder="${cfg.authType === 'account' && cfg.hasSecret ? '留空保持当前密码' : '输入 ShowDoc 密码'}" autocomplete="current-password" />
                </div>
                ${
                  showAccountCaptcha
                    ? `<div class="form-field">
                        <label for="cfg-login-vcode">验证码</label>
                        <div class="row-inline">
                          <input id="cfg-login-vcode" class="input" type="text" placeholder="输入右侧图形验证码" />
                          ${captchaDataUrl ? `<img src="${captchaDataUrl}" class="captcha-img" alt="验证码" id="img-captcha" title="点击刷新" />` : ''}
                          <button type="button" class="btn btn-secondary" id="btn-refresh-captcha">刷新验证码</button>
                        </div>
                      </div>`
                    : ''
                }
                <div class="btn-row">
                  <button type="submit" class="btn btn-primary">登录并加密保存</button>
                </div>
              </form>
            `
            : settingsTab === 'unlock'
            ? `
              <form id="form-item-unlock">
                <p class="muted">适用于需要单独输入「项目访问密码 + 验证码」的私有 ShowDoc 项目。</p>
                <div class="form-field">
                  <label for="cfg-unlock-item">项目 ID</label>
                  <input id="cfg-unlock-item" class="input" type="text" value="${esc(state.selectedItemId || '')}" placeholder="例如 1" />
                </div>
                <div class="form-field">
                  <label for="cfg-unlock-pwd">项目访问密码</label>
                  <input id="cfg-unlock-pwd" class="input" type="password" placeholder="输入项目访问密码" />
                </div>
                <div class="form-field">
                  <label for="cfg-unlock-vcode">验证码</label>
                  <div class="row-inline">
                    <input id="cfg-unlock-vcode" class="input" type="text" placeholder="输入验证码" />
                    ${captchaDataUrl ? `<img src="${captchaDataUrl}" class="captcha-img" alt="验证码" id="img-captcha" title="点击刷新" />` : ''}
                    <button type="button" class="btn btn-secondary" id="btn-refresh-captcha">${captchaDataUrl ? '换一张' : '获取验证码'}</button>
                  </div>
                </div>
                <div class="btn-row">
                  <button type="submit" class="btn btn-primary">验证并保存项目会话</button>
                </div>
              </form>
            `
            : `
              <form id="form-cookie-auth">
                <p class="muted">从浏览器 DevTools 的请求头中复制 <code>Cookie</code>（如 <code>PHPSESSID=...; cookie_token=...</code>），保存后将使用 DPAPI 加密。</p>
                <div class="form-field">
                  <label for="cfg-cookie">Cookie 字符串</label>
                  <textarea id="cfg-cookie" class="input textarea" rows="3" placeholder="PHPSESSID=...; cookie_token=..."></textarea>
                </div>
                <div class="btn-row">
                  <button type="submit" class="btn btn-primary">加密保存 Cookie</button>
                </div>
              </form>
            `
        }
      </section>
    </div>
  `;
}

function render() {
  const userLabel = state.viewer?.name || state.viewer?.username || (state.connected ? 'Cookie 已授权' : '未登录');
  root.innerHTML = `
    <div class="shell">
      <header class="topbar">
        <div class="brand">
          <span class="brand-badge">SD</span>
          <span>ShowDoc</span>
          <span class="user-chip ${state.connected ? 'ok' : 'warn'}">${esc(userLabel)}</span>
        </div>

        <form id="quick-jump-form" class="jump-form">
          <input id="quick-jump-input" class="input jump-input" type="text" placeholder="粘贴 ShowDoc 链接或 pageId（如 100）回车直达..." />
          <button type="submit" class="btn btn-secondary">打开</button>
        </form>

        <nav class="nav-tabs">
          <button type="button" class="nav-tab ${state.view === 'docs' ? 'active' : ''}" data-view="docs">接口文档</button>
          <button type="button" class="nav-tab ${state.view === 'settings' ? 'active' : ''}" data-view="settings">授权设置</button>
        </nav>
      </header>
      ${renderUpdateBanner()}
      <div id="toast-slot"></div>

      <div class="main-body">
        ${state.view === 'settings' ? renderSettingsView() : renderDocsView()}
      </div>
    </div>
  `;
  renderToastOnly();
  bindEvents();
}

function bindEvents() {
  // Top view switch
  root.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.view = btn.dataset.view === 'settings' ? 'settings' : 'docs';
      render();
    });
  });

  // Quick URL jump
  const jumpForm = document.getElementById('quick-jump-form') as HTMLFormElement | null;
  jumpForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('quick-jump-input') as HTMLInputElement | null;
    if (input?.value.trim()) {
      jumpToUrl(input.value.trim());
    }
  });

  // Project select & refresh
  const projectSelect = document.getElementById('project-select') as HTMLSelectElement | null;
  projectSelect?.addEventListener('change', () => {
    if (projectSelect.value) {
      loadProject(projectSelect.value, '');
    }
  });

  document.getElementById('btn-refresh-project')?.addEventListener('click', () => {
    bootstrap({ view: 'docs', itemId: state.selectedItemId, pageId: state.selectedPage?.pageId || '' });
  });

  // Catalog search
  const searchForm = document.getElementById('catalog-search-form') as HTMLFormElement | null;
  searchForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const kw = (document.getElementById('catalog-search-input') as HTMLInputElement | null)?.value.trim() || '';
    if (state.selectedItemId) {
      loadProject(state.selectedItemId, kw);
    }
  });

  // Tree toggles & page clicks
  root.querySelectorAll<HTMLButtonElement>('[data-toggle-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.toggleCat!;
      if (collapsedCats.has(key)) collapsedCats.delete(key);
      else collapsedCats.add(key);
      render();
    });
  });

  root.querySelectorAll<HTMLButtonElement>('[data-open-page]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = btn.dataset.openPage!;
      if (pid) loadPage(pid);
    });
  });

  // Go unlock button
  document.getElementById('btn-go-unlock')?.addEventListener('click', () => {
    state.view = 'settings';
    settingsTab = 'unlock';
    render();
    refreshCaptcha();
  });

  // Doc actions
  document.getElementById('btn-cite-doc')?.addEventListener('click', () => {
    citePageToModel().catch((err) => showToast(err instanceof Error ? err.message : String(err), 'err'));
  });
  document.getElementById('btn-send-doc')?.addEventListener('click', () => {
    sendPageToChat().catch((err) => showToast(err instanceof Error ? err.message : String(err), 'err'));
  });
  document.getElementById('btn-toggle-mode')?.addEventListener('click', () => {
    renderMode = renderMode === 'rendered' ? 'raw' : 'rendered';
    render();
  });
  document.getElementById('btn-copy-md')?.addEventListener('click', async () => {
    if (!state.selectedPage) return;
    try {
      await navigator.clipboard.writeText(state.selectedPage.content || '');
      showToast('已复制 Markdown 原文', 'ok');
    } catch {
      showToast('复制失败，请切换至原文视图手动复制', 'err');
    }
  });
  document.getElementById('btn-open-ext')?.addEventListener('click', (e) => {
    const url = (e.currentTarget as HTMLElement).dataset.url;
    if (url && canOpenLinks) {
      app.openLink({ url }).catch(() => {});
    }
  });
  root.querySelectorAll<HTMLAnchorElement>('[data-ext-link]').forEach((a) => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      const url = a.dataset.extLink;
      if (url && canOpenLinks) {
        app.openLink({ url }).catch(() => {});
      }
    });
  });

  // Settings tabs
  root.querySelectorAll<HTMLButtonElement>('[data-settings-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      settingsTab = btn.dataset.settingsTab as 'account' | 'cookie' | 'unlock';
      render();
      if (settingsTab === 'unlock' && !captchaDataUrl) {
        refreshCaptcha();
      }
    });
  });

  document.getElementById('btn-test-conn')?.addEventListener('click', () => {
    bootstrap({ view: 'settings' });
  });
  document.getElementById('btn-check-update')?.addEventListener('click', () => checkPluginUpdate(true));
  document.getElementById('btn-apply-update')?.addEventListener('click', () => applyPluginUpdate());
  document.getElementById('btn-settings-apply-update')?.addEventListener('click', () => applyPluginUpdate());
  document.getElementById('btn-dismiss-update')?.addEventListener('click', () => {
    updateDismissed = true;
    updateAppliedVersion = '';
    render();
  });
  document.getElementById('btn-open-release')?.addEventListener('click', (e) => {
    const url = (e.currentTarget as HTMLElement).dataset.releaseUrl;
    if (url && canOpenLinks) {
      app.openLink({ url }).catch(() => {});
    } else if (url) {
      window.open(url, '_blank');
    }
  });

  document.getElementById('btn-logout')?.addEventListener('click', async () => {
    try {
      const sc = await callTool('showdoc_app_logout', {});
      applyIncomingState(sc as unknown as PanelState);
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'err');
    }
  });

  document.getElementById('btn-refresh-captcha')?.addEventListener('click', () => {
    refreshCaptcha();
  });
  document.getElementById('img-captcha')?.addEventListener('click', () => {
    refreshCaptcha();
  });

  // Account login submit
  const accountForm = document.getElementById('form-account-auth') as HTMLFormElement | null;
  accountForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const siteUrl = (document.getElementById('cfg-site-url') as HTMLInputElement | null)?.value.trim() || state.defaultSiteUrl;
    const username = (document.getElementById('cfg-username') as HTMLInputElement | null)?.value.trim() || '';
    const password = (document.getElementById('cfg-password') as HTMLInputElement | null)?.value || '';
    const vCode = (document.getElementById('cfg-login-vcode') as HTMLInputElement | null)?.value.trim() || '';
    try {
      const sc = await callTool('showdoc_app_save_auth', {
        siteUrl,
        authType: 'account',
        username,
        password,
        vCode,
      });
      showAccountCaptcha = false;
      captchaDataUrl = '';
      applyIncomingState(sc as unknown as PanelState);
    } catch (err) {
      const details = (err as Error & { details?: Record<string, unknown> }).details;
      if (details?.captchaRequired) {
        showAccountCaptcha = true;
        refreshCaptcha();
      }
      showToast(err instanceof Error ? err.message : String(err), 'err');
    }
  });

  // Cookie auth submit
  const cookieForm = document.getElementById('form-cookie-auth') as HTMLFormElement | null;
  cookieForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const siteUrl = (document.getElementById('cfg-site-url') as HTMLInputElement | null)?.value.trim() || state.defaultSiteUrl;
    const cookie = (document.getElementById('cfg-cookie') as HTMLTextAreaElement | null)?.value.trim() || '';
    try {
      const sc = await callTool('showdoc_app_save_auth', {
        siteUrl,
        authType: 'cookie',
        cookie,
      });
      applyIncomingState(sc as unknown as PanelState);
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'err');
    }
  });

  // Unlock project password submit
  const unlockForm = document.getElementById('form-item-unlock') as HTMLFormElement | null;
  unlockForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const siteUrl = (document.getElementById('cfg-site-url') as HTMLInputElement | null)?.value.trim() || state.defaultSiteUrl;
    const itemId = (document.getElementById('cfg-unlock-item') as HTMLInputElement | null)?.value.trim() || '';
    const password = (document.getElementById('cfg-unlock-pwd') as HTMLInputElement | null)?.value || '';
    const vCode = (document.getElementById('cfg-unlock-vcode') as HTMLInputElement | null)?.value.trim() || '';
    try {
      const sc = await callTool('showdoc_app_unlock_item', {
        siteUrl,
        itemId,
        password,
        vCode,
      });
      captchaDataUrl = '';
      applyIncomingState(sc as unknown as PanelState);
    } catch (err) {
      refreshCaptcha();
      showToast(err instanceof Error ? err.message : String(err), 'err');
    }
  });
}

function applyTheme(ctx: { theme?: string; styles?: { variables?: Record<string, string> } } | undefined) {
  if (!ctx) return;
  if (ctx.theme) {
    applyDocumentTheme(ctx.theme as 'light' | 'dark');
    document.documentElement.setAttribute('data-theme', ctx.theme);
  }
  if (ctx.styles?.variables) {
    applyHostStyleVariables(ctx.styles.variables);
  }
}

app.ontoolinput = () => {
  loading = true;
  render();
};

app.ontoolresult = (result) => {
  applyIncomingState(result?.structuredContent as unknown as PanelState | undefined);
};

app.onhostcontextchanged = (ctx) => {
  applyTheme(ctx as { theme?: string; styles?: { variables?: Record<string, string> } });
};

async function init() {
  render();
  await app.connect();
  const caps = app.getHostCapabilities() as Record<string, unknown> | undefined;
  canMessage = Boolean(caps?.message);
  canUpdateContext = Boolean(caps?.updateModelContext);
  canOpenLinks = Boolean(caps?.openLinks);
  applyTheme(app.getHostContext() as { theme?: string; styles?: { variables?: Record<string, string> } });
  // If no tool result arrived within a short tick (e.g. reopened frame), bootstrap directly.
  setTimeout(() => {
    if (loading) {
      bootstrap({});
    }
    checkPluginUpdate(false);
  }, 180);
}

init().catch((err) => {
  loading = false;
  showToast(err instanceof Error ? err.message : String(err), 'err');
  render();
});
