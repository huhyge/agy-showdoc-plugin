#!/usr/bin/env node
import readline from 'node:readline';
import { execFileSync } from 'node:child_process';
import { DEFAULT_SITE_URL, ShowDocStore } from '../src/store.mjs';
import { ShowDocClient, parseShowdocRef } from '../src/showdoc-client.mjs';

function parseArgs(argv) {
  const args = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const eqIdx = token.indexOf('=');
      if (eqIdx >= 0) {
        flags[token.slice(2, eqIdx)] = token.slice(eqIdx + 1);
      } else {
        const key = token.slice(2);
        const next = argv[i + 1];
        if (next && !next.startsWith('--')) {
          flags[key] = next;
          i += 1;
        } else {
          flags[key] = true;
        }
      }
    } else {
      args.push(token);
    }
  }
  return { args, flags };
}

function promptLine(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function promptSecret(label) {
  if (process.platform === 'win32' && process.stdin.isTTY) {
    const ps = [
      `$s = Read-Host -Prompt '${label.replace(/'/g, "''")}' -AsSecureString`,
      '$b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)',
      'try { [Console]::Out.Write([Runtime.InteropServices.Marshal]::PtrToStringAuto($b)) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }',
    ].join('; ');
    return execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], {
      encoding: 'utf8',
      stdio: ['inherit', 'pipe', 'inherit'],
    }).trim();
  }
  return promptLine(`${label}: `);
}

function createClient(store, overrideSiteUrl = '') {
  const creds = store.getCredentials();
  return new ShowDocClient({
    siteUrl: overrideSiteUrl || creds.siteUrl || DEFAULT_SITE_URL,
    authType: creds.authType,
    username: creds.username,
    secret: creds.secret,
    sessionCookie: creds.sessionCookie,
    onCookieUpdate: (cookie) => store.updateSessionCookie(cookie),
  });
}

async function handleLogin(store, flags) {
  const pub = store.getPublicConfig();
  const siteUrl = flags.site || (await promptLine(`ShowDoc 地址 [${pub.siteUrl || DEFAULT_SITE_URL}]: `)) || pub.siteUrl || DEFAULT_SITE_URL;
  console.log('请选择授权方式:');
  console.log('  1) ShowDoc 账号密码登录 (自动换取并加密保存会话)');
  console.log('  2) 浏览器 Cookie 授权 (适用于验证码或项目访问密码场景)');
  const modeInput = flags.mode || (await promptLine('请输入 1 或 2 [1]: ')) || '1';

  if (modeInput === '2' || modeInput === 'cookie') {
    const cookie = await promptSecret('请粘贴浏览器请求头中的 Cookie (不会回显)');
    if (!cookie) {
      throw new Error('Cookie 不能为空');
    }
    store.saveCredentials({
      siteUrl,
      authType: 'cookie',
      username: '',
      secret: '',
      sessionCookie: cookie,
    });
    const client = createClient(store, siteUrl);
    try {
      const user = await client.getUserInfo();
      console.log(`已加密保存 Cookie 授权，当前登录用户: ${user.username || user.name || '已验证'}`);
    } catch {
      console.log('已加密保存 Cookie（若为单项目访问密码 Cookie，读取对应项目文档时生效）。');
    }
    return;
  }

  const username = flags.username || (await promptLine('ShowDoc 用户名: '));
  if (!username) {
    throw new Error('用户名不能为空');
  }
  const password = await promptSecret('ShowDoc 密码 (不会回显)');
  if (!password) {
    throw new Error('密码不能为空');
  }

  store.saveCredentials({
    siteUrl,
    authType: 'account',
    username,
    secret: password,
    sessionCookie: '',
  });
  const client = createClient(store, siteUrl);
  const res = await client.loginWithAccount();
  if (!res.ok) {
    throw new Error(`${res.code}: ${res.message}`);
  }
  console.log(`登录成功，已使用 Windows DPAPI 加密保存授权。当前用户: ${res.user.username || username}`);
}

