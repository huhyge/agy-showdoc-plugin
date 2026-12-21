import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const IS_WINDOWS = process.platform === 'win32';
export const DEFAULT_SITE_URL = '';
export const LEGACY_DATA_DIR = path.join(os.homedir(), '.gemini', 'antigravity', 'plugin_data', 'showdoc');

export function resolveDataDir(argv = process.argv.slice(2)) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--data-dir=')) {
      const value = arg.slice('--data-dir='.length).trim();
      if (value && !value.includes('${PLUGIN_DATA}')) {
        return path.resolve(value);
      }
    } else if (arg === '--data-dir' && argv[i + 1]) {
      const value = argv[i + 1].trim();
      if (value && !value.includes('${PLUGIN_DATA}')) {
        return path.resolve(value);
      }
    }
  }
  return LEGACY_DATA_DIR;
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function readJsonFile(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) {
      return fallback;
    }
    const raw = fs.readFileSync(filePath, 'utf8');
    return raw.trim() ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(filePath, data) {
  ensureDir(path.dirname(filePath));
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, filePath);
}

export function protectSecret(plainText) {
  if (!plainText) {
    return '';
  }
  if (!IS_WINDOWS) {
    return `plain:${Buffer.from(plainText, 'utf8').toString('base64')}`;
  }
  const b64Input = Buffer.from(plainText, 'utf8').toString('base64');
  const script = [
    'Add-Type -AssemblyName System.Security',
    '$in = [Console]::In.ReadToEnd().Trim()',
    '$bytes = [Convert]::FromBase64String($in)',
    '$enc = [System.Security.Cryptography.ProtectedData]::Protect($bytes, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser)',
    '[Console]::Out.Write([Convert]::ToBase64String($enc))',
  ].join('; ');
  const out = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', script],
    { input: b64Input, encoding: 'utf8', windowsHide: true, timeout: 10000 }
  );
  return `dpapi:${out.trim()}`;
}

export function unprotectSecret(encoded) {
  if (!encoded) {
    return '';
  }
  if (encoded.startsWith('plain:')) {
    return Buffer.from(encoded.slice('plain:'.length), 'base64').toString('utf8');
  }
  if (!encoded.startsWith('dpapi:')) {
    return encoded;
  }
  if (!IS_WINDOWS) {
    throw new Error('Cannot decrypt Windows DPAPI secret on non-Windows host');
  }
  const cipherB64 = encoded.slice('dpapi:'.length);
  const script = [
    'Add-Type -AssemblyName System.Security',
    '$in = [Console]::In.ReadToEnd().Trim()',
    '$bytes = [Convert]::FromBase64String($in)',
    '$dec = [System.Security.Cryptography.ProtectedData]::Unprotect($bytes, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser)',
    '[Console]::Out.Write([Convert]::ToBase64String($dec))',
  ].join('; ');
  const out = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', script],
    { input: cipherB64, encoding: 'utf8', windowsHide: true, timeout: 10000 }
  );
  return Buffer.from(out.trim(), 'base64').toString('utf8');
}

export class ShowDocStore {
  constructor(dataDir = resolveDataDir()) {
    this.dataDir = dataDir;
    this.configPath = path.join(this.dataDir, 'config.json');
    this.prefsPath = path.join(this.dataDir, 'preferences.json');
    this.apiConfigPath = path.join(this.dataDir, 'api-config.json');
    this.apiHistoryPath = path.join(this.dataDir, 'api-history.json');
    ensureDir(this.dataDir);
    this.migrateLegacyConfigIfNeeded();
  }

  /**
   * Preserve existing DPAPI-encrypted CLI config if Antigravity mounts a different PLUGIN_DATA path.
   */
  migrateLegacyConfigIfNeeded() {
    if (fs.existsSync(this.configPath)) {
      return;
    }
    const legacyConfig = path.join(LEGACY_DATA_DIR, 'config.json');
    if (path.resolve(this.configPath) !== path.resolve(legacyConfig) && fs.existsSync(legacyConfig)) {
      try {
        fs.copyFileSync(legacyConfig, this.configPath);
      } catch {
        // Ignore migration copy errors
      }
    }
  }

