import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { ShowDocClient, parseShowdocRef } from './showdoc-client.mjs';
import { DEFAULT_SITE_URL, ShowDocStore, resolveDataDir } from './store.mjs';
import { PluginUpdater } from './updater.mjs';
import { listAgyProjects } from './agy-projects.mjs';
import { parseShowDocApiEndpoints, scanWorkspaceApiEndpoints } from './api-parser.mjs';
import { executeApiRequest, resolveTargetRequest } from './api-runner.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PLUGIN_ROOT = path.resolve(__dirname, '..');
const APP_URI = 'ui://showdoc/app.html';

const dataDir = resolveDataDir();
const store = new ShowDocStore(dataDir);
const updater = new PluginUpdater({ pluginRoot: PLUGIN_ROOT, dataDir, defaultRepo: 'huhyge/agy-showdoc-plugin' });

// Lightweight in-memory TTL caches to avoid repeated ShowDoc network waterfalls & disk scans
const SESSION_CACHE_TTL_MS = 60_000;
const SCAN_CACHE_TTL_MS = 60_000;
const PROJECTS_CACHE_TTL_MS = 30_000;

let showdocMetaCache = { siteUrl: '', viewer: null, items: null, fetchedAt: 0 };
let agyProjectsCache = { data: null, fetchedAt: 0 };
const codeScanCache = new Map();

function invalidateShowdocMetaCache() {
  showdocMetaCache = { siteUrl: '', viewer: null, items: null, fetchedAt: 0 };
}

function getCachedAgyProjects(force = false) {
  const now = Date.now();
  if (!force && agyProjectsCache.data && now - agyProjectsCache.fetchedAt < PROJECTS_CACHE_TTL_MS) {
    return agyProjectsCache.data;
  }
  const data = listAgyProjects();
  agyProjectsCache = { data, fetchedAt: now };
  return data;
}

function getCachedScanWorkspace(dirs, { keyword = '', source = 'all', limit = 400, forceRefresh = false } = {}) {
  const key = `${dirs.join('|')}::${source}`;
  const now = Date.now();
  let raw = !forceRefresh ? codeScanCache.get(key) : null;
  if (!raw || now - raw.fetchedAt >= SCAN_CACHE_TTL_MS) {
    const full = scanWorkspaceApiEndpoints(dirs, { keyword: '', source, limit: 2000 });
    raw = { full, fetchedAt: now };
    codeScanCache.set(key, raw);
  }
  const kw = String(keyword || '').trim().toLowerCase();
  let list = raw.full.endpoints;
  if (kw) {
    const tokens = kw.split(/\s+/).filter(Boolean);
    list = list.filter((ep) => {
      const hay = `${ep.method} ${ep.path} ${ep.controller} ${ep.methodName} ${ep.name} ${ep.relFile}`.toLowerCase();
      return tokens.every((t) => hay.includes(t));
    });
  }
  return {
    scannedRepos: raw.full.scannedRepos,
    total: list.length,
    truncated: list.length > limit,
    endpoints: list.slice(0, limit),
  };
}

function createClient(overrideSiteUrl = '') {
  const creds = store.getCredentials();
  const siteUrl = String(overrideSiteUrl || creds.siteUrl || DEFAULT_SITE_URL).trim().replace(/\/+$/, '');
  return new ShowDocClient({
    siteUrl,
    authType: creds.authType,
    username: creds.username,
    secret: creds.secret,
    sessionCookie: creds.sessionCookie,
    onCookieUpdate: (cookie) => store.updateSessionCookie(cookie),
  });
}

function hasSavedAuth() {
  const pub = store.getPublicConfig();
  return Boolean(pub.hasSecret || pub.hasSessionCookie);
}

function okResult(text, structuredContent) {
  return {
    content: [{ type: 'text', text }],
    structuredContent,
  };
}

function errResult(error, extra = {}) {
  const message = error instanceof Error ? error.message : String(error);
  const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
  return {
    isError: true,
    content: [{ type: 'text', text: message }],
    structuredContent: { ok: false, error: message, code, ...extra },
  };
}

