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

interface ApiEnvironmentPublic {
  id: string;
  name: string;
  envType: string;
  defaultBaseUrl: string;
  hasAuthorization: boolean;
  authorizationPreview?: string;
  hasCookie: boolean;
  extraHeaders?: Record<string, string>;
}

interface ServiceEnvTargetPublic {
  baseUrl: string;
  pathPrefix: string;
  stripPrefixes: string[];
  hasAuthorization: boolean;
  authorizationPreview?: string;
  hasCookie: boolean;
  extraHeaders?: Record<string, string>;
}

interface ServiceProfilePublic {
  id: string;
  name: string;
  showdocItemIds: string[];
  workspaceKeywords: string[];
  gatewayPrefix: string;
  envTargets: Record<string, ServiceEnvTargetPublic>;
}

interface BaseUrlPresetPublic {
  id: string;
  name: string;
  envId: string;
  baseUrl: string;
}

interface GatewayPrefixPresetPublic {
  id: string;
  name: string;
  prefix: string;
}

interface AuthPresetPublic {
  id: string;
  name: string;
  headerName: string;
  hasValue: boolean;
  valuePreview?: string;
  remark?: string;
}

interface ApiPublicConfig {
  activeEnvId: string;
  activeAuthPresetId?: string;
  hasDefaultAuthorization: boolean;
  defaultAuthorizationPreview?: string;
  timeoutMs: number;
  environments: ApiEnvironmentPublic[];
  baseUrlPresets?: BaseUrlPresetPublic[];
  gatewayPrefixPresets?: GatewayPrefixPresetPublic[];
  authPresets?: AuthPresetPublic[];
  serviceProfiles: ServiceProfilePublic[];
  updatedAt?: string | null;
  configPath?: string;
}

interface AgyProject {
  id: string;
  name: string;
  folders: string[];
}

interface CallableEndpoint {
  id: string;
  name: string;
  controller?: string;
  methodName?: string;
  method: string;
  path: string;
  rawExampleUrl?: string;
  pathParams?: Record<string, string>;
  queryParams?: Record<string, string>;
  headers?: Record<string, string>;
  body?: string;
  bodyType?: 'json' | 'form' | 'text' | 'none';
  filePath?: string;
  relFile?: string;
  line?: number;
  repoDir?: string;
  source?: 'showdoc' | 'java' | 'frontend';
}

interface ApiHistoryEntry {
  id: string;
  timestamp: string;
  name: string;
  envId: string;
  envName: string;
  envType: string;
  profileId: string;
  overrideBaseUrl?: string;
  overridePrefix?: string;
  authPresetId?: string;
  method: string;
  urlOrPath: string;
  finalUrl: string;
  queryParams?: Record<string, string>;
  headers?: Record<string, string>;
  body?: string;
  bodyType?: 'json' | 'form' | 'text' | 'none';
  status: number;
  durationMs: number;
  ok: boolean;
}

interface ApiExecResult {
  ok: boolean;
  businessOk?: boolean;
  status: number;
  statusText: string;
  durationMs: number;
  sizeBytes: number;
  truncated: boolean;
  isJson: boolean;
  location?: string;
  hint?: string;
  responseHeaders: Record<string, string | string[]>;
  body: string;
  rawBody: string;
  request: {
    method: string;
    url: string;
    env: { id: string; name: string; envType: string } | null;
    profile: { id: string; name: string } | null;
    authSource: string;
    headers: Record<string, string>;
    body: string;
    curl: string;
  };
}

interface PanelState {
  connected: boolean;
  needsAuth: boolean;
  view: 'docs' | 'code' | 'runner' | 'settings';
  defaultSiteUrl: string;
  publicConfig: ShowDocPublicConfig;
  preferences?: {
    lastItemId?: string;
    lastPageId?: string;
    recentPages?: RecentPage[];
  };
  apiConfig?: ApiPublicConfig;
  apiHistory?: ApiHistoryEntry[];
  agyProjects?: AgyProject[];
  viewer: ShowDocViewer | null;
  items: ShowDocItem[];
  selectedItemId: string;
  catalog: ShowDocCatalog | null;
  selectedPage: ShowDocPageDetail | null;
  parsedPageEndpoints?: CallableEndpoint[];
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

interface RunnerDraft {
  name: string;
  method: string;
  urlOrPath: string;
  envId: string;
  profileId: string;
  baseUrlSelection: string; // '' = auto, '__custom__', or exact baseUrl
  customBaseUrl: string;
  prefixSelection: string; // '__auto__', '__custom__', or exact prefix ('' for none)
  customPrefix: string;
  authPresetId: string; // '__auto__', '__none__', '__manual__', or preset.id
  showdocItemId: string;
  workspacePath: string;
  pathParams: Record<string, string>;
  queryText: string;
  headersText: string;
  bodyText: string;
  bodyType: 'json' | 'form' | 'text' | 'none';
  useDefaultAuth: boolean;
  overrideAuthorization: string;
  overrideCookie: string;
  sourceLabel: string;
}

const app = new App({ name: 'ShowDoc & API Workbench', version: '1.6.0' }, {});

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
  apiConfig: {
    activeEnvId: 'test',
    activeAuthPresetId: '',
    hasDefaultAuthorization: false,
    timeoutMs: 20000,
    environments: [],
    baseUrlPresets: [],
    gatewayPrefixPresets: [],
    authPresets: [],
    serviceProfiles: [],
  },
  apiHistory: [],
  agyProjects: [],
  viewer: null,
  items: [],
  selectedItemId: '',
  catalog: null,
  selectedPage: null,
  parsedPageEndpoints: [],
  keyword: '',
  error: '',
};

let loading = true;
let loadingPage = false;
let toast: { type: 'info' | 'ok' | 'err'; text: string } | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;
let renderMode: 'rendered' | 'raw' = 'rendered';
let settingsTab: 'api' | 'account' | 'cookie' | 'unlock' = 'api';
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

// --- Code Scanner State ---
let codeProjectId = '';
let codeCustomDir = '';
let codeSourceFilter: 'all' | 'java' | 'frontend' = 'all';
let codeKeyword = '';
let codeScanning = false;
let codeScannedOnce = false;
let codeEndpoints: CallableEndpoint[] = [];
let codeTotal = 0;
let selectedCodeEndpointId = '';

// --- API Runner State ---
let runner: RunnerDraft = {
  name: '',
  method: 'POST',
  urlOrPath: '',
  envId: 'test',
  profileId: '',
  baseUrlSelection: '',
  customBaseUrl: '',
  prefixSelection: '__auto__',
  customPrefix: '',
  authPresetId: '__auto__',
  showdocItemId: '',
  workspacePath: '',
  pathParams: {},
  queryText: '',
  headersText: '',
  bodyText: '',
  bodyType: 'json',
  useDefaultAuth: true,
  overrideAuthorization: '',
  overrideCookie: '',
  sourceLabel: '',
};
let runnerReqTab: 'body' | 'query' | 'headers' = 'body';
let runnerRespTab: 'body' | 'headers' | 'curl' = 'body';
let runnerSending = false;
let runnerResult: ApiExecResult | null = null;
let runnerError = '';
let runnerDocCandidates: CallableEndpoint[] = [];
let runnerActiveCandidateIdx = 0;

// --- API Settings Draft ---
interface EnvDraftRow {
  id: string;
  name: string;
  envType: string;
  defaultBaseUrl: string;
  authorization: string;
  clearAuthorization?: boolean;
  hasAuthorization: boolean;
  authorizationPreview?: string;
  cookie: string;
  clearCookie?: boolean;
  hasCookie: boolean;
}
interface AuthPresetDraftRow {
  id: string;
  name: string;
  headerName: string;
  value: string;
  hasValue: boolean;
  valuePreview?: string;
  remark: string;
}
let apiEnvDrafts: EnvDraftRow[] = [];
let apiBaseUrlDrafts: BaseUrlPresetPublic[] = [];
let apiPrefixDrafts: GatewayPrefixPresetPublic[] = [];
let apiAuthPresetDrafts: AuthPresetDraftRow[] = [];
let apiActiveAuthPresetDraft = '';
let apiProfilesJsonDraft = '[]';
let apiDefaultAuthDraft = '';
let apiTimeoutDraft = '20000';
let apiSettingsInitialized = false;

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

function methodBadgeClass(method: string): string {
  const m = String(method || '').toUpperCase();
  if (m === 'GET' || m === 'POST' || m === 'PUT' || m === 'PATCH' || m === 'DELETE') {
    return `m-${m}`;
  }
  return 'm-OTHER';
}

function kvToLines(obj?: Record<string, string>): string {
  if (!obj || typeof obj !== 'object') return '';
  return Object.entries(obj)
    .map(([k, v]) => `${k}=${v ?? ''}`)
    .join('\n');
}

function headersToLines(obj?: Record<string, string>): string {
  if (!obj || typeof obj !== 'object') return '';
  return Object.entries(obj)
    .map(([k, v]) => `${k}: ${v ?? ''}`)
    .join('\n');
}

function parseKvText(text: string, sep: '=' | ':'): Record<string, string> {
  const raw = String(text || '').trim();
  if (!raw) return {};
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const out: Record<string, string> = {};
        for (const [k, v] of Object.entries(parsed)) {
          if (k) out[k] = v === null || v === undefined ? '' : String(v);
        }
        return out;
      }
    } catch {
      // Fallback to line parsing
    }
  }
  const out: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('//')) continue;
    const idx = trimmed.indexOf(sep);
    if (idx > 0) {
      const k = trimmed.slice(0, idx).trim();
      const v = trimmed.slice(idx + 1).trim();
      if (k) out[k] = v;
    }
  }
  return out;
}

function matchProfileInUi(opts: {
  profileId?: string;
  showdocItemId?: string;
  workspacePath?: string;
  endpointPath?: string;
}): ServiceProfilePublic | null {
  const profiles = state.apiConfig?.serviceProfiles || [];
  if (opts.profileId === '__none__') return null;
  if (opts.profileId) {
    const exact = profiles.find((p) => p.id === opts.profileId);
    if (exact) return exact;
  }
  if (opts.showdocItemId) {
    const byItem = profiles.find((p) => (p.showdocItemIds || []).includes(String(opts.showdocItemId)));
    if (byItem) return byItem;
  }
  if (opts.workspacePath) {
    const norm = opts.workspacePath.toLowerCase().replace(/\\/g, '/');
    const byWs = profiles.find((p) => (p.workspaceKeywords || []).some((kw) => kw && norm.includes(kw.toLowerCase())));
    if (byWs) return byWs;
  }
  if (opts.endpointPath) {
    const clean = opts.endpointPath.trim().toLowerCase();
    const byPre = profiles.find((p) => {
      const gp = (p.gatewayPrefix || '').trim().toLowerCase();
      return gp && (clean.startsWith(`${gp}/`) || clean === gp);
    });
    if (byPre) return byPre;
  }
  return null;
}

