import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { ShowDocClient, parseShowdocRef } from './showdoc-client.mjs';
import { DEFAULT_SITE_URL, ShowDocStore, resolveDataDir } from './store.mjs';
import { PluginUpdater } from './updater.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PLUGIN_ROOT = path.resolve(__dirname, '..');
const APP_URI = 'ui://showdoc/app.html';

const dataDir = resolveDataDir();
const store = new ShowDocStore(dataDir);
const updater = new PluginUpdater({ pluginRoot: PLUGIN_ROOT, dataDir, defaultRepo: 'huhyge/agy-showdoc-plugin' });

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

async function buildPanelState({ view = 'docs', url = '', itemId = '', pageId = '', keyword = '' } = {}) {
  const publicConfig = store.getPublicConfig();
  const preferences = store.getPreferences();
  const ref = url ? parseShowdocRef(url) : { siteUrl: '', itemId: '', pageId: '' };
  const targetSiteUrl = ref.siteUrl || publicConfig.siteUrl || DEFAULT_SITE_URL;
  const targetItemId = String(itemId || ref.itemId || '').trim();
  const targetPageId = String(pageId || ref.pageId || '').trim();

  if (!hasSavedAuth()) {
    return {
      ok: true,
      connected: false,
      needsAuth: true,
      view: 'settings',
      defaultSiteUrl: DEFAULT_SITE_URL,
      pluginVersion: updater.getCurrentVersion(),
      updateInfo: updater.getCachedUpdateInfo(),
      publicConfig,
      preferences,
      viewer: null,
      items: [],
      selectedItemId: targetItemId,
      catalog: null,
      selectedPage: null,
      keyword: String(keyword || ''),
      error: '',
    };
  }

  const client = createClient(targetSiteUrl);
  let viewer = null;
  let connected = false;
  let authError = '';

  try {
    viewer = await client.getUserInfo();
    connected = true;
  } catch (err) {
    authError = err instanceof Error ? err.message : String(err);
    // Cookie auth for a single project password might fail user/info while still allowing item/page access.
    connected = publicConfig.authType === 'cookie';
  }

  let items = [];
  if (viewer) {
    try {
      items = await client.listMyItems();
    } catch {
      items = [];
    }
  }

  let activeItemId = targetItemId || preferences.lastItemId || (items[0]?.itemId || '');
  let selectedPage = null;
  let pageError = '';

  if (targetPageId) {
    try {
      selectedPage = await client.getPageInfo(targetPageId);
      if (selectedPage.itemId) {
        activeItemId = selectedPage.itemId;
      }
    } catch (err) {
      pageError = err instanceof Error ? err.message : String(err);
    }
  }

  let catalog = null;
  let catalogError = '';
  let itemPasswordRequired = false;

  if (activeItemId) {
    try {
      catalog = await client.getItemCatalog(activeItemId, keyword || '');
      if (!selectedPage && !targetPageId) {
        const fallbackPageId = preferences.lastItemId === activeItemId && preferences.lastPageId
          ? preferences.lastPageId
          : (catalog.pages[0]?.pageId || '');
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

  if (selectedPage) {
    store.recordRecentPage({
      itemId: selectedPage.itemId || activeItemId,
      pageId: selectedPage.pageId,
      title: selectedPage.title,
      itemName: catalog?.itemName || items.find((i) => i.itemId === (selectedPage.itemId || activeItemId))?.name || '',
      url: selectedPage.url,
    });
  }

  return {
    ok: true,
    connected,
    needsAuth: !connected && !selectedPage && !catalog,
    view: !connected && !selectedPage && !catalog ? 'settings' : (view === 'settings' ? 'settings' : 'docs'),
    defaultSiteUrl: DEFAULT_SITE_URL,
    pluginVersion: updater.getCurrentVersion(),
    updateInfo: updater.getCachedUpdateInfo(),
    publicConfig: store.getPublicConfig(),
    preferences: store.getPreferences(),
    viewer,
    items,
    selectedItemId: activeItemId,
    catalog,
    selectedPage,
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
    description: 'Open the interactive ShowDoc Workbench UI (in side pane, global view, or inline) to browse projects and API docs, search pages, cite docs into chat, or configure DPAPI-encrypted login/auth.',
    inputSchema: {
      view: z.enum(['docs', 'settings']).optional().describe('Initial panel tab: docs or settings'),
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
      const text = `# ${page.title}\n\n- URL: ${page.url || urlOrPageId}\n- 项目 ID: ${page.itemId || ref.itemId || '-'} | 页面 ID: ${page.pageId}\n- 作者: ${page.author || '-'} | 更新时间: ${page.updatedAt || '-'}\n\n---\n\n${page.content}`;
      return okResult(text, { ok: true, page });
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

// --- App-Only Tools (visibility: ["app"] — strictly isolated from model context) ---
const APP_ONLY_META = { ui: { visibility: ['app'] } };

server.registerTool(
  'showdoc_app_bootstrap',
  {
    title: 'Bootstrap ShowDoc UI',
    description: 'Load initial or refreshed state for the ShowDoc Workbench UI.',
    inputSchema: {
      view: z.enum(['docs', 'settings']).optional(),
      url: z.string().optional(),
      itemId: z.string().optional(),
      pageId: z.string().optional(),
      keyword: z.string().optional(),
    },
    _meta: APP_ONLY_META,
  },
  async (args = {}) => {
    const state = await buildPanelState(args || {});
    return okResult('bootstrapped', state);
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
        const state = await buildPanelState({ view: 'docs' });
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
      const state = await buildPanelState({ view: 'docs' });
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
      const state = await buildPanelState({ view: 'docs', itemId });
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
      const state = await buildPanelState({ view: 'settings' });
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

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('[showdoc-mcp] fatal:', err);
  process.exit(1);
});