  getRawConfig() {
    return readJsonFile(this.configPath, {
      siteUrl: DEFAULT_SITE_URL,
      authType: '',
      username: '',
      secretEnc: '',
      sessionCookieEnc: '',
      updatedAt: null,
    });
  }

  getPublicConfig() {
    const raw = this.getRawConfig();
    return {
      siteUrl: raw.siteUrl || DEFAULT_SITE_URL,
      authType: raw.authType || '',
      username: raw.username || '',
      hasSecret: Boolean(raw.secretEnc),
      hasSessionCookie: Boolean(raw.sessionCookieEnc),
      updatedAt: raw.updatedAt || null,
      configPath: this.configPath,
    };
  }

  getCredentials() {
    const raw = this.getRawConfig();
    return {
      siteUrl: (raw.siteUrl || DEFAULT_SITE_URL).replace(/\/+$/, ''),
      authType: raw.authType || '',
      username: raw.username || '',
      secret: raw.secretEnc ? unprotectSecret(raw.secretEnc) : '',
      sessionCookie: raw.sessionCookieEnc ? unprotectSecret(raw.sessionCookieEnc) : '',
    };
  }

  saveCredentials({ siteUrl, authType, username = '', secret = '', sessionCookie = '' }) {
    const prev = this.getRawConfig();
    const cleanUrl = String(siteUrl || prev.siteUrl || DEFAULT_SITE_URL).trim().replace(/\/+$/, '');
    const nextAuthType = authType || prev.authType || '';
    const next = {
      siteUrl: cleanUrl,
      authType: nextAuthType,
      username: username !== undefined ? String(username).trim() : (prev.username || ''),
      secretEnc: secret ? protectSecret(secret) : (nextAuthType === 'cookie' ? '' : prev.secretEnc || ''),
      sessionCookieEnc: sessionCookie !== undefined && sessionCookie !== null
        ? (sessionCookie ? protectSecret(sessionCookie) : '')
        : (prev.sessionCookieEnc || ''),
      updatedAt: new Date().toISOString(),
    };
    writeJsonAtomic(this.configPath, next);
    return this.getPublicConfig();
  }

  updateSessionCookie(sessionCookie) {
    const prev = this.getRawConfig();
    const next = {
      ...prev,
      sessionCookieEnc: sessionCookie ? protectSecret(sessionCookie) : '',
      updatedAt: new Date().toISOString(),
    };
    writeJsonAtomic(this.configPath, next);
  }

  clearCredentials() {
    const prev = this.getRawConfig();
    const next = {
      siteUrl: prev.siteUrl || DEFAULT_SITE_URL,
      authType: '',
      username: '',
      secretEnc: '',
      sessionCookieEnc: '',
      updatedAt: new Date().toISOString(),
    };
    writeJsonAtomic(this.configPath, next);
    return this.getPublicConfig();
  }

  getPreferences() {
    return readJsonFile(this.prefsPath, {
      lastItemId: '',
      lastPageId: '',
      recentPages: [],
    });
  }

  savePreferences(patch = {}) {
    const prev = this.getPreferences();
    const next = {
      ...prev,
      ...patch,
    };
    writeJsonAtomic(this.prefsPath, next);
    return next;
  }

  recordRecentPage({ itemId, pageId, title, itemName, url }) {
    if (!pageId) return this.getPreferences();
    const prev = this.getPreferences();
    const list = Array.isArray(prev.recentPages) ? prev.recentPages : [];
    const entry = {
      itemId: String(itemId || ''),
      pageId: String(pageId),
      title: String(title || ''),
      itemName: String(itemName || ''),
      url: String(url || ''),
      visitedAt: new Date().toISOString(),
    };
    const filtered = list.filter((p) => String(p.pageId) !== entry.pageId);
    const recentPages = [entry, ...filtered].slice(0, 15);
    return this.savePreferences({
      lastItemId: entry.itemId || prev.lastItemId || '',
      lastPageId: entry.pageId,
      recentPages,
    });
  }

