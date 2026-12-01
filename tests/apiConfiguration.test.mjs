import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const moduleUrl = source => `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
const compile = source => ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;

// Evaluate configuration without starting Vite or loading build plugins.
const configuration = await readFile(new URL("../vite.config.ts", import.meta.url), "utf8");
const evaluateConfig = async (source, env = {}) => {
  globalThis.__apiTestEnv = env;
  const compiled = compile(source)
    .replace(/import \{ defineConfig, loadEnv \} from "vite";/, 'const defineConfig = value => value; const loadEnv = () => globalThis.__apiTestEnv; const __dirname = "C:/config-test";')
    .replace(/import react from "@vitejs\/plugin-react";/, "const react = () => ({});")
    .replace(/import tailwindcss from "@tailwindcss\/vite";/, "const tailwindcss = () => ({});")
    .replace(/import \{ VitePWA \} from "vite-plugin-pwa";/, "const VitePWA = () => ({});");
  const module = await import(moduleUrl(compiled));
  return module.default({ mode: "test" });
};

const listEndpoints = [
  ["ADMIN_USERS_LIST", "/api/admin/users"],
  ["ADMIN_SHAHKAR_LOGS", "/api/admin/shahkar/logs"],
  ["ADMIN_SMS_LOGS", "/api/admin/sms/logs"],
];

async function loadAdminClients(config) {
  const env = Object.fromEntries(Object.entries(config.define).map(([key, value]) => [key.replace("import.meta.env.", ""), JSON.parse(value)]));
  const storage = moduleUrl('export const AUTH_TOKEN_KEY="token",REFRESH_TOKEN_KEY="refresh";export const expireStoredAuthSession=()=>{};export const storeAuthTokens=()=>{};');
  const transport = moduleUrl(compile(await readFile(new URL("../src/app/data/api.ts", import.meta.url), "utf8"))
    .replace('"../utils/authStorage"', JSON.stringify(storage)).replaceAll("import.meta.env", JSON.stringify(env)));
  const pagination = moduleUrl(compile(await readFile(new URL("../src/app/data/pagination.ts", import.meta.url), "utf8")));
  const clients = {};
  for (const file of ["adminUsers", "adminIntegrations"]) {
    const source = compile(await readFile(new URL(`../src/app/data/${file}.ts`, import.meta.url), "utf8"))
      .replace('"./api"', JSON.stringify(transport))
      .replace('"./pagination"', JSON.stringify(pagination))
      .replace('"../utils/authStorage"', JSON.stringify(storage))
      .replaceAll("import.meta.env", JSON.stringify(env));
    Object.assign(clients, await import(moduleUrl(source)));
  }
  return clients;
}

async function captureAdminListRequests(config) {
  const clients = await loadAdminClients(config);
  const requests = [];
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  const originalStorage = globalThis.localStorage;
  globalThis.window = {};
  globalThis.localStorage = { getItem: () => "Bearer TEST-TOKEN" };
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });
    return Response.json({ isSuccess: true, value: [] });
  };
  try {
    await clients.fetchAdminUsers({ pageNumber: 2, pageSize: 20, name: "نام & نام", isActive: false });
    await clients.fetchShahkarLogs({ pageNumber: 3, pageSize: 50 });
    await clients.fetchSmsLogs({ pageNumber: 4, pageSize: 10 });
    return requests;
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.window = originalWindow;
    globalThis.localStorage = originalStorage;
  }
}

test("changing the five Vite defaults changes both browser URLs and matching proxy targets", async () => {
  const families = [
    ["API", "/api", "http://127.0.0.1:6102/old"],
    ["DOTNET10_API", "/dotnet10-api", "http://127.0.0.1:6101/core"],
    ["PAYMENT_API", "/payment-api", "http://127.0.0.1:6103/pay"],
    ["RENOVATION_BILL_API", "/renovation-bill-api", "http://127.0.0.1:6104/bill"],
    ["SMS_API", "/sms-api", "http://127.0.0.1:6105/sms"],
  ];
  let source = configuration;
  for (const [family, , host] of families) {
    source = source.replace(new RegExp(`^const DEFAULT_${family}_BASE_URL =\\s*"[^"]*";`, "m"), `const DEFAULT_${family}_BASE_URL = "${host}";`);
  }
  const config = await evaluateConfig(source);
  for (const [family, proxy, host] of families) {
    assert.equal(JSON.parse(config.define[`import.meta.env.VITE_${family}_BASE_URL`]), host);
    assert.equal(config.server.proxy[proxy].target, host);
  }
});

test("environment overrides and legacy aliases are respected; proxy-only overrides stay local", async () => {
  const config = await evaluateConfig(configuration, {
    VITE_DOTNET10_API_URL: "http://localhost:7000/core/",
    VITE_DOTNET10_API_PROXY_TARGET: "http://localhost:8000/proxy/",
    VITE_API_BASE_URL: "http://localhost:9000/old/",
  });
  assert.equal(JSON.parse(config.define["import.meta.env.VITE_DOTNET10_API_BASE_URL"]), "http://localhost:7000/core");
  assert.equal(config.server.proxy["/dotnet10-api"].target, "http://localhost:8000/proxy");
  assert.equal(JSON.parse(config.define["import.meta.env.VITE_API_BASE_URL"]), "http://localhost:9000/old");
});