async function buildPanelState({ view = 'docs', url = '', itemId = '', pageId = '', keyword = '', forceRefresh = false } = {}) {
  // Warm ALL DPAPI secrets in one single batch PowerShell call (0ms on all subsequent calls)
  store.warmAllSecrets();
  const publicConfig = store.getPublicConfig();
  const preferences = store.getPreferences();
  const apiConfig = store.getPublicApiConfig();
  const apiHistory = store.getApiHistory();
  const agyProjects = getCachedAgyProjects(forceRefresh);
  const ref = url ? parseShowdocRef(url) : { siteUrl: '', itemId: '', pageId: '' };
  const targetSiteUrl = ref.siteUrl || publicConfig.siteUrl || DEFAULT_SITE_URL;
  const targetItemId = String(itemId || ref.itemId || '').trim();
  const targetPageId = String(pageId || ref.pageId || '').trim();
  const validViews = new Set(['docs', 'code', 'runner', 'settings']);
  const requestedView = validViews.has(view) ? view : 'docs';

  if (!hasSavedAuth()) {
    return {
      ok: true,
      connected: false,
      needsAuth: true,
      view: requestedView === 'code' || requestedView === 'runner' ? requestedView : 'settings',
      defaultSiteUrl: DEFAULT_SITE_URL,
      pluginVersion: updater.getCurrentVersion(),
      updateInfo: updater.getCachedUpdateInfo(),
      publicConfig,
      preferences,
      apiConfig,
      apiHistory,
      agyProjects,
      viewer: null,
      items: [],
      selectedItemId: targetItemId,
      catalog: null,
      selectedPage: null,
      parsedPageEndpoints: [],
      keyword: String(keyword || ''),
      error: '',
    };
  }

  const client = createClient(targetSiteUrl);
  let viewer = null;
  let items = [];
  let connected = false;
  let authError = '';

  const now = Date.now();
  const canUseMetaCache =
    !forceRefresh &&
    showdocMetaCache.siteUrl === targetSiteUrl &&
    now - showdocMetaCache.fetchedAt < SESSION_CACHE_TTL_MS &&
    showdocMetaCache.viewer !== null;

  // Kick off independent requests in parallel
  const preActiveItemId = targetItemId || preferences.lastItemId || '';
  const pagePromise = targetPageId ? client.getPageInfo(targetPageId).catch((err) => ({ __err: err })) : null;
  const earlyCatalogPromise =
    preActiveItemId && !targetPageId
      ? client.getItemCatalog(preActiveItemId, keyword || '').catch((err) => ({ __err: err }))
      : null;

  if (canUseMetaCache) {
    viewer = showdocMetaCache.viewer;
    items = showdocMetaCache.items || [];
    connected = true;
  } else {
    const [viewerRes, itemsRes] = await Promise.allSettled([client.getUserInfo(), client.listMyItems()]);
    if (viewerRes.status === 'fulfilled') {
      viewer = viewerRes.value;
      connected = true;
      items = itemsRes.status === 'fulfilled' ? itemsRes.value : [];
      showdocMetaCache = { siteUrl: targetSiteUrl, viewer, items, fetchedAt: Date.now() };
    } else {
      authError = viewerRes.reason instanceof Error ? viewerRes.reason.message : String(viewerRes.reason);
      connected = publicConfig.authType === 'cookie';
      items = itemsRes.status === 'fulfilled' ? itemsRes.value : [];
    }
  }

  let activeItemId = targetItemId || preferences.lastItemId || (items[0]?.itemId || '');
  let selectedPage = null;
  let pageError = '';

  if (pagePromise) {
    const pRes = await pagePromise;
    if (pRes && pRes.__err) {
      pageError = pRes.__err instanceof Error ? pRes.__err.message : String(pRes.__err);
    } else if (pRes) {
      selectedPage = pRes;
      if (selectedPage.itemId) {
        activeItemId = selectedPage.itemId;
      }
    }
  }

  let catalog = null;
  let catalogError = '';
  let itemPasswordRequired = false;

  if (activeItemId) {
    try {
      if (earlyCatalogPromise && activeItemId === preActiveItemId) {
        const cRes = await earlyCatalogPromise;
        if (cRes && cRes.__err) throw cRes.__err;
        catalog = cRes;
      } else {
        catalog = await client.getItemCatalog(activeItemId, keyword || '');
      }
      if (!selectedPage && !targetPageId) {
        const fallbackPageId =
          preferences.lastItemId === activeItemId && preferences.lastPageId
            ? preferences.lastPageId
            : catalog?.pages?.[0]?.pageId || '';
        if (fallbackPageId) {
          try {
            selectedPage = await client.getPageInfo(fallbackPageId);
          } catch {
            selectedPage = null;
          }
        }
      }
    } catch (err) {
      catalogError = err instanceof Error ? err.message : String(err);
      if (err && (err.code === 'ITEM_PASSWORD_REQUIRED' || err.errorCode === 10307 || err.errorCode === 10103)) {
        itemPasswordRequired = true;
      }
    }
  }

  let latestPrefs = preferences;
  if (selectedPage) {
    latestPrefs = store.recordRecentPage({
      itemId: selectedPage.itemId || activeItemId,
      pageId: selectedPage.pageId,
      title: selectedPage.title,
      itemName: catalog?.itemName || items.find((i) => i.itemId === (selectedPage.itemId || activeItemId))?.name || '',
      url: selectedPage.url,
    });
  }

  const parsedPageEndpoints = selectedPage
    ? parseShowDocApiEndpoints(selectedPage.content, selectedPage.title)
    : [];

  return {
    ok: true,
    connected,
    needsAuth: !connected && !selectedPage && !catalog,
    view:
      requestedView === 'code' || requestedView === 'runner'
        ? requestedView
        : !connected && !selectedPage && !catalog
        ? 'settings'
        : requestedView,
    defaultSiteUrl: DEFAULT_SITE_URL,
    pluginVersion: updater.getCurrentVersion(),
    updateInfo: updater.getCachedUpdateInfo(),
    publicConfig,
    preferences: latestPrefs,
    apiConfig,
    apiHistory,
    agyProjects,
    viewer,
    items,
    selectedItemId: activeItemId,
    catalog,
    selectedPage,
    parsedPageEndpoints,
    keyword: String(keyword || ''),
    itemPasswordRequired,
    error: pageError || catalogError || (!connected ? authError : ''),
  };
}

const server = new McpServer(
  { name: 'showdoc', version: updater.getCurrentVersion() },
  { capabilities: { tools: {}, resources: {} } }
);

// --- MCP App UI Resource ---
server.registerResource(
  'showdoc_app_ui',
  APP_URI,
  {
    title: 'ShowDoc Workbench UI',
    description: 'Interactive ShowDoc API documentation reader & DPAPI auth settings UI for Antigravity',
    mimeType: 'text/html;profile=mcp-app',
    _meta: {
      ui: {
        prefersBorder: false,
      },
    },
  },
  async () => {
    const htmlPath = process.env.SHOWDOC_APP_HTML || path.join(PLUGIN_ROOT, 'dist', 'app.html');
    const html = fs.readFileSync(htmlPath, 'utf8');
    return {
      contents: [
        {
          uri: APP_URI,
          mimeType: 'text/html;profile=mcp-app',
          text: html,
          _meta: {
            ui: {
              prefersBorder: false,
            },
          },
        },
      ],
    };
  }
);

