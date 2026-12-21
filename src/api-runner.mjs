import http from 'node:http';
import https from 'node:https';
import zlib from 'node:zlib';
import { URL, URLSearchParams } from 'node:url';
import { repairAndFormatJson } from './api-parser.mjs';

const keepAliveHttpAgent = new http.Agent({ keepAlive: true, maxSockets: 16, keepAliveMsecs: 30000 });
const keepAliveHttpsAgent = new https.Agent({ keepAlive: true, maxSockets: 16, keepAliveMsecs: 30000 });

export function maskSecretValue(val) {
  const s = String(val || '').trim();
  if (!s) return '';
  if (s.length <= 10) return '******';
  return `${s.slice(0, 6)}...${s.slice(-4)}`;
}

export function matchServiceProfile(profiles = [], { profileId = '', showdocItemId = '', workspacePath = '', endpointPath = '' } = {}) {
  const list = Array.isArray(profiles) ? profiles : [];
  if (profileId) {
    const exact = list.find((p) => p.id === profileId);
    if (exact) return exact;
  }
  if (showdocItemId) {
    const byItem = list.find(
      (p) => Array.isArray(p.showdocItemIds) && p.showdocItemIds.map(String).includes(String(showdocItemId))
    );
    if (byItem) return byItem;
  }
  if (workspacePath) {
    const normWs = String(workspacePath).toLowerCase().replace(/\\/g, '/');
    const byWs = list.find(
      (p) =>
        Array.isArray(p.workspaceKeywords) &&
        p.workspaceKeywords.some((kw) => kw && normWs.includes(String(kw).toLowerCase()))
    );
    if (byWs) return byWs;
  }
  if (endpointPath) {
    const clean = String(endpointPath).trim().toLowerCase();
    const byPrefix = list.find((p) => {
      const gp = String(p.gatewayPrefix || '').trim().toLowerCase();
      return gp && (clean.startsWith(`${gp}/`) || clean === gp);
    });
    if (byPrefix) return byPrefix;
  }
  return null;
}

function stripLeadingPrefix(pathStr, prefixes = []) {
  let out = String(pathStr || '').trim();
  if (!out.startsWith('/')) out = `/${out}`;
  for (const pre of prefixes || []) {
    const cleanPre = String(pre || '').trim().replace(/\/+$/, '');
    if (!cleanPre) continue;
    const normPre = cleanPre.startsWith('/') ? cleanPre : `/${cleanPre}`;
    if (out.toLowerCase() === normPre.toLowerCase()) {
      return '/';
    }
    if (out.toLowerCase().startsWith(`${normPre.toLowerCase()}/`)) {
      out = out.slice(normPre.length);
      break;
    }
  }
  return out.startsWith('/') ? out : `/${out}`;
}

function ensureLeadingPrefix(pathStr, prefix = '') {
  const cleanPre = String(prefix || '').trim().replace(/\/+$/, '');
  let out = String(pathStr || '').trim();
  if (!out.startsWith('/')) out = `/${out}`;
  if (!cleanPre) return out;
  const normPre = cleanPre.startsWith('/') ? cleanPre : `/${cleanPre}`;
  if (out.toLowerCase() === normPre.toLowerCase() || out.toLowerCase().startsWith(`${normPre.toLowerCase()}/`)) {
    return out;
  }
  return `${normPre}${out}`;
}

/**
 * Resolve the final request URL, effective headers (including DPAPI-decrypted Authorization/Cookie),
 * and metadata for a target environment + optional service profile.
 */