  getDefaultApiConfig() {
    return {
      activeEnvId: 'test',
      defaultAuthorizationEnc: '',
      timeoutMs: 20000,
      environments: [
        {
          id: 'local',
          name: '本地 (Local)',
          envType: 'local',
          defaultBaseUrl: 'http://127.0.0.1:8080',
          authorizationEnc: '',
          cookieEnc: '',
          extraHeaders: {},
        },
        {
          id: 'test',
          name: '测试 (Test)',
          envType: 'test',
          defaultBaseUrl: '',
          authorizationEnc: '',
          cookieEnc: '',
          extraHeaders: {},
        },
        {
          id: 'prod',
          name: '线上 (Prod)',
          envType: 'prod',
          defaultBaseUrl: '',
          authorizationEnc: '',
          cookieEnc: '',
          extraHeaders: {},
        },
      ],
      serviceProfiles: [],
      updatedAt: null,
    };
  }

  getRawApiConfig() {
    const def = this.getDefaultApiConfig();
    const raw = readJsonFile(this.apiConfigPath, null);
    if (!raw || typeof raw !== 'object') {
      return def;
    }
    return {
      ...def,
      ...raw,
      environments: Array.isArray(raw.environments) && raw.environments.length ? raw.environments : def.environments,
      serviceProfiles: Array.isArray(raw.serviceProfiles) ? raw.serviceProfiles : [],
    };
  }

  getPublicApiConfig() {
    const raw = this.getRawApiConfig();
    const mask = (enc) => {
      if (!enc) return '';
      try {
        const plain = unprotectSecret(enc);
        if (!plain) return '';
        return plain.length <= 10 ? '******' : `${plain.slice(0, 6)}...${plain.slice(-4)}`;
      } catch {
        return '******';
      }
    };
    return {
      activeEnvId: raw.activeEnvId || raw.environments[0]?.id || 'test',
      hasDefaultAuthorization: Boolean(raw.defaultAuthorizationEnc),
      defaultAuthorizationPreview: mask(raw.defaultAuthorizationEnc),
      timeoutMs: Number(raw.timeoutMs || 20000),
      environments: (raw.environments || []).map((e) => ({
        id: String(e.id || ''),
        name: String(e.name || e.id || ''),
        envType: String(e.envType || 'custom'),
        defaultBaseUrl: String(e.defaultBaseUrl || ''),
        hasAuthorization: Boolean(e.authorizationEnc),
        authorizationPreview: mask(e.authorizationEnc),
        hasCookie: Boolean(e.cookieEnc),
        extraHeaders: e.extraHeaders && typeof e.extraHeaders === 'object' ? e.extraHeaders : {},
      })),
      serviceProfiles: (raw.serviceProfiles || []).map((p) => {
        const publicTargets = {};
        for (const [envId, t] of Object.entries(p.envTargets || {})) {
          publicTargets[envId] = {
            baseUrl: String(t.baseUrl || ''),
            pathPrefix: t.pathPrefix !== undefined ? String(t.pathPrefix) : '',
            stripPrefixes: Array.isArray(t.stripPrefixes) ? t.stripPrefixes.map(String) : [],
            hasAuthorization: Boolean(t.authorizationEnc),
            authorizationPreview: mask(t.authorizationEnc),
            hasCookie: Boolean(t.cookieEnc),
            extraHeaders: t.extraHeaders && typeof t.extraHeaders === 'object' ? t.extraHeaders : {},
          };
        }
        return {
          id: String(p.id || ''),
          name: String(p.name || p.id || ''),
          showdocItemIds: Array.isArray(p.showdocItemIds) ? p.showdocItemIds.map(String) : [],
          workspaceKeywords: Array.isArray(p.workspaceKeywords) ? p.workspaceKeywords.map(String) : [],
          gatewayPrefix: String(p.gatewayPrefix || ''),
          envTargets: publicTargets,
        };
      }),
      updatedAt: raw.updatedAt || null,
      configPath: this.apiConfigPath,
    };
  }