function effectiveRunnerBaseUrlOverride(): string {
  if (runner.baseUrlSelection === '__custom__') return runner.customBaseUrl.trim();
  return runner.baseUrlSelection.trim();
}

function effectiveRunnerPrefixOverride(): string | undefined {
  if (runner.prefixSelection === '__auto__') return undefined;
  if (runner.prefixSelection === '__custom__') return runner.customPrefix.trim();
  return runner.prefixSelection;
}

function extractPathVarNamesUi(urlOrPath: string): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  const re = /\{([a-zA-Z_]\w*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(String(urlOrPath || ''))) !== null) {
    if (!seen.has(m[1])) {
      seen.add(m[1]);
      names.push(m[1]);
    }
  }
  return names;
}

function repairJsonInUi(raw: string): { ok: boolean; text: string } {
  const text = String(raw || '').trim();
  if (!text) return { ok: true, text: '' };
  try {
    return { ok: true, text: JSON.stringify(JSON.parse(text), null, 2) };
  } catch {
    // Attempt safe repairs
  }
  const s = text
    .replace(/^\uFEFF/, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/[“”]/g, '"')
    .replace(/，(\s*["}\]])/g, ',$1')
    .replace(/(["0-9a-zA-Z}\]])\s*，/g, '$1,')
    .replace(/("\s*)：/g, '$1:')
    .replace(/^(\s*)-(\s*["{\[])/gm, '$1$2')
    .replace(/(["0-9}\]]|\btrue\b|\bfalse\b|\bnull\b)[ \t]*\r?\n([ \t]*"[^"\n]+"\s*:)/g, '$1,\n$2')
    .replace(/,\s*([}\]])/g, '$1');
  try {
    return { ok: true, text: JSON.stringify(JSON.parse(s), null, 2) };
  } catch {
    if ((s.startsWith('{') && s.endsWith('}')) || (s.startsWith('[') && s.endsWith(']'))) {
      try {
        const sq = s
          .replace(/([{,\[][\s]*)'([^'\\]+)'(\s*:)/g, '$1"$2"$3')
          .replace(/(:\s*)'([^'\\]*)'/g, '$1"$2"');
        return { ok: true, text: JSON.stringify(JSON.parse(sq), null, 2) };
      } catch {
        // Unparseable
      }
    }
    return { ok: false, text };
  }
}

function applyPathVarsForPreview(str: string): string {
  let out = str;
  for (const [k, v] of Object.entries(runner.pathParams || {})) {
    if (!k || !String(v || '').trim()) continue;
    out = out.replace(new RegExp(`\\{${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\}`, 'g'), encodeURIComponent(String(v).trim()));
  }
  return out;
}

function computeResolvedPreview(): { url: string; authText: string; envType: string; envName: string; profileName: string } {
  const cfg = state.apiConfig;
  const envs = cfg?.environments || [];
  const authPresets = cfg?.authPresets || [];
  const env = envs.find((e) => e.id === runner.envId) || envs.find((e) => e.id === cfg?.activeEnvId) || envs[0] || null;
  const profile = matchProfileInUi({
    profileId: runner.profileId,
    showdocItemId: runner.showdocItemId,
    workspacePath: runner.workspacePath,
    endpointPath: runner.urlOrPath,
  });
  const target = profile?.envTargets?.[env?.id || ''];
  const rawInput = applyPathVarsForPreview(runner.urlOrPath.trim());
  const explicitBase = effectiveRunnerBaseUrlOverride();
  const explicitPrefix = effectiveRunnerPrefixOverride();

  let url = rawInput || '/';
  if (!/^https?:\/\//i.test(rawInput)) {
    const base = (explicitBase || target?.baseUrl || env?.defaultBaseUrl || '').replace(/\/+$/, '');
    let p = rawInput || '/';
    if (!p.startsWith('/')) p = `/${p}`;
    const knownPrefixes = [
      ...(target?.stripPrefixes || []),
      ...((cfg?.gatewayPrefixPresets || []).map((g) => g.prefix).filter(Boolean)),
    ];

    if (explicitPrefix !== undefined) {
      for (const st of knownPrefixes) {
        const norm = st.startsWith('/') ? st : `/${st}`;
        if (p.toLowerCase().startsWith(`${norm.toLowerCase()}/`)) {
          p = p.slice(norm.length);
          break;
        }
      }
      if (explicitPrefix) {
        const norm = explicitPrefix.startsWith('/') ? explicitPrefix : `/${explicitPrefix}`;
        if (!p.toLowerCase().startsWith(`${norm.toLowerCase()}/`) && p.toLowerCase() !== norm.toLowerCase()) {
          p = `${norm}${p}`;
        }
      }
    } else {
      for (const st of target?.stripPrefixes || []) {
        const norm = st.startsWith('/') ? st : `/${st}`;
        if (p.toLowerCase().startsWith(`${norm.toLowerCase()}/`)) {
          p = p.slice(norm.length);
          break;
        }
      }
      const addPrefix =
        target && target.pathPrefix !== undefined
          ? target.pathPrefix
          : env?.envType !== 'local' && profile?.gatewayPrefix
          ? profile.gatewayPrefix
          : '';
      if (addPrefix) {
        const norm = addPrefix.startsWith('/') ? addPrefix : `/${addPrefix}`;
        if (!p.toLowerCase().startsWith(`${norm.toLowerCase()}/`) && p.toLowerCase() !== norm.toLowerCase()) {
          p = `${norm}${p}`;
        }
      }
    }
    url = base ? `${base}${p}` : `(未配置 Base URL) ${p}`;
  }

  const qp = parseKvText(runner.queryText, '=');
  const qs = Object.entries(qp)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
  if (qs) {
    url += (url.includes('?') ? '&' : '?') + qs;
  }

  let authText = '不带授权码';
  if (runner.authPresetId === '__manual__' || runner.overrideAuthorization.trim()) {
    authText = runner.overrideAuthorization.trim() ? '临时手填 Authorization' : '⚠ 请填写临时 Token';
  } else if (runner.authPresetId === '__none__') {
    authText = '不带授权码';
  } else if (runner.authPresetId && runner.authPresetId !== '__auto__') {
    const picked = authPresets.find((a) => a.id === runner.authPresetId);
    authText = picked
      ? `${picked.name} (${picked.headerName}: ${picked.valuePreview || 'DPAPI'})`
      : '未知授权码';
  } else if (runner.useDefaultAuth) {
    if (target?.hasAuthorization) {
      authText = `服务专属 (${target.authorizationPreview || 'DPAPI'})`;
    } else if (env?.hasAuthorization) {
      authText = `环境专属 (${env.authorizationPreview || 'DPAPI'})`;
    } else {
      const defPreset =
        (cfg?.activeAuthPresetId ? authPresets.find((a) => a.id === cfg.activeAuthPresetId && a.hasValue) : null) ||
        authPresets.find((a) => a.hasValue);
      if (defPreset) {
        authText = `默认: ${defPreset.name} (${defPreset.valuePreview || 'DPAPI'})`;
      } else if (cfg?.hasDefaultAuthorization) {
        authText = `全局通用 (${cfg.defaultAuthorizationPreview || 'DPAPI'})`;
      } else {
        authText = '⚠ 未配置授权码（点右上角配置）';
      }
    }
  }

  return {
    url,
    authText,
    envType: env?.envType || 'custom',
    envName: env?.name || runner.envId || '未选环境',
    profileName: profile?.name || '无路由',
  };
}

function renderPathVarsBarHtml(): string {
  const varNames = extractPathVarNamesUi(runner.urlOrPath);
  if (varNames.length === 0) return '';
  return `
    <div class="path-vars-bar">
      <span class="path-vars-label">路径变量:</span>
      ${varNames
        .map(
          (vn) => `
            <label class="path-var-chip">
              <span class="mono">{${esc(vn)}}</span>
              <input class="input mono path-var-input" data-path-var="${esc(vn)}" type="text" value="${esc(runner.pathParams[vn] ?? '')}" placeholder="必填值" />
            </label>
          `
        )
        .join('')}
    </div>
  `;
}

function syncPathVarsSlotDom() {
  const slot = document.getElementById('path-vars-slot');
  if (!slot) return;
  const varNames = extractPathVarNamesUi(runner.urlOrPath);
  const existingKeys = Array.from(slot.querySelectorAll<HTMLInputElement>('[data-path-var]')).map((el) => el.dataset.pathVar || '');
  if (existingKeys.join('|') === varNames.join('|')) return;
  slot.innerHTML = renderPathVarsBarHtml();
  slot.querySelectorAll<HTMLInputElement>('[data-path-var]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const k = inp.dataset.pathVar!;
      runner.pathParams[k] = inp.value;
      updateResolvedPreviewDom();
    });
  });
}

function updateResolvedPreviewDom() {
  const el = document.getElementById('runner-resolved-preview');
  if (!el) return;
  const p = computeResolvedPreview();
  const missingVars = extractPathVarNamesUi(p.url);
  el.innerHTML = `
    <span class="method-tag ${methodBadgeClass(runner.method)}">${esc(runner.method)}</span>
    <strong>${esc(p.url)}</strong>
    ${missingVars.length ? `<span class="status-badge status-warn">⚠ 待填变量: ${esc(missingVars.map((v) => `{${v}}`).join(', '))}</span>` : ''}
    <span class="pill">路由: ${esc(p.profileName)}</span>
    <span class="pill">鉴权: ${esc(p.authText)}</span>
  `;
}

function syncApiSettingsDraftFromState(force = false) {
  const cfg = state.apiConfig;
  if (!cfg) return;
  if (apiSettingsInitialized && !force) return;
  apiSettingsInitialized = true;
  apiTimeoutDraft = String(cfg.timeoutMs || 20000);
  apiDefaultAuthDraft = '';
  apiActiveAuthPresetDraft = String(cfg.activeAuthPresetId || '');
  apiEnvDrafts = (cfg.environments || []).map((e) => ({
    id: e.id,
    name: e.name,
    envType: e.envType || 'custom',
    defaultBaseUrl: e.defaultBaseUrl || '',
    authorization: '',
    hasAuthorization: e.hasAuthorization,
    authorizationPreview: e.authorizationPreview,
    cookie: '',
    hasCookie: e.hasCookie,
  }));
  apiBaseUrlDrafts = (cfg.baseUrlPresets || []).map((b) => ({ ...b }));
  apiPrefixDrafts = (cfg.gatewayPrefixPresets || []).map((g) => ({ ...g }));
  apiAuthPresetDrafts = (cfg.authPresets || []).map((a) => ({
    id: a.id,
    name: a.name,
    headerName: a.headerName || 'Authorization',
    value: '',
    hasValue: a.hasValue,
    valuePreview: a.valuePreview,
    remark: a.remark || '',
  }));
  apiProfilesJsonDraft = JSON.stringify(cfg.serviceProfiles || [], null, 2);
}

function loadEndpointIntoRunner(ep: CallableEndpoint, opts: { showdocItemId?: string; workspacePath?: string; switchToView?: 'runner' | 'code' } = {}) {
  const matched = matchProfileInUi({
    showdocItemId: opts.showdocItemId || '',
    workspacePath: opts.workspacePath || ep.repoDir || '',
    endpointPath: ep.path,
  });
  const activeEnv = runner.envId || state.apiConfig?.activeEnvId || state.apiConfig?.environments?.[0]?.id || 'test';
  const nextPathParams: Record<string, string> = { ...(ep.pathParams || {}) };
  for (const vn of extractPathVarNamesUi(ep.path || '')) {
    if (!(vn in nextPathParams)) nextPathParams[vn] = '';
  }
  runner = {
    name: ep.name || `${ep.method} ${ep.path}`,
    method: (ep.method || 'GET').toUpperCase(),
    urlOrPath: ep.path || '/',
    envId: activeEnv,
    profileId: matched?.id || '',
    baseUrlSelection: '',
    customBaseUrl: '',
    prefixSelection: '__auto__',
    customPrefix: '',
    authPresetId: runner.authPresetId || '__auto__',
    showdocItemId: opts.showdocItemId || '',
    workspacePath: opts.workspacePath || ep.repoDir || '',
    pathParams: nextPathParams,
    queryText: kvToLines(ep.queryParams),
    headersText: headersToLines(ep.headers),
    bodyText: ep.body || '',
    bodyType: ep.body ? (ep.bodyType || 'json') : 'none',
    useDefaultAuth: true,
    overrideAuthorization: '',
    overrideCookie: '',
    sourceLabel:
      ep.source === 'showdoc'
        ? `ShowDoc: ${state.selectedPage?.title || ep.name}`
        : ep.relFile
        ? `${ep.relFile}:${ep.line || ''}`
        : ep.controller || '',
  };
  runnerReqTab = runner.bodyText ? 'body' : runner.queryText ? 'query' : runner.method === 'GET' ? 'query' : 'body';
  runnerResult = null;
  runnerError = '';
  if (opts.switchToView) {
    state.view = opts.switchToView;
  }
  render();
}

function loadHistoryIntoRunner(h: ApiHistoryEntry) {
  const knownBaseUrls = new Set((state.apiConfig?.baseUrlPresets || []).map((b) => b.baseUrl));
  const savedBase = h.overrideBaseUrl || '';
  const knownPrefixes = new Set((state.apiConfig?.gatewayPrefixPresets || []).map((g) => g.prefix));
  const savedPre = h.overridePrefix ?? '__auto__';
  const histPathParams: Record<string, string> = {};
  for (const vn of extractPathVarNamesUi(h.urlOrPath || h.finalUrl)) histPathParams[vn] = '';
  runner = {
    name: h.name,
    method: h.method,
    urlOrPath: h.urlOrPath || h.finalUrl,
    envId: h.envId || state.apiConfig?.activeEnvId || 'test',
    profileId: h.profileId || '',
    baseUrlSelection: !savedBase ? '' : knownBaseUrls.has(savedBase) ? savedBase : '__custom__',
    customBaseUrl: savedBase && !knownBaseUrls.has(savedBase) ? savedBase : '',
    prefixSelection: savedPre === '__auto__' || knownPrefixes.has(savedPre) ? savedPre : '__custom__',
    customPrefix: savedPre !== '__auto__' && !knownPrefixes.has(savedPre) ? savedPre : '',
    authPresetId: h.authPresetId || '__auto__',
    showdocItemId: '',
    workspacePath: '',
    pathParams: histPathParams,
    queryText: kvToLines(h.queryParams),
    headersText: headersToLines(h.headers),
    bodyText: h.body || '',
    bodyType: h.bodyType || (h.body ? 'json' : 'none'),
    useDefaultAuth: h.authPresetId !== '__none__',
    overrideAuthorization: '',
    overrideCookie: '',
    sourceLabel: `历史记录 · ${h.timestamp.replace('T', ' ').slice(5, 19)}`,
  };
  runnerDocCandidates = [];
  runnerResult = null;
  runnerError = '';
  state.view = 'runner';
  render();
}

function formatInlineMarkdown(raw: string): string {
  let s = esc(raw);
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" data-ext-link="$2">$1</a>');
  return s;
}

let mdCacheKey = '';
let mdCacheHtml = '';

function renderMarkdownCached(pageId: string, md: string): string {
  const key = `${pageId}::${md.length}::${md.slice(0, 48)}`;
  if (key === mdCacheKey) return mdCacheHtml;
  mdCacheKey = key;
  mdCacheHtml = renderMarkdown(md);
  return mdCacheHtml;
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

    if (!line.trim()) {
      i += 1;
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line.trim())) {
      out.push('<hr class="md-hr" />');
      i += 1;
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      const level = heading[1].length;
      out.push(`<h${level} class="md-h md-h${level}">${formatInlineMarkdown(heading[2].trim())}</h${level}>`);
      i += 1;
      continue;
    }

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

    if (line.trim().startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      out.push(`<blockquote class="md-quote">${quoteLines.map((l) => formatInlineMarkdown(l)).join('<br/>')}</blockquote>`);
      continue;
    }

    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*+]\s+/, ''));
        i += 1;
      }
      out.push(`<ul class="md-list">${items.map((it) => `<li>${formatInlineMarkdown(it)}</li>`).join('')}</ul>`);
      continue;
    }

    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i += 1;
      }
      out.push(`<ol class="md-list">${items.map((it) => `<li>${formatInlineMarkdown(it)}</li>`).join('')}</ol>`);
      continue;
    }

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
          showToast(`发现新版本 v${u.latestVersion}（当前 v${state.pluginVersion || '1.4.0'}）`, 'info');
        } else if (u?.ok === false) {
          showToast(`检查更新失败: ${u.error || '网络异常'}`, 'err');
        } else {
          showToast(`当前已是最新版本 v${state.pluginVersion || '1.4.0'}`, 'ok');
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
        🆕 发现新版本 <strong>v${esc(u.latestVersion)}</strong>（当前 v${esc(u.currentVersion || state.pluginVersion || '1.4.0')}）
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
    apiConfig: next.apiConfig || state.apiConfig,
    apiHistory: Array.isArray(next.apiHistory) ? next.apiHistory : state.apiHistory,
    agyProjects: Array.isArray(next.agyProjects) ? next.agyProjects : state.agyProjects,
    parsedPageEndpoints: Array.isArray(next.parsedPageEndpoints) ? next.parsedPageEndpoints : state.parsedPageEndpoints,
  };
  if (state.apiConfig?.activeEnvId && !runner.envId) {
    runner.envId = state.apiConfig.activeEnvId;
  }
  if (!codeProjectId && (state.agyProjects || []).length > 0) {
    const firstWithFolders = (state.agyProjects || []).find((p) => p.folders.length > 0);
    if (firstWithFolders) codeProjectId = firstWithFolders.id;
  }
  syncApiSettingsDraftFromState(false);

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
    const fallbackText =
      Array.isArray(res?.content) && res.content[0]?.type === 'text'
        ? (res.content[0] as { text?: string }).text
        : '调用失败';
    const err = new Error(String(sc.error || fallbackText || '调用失败'));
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
    // Fast path: only fetch project catalog without re-authenticating or rebuilding full state
    const sc = await callTool('showdoc_app_load_catalog', { itemId, keyword, autoLoadFirstPage: !keyword });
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
      state.parsedPageEndpoints = Array.isArray(sc.parsedEndpoints) ? (sc.parsedEndpoints as CallableEndpoint[]) : [];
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