export function resolveTargetRequest({
  apiConfig,
  envId = '',
  profileId = '',
  showdocItemId = '',
  workspacePath = '',
  urlOrPath = '',
  overrideBaseUrl = '',
  overridePrefix = undefined,
  authPresetId = '',
  method = 'GET',
  pathParams = {},
  queryParams = {},
  headers = {},
  body = '',
  bodyType = 'json',
  useDefaultAuth = true,
  overrideAuthorization = '',
  overrideCookie = '',
}) {
  const envs = Array.isArray(apiConfig?.environments) ? apiConfig.environments : [];
  const env = envs.find((e) => e.id === envId) || envs.find((e) => e.id === apiConfig?.activeEnvId) || envs[0] || null;
  const profile = matchServiceProfile(apiConfig?.serviceProfiles || [], {
    profileId,
    showdocItemId,
    workspacePath,
    endpointPath: urlOrPath,
  });

  const envTarget = profile?.envTargets?.[env?.id || ''] || {};
  const rawInput = String(urlOrPath || '').trim();
  const explicitBase = String(overrideBaseUrl || '').trim().replace(/\/+$/, '');
  const hasExplicitPrefix = overridePrefix !== undefined && overridePrefix !== null && overridePrefix !== '__auto__';
  let finalUrlStr = '';

  const applyPathVars = (str) => {
    let out = String(str || '');
    if (pathParams && typeof pathParams === 'object') {
      for (const [k, v] of Object.entries(pathParams)) {
        if (!k || v === undefined || v === null || String(v).trim() === '') continue;
        const encoded = encodeURIComponent(String(v).trim());
        out = out.replace(new RegExp(`\\{${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\}`, 'g'), encoded);
      }
    }
    return out;
  };

  if (/^https?:\/\//i.test(rawInput)) {
    finalUrlStr = applyPathVars(rawInput);
  } else {
    const baseUrl = String(explicitBase || envTarget.baseUrl || env?.defaultBaseUrl || '').trim().replace(/\/+$/, '');
    if (!baseUrl) {
      throw new Error(
        `当前环境「${env?.name || envId || '未选择'}」未配置 Base URL，请先在下拉框选择目标地址或到设置页配置，也可直接输入完整 http(s):// 地址。`
      );
    }

    let effPath = applyPathVars(rawInput || '/');
    const knownPrefixes = [
      ...(Array.isArray(envTarget.stripPrefixes) ? envTarget.stripPrefixes : []),
      ...(Array.isArray(apiConfig?.gatewayPrefixPresets)
        ? apiConfig.gatewayPrefixPresets.map((g) => g.prefix).filter(Boolean)
        : []),
    ];

    if (hasExplicitPrefix) {
      const targetPre = String(overridePrefix || '').trim();
      // If user explicitly picked "no prefix" or another prefix, strip any existing known gateway prefix first
      effPath = stripLeadingPrefix(effPath, knownPrefixes);
      if (targetPre) {
        effPath = ensureLeadingPrefix(effPath, targetPre);
      }
    } else {
      if (Array.isArray(envTarget.stripPrefixes) && envTarget.stripPrefixes.length > 0) {
        effPath = stripLeadingPrefix(effPath, envTarget.stripPrefixes);
      }
      const addPrefix =
        envTarget.pathPrefix !== undefined
          ? envTarget.pathPrefix
          : env?.envType !== 'local' && profile?.gatewayPrefix
          ? profile.gatewayPrefix
          : '';
      if (addPrefix) {
        effPath = ensureLeadingPrefix(effPath, addPrefix);
      }
    }
    if (!effPath.startsWith('/')) effPath = `/${effPath}`;
    finalUrlStr = `${baseUrl}${effPath}`;
  }

  // Pre-flight guard: prevent sending literal `{varName}` -> `%7BvarName%7D` -> 500 error
  const unresolvedVars = [...finalUrlStr.matchAll(/\{([a-zA-Z_]\w*)\}/g)].map((m) => `{${m[1]}}`);
  if (unresolvedVars.length > 0) {
    throw new Error(
      `请求路径包含未替换的路径变量 ${unresolvedVars.join(', ')}，请先在上方「路径变量」中填入具体值，或直接改写路径后再发送。`
    );
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(finalUrlStr);
  } catch {
    throw new Error(`目标请求 URL 格式无效: ${finalUrlStr}`);
  }

  if (queryParams && typeof queryParams === 'object') {
    for (const [k, v] of Object.entries(queryParams)) {
      if (!k || v === undefined || v === null) continue;
      parsedUrl.searchParams.set(String(k), String(v));
    }
  }

  // Merge headers: env extra -> profile extra -> user request headers
  const mergedHeaders = {};
  const mergeObj = (src) => {
    if (!src || typeof src !== 'object') return;
    for (const [k, v] of Object.entries(src)) {
      if (!k || v === undefined || v === null || String(v) === '') continue;
      mergedHeaders[String(k).trim()] = String(v);
    }
  };
  mergeObj(env?.extraHeaders);
  mergeObj(envTarget.extraHeaders);
  mergeObj(headers);

  // Resolve Authorization priority:
  // 1. Explicit per-call override -> 2. Explicit user header -> 3. Explicit authPresetId dropdown
  // -> 4. Profile env override -> 5. Env auth -> 6. Active authPreset -> 7. Global defaultAuthorization
  let authSource = 'none';
  const authPresets = Array.isArray(apiConfig?.authPresets) ? apiConfig.authPresets : [];
  const existingAuthKey = Object.keys(mergedHeaders).find((k) => k.toLowerCase() === 'authorization');
  const setPresetHeader = (preset) => {
    const hName = String(preset.headerName || 'Authorization').trim() || 'Authorization';
    const dupKey = Object.keys(mergedHeaders).find((k) => k.toLowerCase() === hName.toLowerCase());
    if (dupKey) delete mergedHeaders[dupKey];
    mergedHeaders[hName] = preset.value;
    authSource = `preset:${preset.name}`;
  };

  if (overrideAuthorization) {
    if (existingAuthKey) delete mergedHeaders[existingAuthKey];
    mergedHeaders.Authorization = String(overrideAuthorization).trim();
    authSource = 'manual-override';
  } else if (existingAuthKey) {
    authSource = 'request-header';
  } else if (authPresetId === '__none__') {
    authSource = 'none';
  } else if (authPresetId && authPresetId !== '__auto__') {
    const picked = authPresets.find((a) => a.id === authPresetId && a.value);
    if (picked) {
      setPresetHeader(picked);
    } else {
      throw new Error(`未找到或未配置密文的授权码预设: ${authPresetId}`);
    }
  } else if (useDefaultAuth) {
    if (envTarget.authorization) {
      mergedHeaders.Authorization = envTarget.authorization;
      authSource = `profile:${profile?.name || profile?.id}/${env?.name || env?.id}`;
    } else if (env?.authorization) {
      mergedHeaders.Authorization = env.authorization;
      authSource = `env:${env.name || env.id}`;
    } else {
      const defaultPreset =
        (apiConfig?.activeAuthPresetId
          ? authPresets.find((a) => a.id === apiConfig.activeAuthPresetId && a.value)
          : null) || authPresets.find((a) => a.value);
      if (defaultPreset) {
        setPresetHeader(defaultPreset);
      } else if (apiConfig?.defaultAuthorization) {
        mergedHeaders.Authorization = apiConfig.defaultAuthorization;
        authSource = 'global-default';
      }
    }
  }

  // Resolve Cookie priority: override -> request header -> profile env cookie -> env cookie
  const existingCookieKey = Object.keys(mergedHeaders).find((k) => k.toLowerCase() === 'cookie');
  if (overrideCookie) {
    if (existingCookieKey) delete mergedHeaders[existingCookieKey];
    mergedHeaders.Cookie = String(overrideCookie).trim();
  } else if (!existingCookieKey && useDefaultAuth) {
    const resolvedCookie = envTarget.cookie || env?.cookie || '';
    if (resolvedCookie) {
      mergedHeaders.Cookie = resolvedCookie;
    }
  }

  const upperMethod = String(method || 'GET').trim().toUpperCase();
  const hasBody = !['GET', 'HEAD'].includes(upperMethod) && String(body ?? '').length > 0;
  let payloadBuffer = null;

  let normalizedBodyText = hasBody ? String(body) : '';
  if (hasBody) {
    const hasCt = Object.keys(mergedHeaders).some((k) => k.toLowerCase() === 'content-type');
    if (bodyType === 'form') {
      if (!hasCt) {
        mergedHeaders['Content-Type'] = 'application/x-www-form-urlencoded; charset=UTF-8';
      }
      let formStr = normalizedBodyText;
      try {
        const obj = JSON.parse(formStr);
        if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
          formStr = new URLSearchParams(
            Object.entries(obj).map(([k, v]) => [k, v === null || v === undefined ? '' : String(v)])
          ).toString();
        }
      } catch {
        // Keep raw form string
      }
      payloadBuffer = Buffer.from(formStr, 'utf8');
    } else if (bodyType === 'json') {
      const repaired = repairAndFormatJson(normalizedBodyText);
      if (!repaired.ok) {
        throw new Error(
          '请求体 JSON 格式不合法（可能含中文逗号、缺少逗号或引号未闭合），请点击「修复/格式化 JSON」检查后再发送。'
        );
      }
      normalizedBodyText = repaired.text;
      if (!hasCt) {
        mergedHeaders['Content-Type'] = 'application/json; charset=UTF-8';
      }
      payloadBuffer = Buffer.from(normalizedBodyText, 'utf8');
    } else {
      if (!hasCt) {
        mergedHeaders['Content-Type'] = 'text/plain; charset=UTF-8';
      }
      payloadBuffer = Buffer.from(normalizedBodyText, 'utf8');
    }
    mergedHeaders['Content-Length'] = String(payloadBuffer.length);
  }

  if (!Object.keys(mergedHeaders).some((k) => k.toLowerCase() === 'accept')) {
    mergedHeaders.Accept = 'application/json, text/plain, */*';
  }
  if (!Object.keys(mergedHeaders).some((k) => k.toLowerCase() === 'accept-encoding')) {
    mergedHeaders['Accept-Encoding'] = 'gzip, deflate';
  }

  return {
    env: env ? { id: env.id, name: env.name, envType: env.envType || 'custom' } : null,
    profile: profile ? { id: profile.id, name: profile.name } : null,
    method: upperMethod,
    url: parsedUrl.toString(),
    headers: mergedHeaders,
    authSource,
    payloadBuffer,
    bodyText: normalizedBodyText,
    bodyType,
  };
}