// --- Entrypoint UI Tool (aux_pane + global + inline) ---
server.registerTool(
  'showdoc_open_panel',
  {
    title: 'ShowDoc Workbench',
    description: 'Open the interactive ShowDoc & API Runner Workbench UI (in side pane, global view, or inline) to browse ShowDoc docs, scan local IDE code endpoints, invoke APIs across local/test/prod environments with DPAPI-encrypted Authorization, or configure auth.',
    inputSchema: {
      view: z.enum(['docs', 'code', 'runner', 'settings']).optional().describe('Initial panel tab: docs, code, runner, or settings'),
      url: z.string().optional().describe('Optional ShowDoc URL to jump to immediately, e.g. https://showdoc.example.com/web/#/1/100'),
      itemId: z.string().optional().describe('Optional ShowDoc project item_id, e.g. 1'),
      pageId: z.string().optional().describe('Optional ShowDoc page_id, e.g. 100'),
      keyword: z.string().optional().describe('Optional search keyword within the project catalog'),
    },
    _meta: {
      ui: { resourceUri: APP_URI },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'aux_pane', title: 'ShowDoc' },
          { type: 'global', title: 'ShowDoc' },
        ],
      },
    },
  },
  async (args = {}) => {
    const state = await buildPanelState(args || {});
    const summary = state.connected
      ? `ShowDoc 已连接（${state.viewer?.name || state.viewer?.username || state.publicConfig.authType} @ ${state.publicConfig.siteUrl}），共 ${state.items.length} 个可访问项目${state.selectedPage ? `，当前文档：《${state.selectedPage.title}》(#${state.selectedPage.pageId})` : ''}。`
      : `ShowDoc 尚未授权或登录已失效${state.error ? `（${state.error}）` : ''}，请在侧边栏 ShowDoc 设置面板中完成账号登录或 Cookie/项目密码授权。`;
    return okResult(summary, state);
  }
);