test("client API transports use supplied base addresses without hardcoded fallback domains", async () => {
  const storage = moduleUrl('export const AUTH_TOKEN_KEY="token",REFRESH_TOKEN_KEY="refresh";export const expireStoredAuthSession=()=>{};export const storeAuthTokens=()=>{};');
  const env = Object.fromEntries(["API", "DOTNET10_API", "PAYMENT_API", "RENOVATION_BILL_API", "SMS_API"].map((name, index) => [`VITE_${name}_BASE_URL`, `http://127.0.0.1:${7100 + index}/service///`]));
  const source = compile(await readFile(new URL("../src/app/data/api.ts", import.meta.url), "utf8"))
    .replace('"../utils/authStorage"', JSON.stringify(storage)).replaceAll("import.meta.env", JSON.stringify(env));
  const api = await import(moduleUrl(source));
  const requests = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => { requests.push(url); return Response.json({}); };
  try {
    await api.apiFetch("/api/test");
    await api.dotNet10ApiFetch("/api/admin/certificates");
    await api.paymentApiFetch("/api/test");
    await api.renovationBillApiFetch("/api/test");
    await api.smsApiFetch("/api/test");
    assert.deepEqual(requests, [
      "http://127.0.0.1:7100/service/api/test", "http://127.0.0.1:7101/service/api/admin/certificates",
      "http://127.0.0.1:7102/service/api/test", "http://127.0.0.1:7103/service/api/test", "http://127.0.0.1:7104/service/api/test",
    ]);
  } finally { globalThis.fetch = originalFetch; }
});

test("list endpoint defaults in Vite control actual browser requests with paging and filters", async () => {
  let source = configuration.replace(/^const DEFAULT_DOTNET10_API_BASE_URL =\s*"[^"]*";/m, 'const DEFAULT_DOTNET10_API_BASE_URL = "http://127.0.0.1:7650/core";');
  for (const [family] of listEndpoints) {
    source = source.replace(new RegExp(`^const DEFAULT_${family}_ENDPOINT =\\s*"[^"]*";`, "m"), `const DEFAULT_${family}_ENDPOINT = "/custom/${family.toLowerCase()}";`);
  }
  const config = await evaluateConfig(source);
  const requests = await captureAdminListRequests(config);
  listEndpoints.forEach(([family], index) => {
    assert.equal(JSON.parse(config.define[`import.meta.env.VITE_${family}_ENDPOINT`]), `/custom/${family.toLowerCase()}`);
    assert.equal(requests[index].url.split("?")[0], `http://127.0.0.1:7650/core/custom/${family.toLowerCase()}`);
    assert.equal(new Headers(requests[index].options.headers).get("Authorization"), "Bearer TEST-TOKEN");
    assert.equal(requests[index].options.cache, "no-store");
  });
  const queries = requests.map(({ url }) => new URL(url).searchParams);
  assert.equal(queries[0].get("pageNumber"), "2");
  assert.equal(queries[0].get("pageSize"), "20");
  assert.equal(queries[0].get("name"), "نام & نام");
  assert.equal(queries[0].get("isActive"), "false");
  assert.equal(queries[1].get("pageNumber"), "3");
  assert.equal(queries[1].get("pageSize"), "50");
  assert.equal(queries[2].get("pageNumber"), "4");
  assert.equal(queries[2].get("pageSize"), "10");
});

test("environment endpoint overrides support relative paths, absolute URLs and existing query parameters", async () => {
  const config = await evaluateConfig(configuration, {
    VITE_DOTNET10_API_BASE_URL: "https://core.example.test/v2/",
    VITE_ADMIN_USERS_LIST_ENDPOINT: " /custom/users?tenant=city&pageNumber=99&pageSize=99 ",
    VITE_ADMIN_SHAHKAR_LOGS_ENDPOINT: "custom/shahkar/",
    VITE_ADMIN_SMS_LOGS_ENDPOINT: "https://sms.example.test/reports?tenant=city",
  });
  const requests = await captureAdminListRequests(config);
  assert.equal(requests[0].url.split("?")[0], "https://core.example.test/v2/custom/users");
  assert.equal(requests[1].url, "https://core.example.test/v2/custom/shahkar?pageNumber=3&pageSize=50");
  assert.equal(requests[2].url.split("?")[0], "https://sms.example.test/reports");
  const usersQuery = new URL(requests[0].url).searchParams;
  assert.equal(usersQuery.get("tenant"), "city");
  assert.deepEqual(usersQuery.getAll("pageNumber"), ["2"]);
  assert.deepEqual(usersQuery.getAll("pageSize"), ["20"]);
  assert.equal(usersQuery.get("name"), "نام & نام");
  assert.equal(usersQuery.get("isActive"), "false");
  const smsQuery = new URL(requests[2].url).searchParams;
  assert.equal(smsQuery.get("tenant"), "city");
  assert.equal(smsQuery.get("pageNumber"), "4");
  assert.equal(smsQuery.get("pageSize"), "10");
});

test("empty list endpoint overrides use Vite defaults and inherit the shared core API base", async () => {
  const config = await evaluateConfig(configuration, {
    VITE_DOTNET10_API_URL: "http://127.0.0.1:6500",
    VITE_ADMIN_USERS_LIST_ENDPOINT: " ",
    VITE_ADMIN_SHAHKAR_LOGS_ENDPOINT: "",
  });
  const requests = await captureAdminListRequests(config);
  listEndpoints.forEach(([family, path], index) => {
    assert.equal(JSON.parse(config.define[`import.meta.env.VITE_${family}_ENDPOINT`]), path);
    assert.equal(requests[index].url.split("?")[0], `http://127.0.0.1:6500${path}`);
  });
});