async function scanCodeApis(forceRefresh = false) {
  if (!codeProjectId && !codeCustomDir.trim()) {
    showToast('请先选择一个 Antigravity 项目或输入本地代码目录', 'err');
    return;
  }
  codeScanning = true;
  render();
  try {
    const sc = await callTool('showdoc_app_scan_code_apis', {
      agyProjectId: codeProjectId === '__custom__' ? '' : codeProjectId,
      workspaceDir: codeProjectId === '__custom__' ? codeCustomDir.trim() : '',
      source: codeSourceFilter,
      limit: 500,
      forceRefresh,
    });
    codeEndpoints = Array.isArray(sc.endpoints) ? (sc.endpoints as CallableEndpoint[]) : [];
    codeTotal = Number(sc.total || codeEndpoints.length);
    codeScannedOnce = true;
    showToast(`扫描完成：共发现 ${codeTotal} 个接口`, 'ok');
  } catch (err) {
    showToast(err instanceof Error ? err.message : String(err), 'err');
  } finally {
    codeScanning = false;
    render();
  }
}

async function executeRunnerRequest() {
  if (!runner.urlOrPath.trim()) {
    showToast('请输入请求路径或完整 URL', 'err');
    return;
  }
  runnerSending = true;
  runnerError = '';
  render();
  try {
    const sc = await callTool('showdoc_app_execute_api', {
      name: runner.name || `${runner.method} ${runner.urlOrPath}`,
      urlOrPath: runner.urlOrPath.trim(),
      method: runner.method,
      envId: runner.envId,
      profileId: runner.profileId === '__none__' ? '' : runner.profileId,
      overrideBaseUrl: effectiveRunnerBaseUrlOverride(),
      overridePrefix: effectiveRunnerPrefixOverride(),
      authPresetId: runner.authPresetId === '__manual__' ? '__auto__' : runner.authPresetId,
      showdocItemId: runner.profileId === '__none__' ? '' : runner.showdocItemId,
      workspacePath: runner.profileId === '__none__' ? '' : runner.workspacePath,
      pathParams: runner.pathParams,
      queryParams: parseKvText(runner.queryText, '='),
      headers: parseKvText(runner.headersText, ':'),
      body: runner.bodyText,
      bodyType: runner.bodyType,
      useDefaultAuth: runner.authPresetId !== '__none__' && runner.useDefaultAuth,
      overrideAuthorization: runner.overrideAuthorization.trim(),
      overrideCookie: runner.overrideCookie.trim(),
    });
    runnerResult = (sc.result as ApiExecResult) || null;
    if (Array.isArray(sc.apiHistory)) {
      state.apiHistory = sc.apiHistory as ApiHistoryEntry[];
    }
    runnerRespTab = 'body';
    if (runnerResult?.hint) {
      showToast(runnerResult.hint, 'err');
    } else if (runnerResult) {
      showToast(`HTTP ${runnerResult.status} · ${runnerResult.durationMs}ms`, runnerResult.ok ? 'ok' : 'err');
    }
  } catch (err) {
    runnerError = err instanceof Error ? err.message : String(err);
    showToast(runnerError, 'err');
  } finally {
    runnerSending = false;
    render();
  }
}

