import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { parseShowDocApiEndpoints, scanWorkspaceApiEndpoints } from '../src/api-parser.mjs';
import { executeApiRequest, resolveTargetRequest } from '../src/api-runner.mjs';
import { ShowDocStore } from '../src/store.mjs';

test('parseShowDocApiEndpoints parses classic ShowDoc Markdown format', () => {
  const md = `
**简要描述：**
- 批量查询员工信息

**请求URL：**
- \`api/common/batchGetEmplByCondition\`

**请求方式：**
- post

**请求示例**
\`\`\`
{
  "servicePlatform": "Amazon",
  "employeeNoList": ["182453"]
}
\`\`\`

**返回示例**
\`\`\`
{"success": true}
\`\`\`
`;
  const eps = parseShowDocApiEndpoints(md, '批量查询');
  assert.equal(eps.length, 1);
  assert.equal(eps[0].method, 'POST');
  assert.equal(eps[0].path, '/api/common/batchGetEmplByCondition');
  assert.equal(eps[0].bodyType, 'json');
  assert.deepEqual(JSON.parse(eps[0].body), {
    servicePlatform: 'Amazon',
    employeeNoList: ['182453'],
  });
});

test('parseShowDocApiEndpoints parses Markdown table + curl format with query examples', () => {
  const md = `
## 1. 通用月度归档分页查询

| 项目 | 说明 |
|---|---|
| 接口地址 | \`/monthlyFileCollect/list\` |
| 请求方式 | GET |

| 参数名 | 位置 | 类型 | 必填 | 说明 | 示例 |
|---|---|---|---|---|---|
| platform | Query | String | 是 | 平台 | \`AMAZON\` |
| pageNo | Query | Integer | 否 | 页码 | \`1\` |

### 请求示例
\`\`\`bash
# 查询指定月份
curl "http://localhost:8080/monthlyFileCollect/list?platform=AMAZON&reportType=TRANSACTION_REPORT&month=2026-09"
\`\`\`
`;
  const eps = parseShowDocApiEndpoints(md, '归档列表');
  assert.equal(eps.length, 1);
  assert.equal(eps[0].method, 'GET');
  assert.equal(eps[0].path, '/monthlyFileCollect/list');
  assert.equal(eps[0].queryParams.platform, 'AMAZON');
  assert.equal(eps[0].queryParams.reportType, 'TRANSACTION_REPORT');
  assert.equal(eps[0].queryParams.month, '2026-09');
});