// --- Standard Model + App Tools ---
server.registerTool(
  'showdoc_connection_status',
  {
    title: 'ShowDoc Connection Status',
    description: 'Check ShowDoc site configuration, DPAPI-encrypted auth status, and current signed-in user (never exposes passwords or cookies).',
    inputSchema: {},
  },
  async () => {
    try {
      const publicConfig = store.getPublicConfig();
      if (!hasSavedAuth()) {
        return okResult('ShowDoc 尚未配置授权，请调用 showdoc_open_panel (view: "settings") 让用户在面板内完成登录。', {
          ok: true,
          connected: false,
          viewer: null,
          publicConfig,
        });
      }
      const client = createClient();
      try {
        const viewer = await client.getUserInfo();
        return okResult(
          `ShowDoc 已连接: ${publicConfig.siteUrl}，当前账号: ${viewer.name || viewer.username} (${viewer.username || viewer.uid})`,
          { ok: true, connected: true, viewer, publicConfig }
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (publicConfig.authType === 'cookie') {
          return okResult(
            `ShowDoc 已配置 Cookie 授权 (${publicConfig.siteUrl})，user/info 返回提示: ${msg}（若是单项目访问密码 Cookie，仍可直接读取对应项目文档）。`,
            { ok: true, connected: true, viewer: null, publicConfig, warning: msg }
          );
        }
        return okResult(
          `ShowDoc 已配置但登录验证失败: ${msg}。请打开 ShowDoc 设置面板重新授权。`,
          { ok: true, connected: false, viewer: null, publicConfig, error: msg }
        );
      }
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'showdoc_list_items',
  {
    title: 'List ShowDoc Projects',
    description: 'List all ShowDoc projects accessible to the currently authenticated user.',
    inputSchema: {},
  },
  async () => {
    try {
      const client = createClient();
      const items = await client.listMyItems();
      const text = items.length
        ? items.map((i) => `- [${i.itemId}] ${i.name}${i.description ? ` — ${i.description}` : ''} (${i.url})`).join('\n')
        : '当前账号暂无可访问的 ShowDoc 项目';
      return okResult(text, { ok: true, items });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'showdoc_get_page',
  {
    title: 'Read ShowDoc Page',
    description: 'Fetch a ShowDoc API documentation page in full Markdown by its URL (e.g. https://showdoc.example.com/web/#/1/100) or numeric pageId.',
    inputSchema: {
      urlOrPageId: z.string().min(1).describe('Full ShowDoc URL (e.g. https://showdoc.example.com/web/#/1/100) or numeric page_id'),
    },
  },
  async ({ urlOrPageId }) => {
    try {
      const ref = parseShowdocRef(urlOrPageId);
      if (!ref.pageId) {
        throw new Error('请传入包含 page_id 的 ShowDoc 链接（如 https://showdoc.example.com/web/#/1/100）或纯数字 pageId');
      }
      const client = createClient(ref.siteUrl);
      const page = await client.getPageInfo(ref.pageId);
      store.recordRecentPage({
        itemId: page.itemId || ref.itemId,
        pageId: page.pageId,
        title: page.title,
        url: page.url || urlOrPageId,
      });
      const parsedEndpoints = parseShowDocApiEndpoints(page.content, page.title);
      const text = `# ${page.title}\n\n- URL: ${page.url || urlOrPageId}\n- 项目 ID: ${page.itemId || ref.itemId || '-'} | 页面 ID: ${page.pageId}\n- 作者: ${page.author || '-'} | 更新时间: ${page.updatedAt || '-'}\n\n---\n\n${page.content}`;
      return okResult(text, { ok: true, page, parsedEndpoints });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'showdoc_get_catalog',
  {
    title: 'Get ShowDoc Project Catalog',
    description: 'Fetch the directory tree and flattened page list for a ShowDoc project by project URL or itemId, with optional keyword filter.',
    inputSchema: {
      itemIdOrUrl: z.string().min(1).describe('ShowDoc project item_id (e.g. 1) or project/page URL'),
      keyword: z.string().optional().default('').describe('Optional keyword to filter pages inside this project'),
    },
  },
  async ({ itemIdOrUrl, keyword = '' }) => {
    try {
      const ref = parseShowdocRef(itemIdOrUrl);
      const itemId = ref.itemId || (/^\d+$/.test(String(itemIdOrUrl).trim()) ? String(itemIdOrUrl).trim() : '');
      if (!itemId) {
        throw new Error('请传入有效的 ShowDoc 项目链接或纯数字 itemId');
      }
      const client = createClient(ref.siteUrl);
      const catalog = await client.getItemCatalog(itemId, keyword);
      const dirLines = (catalog.catalogs || []).length
        ? ['目录列表:', ...catalog.catalogs.map((d) => `  - [catId=${d.catId}] ${d.path}`), '文档列表:']
        : [];
      const lines = [
        `项目: ${catalog.itemName} (ID: ${catalog.itemId}, 共 ${(catalog.catalogs || []).length} 个目录, ${catalog.pages.length} 篇文档${keyword ? `，关键词: ${keyword}` : ''})`,
        ...dirLines,
        ...catalog.pages.slice(0, 200).map((p) => `- [pageId=${p.pageId}, catId=${p.catId || '0'}] ${p.path ? `${p.path} / ` : ''}${p.title}`),
      ];
      if (catalog.pages.length > 200) {
        lines.push(`... 其余 ${catalog.pages.length - 200} 篇已省略，请传入 keyword 进一步筛选`);
      }
      return okResult(lines.join('\n'), { ok: true, catalog });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'showdoc_search',
  {
    title: 'Search ShowDoc Pages',
    description: 'Search API documentation pages inside a ShowDoc project by keyword.',
    inputSchema: {
      itemIdOrUrl: z.string().min(1).describe('ShowDoc project item_id (e.g. 1) or project URL'),
      keyword: z.string().min(1).describe('Search keyword (matches page title or content in ShowDoc)'),
    },
  },
  async ({ itemIdOrUrl, keyword }) => {
    try {
      const ref = parseShowdocRef(itemIdOrUrl);
      const itemId = ref.itemId || (/^\d+$/.test(String(itemIdOrUrl).trim()) ? String(itemIdOrUrl).trim() : '');
      if (!itemId) {
        throw new Error('请传入有效的 ShowDoc 项目链接或纯数字 itemId');
      }
      const client = createClient(ref.siteUrl);
      const catalog = await client.getItemCatalog(itemId, keyword);
      const text = catalog.pages.length
        ? `在项目「${catalog.itemName}」(#${catalog.itemId}) 中搜索「${keyword}」共找到 ${catalog.pages.length} 篇：\n` +
          catalog.pages.map((p) => `- [${p.pageId}] ${p.path ? `${p.path} / ` : ''}${p.title} (${catalog.url}/${p.pageId})`).join('\n')
        : `在项目「${catalog.itemName}」(#${catalog.itemId}) 中未找到匹配「${keyword}」的文档。`;
      return okResult(text, { ok: true, catalog, matches: catalog.pages });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'showdoc_save_page',
  {
    title: 'Create or Update ShowDoc Page',
    description:
      'Create a new Markdown API documentation page or update an existing page in ShowDoc. Only invoke when the user explicitly requests publishing or updating a ShowDoc document. Supports resolving target folders by catId or slash-separated catPath (e.g. "系统对接 / 产品系统对接"), preserves existing folder on page updates, and prevents accidental duplicate creation.',
    inputSchema: {
      itemIdOrUrl: z
        .string()
        .optional()
        .default('')
        .describe('ShowDoc project item_id (e.g. "1") or project/page URL. Required when creating a new page.'),
      pageId: z
        .string()
        .optional()
        .default('')
        .describe('Existing numeric page_id (or full page URL) when updating an existing page; omit to create a new page.'),
      title: z.string().min(1).describe('Document page title'),
      content: z.string().min(1).describe('Full Markdown content to save (sent safely with URL encoding)'),
      catId: z
        .string()
        .optional()
        .default('')
        .describe('Optional numeric catalog/folder cat_id ("0" for root; preserved automatically when updating an existing page)'),
      catPath: z
        .string()
        .optional()
        .default('')
        .describe('Optional slash-separated directory path inside the project, e.g. "系统对接 / 产品系统对接"'),
      createCatalogIfMissing: z
        .boolean()
        .optional()
        .default(false)
        .describe('Whether to automatically create missing directory levels in catPath'),
      sNumber: z.string().optional().default('').describe('Optional sort order number'),
      allowOverwriteByTitle: z
        .boolean()
        .optional()
        .default(false)
        .describe('When creating without pageId, overwrite if a page with the exact same title already exists in the target directory'),
    },
  },
  async ({
    itemIdOrUrl = '',
    pageId = '',
    title,
    content,
    catId = '',
    catPath = '',
    createCatalogIfMissing = false,
    sNumber = '',
    allowOverwriteByTitle = false,
  }) => {
    try {
      const itemRef = itemIdOrUrl ? parseShowdocRef(itemIdOrUrl) : { siteUrl: '', itemId: '', pageId: '' };
      const pageRef = pageId ? parseShowdocRef(pageId) : { siteUrl: '', itemId: '', pageId: '' };
      const siteUrl = pageRef.siteUrl || itemRef.siteUrl || '';
      const resolvedItemId =
        itemRef.itemId ||
        pageRef.itemId ||
        (/^\d+$/.test(String(itemIdOrUrl || '').trim()) ? String(itemIdOrUrl).trim() : '');
      const resolvedPageId =
        pageRef.pageId ||
        (!resolvedItemId && itemRef.pageId ? itemRef.pageId : '') ||
        (/^\d+$/.test(String(pageId || '').trim()) ? String(pageId).trim() : '');

      const client = createClient(siteUrl);
      const res = await client.savePage({
        itemId: resolvedItemId,
        pageId: resolvedPageId,
        title,
        content,
        catId,
        catPath,
        createCatalogIfMissing: Boolean(createCatalogIfMissing),
        sNumber,
        allowOverwriteByTitle: Boolean(allowOverwriteByTitle),
      });

      if (res.page?.pageId) {
        store.recordRecentPage({
          itemId: res.page.itemId || resolvedItemId,
          pageId: res.page.pageId,
          title: res.page.title || title,
          url: res.page.url,
        });
      }

      const verb = res.action === 'updated' ? '已更新' : '已新建';
      const summary = `ShowDoc 文档${verb}：《${res.page.title}》\n- URL: ${res.page.url}\n- 项目 ID: ${res.page.itemId} | 目录 ID: ${res.page.catId || '0'}${res.catPath ? ` (${res.catPath})` : ''} | 页面 ID: ${res.page.pageId}`;
      return okResult(summary, { ok: true, ...res });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'showdoc_list_api_envs',
  {
    title: 'List API Environments & Service Profiles',
    description:
      'List configured API testing environments (local/test/prod/custom), service routing profiles, and imported Antigravity project workspaces (never exposes plaintext Authorization tokens or cookies).',
    inputSchema: {},
  },
  async () => {
    try {
      const apiConfig = store.getPublicApiConfig();
      const agyProjects = listAgyProjects();
      const lines = [
        `当前激活环境: ${apiConfig.activeEnvId} | 全局通用 Authorization: ${apiConfig.hasDefaultAuthorization ? `已加密保存 (${apiConfig.defaultAuthorizationPreview})` : '未配置'}`,
        '',
        '已配置环境:',
        ...(apiConfig.environments || []).map(
          (e) =>
            `- [${e.id}] ${e.name} (${e.envType}) -> ${e.defaultBaseUrl || '(未设默认地址)'} | 独立Token: ${e.hasAuthorization ? e.authorizationPreview : '继承默认'}`
        ),
        '',
        '可选环境地址 (baseUrlPresets):',
        ...((apiConfig.baseUrlPresets || []).map((b) => `- [${b.envId}] ${b.name}: ${b.baseUrl}`)),
        '',
        '可选网关前缀 (gatewayPrefixPresets):',
        ...((apiConfig.gatewayPrefixPresets || []).map((g) => `- ${g.name}: ${g.prefix || '(无前缀)'}`)),
        '',
        '可选授权码预设 (authPresets):',
        ...((apiConfig.authPresets || []).length
          ? apiConfig.authPresets.map(
              (a) =>
                `- [${a.id}]${apiConfig.activeAuthPresetId === a.id ? ' ★默认' : ''} ${a.name} (${a.headerName}: ${a.hasValue ? a.valuePreview : '未设置'})${a.remark ? ` — ${a.remark}` : ''}`
            )
          : ['- (暂无自定义授权码预设)']),
        '',
        '服务路由配置:',
        ...((apiConfig.serviceProfiles || []).length
          ? apiConfig.serviceProfiles.map(
              (p) =>
                `- [${p.id}] ${p.name} | ShowDoc: [${p.showdocItemIds.join(',')}] | 工作区: [${p.workspaceKeywords.join(',')}] | 网关前缀: ${p.gatewayPrefix || '-'}`
            )
          : ['- (暂无自定义服务路由，可直接在设置页添加)']),
      ];
      return okResult(lines.join('\n'), { ok: true, apiConfig, agyProjects });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'showdoc_scan_code_apis',
  {
    title: 'Scan IDE Workspace Code API Endpoints',
    description:
      'Scan local IDE project directories (Spring MVC @RestController/@Controller and frontend src/api/*.js|ts) to discover callable HTTP endpoints with auto-generated request DTO JSON skeletons.',
    inputSchema: {
      workspaceDir: z.string().optional().default('').describe('Explicit local repository directory path to scan'),
      agyProjectId: z.string().optional().default('').describe('Optional Antigravity project ID (from showdoc_list_api_envs) to scan all its folders'),
      keyword: z.string().optional().default('').describe('Optional fuzzy filter keyword (matches path, controller, method, or summary)'),
      source: z.enum(['all', 'java', 'frontend']).optional().default('all').describe('Filter endpoint source type'),
      limit: z.number().int().min(1).max(300).optional().default(100).describe('Max endpoints to return'),
    },
  },
  async ({ workspaceDir = '', agyProjectId = '', keyword = '', source = 'all', limit = 100 } = {}) => {
    try {
      const dirs = [];
      if (workspaceDir) dirs.push(workspaceDir);
      if (agyProjectId) {
        const proj = listAgyProjects().find((p) => p.id === agyProjectId || p.name === agyProjectId);
        if (proj) dirs.push(...proj.folders);
      }
      if (dirs.length === 0) {
        throw new Error('请传入 workspaceDir 或 agyProjectId 以指定要扫描的本地代码仓库');
      }
      const scanned = scanWorkspaceApiEndpoints(dirs, { keyword, source, limit });
      const lines = [
        `扫描目录: ${scanned.scannedRepos.join(', ')} | 共匹配 ${scanned.total} 个接口${scanned.truncated ? `（展示前 ${scanned.endpoints.length} 个）` : ''}:`,
        ...scanned.endpoints.map(
          (ep) => `- [${ep.method}] ${ep.path} — ${ep.name} (${ep.controller}.${ep.methodName}, ${ep.relFile}:${ep.line})`
        ),
      ];
      return okResult(lines.join('\n'), { ok: true, ...scanned });
    } catch (err) {
      return errResult(err);
    }
  }
);

async function runApiCallWithStore(args = {}) {
  const apiConfig = store.getApiConfigWithSecrets();
  let urlOrPath = String(args.urlOrPath || '').trim();
  let method = String(args.method || '').trim();
  let queryParams = args.queryParams && typeof args.queryParams === 'object' ? { ...args.queryParams } : {};
  let headers = args.headers && typeof args.headers === 'object' ? { ...args.headers } : {};
  let body = args.body !== undefined && args.body !== null ? String(args.body) : '';
  let bodyType = String(args.bodyType || 'json');
  let showdocItemId = String(args.showdocItemId || '').trim();

  if (args.showdocPageId && !urlOrPath) {
    const ref = parseShowdocRef(args.showdocPageId);
    if (!ref.pageId) {
      throw new Error('传入的 showdocPageId 无效');
    }
    const client = createClient(ref.siteUrl);
    const page = await client.getPageInfo(ref.pageId);
    if (!showdocItemId && page.itemId) showdocItemId = page.itemId;
    const eps = parseShowDocApiEndpoints(page.content, page.title);
    const idx = Math.max(0, Number(args.endpointIndex || 0));
    const ep = eps[idx] || eps[0];
    if (!ep) {
      throw new Error(`未能从 ShowDoc 页面 #${page.pageId}《${page.title}》中解析出可调用的接口路径`);
    }
    urlOrPath = ep.path;
    if (!method) method = ep.method;
    if (Object.keys(queryParams).length === 0) queryParams = { ...ep.queryParams };
    headers = { ...ep.headers, ...headers };
    if (!body && ep.body) {
      body = ep.body;
      bodyType = ep.bodyType || 'json';
    }
  }

  if (!urlOrPath) {
    throw new Error('请提供要调用的接口路径/URL (urlOrPath) 或 showdocPageId');
  }

  const resolved = resolveTargetRequest({
    apiConfig,
    envId: args.envId || apiConfig.activeEnvId,
    profileId: args.profileId || '',
    showdocItemId,
    workspacePath: args.workspacePath || '',
    urlOrPath,
    overrideBaseUrl: args.overrideBaseUrl || '',
    overridePrefix: args.overridePrefix,
    authPresetId: args.authPresetId || '',
    method: method || 'GET',
    pathParams: args.pathParams && typeof args.pathParams === 'object' ? args.pathParams : {},
    queryParams,
    headers,
    body,
    bodyType,
    useDefaultAuth: args.useDefaultAuth !== false,
    overrideAuthorization: args.overrideAuthorization || '',
    overrideCookie: args.overrideCookie || '',
  });

  const timeoutMs = Number(args.timeoutMs || apiConfig.timeoutMs || 20000);
  const result = await executeApiRequest(resolved, { timeoutMs });

  const history = store.recordApiHistory({
    name: String(args.name || '').trim() || `${resolved.method} ${urlOrPath}`,
    envId: resolved.env?.id || '',
    envName: resolved.env?.name || '',
    envType: resolved.env?.envType || '',
    profileId: resolved.profile?.id || '',
    overrideBaseUrl: String(args.overrideBaseUrl || ''),
    overridePrefix: args.overridePrefix !== undefined ? String(args.overridePrefix) : '__auto__',
    authPresetId: String(args.authPresetId || '__auto__'),
    method: resolved.method,
    urlOrPath,
    finalUrl: resolved.url,
    queryParams,
    headers: args.headers || {},
    body: resolved.bodyText,
    bodyType: resolved.bodyType,
    status: result.status,
    durationMs: result.durationMs,
    ok: result.ok,
  });

  return { result, history };
}

server.registerTool(
  'showdoc_call_api',
  {
    title: 'Invoke HTTP API with Multi-Env DPAPI Auth',
    description:
      'Invoke an HTTP API endpoint (from IDE controller code or a ShowDoc page) against local/test/prod environments using DPAPI-encrypted Authorization headers. Supports passing urlOrPath directly or showdocPageId to auto-parse and call a ShowDoc doc. Never exposes raw tokens.',
    inputSchema: {
      urlOrPath: z.string().optional().default('').describe('Full URL (http://...) or relative path (e.g. /api/common/batchGetEmployeeStatusInfo)'),
      method: z.enum(['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD']).optional().default('GET').describe('HTTP method'),
      envId: z.string().optional().default('').describe('Target environment ID, e.g. local, test, or prod'),
      profileId: z.string().optional().default('').describe('Optional service profile ID for baseUrl & gateway prefix routing'),
      overrideBaseUrl: z.string().optional().default('').describe('Optional explicit base URL override (e.g. http://127.0.0.1:8018)'),
      overridePrefix: z.string().optional().describe('Optional explicit gateway prefix override ("" for no prefix, "/fmis", "/usermgt-n", etc.)'),
      authPresetId: z.string().optional().default('').describe('Optional saved DPAPI auth preset ID (from showdoc_list_api_envs), or "__none__"'),
      showdocPageId: z.string().optional().default('').describe('Optional ShowDoc URL or pageId to auto-parse endpoint & request example'),
      endpointIndex: z.number().int().min(0).optional().default(0).describe('Endpoint index when ShowDoc page has multiple APIs'),
      showdocItemId: z.string().optional().default('').describe('Optional ShowDoc itemId for automatic service profile matching'),
      workspacePath: z.string().optional().default('').describe('Optional local workspace path for automatic service profile matching'),
      queryParams: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional().describe('Optional URL query parameters'),
      pathParams: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional().describe('Optional URL path variable values for {var} placeholders'),
      headers: z.record(z.string(), z.string()).optional().describe('Optional extra HTTP headers'),
      body: z.string().optional().default('').describe('Optional request body string (JSON or form)'),
      bodyType: z.enum(['json', 'form', 'text', 'none']).optional().default('json').describe('Request body encoding type'),
      useDefaultAuth: z.boolean().optional().default(true).describe('Whether to inject configured DPAPI Authorization/Cookie automatically'),
      timeoutMs: z.number().int().min(1000).max(120000).optional().describe('Optional request timeout in milliseconds'),
    },
  },
  async (args = {}) => {
    try {
      const { result } = await runApiCallWithStore(args);
      const preview = result.body.length > 8000 ? `${result.body.slice(0, 8000)}\n...[已截断，总长 ${result.body.length} 字符]` : result.body;
      const text = [
        `[${result.status} ${result.statusText || ''}] ${result.request.method} ${result.request.url} (${result.durationMs}ms, ${result.sizeBytes}B)`,
        `- 环境: ${result.request.env?.name || '-'} | 路由: ${result.request.profile?.name || '默认'} | 鉴权来源: ${result.request.authSource}`,
        result.hint ? `- ⚠ 提示: ${result.hint}` : '',
        '',
        '```' + (result.isJson ? 'json' : 'text'),
        preview,
        '```',
      ]
        .filter((l) => l !== '')
        .join('\n');
      return okResult(text, { ok: true, result });
    } catch (err) {
      return errResult(err);
    }
  }
);

// --- App-Only Tools (visibility: ["app"] — strictly isolated from model context) ---
const APP_ONLY_META = { ui: { visibility: ['app'] } };

server.registerTool(
  'showdoc_app_bootstrap',
  {
    title: 'Bootstrap ShowDoc UI',
    description: 'Load initial or refreshed state for the ShowDoc Workbench UI.',
    inputSchema: {
      view: z.enum(['docs', 'code', 'runner', 'settings']).optional(),
      url: z.string().optional(),
      itemId: z.string().optional(),
      pageId: z.string().optional(),
      keyword: z.string().optional(),
      forceRefresh: z.boolean().optional(),
    },
    _meta: APP_ONLY_META,
  },
  async (args = {}) => {
    const state = await buildPanelState(args || {});
    return okResult('bootstrapped', state);
  }
);

server.registerTool(
  'showdoc_app_load_catalog',
  {
    title: 'Fast Load ShowDoc Project Catalog',
    description: 'Lightweight project switch / catalog keyword search without re-authenticating or rebuilding full panel state.',
    inputSchema: {
      itemId: z.string().min(1),
      keyword: z.string().optional().default(''),
      autoLoadFirstPage: z.boolean().optional().default(true),
    },
    _meta: APP_ONLY_META,
  },
  async ({ itemId, keyword = '', autoLoadFirstPage = true }) => {
    try {
      const client = createClient();
      const catalog = await client.getItemCatalog(itemId, keyword || '');
      let selectedPage = null;
      let parsedPageEndpoints = [];
      if (autoLoadFirstPage && !keyword && catalog.pages?.[0]?.pageId) {
        try {
          selectedPage = await client.getPageInfo(catalog.pages[0].pageId);
          parsedPageEndpoints = parseShowDocApiEndpoints(selectedPage.content, selectedPage.title);
          store.recordRecentPage({
            itemId: selectedPage.itemId || itemId,
            pageId: selectedPage.pageId,
            title: selectedPage.title,
            itemName: catalog.itemName || '',
            url: selectedPage.url,
          });
        } catch {
          selectedPage = null;
        }
      }
      return okResult('catalog_loaded', {
        ok: true,
        selectedItemId: itemId,
        keyword: String(keyword || ''),
        catalog,
        selectedPage,
        parsedPageEndpoints,
        itemPasswordRequired: false,
        preferences: store.getPreferences(),
      });
    } catch (err) {
      const itemPasswordRequired = Boolean(
        err && (err.code === 'ITEM_PASSWORD_REQUIRED' || err.errorCode === 10307 || err.errorCode === 10103)
      );
      if (itemPasswordRequired) {
        return okResult('password_required', {
          ok: true,
          selectedItemId: itemId,
          keyword: String(keyword || ''),
          catalog: null,
          selectedPage: null,
          parsedPageEndpoints: [],
          itemPasswordRequired: true,
          error: err instanceof Error ? err.message : String(err),
        });
      }
      return errResult(err);
    }
  }
);

server.registerTool(
  'showdoc_app_get_captcha',
  {
    title: 'Fetch Official ShowDoc CAPTCHA Image',
    description: 'Fetch an official ShowDoc verification image as a data URL for human entry inside the Settings/Unlock UI.',
    inputSchema: {
      siteUrl: z.string().optional(),
    },
    _meta: APP_ONLY_META,
  },
  async ({ siteUrl = '' } = {}) => {
    try {
      const client = createClient(siteUrl);
      const captcha = await client.fetchCaptcha();
      return okResult('captcha_loaded', {
        ok: true,
        dataUrl: captcha.dataUrl,
      });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'showdoc_app_save_auth',
  {
    title: 'Save ShowDoc Credentials',
    description: 'Authenticate and persist ShowDoc credentials or Cookie encrypted via Windows DPAPI.',
    inputSchema: {
      siteUrl: z.string().min(1),
      authType: z.enum(['account', 'cookie']),
      username: z.string().optional().default(''),
      password: z.string().optional().default(''),
      vCode: z.string().optional().default(''),
      cookie: z.string().optional().default(''),
    },
    _meta: APP_ONLY_META,
  },
  async ({ siteUrl, authType, username = '', password = '', vCode = '', cookie = '' }) => {
    try {
      const cleanUrl = String(siteUrl || '').trim().replace(/\/+$/, '');
      let parsed;
      try {
        parsed = new URL(cleanUrl);
      } catch {
        throw new Error('ShowDoc 地址格式无效，例如 https://showdoc.example.com');
      }
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        throw new Error('ShowDoc 地址仅支持 http:// 或 https://');
      }

      if (authType === 'cookie') {
        const cleanCookie = String(cookie || '').trim();
        if (!cleanCookie) {
          throw new Error('请输入有效的浏览器 Cookie');
        }
        store.saveCredentials({
          siteUrl: cleanUrl,
          authType: 'cookie',
          username: '',
          secret: '',
          sessionCookie: cleanCookie,
        });
        invalidateShowdocMetaCache();
        const state = await buildPanelState({ view: 'docs', forceRefresh: true });
        return okResult('cookie_saved', { ...state, message: '已使用 Windows DPAPI 加密保存 Cookie 授权。' });
      }

      const existing = store.getCredentials();
      const cleanUser = String(username || existing.username || '').trim();
      const effectivePassword = String(password || '') || (existing.authType === 'account' ? existing.secret : '');
      if (!cleanUser) {
        throw new Error('请输入 ShowDoc 用户名');
      }
      if (!effectivePassword) {
        throw new Error('请输入 ShowDoc 密码');
      }

      const testClient = new ShowDocClient({
        siteUrl: cleanUrl,
        authType: 'account',
        username: cleanUser,
        secret: effectivePassword,
        sessionCookie: existing.sessionCookie || '',
      });
      const loginRes = await testClient.loginWithAccount({ vCode });
      if (!loginRes.ok) {
        return errResult(new Error(loginRes.message), {
          captchaRequired: loginRes.code === 'CAPTCHA_REQUIRED',
        });
      }

      store.saveCredentials({
        siteUrl: cleanUrl,
        authType: 'account',
        username: cleanUser,
        secret: effectivePassword,
        sessionCookie: loginRes.sessionCookie || testClient.sessionCookie,
      });
      invalidateShowdocMetaCache();
      const state = await buildPanelState({ view: 'docs', forceRefresh: true });
      return okResult('account_saved', {
        ...state,
        message: `登录成功，已使用 Windows DPAPI 加密保存授权（${state.viewer?.name || cleanUser}）。`,
      });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'showdoc_app_unlock_item',
  {
    title: 'Unlock Password-Protected ShowDoc Project',
    description: 'Submit user-entered project access password and CAPTCHA code to unlock a specific ShowDoc project and persist session cookie.',
    inputSchema: {
      itemId: z.string().min(1),
      password: z.string().min(1),
      vCode: z.string().optional().default(''),
      siteUrl: z.string().optional().default(''),
    },
    _meta: APP_ONLY_META,
  },
  async ({ itemId, password, vCode = '', siteUrl = '' }) => {
    try {
      const client = createClient(siteUrl);
      const res = await client.unlockItemPassword({ itemId, password, vCode });
      if (!res.ok) {
        return errResult(new Error(res.message), {
          captchaRequired: res.code === 'CAPTCHA_REQUIRED',
        });
      }
      invalidateShowdocMetaCache();
      const state = await buildPanelState({ view: 'docs', itemId, forceRefresh: true });
      return okResult('item_unlocked', {
        ...state,
        message: `项目 #${itemId} 已解锁，会话已 DPAPI 加密持久化。`,
      });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'showdoc_app_logout',
  {
    title: 'Clear Saved ShowDoc Auth',
    description: 'Clear saved ShowDoc credentials and session cookie from local DPAPI store.',
    inputSchema: {},
    _meta: APP_ONLY_META,
  },
  async () => {
    try {
      store.clearCredentials();
      invalidateShowdocMetaCache();
      const state = await buildPanelState({ view: 'settings', forceRefresh: true });
      return okResult('logged_out', { ...state, message: '已清除本地保存的 ShowDoc 授权信息。' });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'showdoc_app_check_update',
  {
    title: 'Check ShowDoc Plugin Updates',
    description: 'Check GitHub Releases for a newer version of agy-showdoc-plugin.',
    inputSchema: {
      force: z.boolean().optional().default(false),
    },
    _meta: APP_ONLY_META,
  },
  async ({ force = false } = {}) => {
    try {
      const updateInfo = await updater.checkForUpdate({ force: Boolean(force) });
      return okResult('checked', { ok: true, updateInfo });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'showdoc_app_apply_update',
  {
    title: 'Apply ShowDoc Plugin Update',
    description: 'Download and extract the latest GitHub Release bundle into PLUGIN_ROOT.',
    inputSchema: {
      downloadUrl: z.string().optional().default(''),
    },
    _meta: APP_ONLY_META,
  },
  async ({ downloadUrl = '' } = {}) => {
    try {
      const res = await updater.applyUpdate({ downloadUrl });
      return okResult(`已更新至 v${res.updatedVersion}`, res);
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'showdoc_app_save_api_config',
  {
    title: 'Save API Runner Environments & DPAPI Tokens',
    description: 'Persist global DPAPI-encrypted Authorization token, multi-environment configs (local/test/prod/custom), and service routing profiles.',
    inputSchema: {
      activeEnvId: z.string().optional(),
      activeAuthPresetId: z.string().optional(),
      defaultAuthorization: z.string().optional(),
      clearDefaultAuthorization: z.boolean().optional(),
      timeoutMs: z.number().optional(),
      environments: z.array(z.any()).optional(),
      baseUrlPresets: z.array(z.any()).optional(),
      gatewayPrefixPresets: z.array(z.any()).optional(),
      authPresets: z.array(z.any()).optional(),
      serviceProfiles: z.array(z.any()).optional(),
    },
    _meta: APP_ONLY_META,
  },
  async (args = {}) => {
    try {
      const apiConfig = store.saveApiConfig(args || {});
      return okResult('api_config_saved', {
        ok: true,
        apiConfig,
        message: '已使用 Windows DPAPI 加密保存 API 多环境与鉴权配置。',
      });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'showdoc_app_scan_code_apis',
  {
    title: 'Scan IDE Workspace Endpoints for UI',
    description: 'Scan selected Antigravity project or custom directory for Spring Controllers and frontend API definitions.',
    inputSchema: {
      agyProjectId: z.string().optional().default(''),
      workspaceDir: z.string().optional().default(''),
      keyword: z.string().optional().default(''),
      source: z.enum(['all', 'java', 'frontend']).optional().default('all'),
      limit: z.number().int().min(1).max(600).optional().default(400),
      forceRefresh: z.boolean().optional().default(false),
    },
    _meta: APP_ONLY_META,
  },
  async ({ agyProjectId = '', workspaceDir = '', keyword = '', source = 'all', limit = 400, forceRefresh = false } = {}) => {
    try {
      const dirs = [];
      if (workspaceDir.trim()) dirs.push(workspaceDir.trim());
      if (agyProjectId.trim()) {
        const proj = getCachedAgyProjects().find((p) => p.id === agyProjectId.trim());
        if (proj) dirs.push(...proj.folders);
      }
      if (dirs.length === 0) {
        return okResult('empty', { ok: true, scannedRepos: [], total: 0, truncated: false, endpoints: [] });
      }
      const scanned = getCachedScanWorkspace(dirs, { keyword, source, limit, forceRefresh: Boolean(forceRefresh) });
      return okResult('scanned', { ok: true, ...scanned });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'showdoc_app_execute_api',
  {
    title: 'Execute HTTP API Request from UI',
    description: 'Execute an HTTP request from the Workbench UI using DPAPI-encrypted Authorization headers and record masked history.',
    inputSchema: {
      name: z.string().optional().default(''),
      urlOrPath: z.string().min(1),
      method: z.string().optional().default('GET'),
      envId: z.string().optional().default(''),
      profileId: z.string().optional().default(''),
      overrideBaseUrl: z.string().optional().default(''),
      overridePrefix: z.string().optional(),
      authPresetId: z.string().optional().default(''),
      showdocItemId: z.string().optional().default(''),
      workspacePath: z.string().optional().default(''),
      queryParams: z.record(z.string(), z.string()).optional(),
      pathParams: z.record(z.string(), z.string()).optional(),
      headers: z.record(z.string(), z.string()).optional(),
      body: z.string().optional().default(''),
      bodyType: z.enum(['json', 'form', 'text', 'none']).optional().default('json'),
      useDefaultAuth: z.boolean().optional().default(true),
      overrideAuthorization: z.string().optional().default(''),
      overrideCookie: z.string().optional().default(''),
      timeoutMs: z.number().optional(),
    },
    _meta: APP_ONLY_META,
  },
  async (args = {}) => {
    try {
      const { result, history } = await runApiCallWithStore(args);
      return okResult('executed', { ok: true, result, apiHistory: history });
    } catch (err) {
      return errResult(err);
    }
  }
);

server.registerTool(
  'showdoc_app_clear_api_history',
  {
    title: 'Clear API Request History',
    description: 'Clear recent API request history stored locally.',
    inputSchema: {},
    _meta: APP_ONLY_META,
  },
  async () => {
    try {
      const apiHistory = store.clearApiHistory();
      return okResult('cleared', { ok: true, apiHistory, message: '已清空接口调用历史。' });
    } catch (err) {
      return errResult(err);
    }
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('[showdoc-mcp] fatal:', err);
  process.exit(1);
});