async function saveApiSettings() {
  let parsedProfiles: unknown[] = [];
  try {
    const parsed = JSON.parse(apiProfilesJsonDraft.trim() || '[]');
    if (!Array.isArray(parsed)) throw new Error('服务路由配置必须是 JSON 数组');
    parsedProfiles = parsed;
  } catch (err) {
    showToast(`服务路由 JSON 格式错误: ${err instanceof Error ? err.message : String(err)}`, 'err');
    return;
  }

  try {
    const sc = await callTool('showdoc_app_save_api_config', {
      activeEnvId: runner.envId || state.apiConfig?.activeEnvId || 'test',
      activeAuthPresetId: apiActiveAuthPresetDraft,
      defaultAuthorization: apiDefaultAuthDraft.trim() || undefined,
      timeoutMs: Number(apiTimeoutDraft || 20000),
      environments: apiEnvDrafts.map((e) => ({
        id: e.id.trim(),
        name: e.name.trim() || e.id.trim(),
        envType: e.envType,
        defaultBaseUrl: e.defaultBaseUrl.trim(),
        authorization: e.authorization.trim() || undefined,
        clearAuthorization: e.clearAuthorization || false,
        cookie: e.cookie.trim() || undefined,
        clearCookie: e.clearCookie || false,
      })),
      baseUrlPresets: apiBaseUrlDrafts
        .filter((b) => b.baseUrl.trim())
        .map((b, i) => ({
          id: b.id.trim() || `url-${i + 1}`,
          name: b.name.trim() || b.baseUrl.trim(),
          envId: b.envId.trim() || 'custom',
          baseUrl: b.baseUrl.trim(),
        })),
      gatewayPrefixPresets: apiPrefixDrafts.map((g, i) => ({
        id: g.id.trim() || `pre-${i + 1}`,
        name: g.name.trim() || (g.prefix.trim() || '无前缀'),
        prefix: g.prefix.trim(),
      })),
      authPresets: apiAuthPresetDrafts
        .filter((a) => a.name.trim() || a.id.trim())
        .map((a, i) => ({
          id: a.id.trim() || `auth-${i + 1}`,
          name: a.name.trim() || a.id.trim(),
          headerName: a.headerName.trim() || 'Authorization',
          value: a.value.trim() || undefined,
          remark: a.remark.trim(),
        })),
      serviceProfiles: parsedProfiles,
    });
    if (sc.apiConfig) {
      state.apiConfig = sc.apiConfig as ApiPublicConfig;
      syncApiSettingsDraftFromState(true);
    }
    showToast(String(sc.message || 'API 多环境配置已加密保存'), 'ok');
    render();
  } catch (err) {
    showToast(err instanceof Error ? err.message : String(err), 'err');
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

async function citeApiResultToModel() {
  if (!runnerResult || !canUpdateContext) return;
  const r = runnerResult;
  const text = [
    `接口调用结果：[${r.status}] ${r.request.method} ${r.request.url} (${r.durationMs}ms)`,
    `环境: ${r.request.env?.name || '-'} | 路由: ${r.request.profile?.name || '-'} | 鉴权: ${r.request.authSource}`,
    r.request.body ? `\n请求体:\n\`\`\`json\n${r.request.body}\n\`\`\`` : '',
    `\n响应体:\n\`\`\`${r.isJson ? 'json' : 'text'}\n${r.body.slice(0, 6000)}\n\`\`\``,
  ]
    .filter(Boolean)
    .join('\n');
  await app.updateModelContext({
    content: [
      {
        type: 'text',
        text,
        // @ts-expect-error Antigravity UI label extension
        _meta: { 'com.google.antigravity/ui': { label: `API ${r.status}: ${r.request.method} ${runner.urlOrPath}` } },
      },
    ],
  });
  showToast('已将接口请求与响应附加到下一条对话上下文', 'ok');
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
  const parsedEps = state.parsedPageEndpoints || [];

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
                    ${parsedEps.length ? `<span class="pill">已识别 ${parsedEps.length} 个接口</span>` : ''}
                  </div>
                </div>
                <div class="doc-actions">
                  <button type="button" class="btn btn-accent-run" id="btn-try-doc-api" title="自动解析当前文档中的接口路径与参数示例并一键调用">⚡ 一键调用${parsedEps.length > 1 ? ` (${parsedEps.length})` : ''}</button>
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
                    : `<article class="md-article">${renderMarkdownCached(page.pageId, page.content)}</article>`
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

function renderRunnerPane(showBackToDoc = false): string {
  const cfg = state.apiConfig;
  const envs = cfg?.environments || [];
  const profiles = cfg?.serviceProfiles || [];
  const preview = computeResolvedPreview();

  const statusClass =
    runnerResult && runnerResult.ok
      ? 'status-ok'
      : runnerResult && (runnerResult.status >= 200 && runnerResult.status < 400)
      ? 'status-warn'
      : 'toast-err';

  return `
    <div class="runner-pane">
      <div class="env-bar">
        ${showBackToDoc && state.selectedPage ? '<button type="button" class="btn btn-sm btn-secondary" id="btn-back-doc">← 返回文档</button>' : ''}
        <span style="font-size:11.5px;font-weight:700;color:var(--fg-2);">环境:</span>
        ${envs
          .map(
            (e) =>
              `<button type="button" class="env-pill env-${esc(e.envType)} ${runner.envId === e.id ? 'active' : ''}" data-pick-env="${esc(e.id)}" title="${esc(e.defaultBaseUrl || '按服务路由决定地址')}">${esc(e.name)}</button>`
          )
          .join('')}
        <select id="runner-profile-select" class="input" style="height:26px;font-size:11.5px;max-width:170px;" title="服务路由（决定本地端口/网关前缀与专属Token）">
          <option value="" ${runner.profileId === '' ? 'selected' : ''}>路由: 自动匹配</option>
          ${profiles
            .map((p) => `<option value="${esc(p.id)}" ${runner.profileId === p.id ? 'selected' : ''}>路由: ${esc(p.name)}</option>`)
            .join('')}
          <option value="__none__" ${runner.profileId === '__none__' ? 'selected' : ''}>路由: 不使用</option>
        </select>
        <button type="button" class="btn btn-sm btn-secondary" id="btn-go-api-settings" style="margin-left:auto;">⚙ 配置环境/Token</button>
      </div>

      <div class="runner-scroll">
        ${
          runnerDocCandidates.length > 1
            ? `<div class="ep-switcher">
                <strong>文档包含 ${runnerDocCandidates.length} 个接口：</strong>
                ${runnerDocCandidates
                  .map(
                    (ep, idx) =>
                      `<button type="button" class="btn btn-sm ${idx === runnerActiveCandidateIdx ? 'btn-primary' : 'btn-secondary'}" data-doc-ep-idx="${idx}">${esc(ep.method)} ${esc(ep.path)}</button>`
                  )
                  .join('')}
              </div>`
            : ''
        }

        ${
          runner.sourceLabel
            ? `<div class="doc-meta" style="margin-top:0;">
                <span class="pill">${esc(runner.name || '当前请求')}</span>
                <span>来源：${esc(runner.sourceLabel)}</span>
              </div>`
            : ''
        }

        <div class="preset-bar">
          <div class="preset-cell">
            <label for="runner-baseurl-select">🌐 环境地址 (Base URL)</label>
            <select id="runner-baseurl-select" class="input mono">
              <option value="" ${runner.baseUrlSelection === '' ? 'selected' : ''}>自动 (跟随环境与路由)</option>
              ${(() => {
                const urlPresets = cfg?.baseUrlPresets || [];
                const envGroups = new Map<string, BaseUrlPresetPublic[]>();
                for (const b of urlPresets) {
                  const gKey = b.envId || 'custom';
                  if (!envGroups.has(gKey)) envGroups.set(gKey, []);
                  envGroups.get(gKey)!.push(b);
                }
                const orderedKeys = [
                  runner.envId,
                  ...Array.from(envGroups.keys()).filter((k) => k !== runner.envId),
                ].filter((k, i, arr) => k && envGroups.has(k) && arr.indexOf(k) === i);
                return orderedKeys
                  .map((gKey) => {
                    const envLabel = envs.find((e) => e.id === gKey)?.name || gKey;
                    const items = envGroups.get(gKey) || [];
                    return `<optgroup label="${esc(envLabel)}">${items
                      .map(
                        (b) =>
                          `<option value="${esc(b.baseUrl)}" ${runner.baseUrlSelection === b.baseUrl ? 'selected' : ''}>${esc(b.name)} (${esc(b.baseUrl)})</option>`
                      )
                      .join('')}</optgroup>`;
                  })
                  .join('');
              })()}
              <option value="__custom__" ${runner.baseUrlSelection === '__custom__' ? 'selected' : ''}>+ 手填自定义地址...</option>
            </select>
            ${
              runner.baseUrlSelection === '__custom__'
                ? `<input id="runner-custom-baseurl" class="input mono" type="text" value="${esc(runner.customBaseUrl)}" placeholder="http://127.0.0.1:8080" />`
                : ''
            }
          </div>

          <div class="preset-cell">
            <label for="runner-prefix-select">🔀 网关前缀 (Prefix)</label>
            <select id="runner-prefix-select" class="input mono">
              <option value="__auto__" ${runner.prefixSelection === '__auto__' ? 'selected' : ''}>自动 (跟随环境与路由)</option>
              ${(cfg?.gatewayPrefixPresets || [])
                .map(
                  (g) =>
                    `<option value="${esc(g.prefix)}" ${runner.prefixSelection === g.prefix ? 'selected' : ''}>${esc(g.name)}${g.prefix ? ` (${esc(g.prefix)})` : ''}</option>`
                )
                .join('')}
              <option value="__custom__" ${runner.prefixSelection === '__custom__' ? 'selected' : ''}>+ 手填自定义前缀...</option>
            </select>
            ${
              runner.prefixSelection === '__custom__'
                ? `<input id="runner-custom-prefix" class="input mono" type="text" value="${esc(runner.customPrefix)}" placeholder="/api" />`
                : ''
            }
          </div>

          <div class="preset-cell">
            <label for="runner-auth-select">🔑 授权码 (DPAPI 加密)</label>
            <select id="runner-auth-select" class="input">
              <option value="__auto__" ${runner.authPresetId === '__auto__' ? 'selected' : ''}>自动 (跟随默认/服务)</option>
              ${(cfg?.authPresets || [])
                .map(
                  (a) =>
                    `<option value="${esc(a.id)}" ${runner.authPresetId === a.id ? 'selected' : ''}>${cfg?.activeAuthPresetId === a.id ? '★ ' : ''}${esc(a.name)}${a.valuePreview ? ` (${esc(a.valuePreview)})` : ''}</option>`
                )
                .join('')}
              <option value="__none__" ${runner.authPresetId === '__none__' ? 'selected' : ''}>不带授权码</option>
              <option value="__manual__" ${runner.authPresetId === '__manual__' ? 'selected' : ''}>+ 临时手填 Token...</option>
            </select>
            ${
              runner.authPresetId === '__manual__'
                ? `<input id="runner-override-auth" class="input mono" type="password" value="${esc(runner.overrideAuthorization)}" placeholder="输入本次临时 Authorization" />`
                : ''
            }
          </div>
        </div>

        <div class="url-bar">
          <select id="runner-method" class="input">
            ${['GET', 'POST', 'PUT', 'DELETE', 'PATCH']
              .map((m) => `<option value="${m}" ${runner.method === m ? 'selected' : ''}>${m}</option>`)
              .join('')}
          </select>
          <input id="runner-path" class="input" type="text" value="${esc(runner.urlOrPath)}" placeholder="输入相对路径（如 /api/common/xxx）或完整 http(s):// URL..." />
          <button type="button" class="btn btn-accent-run" id="btn-send-api" ${runnerSending ? 'disabled' : ''}>${runnerSending ? '请求中...' : '▶ 发送'}</button>
        </div>

        <div id="path-vars-slot">${renderPathVarsBarHtml()}</div>

        <div id="runner-resolved-preview" class="resolved-preview">
          <span class="method-tag ${methodBadgeClass(runner.method)}">${esc(runner.method)}</span>
          <strong>${esc(preview.url)}</strong>
          ${(() => {
            const mv = extractPathVarNamesUi(preview.url);
            return mv.length ? `<span class="status-badge status-warn">⚠ 待填变量: ${esc(mv.map((v) => `{${v}}`).join(', '))}</span>` : '';
          })()}
          <span class="pill">路由: ${esc(preview.profileName)}</span>
          <span class="pill">鉴权: ${esc(preview.authText)}</span>
        </div>

        <div>
          <div class="subtabs" style="padding-bottom:6px;margin-bottom:6px;">
            <button type="button" class="subtab ${runnerReqTab === 'body' ? 'active' : ''}" data-req-tab="body">Body</button>
            <button type="button" class="subtab ${runnerReqTab === 'query' ? 'active' : ''}" data-req-tab="query">Query Params</button>
            <button type="button" class="subtab ${runnerReqTab === 'headers' ? 'active' : ''}" data-req-tab="headers">Headers</button>
            ${
              runnerReqTab === 'body'
                ? `<div class="row-inline" style="margin-left:auto;">
                    <button type="button" class="btn btn-sm btn-secondary" id="btn-format-json" title="自动修复中文逗号、注释、缺逗号并格式化 JSON">✨ 修复/格式化</button>
                    <select id="runner-body-type" class="input" style="height:26px;font-size:11.5px;">
                      <option value="json" ${runner.bodyType === 'json' ? 'selected' : ''}>JSON</option>
                      <option value="form" ${runner.bodyType === 'form' ? 'selected' : ''}>Form URL-Encoded</option>
                      <option value="text" ${runner.bodyType === 'text' ? 'selected' : ''}>Plain Text</option>
                      <option value="none" ${runner.bodyType === 'none' ? 'selected' : ''}>无 Body</option>
                    </select>
                  </div>`
                : ''
            }
          </div>

          ${
            runnerReqTab === 'body'
              ? `<textarea id="runner-body" class="input textarea mono" rows="7" placeholder='{"key": "value"}'>${esc(runner.bodyText)}</textarea>`
              : runnerReqTab === 'query'
              ? `<textarea id="runner-query" class="input textarea mono" rows="5" placeholder="每行一条 key=value，例如：\nplatform=AMAZON\npageNo=1">${esc(runner.queryText)}</textarea>`
              : `<textarea id="runner-headers" class="input textarea mono" rows="5" placeholder="每行一条 Header: Value（Authorization 已自动注入，无需重复填写）">${esc(runner.headersText)}</textarea>`
          }
        </div>

        ${runnerError ? `<div class="error-box" style="max-width:none;">${esc(runnerError)}</div>` : ''}

        ${
          runnerResult
            ? `
              <div class="resp-box">
                <div class="resp-head">
                  <div class="row-inline" style="flex-wrap:wrap;">
                    <span class="status-badge ${statusClass}">HTTP ${esc(runnerResult.status)} ${esc(runnerResult.statusText)}</span>
                    <span class="pill">${esc(runnerResult.durationMs)} ms</span>
                    <span class="pill">${esc(runnerResult.sizeBytes)} B</span>
                    <span class="pill">${esc(runnerResult.request.env?.name || '')}</span>
                  </div>
                  <div class="row-inline" style="flex-wrap:wrap;">
                    <button type="button" class="btn btn-sm ${runnerRespTab === 'body' ? 'btn-primary' : 'btn-secondary'}" data-resp-tab="body">响应体</button>
                    <button type="button" class="btn btn-sm ${runnerRespTab === 'headers' ? 'btn-primary' : 'btn-secondary'}" data-resp-tab="headers">响应头</button>
                    <button type="button" class="btn btn-sm ${runnerRespTab === 'curl' ? 'btn-primary' : 'btn-secondary'}" data-resp-tab="curl">cURL</button>
                    <button type="button" class="btn btn-sm btn-secondary" id="btn-copy-resp">复制</button>
                    ${canUpdateContext ? '<button type="button" class="btn btn-sm btn-primary" id="btn-cite-resp">引用到对话</button>' : ''}
                  </div>
                </div>
                ${runnerResult.hint ? `<div class="hint-warn" style="margin:8px 10px 0;">⚠ ${esc(runnerResult.hint)}</div>` : ''}
                <pre class="resp-pre"><code>${esc(
                  runnerRespTab === 'headers'
                    ? JSON.stringify(runnerResult.responseHeaders, null, 2)
                    : runnerRespTab === 'curl'
                    ? runnerResult.request.curl
                    : runnerResult.body
                )}</code></pre>
              </div>
            `
            : ''
        }
      </div>
    </div>
  `;
}

function getFilteredCodeEndpoints(): CallableEndpoint[] {
  const kw = codeKeyword.trim().toLowerCase();
  const tokens = kw ? kw.split(/\s+/).filter(Boolean) : [];
  return codeEndpoints.filter((ep) => {
    if (codeSourceFilter !== 'all' && ep.source !== codeSourceFilter) return false;
    if (!tokens.length) return true;
    const hay = `${ep.method} ${ep.path} ${ep.controller || ''} ${ep.methodName || ''} ${ep.name} ${ep.relFile || ''}`.toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });
}

function renderCodeListItemsHtml(filtered: CallableEndpoint[]): string {
  if (filtered.length === 0) {
    return `<div class="empty-tree">${codeScannedOnce ? '没有匹配的代码接口' : '点击上方「扫描」自动提取本地项目 Spring Controller 与前端 API 接口'}</div>`;
  }
  const groups = new Map<string, CallableEndpoint[]>();
  for (const ep of filtered.slice(0, 260)) {
    const g = ep.controller || '其他接口';
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(ep);
  }
  return Array.from(groups.entries())
    .map(
      ([ctrl, eps]) => `
        <div class="ctrl-group-title">${esc(ctrl)} (${eps.length})</div>
        ${eps
          .map(
            (ep) => `
              <button type="button" class="code-ep-item ${selectedCodeEndpointId === ep.id ? 'active' : ''}" data-pick-code-ep="${esc(ep.id)}" title="${esc(ep.name)} · ${esc(ep.relFile || '')}:${esc(ep.line || '')}">
                <div class="code-ep-top">
                  <span class="method-tag ${methodBadgeClass(ep.method)}">${esc(ep.method)}</span>
                  <span class="code-ep-path">${esc(ep.path)}</span>
                </div>
                <div class="code-ep-sub">${esc(ep.name)}</div>
              </button>
            `
          )
          .join('')}
      `
    )
    .join('');
}

let codeFilterTimer: ReturnType<typeof setTimeout> | null = null;

function updateCodeListDomOnly() {
  const listEl = document.getElementById('code-ep-list');
  const countEl = document.getElementById('code-ep-count');
  if (!listEl) return;
  const filtered = getFilteredCodeEndpoints();
  if (countEl) {
    countEl.textContent = codeScanning
      ? '正在解析 Controller 与 DTO 字段...'
      : `已匹配 ${filtered.length} / ${codeTotal} 个代码接口（点击即载入右侧调试）`;
  }
  listEl.innerHTML = renderCodeListItemsHtml(filtered);
  listEl.querySelectorAll<HTMLButtonElement>('[data-pick-code-ep]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.pickCodeEp!;
      const ep = codeEndpoints.find((x) => x.id === id);
      if (ep) {
        selectedCodeEndpointId = ep.id;
        runnerDocCandidates = [];
        loadEndpointIntoRunner(ep, { workspacePath: ep.repoDir || '' });
      }
    });
  });
}