async function run() {
  const { args, flags } = parseArgs(process.argv.slice(2));
  const cmd = args[0] || 'status';
  const store = new ShowDocStore();

  if (cmd === 'login' || cmd === 'configure') {
    await handleLogin(store, flags);
    return;
  }

  if (cmd === 'status') {
    const pub = store.getPublicConfig();
    const out = {
      siteUrl: pub.siteUrl,
      authType: pub.authType || 'none',
      username: pub.username || '',
      hasSavedAuth: Boolean(pub.hasSecret || pub.hasSessionCookie),
      authenticated: false,
      viewer: null,
      configPath: pub.configPath,
    };
    if (out.hasSavedAuth) {
      try {
        const client = createClient(store);
        const user = await client.getUserInfo();
        out.authenticated = true;
        out.viewer = {
          uid: user.uid || '',
          username: user.username || '',
          name: user.name || '',
        };
      } catch (err) {
        out.error = err instanceof Error ? err.message : String(err);
      }
    }
    console.log(JSON.stringify(out, null, 2));
    return;
  }

  if (cmd === 'items') {
    const client = createClient(store);
    const items = await client.listMyItems();
    console.log(JSON.stringify(items, null, 2));
    return;
  }

  if (cmd === 'page' && args[1]) {
    const ref = parseShowdocRef(args[1]);
    if (!ref.pageId) {
      throw new Error('请传入包含 page_id 的 ShowDoc 链接或纯数字 pageId');
    }
    const client = createClient(store, ref.siteUrl);
    const page = await client.getPageInfo(ref.pageId);
    if (flags.json) {
      console.log(JSON.stringify(page, null, 2));
    } else {
      console.log(`# ${page.title}\n`);
      console.log(`> URL: ${page.url || args[1]} | 更新时间: ${page.updatedAt || '-'}\n`);
      console.log(page.content);
    }
    return;
  }

  if (cmd === 'catalog' && args[1]) {
    const ref = parseShowdocRef(args[1]);
    const itemId = ref.itemId || (/^\d+$/.test(args[1]) ? args[1] : '');
    if (!itemId) {
      throw new Error('请传入 ShowDoc 项目链接或 itemId');
    }
    const client = createClient(store, ref.siteUrl);
    const catalog = await client.getItemCatalog(itemId);
    if (flags.json) {
      console.log(JSON.stringify(catalog, null, 2));
    } else {
      console.log(`项目: ${catalog.itemName} (ID: ${catalog.itemId})`);
      for (const p of catalog.pages) {
        console.log(`- [${p.pageId}] ${p.path ? `${p.path} / ` : ''}${p.title}`);
      }
    }
    return;
  }

  if (cmd === 'search' && args[1] && args[2]) {
    const ref = parseShowdocRef(args[1]);
    const itemId = ref.itemId || (/^\d+$/.test(args[1]) ? args[1] : '');
    const keyword = args.slice(2).join(' ').trim();
    if (!itemId || !keyword) {
      throw new Error('用法: showdoc-cli.mjs search <itemId|url> <keyword>');
    }
    const client = createClient(store, ref.siteUrl);
    const catalog = await client.getItemCatalog(itemId, keyword);
    console.log(JSON.stringify(catalog, null, 2));
    return;
  }

  console.log(
    'Usage:\n' +
      '  node bin/showdoc-cli.mjs status\n' +
      '  node bin/showdoc-cli.mjs login [--site https://showdoc.example.com]\n' +
      '  node bin/showdoc-cli.mjs items\n' +
      '  node bin/showdoc-cli.mjs page <url|pageId> [--json]\n' +
      '  node bin/showdoc-cli.mjs catalog <url|itemId> [--json]\n' +
      '  node bin/showdoc-cli.mjs search <url|itemId> <keyword>'
  );
}

run().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
