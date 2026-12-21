import fs from 'node:fs';
import path from 'node:path';

const HTTP_METHODS = new Set(['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS']);
const SKIP_DIRS = new Set([
  '.git',
  'node_modules',
  'target',
  'dist',
  'build',
  'out',
  '.idea',
  '.vscode',
  '.mvn',
  '.gradle',
  'coverage',
  'logs',
  'output',
  'wms-web',
]);

function normalizeMethod(raw, fallback = 'POST') {
  const upper = String(raw || '').trim().toUpperCase();
  if (HTTP_METHODS.has(upper)) return upper;
  for (const m of HTTP_METHODS) {
    if (upper.includes(m)) return m;
  }
  return fallback;
}

function normalizePath(p) {
  const s = String(p || '').trim().replace(/^['"`]+|['"`]+$/g, '');
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  return s.startsWith('/') ? s : `/${s}`;
}

function joinPaths(base, sub) {
  const a = String(base || '').trim().replace(/^['"`]+|['"`]+$/g, '').replace(/\/+$/, '');
  const b = String(sub || '').trim().replace(/^['"`]+|['"`]+$/g, '').replace(/^\/+/, '');
  if (!a && !b) return '/';
  if (!a) return `/${b}`;
  if (!b) return a.startsWith('/') ? a : `/${a}`;
  const left = a.startsWith('/') ? a : `/${a}`;
  return `${left}/${b}`;
}

/**
 * Best-effort repair & pretty-format for ShowDoc / user JSON snippets
 * (handles comments, Chinese full-width commas/quotes, missing line-end commas, trailing commas).
 */
export function repairAndFormatJson(raw) {
  const text = String(raw || '').trim();
  if (!text) return { ok: true, text: '', repaired: false };
  try {
    return { ok: true, text: JSON.stringify(JSON.parse(text), null, 2), repaired: false };
  } catch {
    // Attempt safe repairs
  }

  let s = text
    // Strip BOM and zero-width chars
    .replace(/^\uFEFF/, '')
    // Strip single-line // comments that are not inside URLs (http://)
    .replace(/(^|[^:])\/\/.*$/gm, '$1')
    // Strip /* ... */ block comments
    .replace(/\/\*[\s\S]*?\*\//g, '')
    // Replace Chinese full-width quotes/commas/colons around JSON syntax
    .replace(/[“”]/g, '"')
    .replace(/，(\s*["}\]])/g, ',$1')
    .replace(/(["0-9a-zA-Z}\]])\s*，/g, '$1,')
    .replace(/("\s*)：/g, '$1:')
    // Fix ShowDoc return-example style leading hyphens like -"rows": [
    .replace(/^(\s*)-(\s*["{\[])/gm, '$1$2')
    // Insert missing comma between value on one line and next "key": on the next line
    .replace(/(["0-9}\]]|\btrue\b|\bfalse\b|\bnull\b)[ \t]*\r?\n([ \t]*"[^"\n]+"\s*:)/g, '$1,\n$2')
    // Remove trailing commas before } or ]
    .replace(/,\s*([}\]])/g, '$1');

  try {
    return { ok: true, text: JSON.stringify(JSON.parse(s), null, 2), repaired: true };
  } catch {
    // Try single-quoted JSON keys/values as last resort (only if outer looks like object/array)
    if ((s.startsWith('{') && s.endsWith('}')) || (s.startsWith('[') && s.endsWith(']'))) {
      try {
        const sq = s
          .replace(/([{,\[][\s]*)'([^'\\]+)'(\s*:)/g, '$1"$2"$3')
          .replace(/(:\s*)'([^'\\]*)'/g, '$1"$2"');
        return { ok: true, text: JSON.stringify(JSON.parse(sq), null, 2), repaired: true };
      } catch {
        // Still unparseable
      }
    }
    return { ok: false, text, repaired: false };
  }
}

function tryFormatJson(raw) {
  return repairAndFormatJson(raw).text;
}

export function extractPathParamNames(pathStr) {
  const names = [];
  const seen = new Set();
  const s = String(pathStr || '');
  const braceRe = /\{([a-zA-Z_]\w*)\}/g;
  let m;
  while ((m = braceRe.exec(s)) !== null) {
    if (!seen.has(m[1])) {
      seen.add(m[1]);
      names.push(m[1]);
    }
  }
  return names;
}

function parseCurlSnippet(curlText) {
  const cleaned = String(curlText || '')
    .replace(/\\\r?\n/g, ' ')
    .replace(/\^\r?\n/g, ' ')
    .trim();

  let method = '';
  const mMatch = cleaned.match(/(?:-X|--request)\s+['"]?([A-Za-z]+)['"]?/i);
  if (mMatch) method = normalizeMethod(mMatch[1], 'GET');

  // Extract URL (quoted or bare http/https)
  let rawUrl = '';
  const urlQuoted = cleaned.match(/['"](https?:\/\/[^'"]+)['"]/i);
  if (urlQuoted) {
    rawUrl = urlQuoted[1];
  } else {
    const urlBare = cleaned.match(/\b(https?:\/\/[^\s'"]+)/i);
    if (urlBare) rawUrl = urlBare[1];
  }

  const headers = {};
  const headerRe = /(?:-H|--header)\s+(['"])(.*?)\1/g;
  let hm;
  while ((hm = headerRe.exec(cleaned)) !== null) {
    const colon = hm[2].indexOf(':');
    if (colon > 0) {
      const k = hm[2].slice(0, colon).trim();
      const v = hm[2].slice(colon + 1).trim();
      if (k && k.toLowerCase() !== 'authorization') {
        headers[k] = v;
      }
    }
  }

  let body = '';
  const dataRe = /(?:-d|--data-raw|--data-binary|--data)\s+(['"])([\s\S]*?)\1/;
  const dm = cleaned.match(dataRe);
  if (dm) {
    body = tryFormatJson(dm[2]);
    if (!method) method = 'POST';
  }
  if (!method) method = 'GET';

  let urlPath = '';
  let queryParams = {};
  if (rawUrl) {
    try {
      const u = new URL(rawUrl);
      urlPath = u.pathname;
      for (const [k, v] of u.searchParams.entries()) {
        queryParams[k] = v;
      }
    } catch {
      urlPath = rawUrl;
    }
  }

  return { rawUrl, path: urlPath, method, headers, queryParams, body };
}

function extractParamExamplesFromTables(sectionText) {
  const queryParams = {};
  const bodyParams = {};
  const lines = String(sectionText || '').split(/\r?\n/);

  let inParamTable = false;
  let colMap = null;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line.includes('|')) {
      inParamTable = false;
      colMap = null;
      continue;
    }
    const cells = line
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((c) => c.trim());

    if (!inParamTable) {
      // Check if header line contains parameter column names
      const headerStr = cells.join(' ');
      if (/参数名|字段名|属性名|name/i.test(headerStr) && !/响应|返回/i.test(lines[Math.max(0, i - 2)] || '')) {
        const nextLine = (lines[i + 1] || '').trim();
        if (/^\|?[\s:-]+\|/.test(nextLine)) {
          colMap = {
            name: cells.findIndex((c) => /参数名|字段名|name/i.test(c)),
            location: cells.findIndex((c) => /位置|in/i.test(c)),
            type: cells.findIndex((c) => /类型|type/i.test(c)),
            example: cells.findIndex((c) => /示例|默认值|example|default/i.test(c)),
          };
          if (colMap.name < 0) colMap.name = 0;
          inParamTable = true;
          i += 1; // skip separator
        }
      }
      continue;
    }

    // Ignore separator lines
    if (cells.every((c) => /^[:\-\s]*$/.test(c))) continue;
    const rawName = (cells[colMap.name] || '').replace(/`/g, '').trim();
    if (!rawName || rawName.includes('.') || /返回|success|errorMsg|result/i.test(rawName)) continue;

    const loc = colMap.location >= 0 ? (cells[colMap.location] || '').toLowerCase() : '';
    const type = colMap.type >= 0 ? (cells[colMap.type] || '').toLowerCase() : '';
    let example = colMap.example >= 0 ? (cells[colMap.example] || '').replace(/`/g, '').trim() : '';
    if (example === '-' || example === '无' || example === 'null') example = '';

    if (loc.includes('query')) {
      queryParams[rawName] = example;
    } else if (loc.includes('body') || !loc) {
      if (example) {
        if (/int|long|number|decimal/i.test(type) && !Number.isNaN(Number(example))) {
          bodyParams[rawName] = Number(example);
        } else if (/bool/i.test(type)) {
          bodyParams[rawName] = example.toLowerCase() === 'true';
        } else {
          bodyParams[rawName] = example;
        }
      } else if (/list|array/i.test(type)) {
        bodyParams[rawName] = [];
      } else if (/int|long|number/i.test(type)) {
        bodyParams[rawName] = 0;
      } else if (/bool/i.test(type)) {
        bodyParams[rawName] = false;
      } else {
        bodyParams[rawName] = '';
      }
    }
  }

  return { queryParams, bodyParams };
}

function parseSingleShowDocSection(sectionText, fallbackName, index) {
  const text = String(sectionText || '');
  if (!text.trim()) return null;

  let endpointPath = '';
  let method = '';
  let rawExampleUrl = '';

  // 1. Table-style metadata: | 接口地址 | `/foo/bar` |
  const tableUrlMatch = text.match(/\|\s*(?:接口地址|请求\s*URL|请求地址|路径|URL)\s*\|\s*`?([^|\n`]+?)`?\s*\|/i);
  if (tableUrlMatch) {
    endpointPath = normalizePath(tableUrlMatch[1]);
  }
  const tableMethodMatch = text.match(/\|\s*(?:请求方式|请求方法|方法|Method)\s*\|\s*`?([^|\n`]+?)`?\s*\|/i);
  if (tableMethodMatch) {
    method = normalizeMethod(tableMethodMatch[1], '');
  }

  // 2. Classic ShowDoc bold-label style:
  // **请求URL：**\n- `api/common/xxx`
  if (!endpointPath) {
    const classicUrlMatch = text.match(
      /(?:\*{1,2}|#{1,4}\s*)(?:请求\s*URL|接口地址|请求地址|URL)[：:]?\*{0,2}\s*\r?\n(?:[ \t]*[-*][ \t]*)?(?:[^`\n]*?`([^`\n]+)`|([^\s\n]+))/i
    );
    if (classicUrlMatch) {
      const candidate = (classicUrlMatch[1] || classicUrlMatch[2] || '').trim();
      if (candidate && !/^[-*#]+$/.test(candidate)) {
        endpointPath = normalizePath(candidate);
      }
    }
  }
  if (!method) {
    const classicMethodMatch = text.match(
      /(?:\*{1,2}|#{1,4}\s*)(?:请求方式|请求方法|Method)[：:]?\*{0,2}\s*\r?\n?[ \t]*[-*]?[ \t]*`?(GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS)\b/i
    );
    if (classicMethodMatch) {
      method = normalizeMethod(classicMethodMatch[1], '');
    }
  }

  // 3. Extract code blocks for curl or JSON request example
  const headers = {};
  let queryParams = {};
  let body = '';

  // Look specifically for "请求示例" section before "返回示例"
  const returnSplit = text.split(/(?:\*{1,2}|#{1,4}\s*)(?:返回示例|返回结果|响应示例|成功响应)/i);
  const requestPart = returnSplit[0] || text;

  const codeBlockRe = /```([^\n`]*)\r?\n([\s\S]*?)```/g;
  let cm;
  const reqBlocks = [];
  while ((cm = codeBlockRe.exec(requestPart)) !== null) {
    reqBlocks.push({ lang: (cm[1] || '').trim().toLowerCase(), content: (cm[2] || '').trim() });
  }

  for (const blk of reqBlocks) {
    if (/\bcurl\b/i.test(blk.content)) {
      // Take the first non-comment curl command in the block
      const curlLines = blk.content
        .split(/\r?\n/)
        .filter((l) => !l.trim().startsWith('#'))
        .join('\n');
      const firstCurlMatch = curlLines.match(/curl[\s\S]*?(?=\n\s*curl\b|$)/i);
      if (firstCurlMatch) {
        const parsedCurl = parseCurlSnippet(firstCurlMatch[0]);
        if (!endpointPath && parsedCurl.path) endpointPath = normalizePath(parsedCurl.path);
        if (!rawExampleUrl && parsedCurl.rawUrl) rawExampleUrl = parsedCurl.rawUrl;
        if (!method && parsedCurl.method) method = parsedCurl.method;
        Object.assign(headers, parsedCurl.headers);
        if (Object.keys(parsedCurl.queryParams).length > 0 && Object.keys(queryParams).length === 0) {
          queryParams = parsedCurl.queryParams;
        }
        if (!body && parsedCurl.body) {
          body = parsedCurl.body;
        }
      }
    } else if (!body && (blk.content.startsWith('{') || blk.content.startsWith('['))) {
      body = tryFormatJson(blk.content);
    }
  }

  // 4. Fallback to parameter table examples
  const tableParams = extractParamExamplesFromTables(requestPart);
  if (Object.keys(queryParams).length === 0 && Object.keys(tableParams.queryParams).length > 0) {
    queryParams = tableParams.queryParams;
  }

  if (!endpointPath) return null;

  if (!method) {
    method = body ? 'POST' : 'GET';
  }

  if (!body && method !== 'GET' && method !== 'HEAD' && Object.keys(tableParams.bodyParams).length > 0) {
    body = JSON.stringify(tableParams.bodyParams, null, 2);
  }

  if (method === 'GET' && Object.keys(queryParams).length === 0 && Object.keys(tableParams.bodyParams).length > 0) {
    for (const [k, v] of Object.entries(tableParams.bodyParams)) {
      queryParams[k] = v === null || v === undefined ? '' : String(v);
    }
  }

  // Extract section heading name if present
  const headingMatch = text.match(/^\s*#{1,3}\s+(.+)$/m);
  const name = (headingMatch ? headingMatch[1].trim() : fallbackName) || `接口 ${index + 1}`;

  const pathParams = {};
  for (const pn of extractPathParamNames(endpointPath)) {
    pathParams[pn] = '';
  }

  return {
    id: `sd-${index}-${method}-${endpointPath}`,
    name,
    method,
    path: endpointPath,
    rawExampleUrl,
    pathParams,
    queryParams,
    headers,
    body,
    bodyType: body ? 'json' : 'none',
    source: 'showdoc',
  };
}

/**
 * Parse one or more callable HTTP API endpoints from a ShowDoc Markdown page.
 */
export function parseShowDocApiEndpoints(markdown, fallbackTitle = '') {
  const content = String(markdown || '');
  if (!content.trim()) return [];

  // Split by level-2 headings (## ...) to support multi-endpoint pages
  const rawSections = content.split(/(?=^##\s+)/m).filter((s) => s.trim());
  const endpoints = [];

  if (rawSections.length > 1) {
    for (let i = 0; i < rawSections.length; i += 1) {
      const ep = parseSingleShowDocSection(rawSections[i], fallbackTitle, endpoints.length);
      if (ep) endpoints.push(ep);
    }
  }

  if (endpoints.length === 0) {
    const single = parseSingleShowDocSection(content, fallbackTitle, 0);
    if (single) endpoints.push(single);
  }

  return endpoints;
}

// ============================================================================
// Local IDE Workspace Code API Scanner (Spring MVC Controllers & Frontend APIs)
// ============================================================================

function walkSourceFiles(rootDir, predicate, maxFiles = 6000) {
  const results = [];
  if (!rootDir || !fs.existsSync(rootDir)) return results;

  function visit(dir) {
    if (results.length >= maxFiles) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      if (results.length >= maxFiles) break;
      if (ent.isDirectory()) {
        if (SKIP_DIRS.has(ent.name)) continue;
        visit(path.join(dir, ent.name));
      } else if (ent.isFile()) {
        const full = path.join(dir, ent.name);
        if (predicate(ent.name, full)) {
          results.push(full);
        }
      }
    }
  }

  visit(rootDir);
  return results;
}

function extractAnnotationPaths(annBody) {
  const body = String(annBody || '').trim();
  if (!body) return [''];

  // Look for value = ... or path = ...
  const named = body.match(/(?:value|path)\s*=\s*(\{[^}]*\}|"[^"]*")/);
  const target = named ? named[1] : body.split(/,\s*(?:method|produces|consumes|params|headers)\s*=/)[0];

  const quoted = [...target.matchAll(/"([^"]*)"/g)].map((m) => m[1]);
  return quoted.length > 0 ? quoted : [''];
}

function extractRequestMappingMethod(annName, annBody, methodName = '', hasRequestBody = false) {
  switch (annName) {
    case 'GetMapping':
      return 'GET';
    case 'PostMapping':
      return 'POST';
    case 'PutMapping':
      return 'PUT';
    case 'DeleteMapping':
      return 'DELETE';
    case 'PatchMapping':
      return 'PATCH';
    default: {
      const m = String(annBody || '').match(/RequestMethod\.(GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS)/i);
      if (m) return m[1].toUpperCase();
      if (!hasRequestBody && /^(?:get|select|query|list|find|search|load|down|export|check|count|detail|info|init)/i.test(methodName)) {
        return 'GET';
      }
      return 'POST';
    }
  }
}

function extractPrecedingDocSummary(lines, startLineIdx) {
  // Walk upward through annotations and comments to find @ApiOperation, @ApiModelProperty, or Javadoc first line
  for (let i = startLineIdx; i >= Math.max(0, startLineIdx - 25); i -= 1) {
    const line = lines[i].trim();
    const apiOp = line.match(/@(?:ApiOperation|ApiModelProperty)\s*\((?:[^)]*value\s*=\s*)?"([^"]+)"/);
    if (apiOp) return apiOp[1].trim();
    if (line.endsWith('*/')) {
      for (let j = i; j >= Math.max(0, i - 18); j -= 1) {
        const docLine = lines[j].trim();
        if (docLine.startsWith('/**')) {
          for (let k = j; k <= i; k += 1) {
            const clean = lines[k]
              .trim()
              .replace(/^\/\*\*?/, '')
              .replace(/\*\/$/, '')
              .replace(/^\*+\s?/, '')
              .trim();
            if (clean && !clean.startsWith('@') && !clean.startsWith('<')) {
              return clean.slice(0, 80);
            }
          }
          break;
        }
      }
      break;
    }
    if (line.startsWith('//')) {
      const clean = line.replace(/^\/\/+\s*/, '').trim();
      if (clean) return clean.slice(0, 80);
    }
    if (line.endsWith('}') || line.endsWith(';')) break;
  }
  return '';
}

function sampleValueForJavaType(typeName, dtoIndex, depth = 0, dtoCache = null, fieldName = '') {
  const clean = String(typeName || '').trim();
  if (!clean) return '';

  // List<T> / Set<T> / Collection<T>
  const listMatch = clean.match(/^(?:List|Set|Collection|ArrayList)<(.+)>$/);
  if (listMatch) {
    if (depth >= 2) return [];
    const inner = sampleValueForJavaType(listMatch[1].trim(), dtoIndex, depth + 1, dtoCache, '');
    return [inner];
  }
  if (clean.endsWith('[]')) {
    if (depth >= 2) return [];
    return [sampleValueForJavaType(clean.slice(0, -2), dtoIndex, depth + 1, dtoCache, '')];
  }
  if (/^(?:Map|HashMap)<.+>$/.test(clean) || clean === 'Map' || clean === 'JSONObject') {
    return {};
  }
  if (/^(?:String|CharSequence|Character|char)$/.test(clean)) return '';
  if (/^(?:Integer|int|Long|long|Short|short|Byte|byte)$/.test(clean)) {
    const fn = String(fieldName || '').toLowerCase();
    if (fn === 'pagenum' || fn === 'pageno' || fn === 'current' || fn === 'page') return 1;
    if (fn === 'pagesize' || fn === 'size' || fn === 'limit') return 10;
    if (fn === 'offset') return 0;
    if (fn === 'id') return null;
    return 0;
  }
  if (/^(?:BigDecimal|Double|double|Float|float|Number)$/.test(clean)) return 0;
  if (/^(?:Boolean|boolean)$/.test(clean)) return false;
  // Use null for Date/LocalDateTime/Timestamp by default so Jackson doesn't throw 500 format errors
  if (/^(?:LocalDate|Date|LocalDateTime|Timestamp)$/.test(clean)) return null;
  if (/^(?:Object|\?)$/.test(clean)) return null;

  // Generic wrapper DTO like PageParams<ApplyAccountDTO> or BaseReq<FooDTO>
  const genericMatch = clean.match(/^([A-Z]\w*)<(.+)>$/);
  if (genericMatch && depth < 2 && dtoIndex && dtoIndex.has(genericMatch[1])) {
    const wrapper = { ...buildDtoSampleObject(dtoIndex.get(genericMatch[1]), dtoIndex, depth + 1, dtoCache) };
    const innerSample = sampleValueForJavaType(genericMatch[2].trim(), dtoIndex, depth + 1, dtoCache, '');
    // Replace generic T placeholder fields (usually null or {}) inside wrapper
    let injected = false;
    for (const [k, v] of Object.entries(wrapper)) {
      if (v === null && /param|data|search|body|query|condition|entity|dto|vo|item/i.test(k)) {
        wrapper[k] = innerSample;
        injected = true;
        break;
      }
    }
    if (!injected) {
      for (const [k, v] of Object.entries(wrapper)) {
        if (v === null && !/time|date/i.test(k)) {
          wrapper[k] = innerSample;
          break;
        }
      }
    }
    return wrapper;
  }

  if (depth < 2 && dtoIndex && dtoIndex.has(clean)) {
    return buildDtoSampleObject(dtoIndex.get(clean), dtoIndex, depth + 1, dtoCache);
  }
  return {};
}

function buildDtoSampleObject(javaFilePath, dtoIndex, depth = 0, dtoCache = null) {
  if (!javaFilePath) return {};
  const cacheKey = `${javaFilePath}::${depth}`;
  if (dtoCache && dtoCache.has(cacheKey)) {
    return structuredClone(dtoCache.get(cacheKey));
  }
  const obj = {};
  if (!fs.existsSync(javaFilePath)) return obj;
  let content;
  try {
    content = fs.readFileSync(javaFilePath, 'utf8');
  } catch {
    return obj;
  }

  // Resolve simple superclass fields (e.g. BasePageDTO)
  const extMatch = content.match(/class\s+\w+\s+extends\s+([A-Z]\w*)/);
  if (extMatch && depth < 1 && dtoIndex && dtoIndex.has(extMatch[1])) {
    Object.assign(obj, buildDtoSampleObject(dtoIndex.get(extMatch[1]), dtoIndex, depth + 1, dtoCache));
  }

  const fieldRe = /private\s+(?!static\b|final\b)([A-Za-z0-9_<>, ?\[\]]+?)\s+([a-zA-Z_]\w*)\s*(?:=[^;]*)?;/g;
  let fm;
  let count = 0;
  while ((fm = fieldRe.exec(content)) !== null && count < 35) {
    const fType = fm[1].trim();
    const fName = fm[2].trim();
    if (fName === 'serialVersionUID') continue;
    // Generic type param T inside wrapper class
    if (fType === 'T' || fType === 'E') {
      obj[fName] = null;
    } else {
      obj[fName] = sampleValueForJavaType(fType, dtoIndex, depth, dtoCache, fName);
    }
    count += 1;
  }
  if (dtoCache) {
    dtoCache.set(cacheKey, structuredClone(obj));
  }
  return obj;
}

function buildJavaClassIndex(repoDir) {
  const index = new Map();
  const srcMain = path.join(repoDir, 'src', 'main', 'java');
  const root = fs.existsSync(srcMain) ? srcMain : repoDir;
  const javaFiles = walkSourceFiles(root, (name) => name.endsWith('.java'), 8000);
  for (const file of javaFiles) {
    const className = path.basename(file, '.java');
    if (!index.has(className)) {
      index.set(className, file);
    }
  }
  return { index, javaFiles };
}

function extractMethodNameAndParams(sig) {
  const m = String(sig || '').match(/\b([a-zA-Z_]\w*)\s*\(/);
  if (!m) return null;
  const openIdx = m.index + m[0].length - 1;
  let depth = 0;
  let inStr = false;
  for (let i = openIdx; i < sig.length; i += 1) {
    const ch = sig[i];
    if (ch === '"' && sig[i - 1] !== '\\') {
      inStr = !inStr;
      continue;
    }
    if (inStr) continue;
    if (ch === '(') depth += 1;
    else if (ch === ')') {
      depth -= 1;
      if (depth === 0) {
        return {
          methodName: m[1],
          rawParams: sig.slice(openIdx + 1, i),
        };
      }
    }
  }
  return null;
}

function scanJavaControllerFile(filePath, repoDir, dtoIndex, dtoCache = null) {
  let content;
  try {
    content = fs.readFileSync(filePath, 'utf8');
  } catch {
    return [];
  }

  if (!/@(?:RestController|Controller|RequestMapping|GetMapping|PostMapping|PutMapping|DeleteMapping)\b/.test(content)) {
    return [];
  }

  const lines = content.split(/\r?\n/);
  const classLineIdx = lines.findIndex((l) => /\bclass\s+[A-Z]\w*/.test(l));
  if (classLineIdx < 0) return [];

  const classNameMatch = lines[classLineIdx].match(/\bclass\s+([A-Z]\w*)/);
  const controllerName = classNameMatch ? classNameMatch[1] : path.basename(filePath, '.java');

  // Extract class-level @RequestMapping
  const headerSlice = lines.slice(Math.max(0, classLineIdx - 20), classLineIdx).join('\n');
  let classBasePaths = [''];
  const classRm = headerSlice.match(/@RequestMapping\s*\(([^)]*)\)/);
  if (classRm) {
    classBasePaths = extractAnnotationPaths(classRm[1]);
  }

  const endpoints = [];
  const mappingRe = /@(GetMapping|PostMapping|PutMapping|DeleteMapping|PatchMapping|RequestMapping)\b(?:\s*\(([^)]*)\))?/;

  for (let i = classLineIdx + 1; i < lines.length; i += 1) {
    const line = lines[i];
    const mm = line.match(mappingRe);
    if (!mm) continue;

    // Collect full annotation if it spans multiple lines
    let annText = line;
    let endIdx = i;
    if (annText.includes('(') && !annText.includes(')')) {
      for (let k = i + 1; k < Math.min(lines.length, i + 6); k += 1) {
        annText += ' ' + lines[k].trim();
        endIdx = k;
        if (lines[k].includes(')')) break;
      }
    }
    const fullMm = annText.match(mappingRe);
    const annName = fullMm[1];
    const annBody = fullMm[2] || '';
    const subPaths = extractAnnotationPaths(annBody);

    // Find method signature within the next 12 lines
    let sigLines = [];
    let methodName = '';
    for (let j = endIdx + 1; j < Math.min(lines.length, endIdx + 14); j += 1) {
      const sLine = lines[j].trim();
      if (!sLine || sLine.startsWith('@') || sLine.startsWith('//')) {
        if (sLine.startsWith('@') && !mappingRe.test(sLine)) continue;
        if (mappingRe.test(sLine)) break;
        continue;
      }
      sigLines.push(sLine);
      if (sLine.includes(')') && (sLine.includes('{') || sLine.includes('throws'))) {
        break;
      }
      if (sLine.includes('{')) break;
    }

    const sig = sigLines.join(' ');
    const sigMatch = extractMethodNameAndParams(sig);
    if (!sigMatch) continue;
    methodName = sigMatch.methodName;
    const rawParams = sigMatch.rawParams || '';

    const pathParams = {};
    const queryParams = {};
    let body = '';
    let bodyType = 'none';

    // Extract @RequestBody DTO
    const rbMatch = rawParams.match(/@RequestBody(?:\([^)]*\))?\s+(?:@\w+(?:\([^)]*\))?\s+)*([A-Za-z0-9_<>, ?\[\]]+?)\s+\w+/);
    const method = extractRequestMappingMethod(annName, annBody, methodName, Boolean(rbMatch));
    if (rbMatch) {
      const dtoType = rbMatch[1].trim();
      const sample = sampleValueForJavaType(dtoType, dtoIndex, 0, dtoCache, '');
      body = JSON.stringify(sample, null, 2);
      bodyType = 'json';
    }

    // Extract @PathVariable params with type-aware default values
    const pvRe = /@PathVariable(?:\(([^)]*)\))?\s+(?:@\w+(?:\([^)]*\))?\s+)*([A-Za-z0-9_<>]+)\s+([a-zA-Z_]\w*)/g;
    let pvm;
    while ((pvm = pvRe.exec(rawParams)) !== null) {
      const annArgs = pvm[1] || '';
      const pNameMatch = annArgs.match(/(?:value|name)\s*=\s*"([^"]+)"/) || annArgs.match(/^\s*"([^"]+)"/);
      const pName = pNameMatch ? pNameMatch[1] : pvm[3];
      const pType = pvm[2];
      pathParams[pName] = /^(?:Integer|int|Long|long|Short|short|Byte|byte)$/.test(pType) ? '1' : '';
    }

    // Extract @RequestParam params
    const rpRe = /@RequestParam(?:\(([^)]*)\))?\s+(?:@\w+(?:\([^)]*\))?\s+)*([A-Za-z0-9_<>, ?]+?)\s+([a-zA-Z_]\w*)/g;
    let rpm;
    while ((rpm = rpRe.exec(rawParams)) !== null) {
      const annArgs = rpm[1] || '';
      const pNameMatch = annArgs.match(/(?:value|name)\s*=\s*"([^"]+)"/) || annArgs.match(/^\s*"([^"]+)"/);
      const pDefaultMatch = annArgs.match(/defaultValue\s*=\s*"([^"]*)"/);
      const pName = pNameMatch ? pNameMatch[1] : rpm[3];
      queryParams[pName] = pDefaultMatch ? pDefaultMatch[1] : '';
    }

    // If GET/POST with no @RequestBody and no @RequestParam, check for a POJO query object param
    if (!body && Object.keys(queryParams).length === 0 && rawParams.trim()) {
      const simpleParams = rawParams.split(',');
      for (const sp of simpleParams) {
        if (/@(?:PathVariable|RequestHeader|CookieValue|SessionAttribute)/.test(sp)) continue;
        if (/\b(?:HttpServletRequest|HttpServletResponse|HttpSession|Model|ModelMap|MultipartFile|BindingResult)\b/.test(sp)) {
          continue;
        }
        const m = sp.trim().match(/(?:@\w+(?:\([^)]*\))?\s+)*([A-Za-z0-9_<>]+)\s+([a-zA-Z_]\w*)$/);
        if (!m) continue;
        const pType = m[1];
        const pName = m[2];
        if (/^(?:String|Integer|int|Long|long|Boolean|boolean|BigDecimal|Double)$/.test(pType)) {
          queryParams[pName] = '';
        } else if (dtoIndex.has(pType)) {
          const sampleObj = buildDtoSampleObject(dtoIndex.get(pType), dtoIndex, 0, dtoCache);
          if (method === 'GET') {
            for (const [k, v] of Object.entries(sampleObj).slice(0, 8)) {
              queryParams[k] = v === null || typeof v === 'object' ? '' : String(v);
            }
          } else {
            body = JSON.stringify(sampleObj, null, 2);
            bodyType = 'json';
          }
        }
      }
    }

    const summary = extractPrecedingDocSummary(lines, i) || methodName;
    const relFile = path.relative(repoDir, filePath).replace(/\\/g, '/');

    for (const bp of classBasePaths) {
      for (const sp of subPaths) {
        const fullPath = joinPaths(bp, sp);
        const epPathParams = { ...pathParams };
        for (const pn of extractPathParamNames(fullPath)) {
          if (!(pn in epPathParams)) epPathParams[pn] = '';
        }
        endpoints.push({
          id: `java:${controllerName}.${methodName}:${method}:${fullPath}`,
          name: summary,
          controller: controllerName,
          methodName,
          method,
          path: fullPath,
          pathParams: epPathParams,
          queryParams,
          headers: {},
          body,
          bodyType,
          filePath,
          relFile,
          line: i + 1,
          repoDir,
          source: 'java',
        });
      }
    }
  }

  return endpoints;
}

function scanFrontendApiFile(filePath, repoDir) {
  let content;
  try {
    content = fs.readFileSync(filePath, 'utf8');
  } catch {
    return [];
  }

  const lines = content.split(/\r?\n/);
  const endpoints = [];
  const fileName = path.basename(filePath);
  const relFile = path.relative(repoDir, filePath).replace(/\\/g, '/');

  // Collect file-level string constants (e.g. const prefix = 'fmis')
  const constMap = new Map();
  const constRe = /^\s*(?:const|let|var)\s+([a-zA-Z_]\w*)\s*=\s*['"`]([^'"`\n]+)['"`]/;
  for (const l of lines) {
    const cm = l.match(constRe);
    if (cm) constMap.set(cm[1], cm[2]);
  }

  // Collect TypeScript enum Api { key = '/svc/...' } entries
  const enumMap = new Map();
  const enumKeyLine = new Map();
  const enumBlockRe = /enum\s+([A-Za-z_]\w*)\s*\{([\s\S]*?)\}/g;
  let eb;
  while ((eb = enumBlockRe.exec(content)) !== null) {
    const enumName = eb[1];
    const bodyLines = eb[2].split(/\r?\n/);
    const blockStartLine = content.slice(0, eb.index).split(/\r?\n/).length - 1;
    bodyLines.forEach((bl, offset) => {
      const kv = bl.match(/^\s*([a-zA-Z_]\w*)\s*=\s*['"`]([^'"`\n]+)['"`]/);
      if (kv) {
        enumMap.set(`${enumName}.${kv[1]}`, kv[2]);
        enumKeyLine.set(`${enumName}.${kv[1]}`, blockStartLine + offset);
      }
    });
  }

  const pushFeEndpoint = ({ method, rawPath, fnName, summary, lineIdx, body = '' }) => {
    const cleanPath = normalizePath(rawPath);
    if (!cleanPath || /^https?:\/\//i.test(cleanPath)) return;
    const pathParams = {};
    for (const pn of extractPathParamNames(cleanPath)) pathParams[pn] = '';
    endpoints.push({
      id: `fe:${relFile}:${lineIdx + 1}:${method}:${cleanPath}:${fnName}`,
      name: summary || fnName,
      controller: fileName,
      methodName: fnName,
      method,
      path: cleanPath,
      pathParams,
      queryParams: {},
      headers: {},
      body: body || (method === 'GET' ? '' : '{}'),
      bodyType: body || method !== 'GET' ? 'json' : 'none',
      filePath,
      relFile,
      line: lineIdx + 1,
      repoDir,
      source: 'frontend',
    });
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    // Pattern 1: url: '/foo/bar'
    const urlLitMatch = line.match(/\burl\s*:\s*['"`]([^'"`$\n]+)['"`]/);
    if (urlLitMatch) {
      const rawPath = urlLitMatch[1].trim();
      const windowText = lines.slice(Math.max(0, i - 3), Math.min(lines.length, i + 6)).join('\n');
      const mMatch =
        windowText.match(/\bmethod\s*:\s*['"`](get|post|put|delete|patch)['"`]/i) ||
        windowText.match(/\b(?:defHttp|axios|http|request)\.(get|post|put|delete|patch)\b/i);
      const method = mMatch ? mMatch[1].toUpperCase() : 'POST';
      const fnMatch = lines
        .slice(Math.max(0, i - 8), i + 1)
        .join('\n')
        .match(/(?:export\s+(?:const|function)\s+|const\s+)([a-zA-Z_]\w*)/);
      const fnName = fnMatch ? fnMatch[1] : `line_${i + 1}`;
      const summary = extractPrecedingDocSummary(lines, Math.max(0, i - 2)) || fnName;
      pushFeEndpoint({ method, rawPath, fnName, summary, lineIdx: i });
      continue;
    }

    // Pattern 2: TypeScript enum Api + http client (e.g. defHttp.post({ url: Api.xxx }))
    const urlEnumMatch = line.match(/\burl\s*:\s*([A-Za-z_]\w*\.[a-zA-Z_]\w*)/);
    if (urlEnumMatch && enumMap.has(urlEnumMatch[1])) {
      const rawPath = enumMap.get(urlEnumMatch[1]);
      const windowText = lines.slice(Math.max(0, i - 3), Math.min(lines.length, i + 4)).join('\n');
      const mMatch =
        windowText.match(/\b(?:defHttp|axios|http|request)\.(get|post|put|delete|patch)\b/i) ||
        windowText.match(/\bmethod\s*:\s*['"`](get|post|put|delete|patch)['"`]/i);
      const method = mMatch ? mMatch[1].toUpperCase() : 'POST';
      const fnMatch = lines
        .slice(Math.max(0, i - 6), i + 1)
        .join('\n')
        .match(/(?:export\s+(?:const|function)\s+|const\s+)([a-zA-Z_]\w*)/);
      const fnName = fnMatch ? fnMatch[1] : urlEnumMatch[1].split('.')[1];
      const enumLine = enumKeyLine.get(urlEnumMatch[1]);
      const summary =
        extractPrecedingDocSummary(lines, Math.max(0, i - 2)) ||
        (enumLine !== undefined ? extractPrecedingDocSummary(lines, Math.max(0, enumLine - 1)) : '') ||
        fnName;
      pushFeEndpoint({ method, rawPath, fnName, summary, lineIdx: i });
      continue;
    }

    // Pattern 3: prefix variable + path concat style: const url = prefix + '/endpoint' (+ optional RPC method in body)
    const concatUrlMatch = line.match(/\b(?:const|let|var)\s+url\s*=\s*([a-zA-Z_]\w*)\s*\+\s*['"`]([^'"`\n]+)['"`]/);
    if (concatUrlMatch && constMap.has(concatUrlMatch[1])) {
      const rawPath = joinPaths(constMap.get(concatUrlMatch[1]), concatUrlMatch[2]);
      const windowText = lines.slice(i, Math.min(lines.length, i + 14)).join('\n');
      const mMatch = windowText.match(/\bmethod\s*:\s*['"`](get|post|put|delete|patch)['"`]/i);
      const method = mMatch ? mMatch[1].toUpperCase() : 'POST';
      const rpcMatch = windowText.match(/\bconst\s+body\s*=\s*\{[\s\S]*?\bmethod\s*:\s*['"`]([^'"`\n]+)['"`]/);
      const body = rpcMatch
        ? JSON.stringify({ method: rpcMatch[1], args: '{}' }, null, 2)
        : method === 'GET'
        ? ''
        : '{}';
      const fnMatch = lines
        .slice(Math.max(0, i - 5), i + 1)
        .join('\n')
        .match(/(?:export\s+(?:const|function)\s+|const\s+)([a-zA-Z_]\w*)/);
      const fnName = fnMatch ? fnMatch[1] : `line_${i + 1}`;
      const summary = extractPrecedingDocSummary(lines, Math.max(0, i - 2)) || fnName;
      pushFeEndpoint({ method, rawPath, fnName, summary, lineIdx: i, body });
    }
  }

  return endpoints;
}

/**
 * Scan one or more local repository folders for Java Spring Controllers and Frontend API definitions.
 */
export function scanWorkspaceApiEndpoints(workspaceDirs, { keyword = '', source = 'all', limit = 500 } = {}) {
  const dirs = (Array.isArray(workspaceDirs) ? workspaceDirs : [workspaceDirs]).filter(Boolean);
  const all = [];
  const scannedRepos = [];

  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    scannedRepos.push(dir);

    // 1. Java Spring Controllers
    if (source === 'all' || source === 'java') {
      const { index: dtoIndex, javaFiles } = buildJavaClassIndex(dir);
      const dtoCache = new Map();
      const controllerFiles = javaFiles.filter((f) => {
        const lower = f.toLowerCase();
        return (
          lower.endsWith('controller.java') ||
          lower.endsWith('action.java') ||
          lower.includes(`${path.sep}controller${path.sep}`) ||
          lower.includes(`${path.sep}action${path.sep}`) ||
          lower.includes(`${path.sep}api${path.sep}`)
        );
      });
      for (const cf of controllerFiles) {
        all.push(...scanJavaControllerFile(cf, dir, dtoIndex, dtoCache));
      }
    }

    // 2. Frontend API files (src/api/**)
    if (source === 'all' || source === 'frontend') {
      const apiDir = path.join(dir, 'src', 'api');
      if (fs.existsSync(apiDir)) {
        const apiFiles = walkSourceFiles(apiDir, (name) => /\.(js|ts|mjs)$/.test(name), 500);
        for (const af of apiFiles) {
          all.push(...scanFrontendApiFile(af, dir));
        }
      }
    }
  }

  // Deduplicate by repoDir + method + path
  const seen = new Set();
  let deduped = [];
  for (const ep of all) {
    const key = `${ep.source}:${ep.method}:${ep.path}:${ep.controller}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(ep);
  }

  const kw = String(keyword || '').trim().toLowerCase();
  if (kw) {
    const tokens = kw.split(/\s+/).filter(Boolean);
    deduped = deduped.filter((ep) => {
      const hay = `${ep.method} ${ep.path} ${ep.controller} ${ep.methodName} ${ep.name} ${ep.relFile}`.toLowerCase();
      return tokens.every((t) => hay.includes(t));
    });
  }

  deduped.sort((a, b) => a.controller.localeCompare(b.controller) || a.path.localeCompare(b.path));
  const total = deduped.length;
  return {
    scannedRepos,
    total,
    truncated: total > limit,
    endpoints: deduped.slice(0, limit),
  };
}