function renderCodeApisView(): string {
  const projects = state.agyProjects || [];
  const filtered = getFilteredCodeEndpoints();

  return `
    <div class="runner-layout">
      <aside class="sidebar">
        <div class="sidebar-controls">
          <div class="row-inline">
            <select id="code-project-select" class="input select-grow" aria-label="选择本地代码项目">
              <option value="">-- 选择 Antigravity 已导入项目 --</option>
              ${projects
                .map(
                  (p) =>
                    `<option value="${esc(p.id)}" ${codeProjectId === p.id ? 'selected' : ''}>${esc(p.name)} (${p.folders.length} 目录)</option>`
                )
                .join('')}
              <option value="__custom__" ${codeProjectId === '__custom__' ? 'selected' : ''}>+ 自定义本地目录路径...</option>
            </select>
            <button type="button" class="btn btn-primary" id="btn-scan-code" ${codeScanning ? 'disabled' : ''}>${codeScanning ? '扫描中' : '扫描'}</button>
          </div>
          ${
            codeProjectId === '__custom__'
              ? `<input id="code-custom-dir" class="input mono" type="text" value="${esc(codeCustomDir)}" placeholder="输入项目根目录路径..." />`
              : ''
          }
          <div class="row-inline">
            <input id="code-filter-input" class="input select-grow" type="search" value="${esc(codeKeyword)}" placeholder="过滤路径 / Controller / 注释..." />
            <select id="code-source-filter" class="input" style="width:74px;">
              <option value="all" ${codeSourceFilter === 'all' ? 'selected' : ''}>全部</option>
              <option value="java" ${codeSourceFilter === 'java' ? 'selected' : ''}>Java</option>
              <option value="frontend" ${codeSourceFilter === 'frontend' ? 'selected' : ''}>前端</option>
            </select>
          </div>
          <div id="code-ep-count" class="muted" style="font-size:11px;">
            ${codeScanning ? '正在解析 Controller 与 DTO 字段...' : `已匹配 ${filtered.length} / ${codeTotal} 个代码接口（点击即载入右侧调试）`}
          </div>
        </div>

        <div id="code-ep-list" class="tree-scroll">
          ${renderCodeListItemsHtml(filtered)}
        </div>
      </aside>
      ${renderRunnerPane(false)}
    </div>
  `;
}