  getApiConfigWithSecrets() {
    const raw = this.getRawApiConfig();
    const dec = (enc) => (enc ? unprotectSecret(enc) : '');
    return {
      activeEnvId: raw.activeEnvId || raw.environments[0]?.id || 'test',
      defaultAuthorization: dec(raw.defaultAuthorizationEnc),
      timeoutMs: Number(raw.timeoutMs || 20000),
      environments: (raw.environments || []).map((e) => ({
        id: String(e.id || ''),
        name: String(e.name || e.id || ''),
        envType: String(e.envType || 'custom'),
        defaultBaseUrl: String(e.defaultBaseUrl || ''),
        authorization: dec(e.authorizationEnc),
        cookie: dec(e.cookieEnc),
        extraHeaders: e.extraHeaders && typeof e.extraHeaders === 'object' ? e.extraHeaders : {},
      })),
      serviceProfiles: (raw.serviceProfiles || []).map((p) => {
        const targets = {};
        for (const [envId, t] of Object.entries(p.envTargets || {})) {
          targets[envId] = {
            baseUrl: String(t.baseUrl || ''),
            pathPrefix: t.pathPrefix !== undefined ? String(t.pathPrefix) : '',
            stripPrefixes: Array.isArray(t.stripPrefixes) ? t.stripPrefixes.map(String) : [],
            authorization: dec(t.authorizationEnc),
            cookie: dec(t.cookieEnc),
            extraHeaders: t.extraHeaders && typeof t.extraHeaders === 'object' ? t.extraHeaders : {},
          };
        }
        return {
          id: String(p.id || ''),
          name: String(p.name || p.id || ''),
          showdocItemIds: Array.isArray(p.showdocItemIds) ? p.showdocItemIds.map(String) : [],
          workspaceKeywords: Array.isArray(p.workspaceKeywords) ? p.workspaceKeywords.map(String) : [],
          gatewayPrefix: String(p.gatewayPrefix || ''),
          envTargets: targets,
        };
      }),
    };
  }

