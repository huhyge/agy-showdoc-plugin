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
}