function renderRunnerView(): string {
  const history = state.apiHistory || [];
  return `
    <div class="runner-layout">
      <aside class="sidebar">
        <div class="sidebar-controls">
          <div class="row-inline" style="justify-content:space-between;">
            <strong style="font-size:12.5px;">最近调用历史 (${history.length})</strong>
            <div class="row-inline">
              <button type="button" class="btn btn-sm btn-secondary" id="btn-new-req">空白</button>
              ${history.length ? '<button type="button" class="btn btn-sm btn-danger" id="btn-clear-history">清空</button>' : ''}
            </div>
          </div>
        </div>
        <div class="tree-scroll">
          ${
            history.length === 0
              ? '<div class="empty-tree">暂无调用记录。<br/>可从「接口文档」点击 <b>⚡ 一键调用</b>，或从「代码接口」扫描点选。</div>'
              : history
                  .map(
                    (h) => `
                      <button type="button" class="code-ep-item" data-replay-history="${esc(h.id)}" title="${esc(h.finalUrl)}">
                        <div class="code-ep-top">
                          <span class="method-tag ${methodBadgeClass(h.method)}">${esc(h.method)}</span>
                          <span class="code-ep-path">${esc(h.urlOrPath || h.finalUrl)}</span>
                        </div>
                        <div class="code-ep-sub">[${esc(h.envName || h.envId)}] HTTP ${esc(h.status)} · ${esc(h.durationMs)}ms</div>
                      </button>
                    `
                  )
                  .join('')
          }
        </div>
      </aside>
      ${renderRunnerPane(true)}
    </div>
  `;
}

function renderApiSettingsSection(): string {
  return `
    <section class="card">
      <div class="card-head">
        <div>
          <h3>🔑 授权码管理（支持配置多个，调试台下拉切换）</h3>
          <p class="muted">所有授权码均经 Windows DPAPI (CurrentUser) 加密保存于本地插件目录，永不回显明文或写入代码仓库。</p>
        </div>
        <button type="button" class="btn btn-sm btn-primary" id="btn-add-auth">+ 新增授权码</button>
      </div>

      <div class="grid-2">
        <div class="form-field" style="margin-bottom:0;">
          <label for="api-active-auth">默认授权码（调试台选“自动”时使用）</label>
          <select id="api-active-auth" class="input">
            <option value="" ${apiActiveAuthPresetDraft === '' ? 'selected' : ''}>自动顺位第一个已配置授权码</option>
            ${apiAuthPresetDrafts
              .map(
                (a) =>
                  `<option value="${esc(a.id)}" ${apiActiveAuthPresetDraft === a.id ? 'selected' : ''}>${esc(a.name || a.id)}${a.valuePreview ? ` (${esc(a.valuePreview)})` : ''}</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="form-field" style="margin-bottom:0;">
          <label for="api-timeout-ms">默认请求超时 (ms)</label>
          <input id="api-timeout-ms" class="input mono" type="number" value="${esc(apiTimeoutDraft)}" placeholder="20000" />
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:8px;">
        ${
          apiAuthPresetDrafts.length === 0
            ? '<div class="empty-tree">暂无授权码，点击右上角「+ 新增授权码」添加。</div>'
            : apiAuthPresetDrafts
                .map(
                  (a, idx) => `
                    <div class="env-card">
                      <div class="row-inline" style="justify-content:space-between;">
                        <div class="row-inline">
                          <span class="pill">${esc(a.headerName || 'Authorization')}</span>
                          <strong>${esc(a.name || a.id || '新授权码')}</strong>
                          ${a.hasValue ? `<span class="status-badge status-ok">已加密 (${esc(a.valuePreview || 'DPAPI')})</span>` : '<span class="status-badge status-warn">未填值</span>'}
                        </div>
                        <button type="button" class="btn btn-sm btn-danger" data-del-auth="${idx}">删除</button>
                      </div>
                      <div class="grid-2">
                        <div class="form-field" style="margin-bottom:0;">
                          <label>显示名称</label>
                          <input class="input" data-auth-field="name" data-auth-idx="${idx}" value="${esc(a.name)}" placeholder="例如：通用 Authorization / 个人登录 Token" />
                        </div>
                        <div class="form-field" style="margin-bottom:0;">
                          <label>请求头名称</label>
                          <input class="input mono" data-auth-field="headerName" data-auth-idx="${idx}" value="${esc(a.headerName)}" placeholder="Authorization 或 Cookie" />
                        </div>
                        <div class="form-field" style="margin-bottom:0;">
                          <label>授权码值 ${a.hasValue ? '<span class="muted">（留空保持已加密值）</span>' : ''}</label>
                          <input class="input mono" type="password" data-auth-field="value" data-auth-idx="${idx}" value="${esc(a.value)}" placeholder="${a.hasValue ? '留空保持原密文不变' : '粘贴授权码 / Token / Cookie'}" />
                        </div>
                        <div class="form-field" style="margin-bottom:0;">
                          <label>备注（可选）</label>
                          <input class="input" data-auth-field="remark" data-auth-idx="${idx}" value="${esc(a.remark)}" placeholder="适用环境或说明" />
                        </div>
                      </div>
                    </div>
                  `
                )
                .join('')
        }
      </div>
    </section>

    <section class="card">
      <div class="card-head">
        <div>
          <h3>🌐 各个环境的 URL 地址池（调试台下拉可选）</h3>
          <p class="muted">把本地各服务端口、测试网关、线上地址统一维护在这里，调试时直接下拉切换（全环境支持所有 HTTP 方法）。</p>
        </div>
        <button type="button" class="btn btn-sm btn-secondary" id="btn-add-baseurl">+ 新增环境地址</button>
      </div>
      <div style="display:flex;flex-direction:column;gap:6px;">
        ${apiBaseUrlDrafts
          .map(
            (b, idx) => `
              <div class="inline-row-grid">
                <select class="input" data-burl-field="envId" data-burl-idx="${idx}">
                  ${apiEnvDrafts
                    .map((e) => `<option value="${esc(e.id)}" ${b.envId === e.id ? 'selected' : ''}>${esc(e.name)}</option>`)
                    .join('')}
                  <option value="custom" ${!apiEnvDrafts.some((e) => e.id === b.envId) ? 'selected' : ''}>其他</option>
                </select>
                <input class="input" data-burl-field="name" data-burl-idx="${idx}" value="${esc(b.name)}" placeholder="显示名称，如：测试网关" />
                <input class="input mono" data-burl-field="baseUrl" data-burl-idx="${idx}" value="${esc(b.baseUrl)}" placeholder="http://127.0.0.1:8080" />
                <button type="button" class="btn btn-sm btn-danger" data-del-burl="${idx}">删</button>
              </div>
            `
          )
          .join('')}
      </div>
    </section>

    <section class="card">
      <div class="card-head">
        <div>
          <h3>🔀 网关前缀池（调试台下拉可选）</h3>
          <p class="muted">统一维护常用网关服务前缀，本地直连选「无前缀」，走测试/线上网关直接下拉选对应前缀。</p>
        </div>
        <button type="button" class="btn btn-sm btn-secondary" id="btn-add-prefix">+ 新增网关前缀</button>
      </div>
      <div style="display:flex;flex-direction:column;gap:6px;">
        ${apiPrefixDrafts
          .map(
            (g, idx) => `
              <div class="prefix-row-grid">
                <input class="input" data-pre-field="name" data-pre-idx="${idx}" value="${esc(g.name)}" placeholder="显示名称，如：财务系统" />
                <input class="input mono" data-pre-field="prefix" data-pre-idx="${idx}" value="${esc(g.prefix)}" placeholder="/api（留空表示无前缀）" />
                <button type="button" class="btn btn-sm btn-danger" data-del-pre="${idx}">删</button>
              </div>
            `
          )
          .join('')}
      </div>
    </section>

    <section class="card">
      <div class="card-head">
        <div>
          <h3>环境标签与默认路由</h3>
          <p class="muted">顶部环境切换胶囊定义，以及按项目/ShowDoc ID 自动匹配的默认路由规则。</p>
        </div>
        <button type="button" class="btn btn-sm btn-secondary" id="btn-add-env">+ 新增环境</button>
      </div>

      <div style="display:flex;flex-direction:column;gap:8px;">
        ${apiEnvDrafts
          .map(
            (e, idx) => `
              <div class="env-card">
                <div class="row-inline" style="justify-content:space-between;">
                  <div class="row-inline">
                    <span class="env-pill active env-${esc(e.envType)}" style="cursor:default;">${esc(e.envType.toUpperCase())}</span>
                    <strong class="mono">${esc(e.id || 'new')}</strong>
                  </div>
                  ${apiEnvDrafts.length > 1 ? `<button type="button" class="btn btn-sm btn-danger" data-del-env="${idx}">删除</button>` : ''}
                </div>
                <div class="grid-2">
                  <div class="form-field" style="margin-bottom:0;">
                    <label>环境 ID</label>
                    <input class="input mono" data-env-field="id" data-env-idx="${idx}" value="${esc(e.id)}" placeholder="local / test / prod" />
                  </div>
                  <div class="form-field" style="margin-bottom:0;">
                    <label>显示名称</label>
                    <input class="input" data-env-field="name" data-env-idx="${idx}" value="${esc(e.name)}" placeholder="测试 (Test)" />
                  </div>
                  <div class="form-field" style="margin-bottom:0;">
                    <label>环境类型</label>
                    <select class="input" data-env-field="envType" data-env-idx="${idx}">
                      ${['local', 'test', 'pre', 'prod', 'custom']
                        .map((t) => `<option value="${t}" ${e.envType === t ? 'selected' : ''}>${t}</option>`)
                        .join('')}
                    </select>
                  </div>
                  <div class="form-field" style="margin-bottom:0;">
                    <label>默认 Base URL</label>
                    <input class="input mono" data-env-field="defaultBaseUrl" data-env-idx="${idx}" value="${esc(e.defaultBaseUrl)}" placeholder="http://127.0.0.1:8080" />
                  </div>
                </div>
              </div>
            `
          )
          .join('')}
      </div>

      <details>
        <summary style="cursor:pointer;font-weight:600;font-size:12px;color:var(--fg-2);">高级：服务自动路由规则 JSON（可选展开编辑）</summary>
        <div class="form-field" style="margin-top:8px;margin-bottom:0;">
          <textarea id="api-profiles-json" class="input textarea mono" rows="7">${esc(apiProfilesJsonDraft)}</textarea>
        </div>
      </details>

      <div class="btn-row">
        <button type="button" class="btn btn-primary" id="btn-save-api-config">💾 加密保存全部配置（URL / 前缀 / 授权码）</button>
      </div>
    </section>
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
            <h3>ShowDoc 与 API 调试中心状态</h3>
            <p class="muted">凭据、会话与接口 Authorization 均通过 Windows DPAPI (CurrentUser) 加密保存在本地插件目录，不会暴露给对话上下文或代码仓库。</p>
          </div>
          ${connectedBadge}
        </div>
        <div class="kv-grid">
          <div><span class="kv-k">ShowDoc 站点</span><span class="kv-v">${esc(cfg.siteUrl || state.defaultSiteUrl || '未配置')}</span></div>
          <div><span class="kv-k">登录账号</span><span class="kv-v">${esc(state.viewer?.name ? `${state.viewer.name} (${state.viewer.username})` : cfg.username || '—')}</span></div>
          <div><span class="kv-k">通用 Authorization</span><span class="kv-v">${esc(state.apiConfig?.hasDefaultAuthorization ? `已加密 (${state.apiConfig.defaultAuthorizationPreview})` : '未配置')}</span></div>
          <div><span class="kv-k">已配置环境数</span><span class="kv-v">${esc((state.apiConfig?.environments || []).map((e) => e.name).join(' / ') || '0')}</span></div>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn-secondary" id="btn-test-conn">刷新并测试连接</button>
          <button type="button" class="btn btn-secondary" id="btn-check-update" ${checkingUpdate ? 'disabled' : ''}>${checkingUpdate ? '检查中...' : `检查更新 (v${esc(state.pluginVersion || '1.4.0')})`}</button>
          ${state.updateInfo?.hasUpdate && !state.updateInfo.isGitRepo && state.updateInfo.downloadUrl ? `<button type="button" class="btn btn-primary" id="btn-settings-apply-update" ${applyingUpdate ? 'disabled' : ''}>${applyingUpdate ? '更新中...' : `更新到 v${esc(state.updateInfo.latestVersion)}`}</button>` : ''}
          ${
            cfg.hasSecret || cfg.hasSessionCookie
              ? '<button type="button" class="btn btn-danger" id="btn-logout">清除 ShowDoc 授权</button>'
              : ''
          }
        </div>
      </section>

      <div class="subtabs">
        <button type="button" class="subtab ${settingsTab === 'api' ? 'active' : ''}" data-settings-tab="api">⚡ API 多环境与 Token</button>
        <button type="button" class="subtab ${settingsTab === 'account' ? 'active' : ''}" data-settings-tab="account">ShowDoc 账号登录</button>
        <button type="button" class="subtab ${settingsTab === 'unlock' ? 'active' : ''}" data-settings-tab="unlock">项目密码解锁</button>
        <button type="button" class="subtab ${settingsTab === 'cookie' ? 'active' : ''}" data-settings-tab="cookie">ShowDoc Cookie</button>
      </div>

      ${
        settingsTab === 'api'
          ? renderApiSettingsSection()
          : `
            <section class="card">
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
          `
      }
    </div>
  `;
}

function render() {
  // Preserve scroll positions across renders to eliminate UI jumpiness
  const prevScrolls: Record<string, number> = {};
  for (const sel of ['.tree-scroll', '.doc-body', '.runner-scroll', '.settings-wrap']) {
    const el = root.querySelector<HTMLElement>(sel);
    if (el) prevScrolls[sel] = el.scrollTop;
  }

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
          <input id="quick-jump-input" class="input jump-input" type="text" placeholder="粘贴 ShowDoc 链接或 pageId 回车直达..." />
          <button type="submit" class="btn btn-secondary">打开</button>
        </form>

        <nav class="nav-tabs">
          <button type="button" class="nav-tab ${state.view === 'docs' ? 'active' : ''}" data-view="docs">接口文档</button>
          <button type="button" class="nav-tab ${state.view === 'code' ? 'active' : ''}" data-view="code">代码接口</button>
          <button type="button" class="nav-tab ${state.view === 'runner' ? 'active' : ''}" data-view="runner">⚡ 调试台</button>
          <button type="button" class="nav-tab ${state.view === 'settings' ? 'active' : ''}" data-view="settings">设置与环境</button>
        </nav>
      </header>
      ${renderUpdateBanner()}
      <div id="toast-slot"></div>

      <div class="main-body">
        ${
          state.view === 'settings'
            ? renderSettingsView()
            : state.view === 'code'
            ? renderCodeApisView()
            : state.view === 'runner'
            ? renderRunnerView()
            : renderDocsView()
        }
      </div>
    </div>
  `;
  renderToastOnly();
  bindEvents();
  for (const [sel, top] of Object.entries(prevScrolls)) {
    if (top > 0) {
      const el = root.querySelector<HTMLElement>(sel);
      if (el) el.scrollTop = top;
    }
  }
}

