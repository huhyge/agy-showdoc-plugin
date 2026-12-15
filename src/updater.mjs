import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const CACHE_TTL_MS = 6 * 3600 * 1000;

function readJsonSafe(filePath, fallback = null) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    return raw.trim() ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonSafe(filePath, data) {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  } catch {
    // Ignore cache write errors
  }
}

export function compareSemver(a, b) {
  const norm = (v) =>
    String(v || '')
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
  const pa = norm(a);
  const pb = norm(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i += 1) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

function parseRepoSlug(repositoryField, fallbackSlug) {
  const raw = typeof repositoryField === 'string' ? repositoryField : repositoryField?.url || '';
  const m = String(raw).match(/github\.com[:/]([^/]+\/[^/.]+?)(?:\.git)?$/i);
  return m ? m[1] : fallbackSlug;
}

function isAllowedDownloadUrl(urlStr, repoSlug) {
  try {
    const u = new URL(urlStr);
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (host === 'github.com') {
      return u.pathname.toLowerCase().startsWith(`/${repoSlug.toLowerCase()}/releases/`);
    }
    return (
      host === 'objects.githubusercontent.com' ||
      host === 'release-assets.githubusercontent.com' ||
      host.endsWith('.githubusercontent.com')
    );
  } catch {
    return false;
  }
}

function pickZipAsset(assets, repoName) {
  if (!Array.isArray(assets) || assets.length === 0) return null;
  const preferred = assets.find((a) => String(a?.name || '').toLowerCase() === `${repoName.toLowerCase()}.zip`);
  if (preferred?.browser_download_url) return preferred;
  const anyZip = assets.find((a) => String(a?.name || '').toLowerCase().endsWith('.zip') && a?.browser_download_url);
  return anyZip || null;
}

export class PluginUpdater {
  constructor({ pluginRoot, dataDir, defaultRepo }) {
    this.pluginRoot = pluginRoot;
    this.dataDir = dataDir;
    this.defaultRepo = defaultRepo;
    this.cachePath = path.join(dataDir, 'update-check.json');
  }

  getManifest() {
    return readJsonSafe(path.join(this.pluginRoot, 'plugin.json'), {}) || {};
  }

  getCurrentVersion() {
    return String(this.getManifest().version || '0.0.0');
  }

  getRepoSlug() {
    return parseRepoSlug(this.getManifest().repository, this.defaultRepo);
  }

  isGitInstall() {
    return fs.existsSync(path.join(this.pluginRoot, '.git'));
  }

  getCachedUpdateInfo() {
    const currentVersion = this.getCurrentVersion();
    const repoSlug = this.getRepoSlug();
    const isGitRepo = this.isGitInstall();
    const cached = readJsonSafe(this.cachePath, null);
    if (cached && cached.currentVersion === currentVersion && cached.repoSlug === repoSlug) {
      return {
        ...cached,
        isGitRepo,
        hasUpdate: Boolean(cached.latestVersion && compareSemver(cached.latestVersion, currentVersion) > 0),
      };
    }
    return {
      ok: true,
      repoSlug,
      currentVersion,
      latestVersion: '',
      tagName: '',
      hasUpdate: false,
      downloadUrl: '',
      releaseUrl: `https://github.com/${repoSlug}/releases`,
      releaseNotes: '',
      publishedAt: '',
      isGitRepo,
      checkedAt: 0,
      error: '',
    };
  }

  async checkForUpdate({ force = false } = {}) {
    const currentVersion = this.getCurrentVersion();
    const repoSlug = this.getRepoSlug();
    const repoName = repoSlug.split('/')[1] || repoSlug;
    const isGitRepo = this.isGitInstall();

    if (!force) {
      const cached = readJsonSafe(this.cachePath, null);
      if (
        cached &&
        cached.currentVersion === currentVersion &&
        cached.repoSlug === repoSlug &&
        Date.now() - Number(cached.checkedAt || 0) < CACHE_TTL_MS
      ) {
        return {
          ...cached,
          isGitRepo,
          hasUpdate: Boolean(cached.latestVersion && compareSemver(cached.latestVersion, currentVersion) > 0),
        };
      }
    }

    try {
      const res = await fetch(`https://api.github.com/repos/${repoSlug}/releases/latest`, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': `${repoName}-updater/${currentVersion}`,
        },
        signal: AbortSignal.timeout(6000),
      });

      if (res.status === 404) {
        const result = {
          ok: true,
          repoSlug,
          currentVersion,
          latestVersion: currentVersion,
          tagName: '',
          hasUpdate: false,
          downloadUrl: '',
          releaseUrl: `https://github.com/${repoSlug}/releases`,
          releaseNotes: '',
          publishedAt: '',
          isGitRepo,
          checkedAt: Date.now(),
          error: '',
        };
        writeJsonSafe(this.cachePath, result);
        return result;
      }

      if (!res.ok) {
        throw new Error(`GitHub API HTTP ${res.status}`);
      }

      const release = await res.json();
      const tagName = String(release?.tag_name || '').trim();
      const latestVersion = tagName.replace(/^v/i, '');
      const zipAsset = pickZipAsset(release?.assets, repoName);
      const result = {
        ok: true,
        repoSlug,
        currentVersion,
        latestVersion,
        tagName,
        hasUpdate: Boolean(latestVersion && compareSemver(latestVersion, currentVersion) > 0),
        downloadUrl: String(zipAsset?.browser_download_url || ''),
        releaseUrl: String(release?.html_url || `https://github.com/${repoSlug}/releases`),
        releaseNotes: String(release?.body || '').trim().slice(0, 800),
        publishedAt: String(release?.published_at || ''),
        isGitRepo,
        checkedAt: Date.now(),
        error: '',
      };
      writeJsonSafe(this.cachePath, result);
      return result;
    } catch (err) {
      const fallback = this.getCachedUpdateInfo();
      return {
        ...fallback,
        ok: false,
        checkedAt: Date.now(),
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async applyUpdate({ downloadUrl = '' } = {}) {
    const manifest = this.getManifest();
    const currentVersion = String(manifest.version || '0.0.0');
    const repoSlug = this.getRepoSlug();

    if (this.isGitInstall()) {
      throw new Error('当前插件通过 Git 源码仓库挂载，请在本地仓库执行 git pull && npm run build 更新。');
    }

    let targetUrl = String(downloadUrl || '').trim();
    if (!targetUrl) {
      const latest = await this.checkForUpdate({ force: true });
      if (!latest.hasUpdate) {
        throw new Error(`当前已是最新版本 v${currentVersion}`);
      }
      targetUrl = latest.downloadUrl;
    }

    if (!targetUrl || !isAllowedDownloadUrl(targetUrl, repoSlug)) {
      throw new Error('更新包地址无效或不在受信任的 GitHub Release 域名下。');
    }

    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-plugin-update-'));
    const zipPath = path.join(workDir, 'plugin.zip');
    const extractDir = path.join(workDir, 'extracted');

    try {
      const res = await fetch(targetUrl, {
        headers: { 'User-Agent': `agy-plugin-updater/${currentVersion}` },
        redirect: 'follow',
        signal: AbortSignal.timeout(45000),
      });
      if (!res.ok) {
        throw new Error(`下载更新包失败 (HTTP ${res.status})`);
      }
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 1024) {
        throw new Error('下载的更新包内容异常（文件过小）');
      }
      fs.writeFileSync(zipPath, buf);
      fs.mkdirSync(extractDir, { recursive: true });

      if (process.platform === 'win32') {
        await execFileAsync(
          'powershell.exe',
          [
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${extractDir.replace(/'/g, "''")}' -Force`,
          ],
          { windowsHide: true, timeout: 30000 }
        );
      } else {
        try {
          await execFileAsync('unzip', ['-o', '-q', zipPath, '-d', extractDir], { timeout: 30000 });
        } catch {
          await execFileAsync('python3', ['-m', 'zipfile', '-e', zipPath, extractDir], { timeout: 30000 });
        }
      }

      let sourceRoot = extractDir;
      if (!fs.existsSync(path.join(sourceRoot, 'plugin.json'))) {
        const entries = fs.readdirSync(extractDir, { withFileTypes: true }).filter((d) => d.isDirectory());
        if (entries.length === 1 && fs.existsSync(path.join(extractDir, entries[0].name, 'plugin.json'))) {
          sourceRoot = path.join(extractDir, entries[0].name);
        } else {
          throw new Error('更新包中缺少 plugin.json，已中止覆盖。');
        }
      }

      const nextManifest = readJsonSafe(path.join(sourceRoot, 'plugin.json'), null);
      if (!nextManifest || nextManifest.name !== manifest.name) {
        throw new Error(`更新包插件标识不匹配（期望 ${manifest.name}，实际 ${nextManifest?.name || '未知'}）`);
      }

      fs.cpSync(sourceRoot, this.pluginRoot, {
        recursive: true,
        force: true,
        filter: (src) => path.basename(src) !== '.git',
      });

      const updatedVersion = String(nextManifest.version || currentVersion);
      const nextInfo = {
        ok: true,
        repoSlug,
        currentVersion: updatedVersion,
        latestVersion: updatedVersion,
        tagName: `v${updatedVersion}`,
        hasUpdate: false,
        downloadUrl: '',
        releaseUrl: `https://github.com/${repoSlug}/releases`,
        releaseNotes: '',
        publishedAt: '',
        isGitRepo: false,
        checkedAt: Date.now(),
        error: '',
      };
      writeJsonSafe(this.cachePath, nextInfo);

      return {
        ok: true,
        previousVersion: currentVersion,
        updatedVersion,
        needsRestart: true,
        updateInfo: nextInfo,
      };
    } finally {
      try {
        fs.rmSync(workDir, { recursive: true, force: true });
      } catch {
        // Ignore temp cleanup failures
      }
    }
  }
}
