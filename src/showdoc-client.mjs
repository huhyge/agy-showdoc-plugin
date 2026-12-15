import http from 'node:http';
import https from 'node:https';
import { URL, URLSearchParams } from 'node:url';

export function decodeHtmlEntities(text) {
  if (!text) return '';
  return String(text)
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

export function parseShowdocRef(input) {
  const raw = String(input || '').trim();
  if (!raw) {
    return { siteUrl: '', itemId: '', pageId: '' };
  }
  if (/^\d+$/.test(raw)) {
    return { siteUrl: '', itemId: '', pageId: raw };
  }
  try {
    const parsed = new URL(raw);
    const siteUrl = `${parsed.protocol}//${parsed.host}`;
    const hash = parsed.hash || '';
    const directMatch = hash.match(/^#\/(\d+)(?:\/(\d+))?/);
    if (directMatch) {
      return {
        siteUrl,
        itemId: directMatch[1] || '',
        pageId: directMatch[2] || '',
      };
    }
    const queryPart = hash.includes('?') ? hash.split('?')[1] : parsed.search.slice(1);
    const qs = new URLSearchParams(queryPart);
    return {
      siteUrl,
      itemId: qs.get('item_id') || '',
      pageId: qs.get('page_id') || '',
    };
  } catch {
    return { siteUrl: '', itemId: '', pageId: '' };
  }
}

function sendHttpRequest(urlString, { method = 'POST', form = null, cookie = '', timeoutMs = 15000 } = {}) {
  return new Promise((resolve, reject) => {
    const targetUrl = new URL(urlString);
    const transport = targetUrl.protocol === 'https:' ? https : http;
    const headers = {
      Accept: 'application/json, text/plain, */*',
    };
    let body = '';
    if (method === 'POST' && form) {
      body = new URLSearchParams(
        Object.entries(form).filter(([, v]) => v !== undefined && v !== null)
      ).toString();
      headers['Content-Type'] = 'application/x-www-form-urlencoded; charset=UTF-8';
      headers['Content-Length'] = Buffer.byteLength(body);
    }
    if (cookie) {
      headers.Cookie = cookie;
    }

    const req = transport.request(
      targetUrl,
      {
        method,
        headers,
        timeout: timeoutMs,
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const buffer = Buffer.concat(chunks);
          const text = buffer.toString('utf8');
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {
            json = null;
          }
          resolve({
            status: res.statusCode || 0,
            headers: res.headers,
            buffer,
            text,
            json,
          });
        });
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error(`请求 ShowDoc 超时 (${timeoutMs}ms): ${targetUrl.pathname}`));
    });
    req.on('error', (err) => reject(err));
    if (body) {
      req.write(body);
    }
    req.end();
  });
}

