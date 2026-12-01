import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test, { beforeEach } from "node:test";
import ts from "typescript";

const moduleUrl = source => `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
const transport = moduleUrl("export const dotNet10ApiFetch = (...args) => globalThis.__adminFetch(...args);");
const storage = moduleUrl('export const AUTH_TOKEN_KEY = "auth-token";');
async function loadModule(file, replacements = {}) {
  let source = ts.transpileModule(await readFile(new URL(`../src/app/data/${file}.ts`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  source = source.replaceAll("import.meta.env", JSON.stringify({
    VITE_ADMIN_USERS_LIST_ENDPOINT: "/api/admin/users",
    VITE_ADMIN_SHAHKAR_LOGS_ENDPOINT: "/api/admin/shahkar/logs",
    VITE_ADMIN_SMS_LOGS_ENDPOINT: "/api/admin/sms/logs",
  }));
  for (const [path, url] of Object.entries(replacements)) source = source.replaceAll(JSON.stringify(path), JSON.stringify(url));
  return moduleUrl(source);
}
const pagination = await loadModule("pagination");
const { readPage } = await import(pagination);
const replacements = { "./api": transport, "../utils/authStorage": storage, "./pagination": pagination };
const { fetchAdminUsers, toAdminUserFilters } = await import(await loadModule("adminUsers", replacements));
const { fetchShahkarLogs, fetchSmsLogs } = await import(await loadModule("adminIntegrations", replacements));
let requests;
beforeEach(() => {
  requests = [];
  globalThis.window = {};
  globalThis.localStorage = { getItem: () => "Bearer TEST-TOKEN" };
  globalThis.__adminFetch = async (...args) => {
    requests.push(args);
    return Response.json({ isSuccess: true, value: [] });
  };
});

test("users, Shahkar and SMS use their supplied endpoints with one-based server pagination", async () => {
  const controller = new AbortController();
  for (const [fetchPage, endpoint] of [
    [fetchAdminUsers, "/api/admin/users"],
    [fetchShahkarLogs, "/api/admin/shahkar/logs"],
    [fetchSmsLogs, "/api/admin/sms/logs"],
  ]) {
    const result = await fetchPage({ pageNumber: 3, pageSize: 20 }, controller.signal);
    const [url, options] = requests.at(-1);
    assert.equal(url, `${endpoint}?pageNumber=3&pageSize=20`);
    assert.equal(options.method, "GET");
    assert.equal(options.cache, "no-store");
    assert.equal(options.headers.Authorization, "Bearer TEST-TOKEN");
    assert.equal(options.signal, controller.signal);
    assert.equal(result.pageNumber, 3);
    assert.equal(result.pageSize, 20);
  }
});

test("user filters are sent to the server, including inactive users, encoded text and leading zeros", async () => {
  await fetchAdminUsers({ pageNumber: 1, pageSize: 10, name: "نام & نام", family: "خانوادگی", userName: "user+1", nationalCode: "0012345678", phoneNumber: "09123456789", isActive: false });
  const query = new URL(requests[0][0], "https://example.test").searchParams;
  for (const [key, value] of Object.entries({ name: "نام & نام", family: "خانوادگی", userName: "user+1", nationalCode: "0012345678", phoneNumber: "09123456789", isActive: "false" })) assert.equal(query.get(key), value);
});

test("the filter form combines all six fields, trims text and preserves localized identifier leading zeros", async () => {
  const filters = toAdminUserFilters({
    name: " علی ", family: " احمدی ", userName: " ali ",
    nationalCode: "۰۰۱۲۳۴۵۶۷۸", phoneNumber: "٠٩١٢٣٤٥٦٧٨٩", isActive: "false",
  });
  assert.deepEqual(filters, { name: "علی", family: "احمدی", userName: "ali", nationalCode: "0012345678", phoneNumber: "09123456789", isActive: false });
  await fetchAdminUsers({ ...filters, pageNumber: 1, pageSize: 20 });
  const query = new URL(requests[0][0], "https://example.test").searchParams;
  for (const [key, value] of Object.entries(filters)) assert.equal(query.get(key), String(value));
  assert.equal(query.get("pageNumber"), "1");
  assert.equal(query.get("pageSize"), "20");
});

test("cleared filters omit all optional query parameters and both active states remain distinct", async () => {
  const cleared = toAdminUserFilters({ name: " ", family: "", userName: "", nationalCode: "", phoneNumber: "", isActive: "" });
  assert.deepEqual(cleared, {});
  await fetchAdminUsers({ ...cleared, pageNumber: 1, pageSize: 10 });
  assert.equal(requests[0][0], "/api/admin/users?pageNumber=1&pageSize=10");
  assert.deepEqual(toAdminUserFilters({ isActive: "true" }), { isActive: true });
  assert.deepEqual(toAdminUserFilters({ isActive: "false" }), { isActive: false });
});

test("all endpoints default to the first page with ten rows and omit empty user filters", async () => {
  await fetchAdminUsers();
  await fetchShahkarLogs();
  await fetchSmsLogs();
  for (const [url] of requests) assert.equal(url.split("?")[1], "pageNumber=1&pageSize=10");
  await fetchAdminUsers({ pageNumber: 1, pageSize: 10, name: " " });
  assert.equal(new URL(requests.at(-1)[0], "https://example.test").searchParams.has("name"), false);
});

test("paged users preserve normalization and totals instead of treating metadata as a user", async () => {
  globalThis.__adminFetch = async () => Response.json({ IsSuccess: true, Value: { Items: [{ Id: "u1", Name: "علی", IsActive: false }], TotalCount: 21 } });
  const page = await fetchAdminUsers({ pageNumber: 3, pageSize: 10 });
  assert.equal(page.items[0].name, "علی");
  assert.equal(page.items[0].isActive, false);
  assert.equal(page.totalCount, 21);
  assert.equal(page.totalPages, 3);
  assert.equal(page.hasNextPage, false);
});

test("metadata outside value and PascalCase fields control the last page including an exact full page", () => {
  const records = Array.from({ length: 10 }, (_, id) => ({ id }));
  const page = readPage({ Value: records, TotalCount: 20 }, { pageNumber: 2, pageSize: 10 });
  assert.equal(page.items.length, 10);
  assert.equal(page.hasNextPage, false);
  assert.equal(page.totalPages, 2);
  assert.equal(readPage({ value: { items: [], totalCount: 0 } }, { pageNumber: 1, pageSize: 10 }).totalCount, 0);
});

test("array-only responses never invent totals and permit moving forward until a short or empty page", () => {
  for (const length of [0, 3, 10]) {
    const page = readPage({ value: Array.from({ length }, (_, id) => ({ id })) }, { pageNumber: 2, pageSize: 10 });
    assert.equal(page.totalCount, null);
    assert.equal(page.totalPages, null);
    assert.equal(page.hasNextPage, length === 10);
  }
  assert.equal(readPage([{ id: "raw" }], { pageNumber: 1, pageSize: 10 }).items[0].id, "raw");
});

test("explicit next-page flags take precedence over a full page", () => {
  const page = readPage({ value: { items: Array(10).fill({}), hasNextPage: false } }, { pageNumber: 1, pageSize: 10 });
  assert.equal(page.hasNextPage, false);
});

test("each admin list fetches distinct server pages at every selectable page size and preserves all records", async () => {
  const records = Array.from({ length: 47 }, (_, index) => ({ id: String(index + 1), name: `Name ${index + 1}` }));
  globalThis.__adminFetch = async (endpoint, options) => {
    requests.push([endpoint, options]);
    const query = new URL(endpoint, "https://example.test").searchParams;
    const pageNumber = Number(query.get("pageNumber"));
    const pageSize = Number(query.get("pageSize"));
    return Response.json({ isSuccess: true, value: {
      items: records.slice((pageNumber - 1) * pageSize, pageNumber * pageSize),
      pageNumber, pageSize, totalCount: records.length,
    } });
  };
  for (const fetchPage of [fetchAdminUsers, fetchShahkarLogs, fetchSmsLogs]) {
    for (const pageSize of [10, 20, 50]) {
      const received = [];
      const before = requests.length;
      for (let pageNumber = 1; pageNumber <= Math.ceil(records.length / pageSize); pageNumber++) {
        const page = await fetchPage({ pageNumber, pageSize });
        assert.equal(page.items.length, Math.min(pageSize, records.length - (pageNumber - 1) * pageSize));
        assert.equal(page.pageNumber, pageNumber);
        assert.equal(page.pageSize, pageSize);
        assert.equal(page.totalPages, Math.ceil(records.length / pageSize));
        assert.equal(page.hasNextPage, pageNumber < page.totalPages);
        received.push(...page.items.map(item => item.id));
      }
      assert.deepEqual(received, records.map(item => item.id));
      assert.equal(requests.length - before, Math.ceil(records.length / pageSize));
    }
  }
});

test("combined filters remain present when changing the server page or its size", async () => {
  const filters = toAdminUserFilters({ name: "علی", family: "احمدی", isActive: "false" });
  for (const request of [{ pageNumber: 1, pageSize: 10 }, { pageNumber: 2, pageSize: 10 }, { pageNumber: 1, pageSize: 50 }]) {
    await fetchAdminUsers({ ...request, ...filters });
    const query = new URL(requests.at(-1)[0], "https://example.test").searchParams;
    for (const [key, value] of Object.entries({ ...request, ...filters })) assert.equal(query.get(key), String(value));
  }
});

test("server paging metadata determines the displayed page size and next page when the server caps a request", () => {
  const items = Array.from({ length: 20 }, (_, id) => ({ id }));
  for (const response of [
    { value: { items, pageNumber: 2, pageSize: 20, totalCount: 47 } },
    { Value: { Items: items, Pagination: { PageNumber: 2, PageSize: 20, TotalCount: 47 } } },
    { value: items, pagination: { currentPage: 2, pageSize: 20, totalRecords: 47 } },
  ]) {
    const page = readPage(response, { pageNumber: 2, pageSize: 50 });
    assert.equal(page.pageNumber, 2);
    assert.equal(page.pageSize, 20);
    assert.equal(page.totalPages, 3);
    assert.equal(page.hasNextPage, true);
    assert.equal(page.items.length, 20);
  }
});

test("invalid page metadata falls back to the requested page and size", () => {
  for (const invalid of [0, -1, 1.5, "invalid", null]) {
    const page = readPage({ value: { items: [], pageNumber: invalid, pageSize: invalid } }, { pageNumber: 3, pageSize: 50 });
    assert.equal(page.pageNumber, 3);
    assert.equal(page.pageSize, 50);
  }
});

test("malformed pages, HTTP errors, failure envelopes and cancellation cannot appear as empty success", async () => {
  for (const fetchPage of [fetchAdminUsers, fetchShahkarLogs, fetchSmsLogs]) {
    globalThis.__adminFetch = async () => Response.json({ isSuccess: true, value: {} });
    await assert.rejects(fetchPage(), /معتبر نیست/);
    globalThis.__adminFetch = async () => Response.json({ error: { name: "عدم دسترسی" } }, { status: 401 });
    await assert.rejects(fetchPage(), /عدم دسترسی/);
    globalThis.__adminFetch = async () => Response.json({ isSuccess: false, value: [], error: { name: "خطای سرویس" } });
    await assert.rejects(fetchPage(), /خطای سرویس/);
    globalThis.__adminFetch = async () => { throw new DOMException("Cancelled", "AbortError"); };
    await assert.rejects(fetchPage(), { name: "AbortError" });
  }
});