  saveApiConfig(patch = {}) {
    const prev = this.getRawApiConfig();
    const prevEnvMap = new Map((prev.environments || []).map((e) => [e.id, e]));
    const prevProfileMap = new Map((prev.serviceProfiles || []).map((p) => [p.id, p]));

    let nextDefaultAuthEnc = prev.defaultAuthorizationEnc || '';
    if (patch.clearDefaultAuthorization) {
      nextDefaultAuthEnc = '';
    } else if (typeof patch.defaultAuthorization === 'string' && patch.defaultAuthorization.trim()) {
      nextDefaultAuthEnc = protectSecret(patch.defaultAuthorization.trim());
    }

    let nextEnvs = prev.environments || [];
    if (Array.isArray(patch.environments)) {
      nextEnvs = patch.environments
        .filter((e) => e && String(e.id || '').trim())
        .map((e) => {
          const id = String(e.id).trim();
          const old = prevEnvMap.get(id) || {};
          let authEnc = old.authorizationEnc || '';
          if (e.clearAuthorization) authEnc = '';
          else if (typeof e.authorization === 'string' && e.authorization.trim()) authEnc = protectSecret(e.authorization.trim());

          let cookieEnc = old.cookieEnc || '';
          if (e.clearCookie) cookieEnc = '';
          else if (typeof e.cookie === 'string' && e.cookie.trim()) cookieEnc = protectSecret(e.cookie.trim());

          return {
            id,
            name: String(e.name || id).trim(),
            envType: String(e.envType || old.envType || 'custom').trim(),
            defaultBaseUrl: String(e.defaultBaseUrl ?? old.defaultBaseUrl ?? '').trim().replace(/\/+$/, ''),
            authorizationEnc: authEnc,
            cookieEnc,
            extraHeaders: e.extraHeaders && typeof e.extraHeaders === 'object' ? e.extraHeaders : (old.extraHeaders || {}),
          };
        });
    }

    let nextProfiles = prev.serviceProfiles || [];
    if (Array.isArray(patch.serviceProfiles)) {
      nextProfiles = patch.serviceProfiles
        .filter((p) => p && String(p.id || '').trim())
        .map((p) => {
          const id = String(p.id).trim();
          const old = prevProfileMap.get(id) || {};
          const nextTargets = {};
          const rawTargets = p.envTargets && typeof p.envTargets === 'object' ? p.envTargets : {};
          for (const [envId, t] of Object.entries(rawTargets)) {
            const oldT = old.envTargets?.[envId] || {};
            let tAuthEnc = oldT.authorizationEnc || '';
            if (t.clearAuthorization) tAuthEnc = '';
            else if (typeof t.authorization === 'string' && t.authorization.trim()) tAuthEnc = protectSecret(t.authorization.trim());

            let tCookieEnc = oldT.cookieEnc || '';
            if (t.clearCookie) tCookieEnc = '';
            else if (typeof t.cookie === 'string' && t.cookie.trim()) tCookieEnc = protectSecret(t.cookie.trim());

            nextTargets[envId] = {
              baseUrl: String(t.baseUrl ?? '').trim().replace(/\/+$/, ''),
              pathPrefix: t.pathPrefix !== undefined ? String(t.pathPrefix).trim() : '',
              stripPrefixes: Array.isArray(t.stripPrefixes)
                ? t.stripPrefixes.map((s) => String(s).trim()).filter(Boolean)
                : typeof t.stripPrefixes === 'string'
                ? t.stripPrefixes.split(',').map((s) => s.trim()).filter(Boolean)
                : [],
              authorizationEnc: tAuthEnc,
              cookieEnc: tCookieEnc,
              extraHeaders: t.extraHeaders && typeof t.extraHeaders === 'object' ? t.extraHeaders : (oldT.extraHeaders || {}),
            };
          }
          return {
            id,
            name: String(p.name || id).trim(),
            showdocItemIds: Array.isArray(p.showdocItemIds)
              ? p.showdocItemIds.map((s) => String(s).trim()).filter(Boolean)
              : typeof p.showdocItemIds === 'string'
              ? p.showdocItemIds.split(',').map((s) => s.trim()).filter(Boolean)
              : [],
            workspaceKeywords: Array.isArray(p.workspaceKeywords)
              ? p.workspaceKeywords.map((s) => String(s).trim()).filter(Boolean)
              : typeof p.workspaceKeywords === 'string'
              ? p.workspaceKeywords.split(',').map((s) => s.trim()).filter(Boolean)
              : [],
            gatewayPrefix: String(p.gatewayPrefix || '').trim(),
            envTargets: nextTargets,
          };
        });
    }

    const activeEnvId =
      patch.activeEnvId && nextEnvs.some((e) => e.id === patch.activeEnvId)
        ? patch.activeEnvId
        : prev.activeEnvId && nextEnvs.some((e) => e.id === prev.activeEnvId)
        ? prev.activeEnvId
        : nextEnvs[0]?.id || 'test';

    const next = {
      activeEnvId,
      defaultAuthorizationEnc: nextDefaultAuthEnc,
      timeoutMs: Math.min(120000, Math.max(1000, Number(patch.timeoutMs || prev.timeoutMs || 20000))),
      environments: nextEnvs,
      serviceProfiles: nextProfiles,
      updatedAt: new Date().toISOString(),
    };
    writeJsonAtomic(this.apiConfigPath, next);
    return this.getPublicApiConfig();
  }

  getApiHistory() {
    const list = readJsonFile(this.apiHistoryPath, []);
    return Array.isArray(list) ? list : [];
  }

  recordApiHistory(entry) {
    const list = this.getApiHistory();
    const record = {
      id: `h-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    const next = [record, ...list].slice(0, 30);
    writeJsonAtomic(this.apiHistoryPath, next);
    return next;
  }

  clearApiHistory() {
    writeJsonAtomic(this.apiHistoryPath, []);
    return [];
  }
}