function mergeCookies(existingCookie, setCookieHeaders) {
  const map = new Map();
  for (const part of String(existingCookie || '').split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) {
      map.set(trimmed.slice(0, eq).trim(), trimmed.slice(eq + 1).trim());
    }
  }
  const list = Array.isArray(setCookieHeaders) ? setCookieHeaders : [];
  for (const header of list) {
    const first = String(header).split(';')[0].trim();
    const eq = first.indexOf('=');
    if (eq > 0) {
      map.set(first.slice(0, eq).trim(), first.slice(eq + 1).trim());
    }
  }
  return Array.from(map.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

function normalizeCatalogTree(menu) {
  function mapPages(list) {
    if (!Array.isArray(list)) return [];
    return list.map((p) => ({
      pageId: String(p.page_id || ''),
      title: decodeHtmlEntities(p.page_title || ''),
      catId: String(p.cat_id || '0'),
    }));
  }
  function mapCatalogs(list) {
    if (!Array.isArray(list)) return [];
    return list.map((cat) => ({
      catId: String(cat.cat_id || ''),
      name: decodeHtmlEntities(cat.cat_name || ''),
      pages: mapPages(cat.pages),
      catalogs: mapCatalogs(cat.catalogs),
    }));
  }
  return {
    pages: mapPages(menu?.pages),
    catalogs: mapCatalogs(menu?.catalogs),
  };
}

function flattenCatalogTree(tree) {
  const pages = [];
  function walkPages(list, trail) {
    for (const p of list || []) {
      pages.push({
        pageId: p.pageId,
        title: p.title,
        path: trail.join(' / '),
      });
    }
  }
  function walkCatalogs(catalogs, trail) {
    for (const cat of catalogs || []) {
      const nextTrail = [...trail, cat.name].filter(Boolean);
      walkPages(cat.pages, nextTrail);
      walkCatalogs(cat.catalogs, nextTrail);
    }
  }
  walkPages(tree?.pages, []);
  walkCatalogs(tree?.catalogs, []);
  return pages;
}

export class ShowDocClient {
  constructor({ siteUrl, authType = '', username = '', secret = '', sessionCookie = '', onCookieUpdate = null }) {
    this.siteUrl = String(siteUrl || '').trim().replace(/\/+$/, '');
    this.authType = authType;
    this.username = username;
    this.secret = secret;
    this.sessionCookie = sessionCookie || '';
    this.onCookieUpdate = onCookieUpdate;
  }

  apiUrl(route) {
    if (!this.siteUrl) {
      throw new Error('未配置 ShowDoc 站点地址，请先在设置中填写 ShowDoc URL');
    }
    return `${this.siteUrl}/server/index.php?s=${route}`;
  }

  persistCookie(nextCookie) {
    if (nextCookie && nextCookie !== this.sessionCookie) {
      this.sessionCookie = nextCookie;
      if (this.onCookieUpdate) {
        this.onCookieUpdate(this.sessionCookie);
      }
    }
  }

  async fetchCaptcha() {
    const res = await sendHttpRequest(this.apiUrl(`/api/common/verify&_t=${Date.now()}`), {
      method: 'GET',
      cookie: this.sessionCookie,
    });
    const nextCookie = mergeCookies(this.sessionCookie, res.headers['set-cookie']);
    this.persistCookie(nextCookie);
    if (res.status < 200 || res.status >= 300 || !res.buffer.length) {
      throw new Error(`获取 ShowDoc 验证码失败 (HTTP ${res.status})`);
    }
    const contentType = String(res.headers['content-type'] || 'image/png').split(';')[0].trim();
    return {
      dataUrl: `data:${contentType};base64,${res.buffer.toString('base64')}`,
      sessionCookie: this.sessionCookie,
    };
  }

  async loginWithAccount({ vCode = '' } = {}) {
    if (this.authType !== 'account' || !this.username || !this.secret) {
      return { ok: false, code: 'NO_ACCOUNT_CREDENTIAL', message: '未配置 ShowDoc 账号密码' };
    }
    const form = {
      username: this.username,
      password: this.secret,
    };
    if (vCode) {
      form.v_code = String(vCode).trim();
    }
    const res = await sendHttpRequest(this.apiUrl('/api/user/login'), {
      method: 'POST',
      form,
      cookie: this.sessionCookie,
    });
    const nextCookie = mergeCookies(this.sessionCookie, res.headers['set-cookie']);
    if (res.json && Number(res.json.error_code) === 0) {
      this.persistCookie(nextCookie);
      return { ok: true, user: res.json.data || {}, sessionCookie: this.sessionCookie };
    }
    const code = Number(res.json?.error_code || -1);
    const msg = res.json?.error_message || `HTTP ${res.status}`;
    if (code === 10206 || /验证码/i.test(msg)) {
      return {
        ok: false,
        code: 'CAPTCHA_REQUIRED',
        message: msg || 'ShowDoc 登录需要输入验证码，请在面板中填写验证码后重试。',
      };
    }
    return { ok: false, code: String(code), message: msg };
  }

  async unlockItemPassword({ itemId, password, vCode = '' }) {
    const form = {
      item_id: String(itemId),
      password: String(password || ''),
    };
    if (vCode) {
      form.v_code = String(vCode).trim();
    }
    const res = await sendHttpRequest(this.apiUrl('/api/item/pwd'), {
      method: 'POST',
      form,
      cookie: this.sessionCookie,
    });
    const nextCookie = mergeCookies(this.sessionCookie, res.headers['set-cookie']);
    if (res.json && Number(res.json.error_code) === 0) {
      this.persistCookie(nextCookie);
      return { ok: true, sessionCookie: this.sessionCookie };
    }
    const code = Number(res.json?.error_code || -1);
    const msg = res.json?.error_message || `HTTP ${res.status}`;
    if (code === 10206 || /验证码/i.test(msg)) {
      return { ok: false, code: 'CAPTCHA_REQUIRED', message: msg || '验证码错误或已过期' };
    }
    return { ok: false, code: String(code), message: msg || '项目访问密码验证失败' };
  }

  async requestApi(route, form = {}, { allowRelogin = true } = {}) {
    if (!this.sessionCookie && this.authType === 'account' && this.username && this.secret && allowRelogin) {
      const loginRes = await this.loginWithAccount();
      if (!loginRes.ok) {
        const err = new Error(`${loginRes.code}: ${loginRes.message}`);
        err.code = loginRes.code;
        throw err;
      }
    }

    const res = await sendHttpRequest(this.apiUrl(route), {
      method: 'POST',
      form,
      cookie: this.sessionCookie,
    });
    const updatedCookie = mergeCookies(this.sessionCookie, res.headers['set-cookie']);
    this.persistCookie(updatedCookie);

    if (!res.json) {
      throw new Error(`ShowDoc 返回非 JSON 响应 (HTTP ${res.status})`);
    }

    const errCode = Number(res.json.error_code);
    if (errCode === 0) {
      return res.json.data;
    }

    if ((errCode === 10102 || errCode === 10103) && allowRelogin && this.authType === 'account' && this.username && this.secret) {
      const loginRes = await this.loginWithAccount();
      if (loginRes.ok) {
        return this.requestApi(route, form, { allowRelogin: false });
      }
    }

    if (errCode === 10102 || errCode === 10103 || errCode === 10307) {
      const err = new Error(`AUTH_REQUIRED (${errCode}): ${res.json.error_message || '没有访问权限或登录已失效'}`);
      err.code = errCode === 10307 ? 'ITEM_PASSWORD_REQUIRED' : 'AUTH_REQUIRED';
      err.errorCode = errCode;
      throw err;
    }

    const err = new Error(`ShowDoc API 错误 (${errCode}): ${res.json.error_message || '未知错误'}`);
    err.errorCode = errCode;
    throw err;
  }

  async getUserInfo() {
    const data = await this.requestApi('/api/user/info', {});
    return {
      uid: String(data?.uid || ''),
      username: String(data?.username || ''),
      name: String(data?.name || data?.username || ''),
    };
  }

  async listMyItems() {
    const data = await this.requestApi('/api/item/myList', {});
    return Array.isArray(data)
      ? data.map((item) => ({
          itemId: String(item.item_id || ''),
          name: decodeHtmlEntities(item.item_name || '') || `项目 #${item.item_id}`,
          description: decodeHtmlEntities(item.item_description || ''),
          url: `${this.siteUrl}/web/#/${item.item_id}`,
        }))
      : [];
  }

  async getPageInfo(pageId) {
    const data = await this.requestApi('/api/page/info', { page_id: String(pageId) });
    return {
      pageId: String(data.page_id || pageId),
      itemId: String(data.item_id || ''),
      title: decodeHtmlEntities(data.page_title || ''),
      author: data.author_username || '',
      updatedAt: data.addtime || '',
      content: decodeHtmlEntities(data.page_content || ''),
      url: data.item_id ? `${this.siteUrl}/web/#/${data.item_id}/${data.page_id || pageId}` : '',
    };
  }

  async getItemCatalog(itemId, keyword = '') {
    const form = { item_id: String(itemId) };
    if (keyword) {
      form.keyword = String(keyword);
    }
    const data = await this.requestApi('/api/item/info', form);
    const tree = normalizeCatalogTree(data.menu);
    return {
      itemId: String(data.item_id || itemId),
      itemName: decodeHtmlEntities(data.item_name || '') || `项目 #${itemId}`,
      url: `${this.siteUrl}/web/#/${data.item_id || itemId}`,
      tree,
      pages: flattenCatalogTree(tree),
    };
  }
}