export function buildMaskedHeaders(headers = {}) {
  const out = {};
  for (const [k, v] of Object.entries(headers || {})) {
    const lower = k.toLowerCase();
    if (lower === 'authorization' || lower === 'cookie' || lower.includes('token') || lower.includes('secret')) {
      out[k] = maskSecretValue(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function buildSafeCurl({ method, url, headers = {}, bodyText = '' }) {
  const parts = [`curl --location --request ${method} '${url}'`];
  for (const [k, v] of Object.entries(headers || {})) {
    if (k.toLowerCase() === 'content-length') continue;
    const lower = k.toLowerCase();
    const safeVal =
      lower === 'authorization'
        ? '<YOUR_AUTHORIZATION_TOKEN>'
        : lower === 'cookie'
        ? '<YOUR_COOKIE>'
        : String(v);
    parts.push(`  --header '${k}: ${safeVal.replace(/'/g, "'\\''")}'`);
  }
  if (bodyText && !['GET', 'HEAD'].includes(method)) {
    parts.push(`  --data-raw '${bodyText.replace(/'/g, "'\\''")}'`);
  }
  return parts.join(' \\\n');
}

export function executeApiRequest(resolved, { timeoutMs = 20000 } = {}) {
  return new Promise((resolve, reject) => {
    const targetUrl = new URL(resolved.url);
    const transport = targetUrl.protocol === 'https:' ? https : http;
    const startedAt = Date.now();

    const req = transport.request(
      targetUrl,
      {
        method: resolved.method,
        headers: resolved.headers,
        timeout: timeoutMs,
        rejectUnauthorized: false,
        agent: targetUrl.protocol === 'https:' ? keepAliveHttpsAgent : keepAliveHttpAgent,
      },
      (res) => {
        const chunks = [];
        let totalBytes = 0;
        const MAX_BYTES = 2 * 1024 * 1024; // 2 MiB safety cap
        let truncated = false;

        res.on('data', (chunk) => {
          totalBytes += chunk.length;
          if (totalBytes <= MAX_BYTES) {
            chunks.push(chunk);
          } else {
            truncated = true;
          }
        });

        res.on('end', () => {
          const durationMs = Date.now() - startedAt;
          let rawBuf = Buffer.concat(chunks);
          const contentEncoding = String(res.headers?.['content-encoding'] || '').toLowerCase();
          if (rawBuf.length > 0 && !truncated) {
            try {
              if (contentEncoding.includes('gzip')) {
                rawBuf = zlib.gunzipSync(rawBuf);
              } else if (contentEncoding.includes('deflate')) {
                rawBuf = zlib.inflateSync(rawBuf);
              } else if (contentEncoding.includes('br') && typeof zlib.brotliDecompressSync === 'function') {
                rawBuf = zlib.brotliDecompressSync(rawBuf);
              }
            } catch {
              // Keep raw buffer if server mislabeled encoding
            }
          }
          const rawText = rawBuf.toString('utf8');
          let parsedJson = null;
          let prettyBody = rawText;
          let isJson = false;
          try {
            parsedJson = JSON.parse(rawText);
            prettyBody = JSON.stringify(parsedJson, null, 2);
            isJson = true;
          } catch {
            // Non-JSON response (HTML / plain text)
          }

          const status = res.statusCode || 0;
          const location = res.headers?.location ? String(res.headers.location) : '';
          const serverMsg =
            parsedJson && typeof parsedJson === 'object'
              ? String(parsedJson.errorMsg || parsedJson.reason || parsedJson.msg || parsedJson.message || '').trim()
              : '';
          let businessOk = true;
          let hint = '';
          if (status >= 300 && status < 400 && /login/i.test(location)) {
            businessOk = false;
            hint = `服务端返回 ${status} 重定向到登录页 (${location})，当前授权码或 Cookie 未被该服务认可，请切换「🔑 授权码」预设。`;
          } else if (status === 401 || status === 403) {
            businessOk = false;
            hint = `服务端返回 HTTP ${status} 鉴权拒绝${serverMsg ? `（${serverMsg}）` : ''}，请在「🔑 授权码」下拉框切换其他 Token 预设或检查权限。`;
          } else if (status === 404) {
            businessOk = false;
            hint = `HTTP 404 接口不存在：请核对「🌐 环境地址」和「🔀 网关前缀」（确认是否缺少或多余服务前缀），或检查该 ShowDoc 文档路径是否已迁移。`;
          } else if (status === 405) {
            businessOk = false;
            hint = `HTTP 405 请求方法不支持：当前使用 ${resolved.method}，请尝试切换为 ${resolved.method === 'GET' ? 'POST' : 'GET'}。`;
          } else if (status === 400) {
            businessOk = false;
            hint = `HTTP 400 参数校验/反序列化失败${serverMsg ? `：${serverMsg}` : '，请检查 Body JSON 字段类型或必填参数。'}`;
          } else if (status >= 500) {
            businessOk = false;
            hint = `HTTP ${status} 服务端异常${serverMsg ? `：${serverMsg}` : '（可能是必填业务参数缺失、日期格式或测试库数据不满足条件）'}`;
          } else if (
            status >= 200 &&
            status < 300 &&
            parsedJson &&
            typeof parsedJson === 'object' &&
            (parsedJson.success === false ||
              (typeof parsedJson.code === 'number' && parsedJson.code >= 400) ||
              parsedJson.code === '500')
          ) {
            businessOk = false;
            if (serverMsg) {
              hint = `业务返回失败：${serverMsg}`;
            }
          }

          resolve({
            ok: status >= 200 && status < 400 && !/login/i.test(location) && businessOk,
            businessOk,
            status,
            statusText: res.statusMessage || '',
            durationMs,
            sizeBytes: rawBuf.length,
            truncated,
            isJson,
            location,
            hint,
            responseHeaders: res.headers || {},
            body: prettyBody,
            rawBody: rawText,
            request: {
              method: resolved.method,
              url: resolved.url,
              env: resolved.env,
              profile: resolved.profile,
              authSource: resolved.authSource,
              headers: buildMaskedHeaders(resolved.headers),
              body: resolved.bodyText,
              curl: buildSafeCurl({
                method: resolved.method,
                url: resolved.url,
                headers: resolved.headers,
                bodyText: resolved.bodyText,
              }),
            },
          });
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error(`接口请求超时 (${timeoutMs}ms): ${resolved.method} ${resolved.url}`));
    });
    req.on('error', (err) => {
      const code = err && typeof err === 'object' && 'code' in err ? err.code : '';
      const extra =
        code === 'ECONNREFUSED'
          ? '（目标服务端口未启动或地址不可达，请确认本地服务已启动或切换至测试/线上环境）'
          : '';
      reject(new Error(`请求失败: ${err.message}${extra}`));
    });

    if (resolved.payloadBuffer) {
      req.write(resolved.payloadBuffer);
    }
    req.end();
  });
}