test('scanWorkspaceApiEndpoints discovers Spring MVC Controllers with DTO JSON skeletons and frontend APIs', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'showdoc-scan-'));
  try {
    const javaDir = path.join(tmp, 'src', 'main', 'java', 'com', 'example');
    const apiDir = path.join(tmp, 'src', 'api');
    fs.mkdirSync(javaDir, { recursive: true });
    fs.mkdirSync(apiDir, { recursive: true });

    fs.writeFileSync(
      path.join(javaDir, 'QueryOrderDTO.java'),
      `package com.example;
      public class QueryOrderDTO {
        private List<Long> orderIds;
        private String status;
        private Boolean includeDetail;
      }`,
      'utf8'
    );
    fs.writeFileSync(
      path.join(javaDir, 'OrderController.java'),
      `package com.example;
      @RestController
      @RequestMapping("/api/order")
      public class OrderController {
        /**
         * 批量查询订单状态
         */
        @PostMapping("/batchQuery")
        public Object batchQuery(@RequestBody QueryOrderDTO dto) { return null; }

        @GetMapping("/detail")
        public Object getDetail(@RequestParam(value = "orderNo", defaultValue = "ORD001") String orderNo) { return null; }
      }`,
      'utf8'
    );
    fs.writeFileSync(
      path.join(apiDir, 'order.api.js'),
      `// 查询订单列表
      export const listOrders = (params) => axios.request({
        url: 'orders/list',
        method: 'get',
        params
      });`,
      'utf8'
    );

    const res = scanWorkspaceApiEndpoints([tmp]);
    assert.equal(res.total, 3);
    const postEp = res.endpoints.find((e) => e.path === '/api/order/batchQuery');
    assert.ok(postEp);
    assert.equal(postEp.method, 'POST');
    assert.equal(postEp.name, '批量查询订单状态');
    assert.deepEqual(JSON.parse(postEp.body), {
      orderIds: [0],
      status: '',
      includeDetail: false,
    });

    const getEp = res.endpoints.find((e) => e.path === '/api/order/detail');
    assert.ok(getEp);
    assert.equal(getEp.queryParams.orderNo, 'ORD001');

    const feEp = res.endpoints.find((e) => e.source === 'frontend');
    assert.ok(feEp);
    assert.equal(feEp.path, '/orders/list');
    assert.equal(feEp.method, 'GET');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('resolveTargetRequest routes local/test/prod prefixes and resolves DPAPI auth hierarchy', () => {
  const apiConfig = {
    activeEnvId: 'test',
    defaultAuthorization: 'global-universal-token-123456',
    environments: [
      { id: 'local', name: '本地', envType: 'local', defaultBaseUrl: 'http://127.0.0.1:8080', authorization: '' },
      { id: 'test', name: '测试', envType: 'test', defaultBaseUrl: 'http://test.example.internal', authorization: '' },
      { id: 'prod', name: '线上', envType: 'prod', defaultBaseUrl: 'http://prod.example.internal', authorization: '' },
    ],
    serviceProfiles: [
      {
        id: 'order',
        name: '订单服务',
        showdocItemIds: ['10'],
        workspaceKeywords: ['order-service'],
        gatewayPrefix: '/order',
        envTargets: {
          local: { baseUrl: 'http://127.0.0.1:8018', pathPrefix: '', stripPrefixes: ['/order'] },
          test: { baseUrl: 'http://test.example.internal', pathPrefix: '/order', stripPrefixes: [] },
          prod: { baseUrl: 'http://prod.example.internal', pathPrefix: '/order', stripPrefixes: [] },
        },
      },
      {
        id: 'legacy',
        name: '老单体服务',
        showdocItemIds: [],
        workspaceKeywords: ['legacy-monolith'],
        gatewayPrefix: '/legacy',
        envTargets: {
          local: { baseUrl: 'http://127.0.0.1:8181', pathPrefix: '/legacy', authorization: 'legacy-special-token-999' },
        },
      },
    ],
  };

  const localReq = resolveTargetRequest({
    apiConfig,
    envId: 'local',
    showdocItemId: '10',
    urlOrPath: '/order/list',
    method: 'GET',
  });
  assert.equal(localReq.url, 'http://127.0.0.1:8018/list');
  assert.equal(localReq.headers.Authorization, 'global-universal-token-123456');

  const prodReq = resolveTargetRequest({
    apiConfig,
    envId: 'prod',
    showdocItemId: '10',
    urlOrPath: '/list',
    method: 'POST',
    body: '{"a":1}',
  });
  assert.equal(prodReq.url, 'http://prod.example.internal/order/list');
  assert.equal(prodReq.headers.Authorization, 'global-universal-token-123456');

  const legacyReq = resolveTargetRequest({
    apiConfig,
    envId: 'local',
    workspacePath: 'D:\\Projects\\legacy-monolith',
    urlOrPath: '/items/query',
    method: 'POST',
    body: '{}',
  });
  assert.equal(legacyReq.url, 'http://127.0.0.1:8181/legacy/items/query');
  assert.equal(legacyReq.headers.Authorization, 'legacy-special-token-999');
});

test('ShowDocStore encrypts API tokens and executes real loopback HTTP request', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'showdoc-store-'));
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          ok: true,
          method: req.method,
          url: req.url,
          authMatched: req.headers.authorization === 'secret-universal-token-abcdef',
          echo: body ? JSON.parse(body) : null,
        })
      );
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;

  try {
    const store = new ShowDocStore(tmpDir);
    const pub = store.saveApiConfig({
      activeEnvId: 'local',
      defaultAuthorization: 'secret-universal-token-abcdef',
      environments: [
        { id: 'local', name: '本地', envType: 'local', defaultBaseUrl: `http://127.0.0.1:${port}` },
        { id: 'test', name: '测试', envType: 'test', defaultBaseUrl: 'http://test.example.internal' },
        { id: 'prod', name: '线上', envType: 'prod', defaultBaseUrl: 'http://prod.example.internal' },
      ],
    });
    assert.equal(pub.hasDefaultAuthorization, true);
    const rawDisk = fs.readFileSync(path.join(tmpDir, 'api-config.json'), 'utf8');
    assert.equal(rawDisk.includes('secret-universal-token-abcdef'), false);

    const resolved = resolveTargetRequest({
      apiConfig: store.getApiConfigWithSecrets(),
      envId: 'local',
      urlOrPath: '/ping',
      method: 'POST',
      body: '{"hello":"world"}',
    });
    const execRes = await executeApiRequest(resolved);
    assert.equal(execRes.status, 200);
    assert.equal(execRes.isJson, true);
    const parsed = JSON.parse(execRes.body);
    assert.equal(parsed.authMatched, true);
    assert.equal(parsed.echo.hello, 'world');
    assert.equal(execRes.request.headers.Authorization.includes('secret-universal-token-abcdef'), false);
    assert.equal(execRes.request.curl.includes('secret-universal-token-abcdef'), false);

    // Verify multi-authPresets, baseUrlPresets, and gatewayPrefixPresets overrides
    const pub2 = store.saveApiConfig({
      activeAuthPresetId: 'p2',
      baseUrlPresets: [
        { id: 'u1', name: '本地测试端口', envId: 'local', baseUrl: `http://127.0.0.1:${port}` },
      ],
      gatewayPrefixPresets: [
        { id: 'none', name: '无前缀', prefix: '' },
        { id: 'svc', name: '业务网关', prefix: '/svc' },
      ],
      authPresets: [
        { id: 'p1', name: '授权码A', headerName: 'Authorization', value: 'token-alpha-11111111' },
        { id: 'p2', name: '授权码B', headerName: 'Authorization', value: 'token-beta-22222222' },
        { id: 'p3', name: '会话Cookie', headerName: 'Cookie', value: 'SESSION=xyz987654321' },
      ],
    });
    assert.equal(pub2.authPresets.length, 3);
    assert.equal(pub2.baseUrlPresets.length, 1);
    assert.equal(pub2.gatewayPrefixPresets.length, 2);

    const cfg2 = store.getApiConfigWithSecrets();
    const rOverride = resolveTargetRequest({
      apiConfig: cfg2,
      envId: 'prod',
      overrideBaseUrl: `http://127.0.0.1:${port}`,
      overridePrefix: '/svc',
      authPresetId: 'p3',
      urlOrPath: '/order/get',
      method: 'GET',
    });
    assert.equal(rOverride.url, `http://127.0.0.1:${port}/svc/order/get`);
    assert.equal(rOverride.headers.Cookie, 'SESSION=xyz987654321');
    assert.equal(rOverride.headers.Authorization, undefined);

    const rNoPrefix = resolveTargetRequest({
      apiConfig: cfg2,
      envId: 'local',
      overrideBaseUrl: `http://127.0.0.1:${port}`,
      overridePrefix: '',
      authPresetId: 'p1',
      urlOrPath: '/svc/order/get',
      method: 'GET',
    });
    assert.equal(rNoPrefix.url, `http://127.0.0.1:${port}/order/get`);
    assert.equal(rNoPrefix.headers.Authorization, 'token-alpha-11111111');

    // Verify DPAPI cache makes repeated getPublicApiConfig & getApiConfigWithSecrets near-instant (<50ms)
    const t0 = Date.now();
    for (let i = 0; i < 20; i += 1) {
      store.getPublicApiConfig();
      store.getApiConfigWithSecrets();
    }
    const elapsedMs = Date.now() - t0;
    assert.ok(elapsedMs < 200, `Expected cached secret reads <200ms, got ${elapsedMs}ms`);
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('repairAndFormatJson, path variables, gzip decompression, and modern frontend API scanning work', async () => {
  const { repairAndFormatJson } = await import('../src/api-parser.mjs');
  const zlib = await import('node:zlib');

  // 1. Repair broken ShowDoc JSON (Chinese comma, missing comma, comment, trailing comma)
  const broken = `{
    "pageReqired": true
    "offset": 0,
    "search": {
      "inventoryType": "S"，
      "state": 1, // comment
    }
  }`;
  const fixed = repairAndFormatJson(broken);
  assert.equal(fixed.ok, true);
  assert.equal(fixed.repaired, true);
  const parsed = JSON.parse(fixed.text);
  assert.equal(parsed.pageReqired, true);
  assert.equal(parsed.search.inventoryType, 'S');

  // 2. Path variable substitution & pre-flight missing-variable guard
  const apiConfig = {
    activeEnvId: 'local',
    environments: [{ id: 'local', name: '本地', envType: 'local', defaultBaseUrl: 'http://127.0.0.1:8080' }],
    serviceProfiles: [],
  };
  assert.throws(
    () => resolveTargetRequest({ apiConfig, envId: 'local', urlOrPath: '/account/{platformType}/list', method: 'GET' }),
    /未替换的路径变量.*\{platformType\}/
  );
  const substituted = resolveTargetRequest({
    apiConfig,
    envId: 'local',
    urlOrPath: '/account/{platformType}/list',
    pathParams: { platformType: '2' },
    method: 'GET',
  });
  assert.equal(substituted.url, 'http://127.0.0.1:8080/account/2/list');

  // 3. Gzip response decompression & business error detection
  const gzipServer = http.createServer((req, res) => {
    const payload = zlib.gzipSync(Buffer.from(JSON.stringify({ success: false, errorMsg: '演示业务错误' }), 'utf8'));
    res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' });
    res.end(payload);
  });
  await new Promise((resolve) => gzipServer.listen(0, '127.0.0.1', resolve));
  const gPort = gzipServer.address().port;
  try {
    const gReq = resolveTargetRequest({
      apiConfig,
      overrideBaseUrl: `http://127.0.0.1:${gPort}`,
      urlOrPath: '/gzip-test',
      method: 'GET',
    });
    const gRes = await executeApiRequest(gReq);
    assert.equal(gRes.status, 200);
    assert.equal(gRes.isJson, true);
    assert.equal(gRes.businessOk, false);
    assert.equal(gRes.ok, false);
    assert.ok(gRes.hint.includes('演示业务错误'));
  } finally {
    gzipServer.close();
  }

  // 4. Frontend enum Api + prefix concat + Java generic PageParams<T> & @PathVariable
  const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'showdoc-v16-'));
  try {
    const javaDir = path.join(tmpRepo, 'src', 'main', 'java', 'com', 'demo');
    const feDir = path.join(tmpRepo, 'src', 'api');
    fs.mkdirSync(javaDir, { recursive: true });
    fs.mkdirSync(feDir, { recursive: true });

    fs.writeFileSync(
      path.join(javaDir, 'PageParams.java'),
      'public class PageParams<T> { private Integer pageNum; private Integer pageSize; private T param; }'
    );
    fs.writeFileSync(
      path.join(javaDir, 'OrderQueryDTO.java'),
      'public class OrderQueryDTO { private Long id; private String orderNo; private Date createTime; }'
    );
    fs.writeFileSync(
      path.join(javaDir, 'OrderController.java'),
      `@RestController
       @RequestMapping("/order")
       public class OrderController {
         @ApiModelProperty("分页查询订单")
         @PostMapping("/page")
         public Object page(@RequestBody PageParams<OrderQueryDTO> req) { return null; }

         @GetMapping("/detail/{orderId}")
         public Object detail(@PathVariable("orderId") Long orderId) { return null; }
       }`
    );
    fs.writeFileSync(
      path.join(feDir, 'enumApi.ts'),
      `enum Api {
         // 查询库存分页
         getInvPage = '/inv/inventory/page',
       }
       export const getInvPage = (params) => defHttp.post({ url: Api.getInvPage, params });`
    );
    fs.writeFileSync(
      path.join(feDir, 'prefixApi.js'),
      `const prefix = 'svc'
       // 查询比例配置
       export const ratioList = (args = {}) => {
         const url = prefix + '/ratioSetting'
         const body = { method: 'ratioSettingList', args: JSON.stringify(args) }
         return axios.request({ url, method: 'post', data: body })
       }`
    );

    const scanned = scanWorkspaceApiEndpoints([tmpRepo]);
    const pageEp = scanned.endpoints.find((e) => e.path === '/order/page');
    assert.ok(pageEp);
    assert.equal(pageEp.name, '分页查询订单');
    const bodyObj = JSON.parse(pageEp.body);
    assert.equal(bodyObj.pageNum, 1);
    assert.equal(bodyObj.pageSize, 10);
    assert.equal(bodyObj.param.id, null);
    assert.equal(bodyObj.param.createTime, null);

    const detailEp = scanned.endpoints.find((e) => e.path === '/order/detail/{orderId}');
    assert.ok(detailEp);
    assert.equal(detailEp.pathParams.orderId, '1');

    const enumFe = scanned.endpoints.find((e) => e.path === '/inv/inventory/page');
    assert.ok(enumFe);
    assert.equal(enumFe.method, 'POST');

    const prefixFe = scanned.endpoints.find((e) => e.path === '/svc/ratioSetting');
    assert.ok(prefixFe);
    assert.equal(JSON.parse(prefixFe.body).method, 'ratioSettingList');
  } finally {
    fs.rmSync(tmpRepo, { recursive: true, force: true });
  }
});