function bindEvents() {
  // Top view switch
  root.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.view as PanelState['view'];
      state.view = target || 'docs';
      if (state.view === 'settings') {
        syncApiSettingsDraftFromState(false);
      }
      render();
      if (state.view === 'code' && !codeScannedOnce && codeProjectId) {
        scanCodeApis();
      }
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
    bootstrap({ view: 'docs', itemId: state.selectedItemId, pageId: state.selectedPage?.pageId || '', forceRefresh: true });
  });

  const searchForm = document.getElementById('catalog-search-form') as HTMLFormElement | null;
  searchForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const kw = (document.getElementById('catalog-search-input') as HTMLInputElement | null)?.value.trim() || '';
    if (state.selectedItemId) {
      loadProject(state.selectedItemId, kw);
    }
  });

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

  document.getElementById('btn-go-unlock')?.addEventListener('click', () => {
    state.view = 'settings';
    settingsTab = 'unlock';
    render();
    refreshCaptcha();
  });

  // Doc actions
  document.getElementById('btn-try-doc-api')?.addEventListener('click', () => {
    const eps = state.parsedPageEndpoints || [];
    if (eps.length > 0) {
      runnerDocCandidates = eps;
      runnerActiveCandidateIdx = 0;
      loadEndpointIntoRunner(eps[0], { showdocItemId: state.selectedPage?.itemId || state.selectedItemId, switchToView: 'runner' });
    } else {
      runnerDocCandidates = [];
      runner.showdocItemId = state.selectedPage?.itemId || state.selectedItemId;
      runner.sourceLabel = `ShowDoc: ${state.selectedPage?.title || ''}`;
      state.view = 'runner';
      showToast('未能自动提取文档中的路径，已打开调试台，请手动填写路径', 'info');
      render();
    }
  });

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
    if (url && canOpenLinks) app.openLink({ url }).catch(() => {});
  });
  root.querySelectorAll<HTMLAnchorElement>('[data-ext-link]').forEach((a) => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      const url = a.dataset.extLink;
      if (url && canOpenLinks) app.openLink({ url }).catch(() => {});
    });
  });

  // --- Code APIs view bindings ---
  document.getElementById('code-project-select')?.addEventListener('change', (e) => {
    codeProjectId = (e.currentTarget as HTMLSelectElement).value;
    render();
    if (codeProjectId && codeProjectId !== '__custom__') {
      scanCodeApis();
    }
  });
  document.getElementById('code-custom-dir')?.addEventListener('input', (e) => {
    codeCustomDir = (e.currentTarget as HTMLInputElement).value;
  });
  document.getElementById('btn-scan-code')?.addEventListener('click', () => scanCodeApis(true));
  document.getElementById('code-filter-input')?.addEventListener('input', (e) => {
    codeKeyword = (e.currentTarget as HTMLInputElement).value;
    if (codeFilterTimer) clearTimeout(codeFilterTimer);
    codeFilterTimer = setTimeout(() => {
      updateCodeListDomOnly();
    }, 80);
  });
  document.getElementById('code-source-filter')?.addEventListener('change', (e) => {
    codeSourceFilter = (e.currentTarget as HTMLSelectElement).value as 'all' | 'java' | 'frontend';
    updateCodeListDomOnly();
  });
  root.querySelectorAll<HTMLButtonElement>('[data-pick-code-ep]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.pickCodeEp!;
      const ep = codeEndpoints.find((x) => x.id === id);
      if (ep) {
        selectedCodeEndpointId = ep.id;
        runnerDocCandidates = [];
        loadEndpointIntoRunner(ep, { workspacePath: ep.repoDir || '' });
      }
    });
  });

  // --- Runner view bindings ---
  document.getElementById('btn-back-doc')?.addEventListener('click', () => {
    state.view = 'docs';
    render();
  });
  document.getElementById('btn-go-api-settings')?.addEventListener('click', () => {
    state.view = 'settings';
    settingsTab = 'api';
    syncApiSettingsDraftFromState(false);
    render();
  });
  document.getElementById('btn-new-req')?.addEventListener('click', () => {
    runnerDocCandidates = [];
    runner = {
      ...runner,
      name: '',
      method: 'POST',
      urlOrPath: '',
      queryText: '',
      headersText: '',
      bodyText: '',
      bodyType: 'json',
      sourceLabel: '',
    };
    runnerResult = null;
    runnerError = '';
    render();
  });
  document.getElementById('btn-clear-history')?.addEventListener('click', async () => {
    try {
      const sc = await callTool('showdoc_app_clear_api_history', {});
      state.apiHistory = Array.isArray(sc.apiHistory) ? (sc.apiHistory as ApiHistoryEntry[]) : [];
      showToast('已清空历史记录', 'ok');
      render();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'err');
    }
  });
  root.querySelectorAll<HTMLButtonElement>('[data-replay-history]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const h = (state.apiHistory || []).find((x) => x.id === btn.dataset.replayHistory);
      if (h) loadHistoryIntoRunner(h);
    });
  });
  root.querySelectorAll<HTMLButtonElement>('[data-doc-ep-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.docEpIdx || 0);
      if (runnerDocCandidates[idx]) {
        runnerActiveCandidateIdx = idx;
        loadEndpointIntoRunner(runnerDocCandidates[idx], { showdocItemId: runner.showdocItemId });
      }
    });
  });
  root.querySelectorAll<HTMLButtonElement>('[data-pick-env]').forEach((btn) => {
    btn.addEventListener('click', () => {
      runner.envId = btn.dataset.pickEnv!;
      runner.baseUrlSelection = '';
      runner.prefixSelection = '__auto__';
      render();
    });
  });
  document.getElementById('runner-profile-select')?.addEventListener('change', (e) => {
    runner.profileId = (e.currentTarget as HTMLSelectElement).value;
    runner.baseUrlSelection = '';
    runner.prefixSelection = '__auto__';
    render();
  });
  document.getElementById('runner-baseurl-select')?.addEventListener('change', (e) => {
    runner.baseUrlSelection = (e.currentTarget as HTMLSelectElement).value;
    render();
  });
  document.getElementById('runner-custom-baseurl')?.addEventListener('input', (e) => {
    runner.customBaseUrl = (e.currentTarget as HTMLInputElement).value;
    updateResolvedPreviewDom();
  });
  document.getElementById('runner-prefix-select')?.addEventListener('change', (e) => {
    runner.prefixSelection = (e.currentTarget as HTMLSelectElement).value;
    render();
  });
  document.getElementById('runner-custom-prefix')?.addEventListener('input', (e) => {
    runner.customPrefix = (e.currentTarget as HTMLInputElement).value;
    updateResolvedPreviewDom();
  });
  document.getElementById('runner-auth-select')?.addEventListener('change', (e) => {
    runner.authPresetId = (e.currentTarget as HTMLSelectElement).value;
    runner.useDefaultAuth = runner.authPresetId !== '__none__';
    if (runner.authPresetId !== '__manual__') {
      runner.overrideAuthorization = '';
    }
    render();
  });
  document.getElementById('runner-method')?.addEventListener('change', (e) => {
    runner.method = (e.currentTarget as HTMLSelectElement).value;
    updateResolvedPreviewDom();
  });
  document.getElementById('runner-path')?.addEventListener('input', (e) => {
    runner.urlOrPath = (e.currentTarget as HTMLInputElement).value;
    syncPathVarsSlotDom();
    updateResolvedPreviewDom();
  });
  root.querySelectorAll<HTMLInputElement>('[data-path-var]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const k = inp.dataset.pathVar!;
      runner.pathParams[k] = inp.value;
      updateResolvedPreviewDom();
    });
  });
  document.getElementById('btn-format-json')?.addEventListener('click', () => {
    const res = repairJsonInUi(runner.bodyText);
    if (res.ok) {
      runner.bodyText = res.text;
      const ta = document.getElementById('runner-body') as HTMLTextAreaElement | null;
      if (ta) ta.value = res.text;
      showToast('JSON 校验通过并已格式化', 'ok');
    } else {
      showToast('JSON 存在语法错误，请检查括号与引号是否匹配', 'err');
    }
  });
  document.getElementById('runner-path')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      executeRunnerRequest();
    }
  });
  document.getElementById('runner-override-auth')?.addEventListener('input', (e) => {
    runner.overrideAuthorization = (e.currentTarget as HTMLInputElement).value;
    updateResolvedPreviewDom();
  });
  document.getElementById('runner-body-type')?.addEventListener('change', (e) => {
    runner.bodyType = (e.currentTarget as HTMLSelectElement).value as RunnerDraft['bodyType'];
  });
  document.getElementById('runner-body')?.addEventListener('input', (e) => {
    runner.bodyText = (e.currentTarget as HTMLTextAreaElement).value;
  });
  document.getElementById('runner-query')?.addEventListener('input', (e) => {
    runner.queryText = (e.currentTarget as HTMLTextAreaElement).value;
    updateResolvedPreviewDom();
  });
  document.getElementById('runner-headers')?.addEventListener('input', (e) => {
    runner.headersText = (e.currentTarget as HTMLTextAreaElement).value;
  });
  root.querySelectorAll<HTMLButtonElement>('[data-req-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      runnerReqTab = btn.dataset.reqTab as 'body' | 'query' | 'headers';
      render();
    });
  });
  root.querySelectorAll<HTMLButtonElement>('[data-resp-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      runnerRespTab = btn.dataset.respTab as 'body' | 'headers' | 'curl';
      render();
    });
  });
  document.getElementById('btn-send-api')?.addEventListener('click', () => executeRunnerRequest());
  document.getElementById('btn-copy-resp')?.addEventListener('click', async () => {
    if (!runnerResult) return;
    const content =
      runnerRespTab === 'headers'
        ? JSON.stringify(runnerResult.responseHeaders, null, 2)
        : runnerRespTab === 'curl'
        ? runnerResult.request.curl
        : runnerResult.body;
    try {
      await navigator.clipboard.writeText(content);
      showToast(runnerRespTab === 'curl' ? '已复制安全脱敏 cURL' : '已复制响应内容', 'ok');
    } catch {
      showToast('复制失败，请手动选中复制', 'err');
    }
  });
  document.getElementById('btn-cite-resp')?.addEventListener('click', () => {
    citeApiResultToModel().catch((err) => showToast(err instanceof Error ? err.message : String(err), 'err'));
  });

  // --- Settings tabs & API multi-env config ---
  root.querySelectorAll<HTMLButtonElement>('[data-settings-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      settingsTab = btn.dataset.settingsTab as 'api' | 'account' | 'cookie' | 'unlock';
      if (settingsTab === 'api') syncApiSettingsDraftFromState(false);
      render();
      if (settingsTab === 'unlock' && !captchaDataUrl) {
        refreshCaptcha();
      }
    });
  });

  document.getElementById('api-active-auth')?.addEventListener('change', (e) => {
    apiActiveAuthPresetDraft = (e.currentTarget as HTMLSelectElement).value;
  });
  document.getElementById('api-timeout-ms')?.addEventListener('input', (e) => {
    apiTimeoutDraft = (e.currentTarget as HTMLInputElement).value;
  });
  document.getElementById('api-profiles-json')?.addEventListener('input', (e) => {
    apiProfilesJsonDraft = (e.currentTarget as HTMLTextAreaElement).value;
  });
  root.querySelectorAll<HTMLInputElement>('[data-auth-field]').forEach((el) => {
    el.addEventListener('input', () => {
      const idx = Number(el.dataset.authIdx || 0);
      const field = el.dataset.authField as keyof AuthPresetDraftRow;
      if (apiAuthPresetDrafts[idx]) {
        (apiAuthPresetDrafts[idx] as unknown as Record<string, unknown>)[field] = el.value;
      }
    });
  });
  document.getElementById('btn-add-auth')?.addEventListener('click', () => {
    apiAuthPresetDrafts.push({
      id: `auth_${Date.now().toString(36)}`,
      name: `授权码 ${apiAuthPresetDrafts.length + 1}`,
      headerName: 'Authorization',
      value: '',
      hasValue: false,
      remark: '',
    });
    render();
  });
  root.querySelectorAll<HTMLButtonElement>('[data-del-auth]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.delAuth || -1);
      if (idx >= 0) {
        const removed = apiAuthPresetDrafts.splice(idx, 1)[0];
        if (removed && apiActiveAuthPresetDraft === removed.id) {
          apiActiveAuthPresetDraft = '';
        }
        render();
      }
    });
  });
  root.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-burl-field]').forEach((el) => {
    const evt = el.tagName === 'SELECT' ? 'change' : 'input';
    el.addEventListener(evt, () => {
      const idx = Number(el.dataset.burlIdx || 0);
      const field = el.dataset.burlField as keyof BaseUrlPresetPublic;
      if (apiBaseUrlDrafts[idx]) {
        (apiBaseUrlDrafts[idx] as unknown as Record<string, unknown>)[field] = el.value;
      }
    });
  });
  document.getElementById('btn-add-baseurl')?.addEventListener('click', () => {
    apiBaseUrlDrafts.push({
      id: `url_${Date.now().toString(36)}`,
      name: '新环境地址',
      envId: apiEnvDrafts[0]?.id || 'local',
      baseUrl: 'http://127.0.0.1:8080',
    });
    render();
  });
  root.querySelectorAll<HTMLButtonElement>('[data-del-burl]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.delBurl || -1);
      if (idx >= 0) {
        apiBaseUrlDrafts.splice(idx, 1);
        render();
      }
    });
  });
  root.querySelectorAll<HTMLInputElement>('[data-pre-field]').forEach((el) => {
    el.addEventListener('input', () => {
      const idx = Number(el.dataset.preIdx || 0);
      const field = el.dataset.preField as keyof GatewayPrefixPresetPublic;
      if (apiPrefixDrafts[idx]) {
        (apiPrefixDrafts[idx] as unknown as Record<string, unknown>)[field] = el.value;
      }
    });
  });
  document.getElementById('btn-add-prefix')?.addEventListener('click', () => {
    apiPrefixDrafts.push({
      id: `pre_${Date.now().toString(36)}`,
      name: '新服务前缀',
      prefix: '/service',
    });
    render();
  });
  root.querySelectorAll<HTMLButtonElement>('[data-del-pre]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.delPre || -1);
      if (idx >= 0) {
        apiPrefixDrafts.splice(idx, 1);
        render();
      }
    });
  });
  root.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-env-field]').forEach((el) => {
    const evt = el.tagName === 'SELECT' ? 'change' : 'input';
    el.addEventListener(evt, () => {
      const idx = Number(el.dataset.envIdx || 0);
      const field = el.dataset.envField as keyof EnvDraftRow;
      if (apiEnvDrafts[idx]) {
        (apiEnvDrafts[idx] as unknown as Record<string, unknown>)[field] = el.value;
      }
    });
  });
  document.getElementById('btn-add-env')?.addEventListener('click', () => {
    apiEnvDrafts.push({
      id: `env_${apiEnvDrafts.length + 1}`,
      name: '自定义环境',
      envType: 'custom',
      defaultBaseUrl: '',
      authorization: '',
      hasAuthorization: false,
      cookie: '',
      hasCookie: false,
    });
    render();
  });
  root.querySelectorAll<HTMLButtonElement>('[data-del-env]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.delEnv || -1);
      if (idx >= 0 && apiEnvDrafts.length > 1) {
        apiEnvDrafts.splice(idx, 1);
        render();
      }
    });
  });
  document.getElementById('btn-save-api-config')?.addEventListener('click', () => saveApiSettings());

  // Existing ShowDoc settings bindings
  document.getElementById('btn-test-conn')?.addEventListener('click', () => {
    bootstrap({ view: 'settings', forceRefresh: true });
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
    if (url && canOpenLinks) app.openLink({ url }).catch(() => {});
    else if (url) window.open(url, '_blank');
  });

  document.getElementById('btn-logout')?.addEventListener('click', async () => {
    try {
      const sc = await callTool('showdoc_app_logout', {});
      applyIncomingState(sc as unknown as PanelState);
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'err');
    }
  });

  document.getElementById('btn-refresh-captcha')?.addEventListener('click', () => refreshCaptcha());
  document.getElementById('img-captcha')?.addEventListener('click', () => refreshCaptcha());

  const accountForm = document.getElementById('form-account-auth') as HTMLFormElement | null;
  accountForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const siteUrl = (document.getElementById('cfg-site-url') as HTMLInputElement | null)?.value.trim() || state.defaultSiteUrl;
    const username = (document.getElementById('cfg-username') as HTMLInputElement | null)?.value.trim() || '';
    const password = (document.getElementById('cfg-password') as HTMLInputElement | null)?.value || '';
    const vCode = (document.getElementById('cfg-login-vcode') as HTMLInputElement | null)?.value.trim() || '';
    try {
      const sc = await callTool('showdoc_app_save_auth', { siteUrl, authType: 'account', username, password, vCode });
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

  const cookieForm = document.getElementById('form-cookie-auth') as HTMLFormElement | null;
  cookieForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const siteUrl = (document.getElementById('cfg-site-url') as HTMLInputElement | null)?.value.trim() || state.defaultSiteUrl;
    const cookie = (document.getElementById('cfg-cookie') as HTMLTextAreaElement | null)?.value.trim() || '';
    try {
      const sc = await callTool('showdoc_app_save_auth', { siteUrl, authType: 'cookie', cookie });
      applyIncomingState(sc as unknown as PanelState);
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'err');
    }
  });

  const unlockForm = document.getElementById('form-item-unlock') as HTMLFormElement | null;
  unlockForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const siteUrl = (document.getElementById('cfg-site-url') as HTMLInputElement | null)?.value.trim() || state.defaultSiteUrl;
    const itemId = (document.getElementById('cfg-unlock-item') as HTMLInputElement | null)?.value.trim() || '';
    const password = (document.getElementById('cfg-unlock-pwd') as HTMLInputElement | null)?.value || '';
    const vCode = (document.getElementById('cfg-unlock-vcode') as HTMLInputElement | null)?.value.trim() || '';
    try {
      const sc = await callTool('showdoc_app_unlock_item', { siteUrl, itemId, password, vCode });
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
