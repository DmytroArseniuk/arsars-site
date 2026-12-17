import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { callerIsAllowed, handleRequest, isValidInitData, readInitData } from "./index.js";

const TOKEN = "test-bot-token";
const NOW = 1_700_000_000;
const ALLOWED_USERS = "7,8";
const ALLOWED_CHAT = "-1001";

const CLIENT_SCRIPTS = [
  "state.js",
  "auth.js",
  "status.js",
  "api.js",
  "render.js",
  "editor.js",
  "batch.js",
  "drag.js",
  "nest.js",
  "rows.js",
  "toggle.js",
  "boot.js",
];

function clientSource() {
  return CLIENT_SCRIPTS.map((name) => readFileSync(new URL("../shopping-list/" + name, import.meta.url), "utf8")).join("\n");
}

function sign(fields, botToken = TOKEN) {
  const keys = Object.keys(fields).filter((key) => key !== "hash").sort();
  const dataCheck = keys.map((key) => `${key}=${fields[key]}`).join("\n");
  const secret = createHmac("sha256", "WebAppData").update(botToken).digest();
  const hash = createHmac("sha256", secret).update(dataCheck).digest("hex");
  return new URLSearchParams({ ...fields, hash }).toString();
}

function request(path, { method = "GET", headers = {}, body, initData } = {}) {
  const headersInit = { ...headers };
  if (initData) headersInit.Authorization = `tma ${initData}`;
  return new Request(`https://list.example${path}`, {
    method,
    headers: headersInit,
    body,
  });
}

function authed(path, options = {}) {
  const initData =
    options.initData ??
    sign({
      auth_date: String(Math.floor(Date.now() / 1000)),
      query_id: "q",
      user: JSON.stringify({ id: 7 }),
    });
  return request(path, { ...options, initData });
}

function createDb(seed = []) {
  const items = seed.map((row) => ({ ...row }));
  let nextId = items.reduce((max, row) => Math.max(max, row.id), 0) + 1;
  const state = { prepareCalls: 0, batchCalls: 0, failBatch: false, sql: [] };

  function apply(sql, args) {
    if (sql.includes("SET text =")) {
      const row = items.find((item) => item.id === args[4]);
      if (!row) return null;
      row.text = args[0];
      row.purchased = args[1];
      row.sort_order = args[2];
      row.parent_id = args[3];
      return { ...row };
    }
    if (sql.includes("WHERE parent_id")) {
      const purchased = args[0];
      const parentId = args[1];
      for (const item of items) {
        if (item.parent_id === parentId) item.purchased = purchased;
      }
      return null;
    }
    if (sql.includes("SET parent_id")) {
      const row = items.find((item) => item.id === args[1]);
      if (!row) return null;
      row.parent_id = args[0];
      return null;
    }
    if (sql.startsWith("SELECT")) {
      return items.find((item) => item.id === args[0]) || null;
    }
    if (sql.startsWith("INSERT")) {
      const maxOrder = items.reduce((max, row) => Math.max(max, row.sort_order), 0);
      const row = args.length >= 4
        ? {
          id: nextId,
          text: args[0],
          purchased: args[1],
          created_at: "2026-12-06 12:00:00",
          sort_order: args[2],
          parent_id: args[3],
        }
        : {
          id: nextId,
          text: args[0],
          purchased: 0,
          created_at: "2026-12-06 12:00:00",
          sort_order: maxOrder + 1,
          parent_id: null,
        };
      nextId += 1;
      items.push(row);
      return row;
    }
    if (sql.includes("SET purchased") && sql.includes("CASE")) {
      const row = items.find((item) => item.id === args[0]);
      if (!row) return null;
      if (row.purchased === 0) row.purchased = 1;
      else if (row.purchased === 1) row.purchased = 0;
      return { ...row };
    }
    if (sql.includes("SET purchased") && sql.includes("WHERE id")) {
      const row = items.find((item) => item.id === args[1]);
      if (!row) return null;
      row.purchased = args[0];
      return { ...row };
    }
    if (sql.startsWith("DELETE")) {
      const index = items.findIndex((item) => item.id === args[0]);
      if (index >= 0) items.splice(index, 1);
      return null;
    }
    if (sql.includes("SET sort_order")) {
      const row = items.find((item) => item.id === args[1]);
      if (row) row.sort_order = args[0];
      return null;
    }
    return null;
  }

  const db = {
    prepare(sql) {
      state.prepareCalls += 1;
      state.sql.push(sql);
      const statement = {
        args: [],
        bind(...args) {
          this.args = args;
          return this;
        },
        async all() {
          const results = items
            .map((row) => ({
              id: row.id,
              text: row.text,
              purchased: row.purchased,
              created_at: row.created_at,
              sort_order: row.sort_order,
              parent_id: row.parent_id ?? null,
            }))
            .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
          return { results };
        },
        async first() {
          const row = apply(sql, this.args);
          return row ? { ...row } : null;
        },
        async run() {
          const row = apply(sql, this.args);
          return { success: true, results: row && row.id != null ? [row] : [] };
        },
      };
      return statement;
    },
    async batch(statements) {
      state.batchCalls += 1;
      if (state.failBatch) throw new Error("batch failed");
      const out = [];
      for (const statement of statements) out.push(await statement.run());
      return out;
    },
    snapshot() {
      return items.map((row) => ({ ...row }));
    },
    state,
  };
  return db;
}

function envWith(db, token = TOKEN) {
  return {
    DB: db,
    BOT_TOKEN: token,
    ALLOWED_USER_IDS: ALLOWED_USERS,
    ALLOWED_CHAT_ID: ALLOWED_CHAT,
  };
}

test("GET / serves shopping-list.html without initData", async () => {
  const page = readFileSync(new URL("../shopping-list.html", import.meta.url), "utf8");
  const response = await handleRequest(request("/"), { DB: { prepare() { throw new Error("db"); } } });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /text\/html/);
  assert.equal(await response.text(), page);

  const config = JSON.parse(readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8"));
  assert.equal(config.d1_databases.length, 1);
  assert.equal(config.d1_databases[0].binding, "DB");
  assert.equal(config.d1_databases[0].database_name, "shopping-list");
  assert.equal(config.d1_databases[0].database_id, "b89470d6-ed97-474e-8f23-cbc548866994");
  assert.equal(config.main, "src/index.js");
  assert.equal(config.workers_dev, true);
  assert.deepEqual(config.routes, [
    { pattern: "keryx.arsars.com/shopping-list*", zone_name: "arsars.com" },
    { pattern: "keryx.arsars.com/api/*", zone_name: "arsars.com" },
    { pattern: "arsars.com/xmas*", zone_name: "arsars.com" },
  ]);

  const xmasHtml = readFileSync(new URL("../xmas.html", import.meta.url), "utf8");
  for (const path of ["/xmas", "/xmas/"]) {
    const xmas = await handleRequest(request(path), { DB: { prepare() { throw new Error("db"); } } });
    assert.equal(xmas.status, 200);
    assert.match(xmas.headers.get("content-type"), /text\/html/);
    assert.equal(await xmas.text(), xmasHtml);
    assert.match(xmasHtml, /Різдво в Берліні/);
  }

  for (const path of ["/shopping-list", "/shopping-list/"]) {
    const routed = await handleRequest(request(path), { DB: { prepare() { throw new Error("db"); } } });
    assert.equal(routed.status, 200);
    assert.match(routed.headers.get("content-type"), /text\/html/);
    assert.equal(await routed.text(), page);
  }

  for (const name of CLIENT_SCRIPTS) {
    const file = readFileSync(new URL("../shopping-list/" + name, import.meta.url), "utf8");
    const served = await handleRequest(request("/shopping-list/" + name), { DB: { prepare() { throw new Error("db"); } } });
    assert.equal(served.status, 200);
    assert.match(served.headers.get("content-type"), /javascript/);
    assert.equal(await served.text(), file);
    assert.match(page, new RegExp('src="/shopping-list/' + name + '"'));
  }
});

test("initData HMAC accepts a fresh payload and rejects bad ones", async () => {
  const fresh = sign({ auth_date: String(NOW - 86400), query_id: "q", user: "{\"id\":7}" });
  assert.equal(await isValidInitData(fresh, TOKEN, NOW), true);
  assert.equal(await isValidInitData(fresh, TOKEN, NOW - 86400), true);

  const stale = sign({ auth_date: String(NOW - 86401), query_id: "q" });
  assert.equal(await isValidInitData(stale, TOKEN, NOW), false);
  const ahead = sign({ auth_date: String(NOW + 86401), query_id: "q" });
  assert.equal(await isValidInitData(ahead, TOKEN, NOW), false);

  assert.equal(await isValidInitData("auth_date=1&query_id=q", TOKEN, NOW), false);
  const badHash = fresh.replace(/hash=[^&]+/, "hash=00");
  assert.equal(await isValidInitData(badHash, TOKEN, NOW), false);
  assert.equal(await isValidInitData(sign({ query_id: "q" }), TOKEN, NOW), false);
});

test("Authorization header wins over the initData query parameter", async () => {
  const good = sign({
    auth_date: String(Math.floor(Date.now() / 1000)),
    query_id: "header",
    user: JSON.stringify({ id: 7 }),
  });
  const headerRequest = new Request(`https://list.example/api/items?initData=not-valid`, {
    headers: { Authorization: `tma ${good}` },
  });
  assert.equal(readInitData(headerRequest), good);

  const raw = new Request("https://list.example/api/items", {
    headers: { Authorization: good },
  });
  assert.equal(readInitData(raw), good);

  const queryOnly = new Request(`https://list.example/api/items?initData=${encodeURIComponent(good)}`);
  assert.equal(readInitData(queryOnly), good);

  const db = createDb([]);
  const accepted = await handleRequest(headerRequest, envWith(db));
  assert.equal(accepted.status, 200);

  const rejectedDb = createDb([{ id: 1, text: "Secret", purchased: 0, created_at: "t", sort_order: 1 }]);
  const rejected = await handleRequest(
    new Request(`https://list.example/api/items?initData=${encodeURIComponent(good)}`, {
      headers: { Authorization: "tma not-a-valid-payload" },
    }),
    envWith(rejectedDb)
  );
  assert.equal(rejected.status, 401);
  assert.equal(await rejected.text(), "");
  assert.equal(rejectedDb.state.prepareCalls, 0);
});

test("allowlist parses comma-separated user ids and checks chat id only when present", async () => {
  const now = String(Math.floor(Date.now() / 1000));
  const db = createDb([{ id: 1, text: "Milk", purchased: 0, created_at: "t", sort_order: 1 }]);
  const env = envWith(db);

  const noChat = sign({ auth_date: now, user: JSON.stringify({ id: 8, first_name: "A" }) });
  assert.equal(callerIsAllowed(noChat, env), true);
  const open = await handleRequest(request("/api/items", { initData: noChat }), env);
  assert.equal(open.status, 200);

  const other = sign({ auth_date: now, user: JSON.stringify({ id: 9 }) });
  const deniedUser = await handleRequest(request("/api/items", { initData: other }), env);
  assert.equal(deniedUser.status, 401);
  assert.equal(await deniedUser.text(), "");
  assert.equal(db.state.prepareCalls, 1);

  const wrongChat = sign({
    auth_date: now,
    user: JSON.stringify({ id: 7 }),
    chat: JSON.stringify({ id: -1002, type: "supergroup" }),
  });
  const deniedChat = await handleRequest(request("/api/items", { initData: wrongChat }), env);
  assert.equal(deniedChat.status, 401);
  assert.equal(await deniedChat.text(), "");
  assert.equal(db.state.prepareCalls, 1);

  const rightChat = sign({
    auth_date: now,
    user: JSON.stringify({ id: 7 }),
    chat: JSON.stringify({ id: -1001, type: "group" }),
  });
  const allowedChat = await handleRequest(request("/api/items", { initData: rightChat }), env);
  assert.equal(allowedChat.status, 200);

  const spaced = { ...env, ALLOWED_USER_IDS: " 7, 8 " };
  const spacedOk = await handleRequest(request("/api/items", { initData: noChat }), spaced);
  assert.equal(spacedOk.status, 200);

  const missingList = await handleRequest(
    request("/api/items", { initData: noChat }),
    { ...env, ALLOWED_USER_IDS: "" }
  );
  assert.equal(missingList.status, 401);
  assert.equal(await missingList.text(), "");
});

test("failed validation is an empty 401 and does not touch D1", async () => {
  const paths = [
    ["GET", "/api/items"],
    ["POST", "/api/items"],
    ["POST", "/api/items/1/toggle"],
    ["DELETE", "/api/items/1"],
    ["POST", "/api/items/reorder"],
  ];
  for (const [method, path] of paths) {
    const db = createDb([{ id: 1, text: "Milk", purchased: 0, created_at: "t", sort_order: 1 }]);
    const response = await handleRequest(request(path, { method, body: method === "GET" ? undefined : "{}" }), envWith(db));
    assert.equal(response.status, 401, path);
    assert.equal(await response.text(), "", path);
    assert.equal(db.state.prepareCalls, 0, path);
    assert.deepEqual(db.snapshot(), [{ id: 1, text: "Milk", purchased: 0, created_at: "t", sort_order: 1 }]);
  }
});

test("list, add, toggle, delete, and reorder follow the spec", async () => {
  const db = createDb([
    { id: 2, text: "Later", purchased: 0, created_at: "t2", sort_order: 2 },
    { id: 1, text: "Earlier", purchased: 1, created_at: "t1", sort_order: 2 },
    { id: 3, text: "First", purchased: 0, created_at: "t3", sort_order: 1 },
  ]);
  const listed = await handleRequest(authed("/api/items"), envWith(db));
  assert.equal(listed.status, 200);
  const items = await listed.json();
  assert.deepEqual(items.map((item) => item.id), [3, 1, 2]);
  assert.deepEqual(Object.keys(items[0]).sort(), ["created_at", "id", "parent_id", "purchased", "sort_order", "text"]);
  assert.equal(items[0].parent_id, null);

  const created = await handleRequest(
    authed("/api/items", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "  Bread  " }),
    }),
    envWith(db)
  );
  assert.equal(created.status, 201);
  const row = await created.json();
  assert.equal(row.text, "Bread");
  assert.equal(row.purchased, 0);
  assert.equal(row.sort_order, 3);

  const beforeBlank = db.snapshot().length;
  const blank = await handleRequest(
    authed("/api/items", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "   " }),
    }),
    envWith(db)
  );
  assert.equal(blank.status, 201);
  const blankRow = await blank.json();
  assert.equal(blankRow.text, "");
  assert.equal(blankRow.parent_id, null);
  assert.equal(db.snapshot().filter((item) => item.text === "").length, 1);

  const missingText = await handleRequest(
    authed("/api/items", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    }),
    envWith(db)
  );
  assert.equal(missingText.status, 400);
  assert.equal(db.snapshot().length, beforeBlank + 1);

  const toggled = await handleRequest(authed("/api/items/3/toggle", { method: "POST" }), envWith(db));
  assert.equal(toggled.status, 200);
  assert.equal((await toggled.json()).purchased, 1);
  assert.equal(db.snapshot().find((item) => item.id === 3).text, "First");
  const cleared = await handleRequest(authed("/api/items/3/toggle", { method: "POST" }), envWith(db));
  assert.equal((await cleared.json()).purchased, 0);

  const missingToggle = await handleRequest(authed("/api/items/99/toggle", { method: "POST" }), envWith(db));
  assert.equal(missingToggle.status, 404);
  assert.equal(db.snapshot().some((item) => item.id === 99), false);

  await handleRequest(authed("/api/items/1", { method: "DELETE" }), envWith(db));
  assert.equal(db.snapshot().some((item) => item.id === 1), false);
  assert.equal(db.snapshot().some((item) => item.id === 2), true);
  const beforeMissingDelete = db.snapshot();
  await handleRequest(authed("/api/items/99", { method: "DELETE" }), envWith(db));
  assert.deepEqual(db.snapshot(), beforeMissingDelete);

  const beforeReorder = db.snapshot().map((item) => item.sort_order);
  db.state.batchCalls = 0;
  const swapped = await handleRequest(
    authed("/api/items/reorder", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify([
        { id: 2, sort_order: 5 },
        { id: 3, sort_order: 1 },
        { id: 50, sort_order: 9 },
      ]),
    }),
    envWith(db)
  );
  assert.equal(swapped.status, 200);
  assert.equal(db.state.batchCalls, 1);
  assert.equal(db.snapshot().find((item) => item.id === 2).sort_order, 5);
  assert.equal(db.snapshot().find((item) => item.id === 3).sort_order, 1);
  assert.equal(db.snapshot().some((item) => item.id === 50), false);

  const orderBeforeBadBody = db.snapshot().map((item) => [item.id, item.sort_order]);
  const notArray = await handleRequest(
    authed("/api/items/reorder", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: 2, sort_order: 1 }),
    }),
    envWith(db)
  );
  assert.equal(notArray.status, 400);
  assert.deepEqual(
    db.snapshot().map((item) => [item.id, item.sort_order]),
    orderBeforeBadBody
  );
  assert.equal(db.state.batchCalls, 1);

  db.state.failBatch = true;
  const orderBeforeFailure = db.snapshot().map((item) => [item.id, item.sort_order]);
  const failed = await handleRequest(
    authed("/api/items/reorder", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify([{ id: 2, sort_order: 100 }]),
    }),
    envWith(db)
  );
  assert.equal(failed.status, 500);
  assert.deepEqual(db.snapshot().map((item) => [item.id, item.sort_order]), orderBeforeFailure);
  assert.notDeepEqual(beforeReorder, orderBeforeFailure);

  const source = readFileSync(new URL("./index.js", import.meta.url), "utf8");
  assert.equal(/CREATE TABLE/i.test(source), false);
  assert.equal(/DROP TABLE/i.test(source), false);
  assert.match(source, /export default \{\s*async fetch\(request, env\)/);
});

test("page shows a done section, sends initData, and renders text only after success", async () => {
  const page = readFileSync(new URL("../shopping-list.html", import.meta.url), "utf8");
  const response = await handleRequest(request("/"), {});
  const html = await response.text();
  const source = clientSource();
  assert.equal(html, page);
  assert.match(html, /id="done-divider"/);
  assert.match(source, /\/api\/items\/batch/);
  assert.match(source, /headers\.Authorization = "tma "/);
  assert.match(source, /if \(!res\.ok\)/);
  assert.match(html, /telegram-web-app\.js/);
  assert.match(source, /tgWebAppData/);
  assert.match(html, /id="error"/);
  assert.match(source, /showError\(failureText\("save the list", res\.status\)\)/);
  const itemFn = source.indexOf("function renderItem(item)");
  const textAt = source.indexOf("span.textContent = item.text");
  const renderFn = source.indexOf("function render(items)");
  const successAt = source.indexOf("const items = await res.json()");
  const renderCall = source.indexOf("render(items);");
  const rejected = source.indexOf("if (!res.ok)");
  assert.ok(itemFn > 0 && textAt > itemFn && renderFn > textAt);
  assert.ok(rejected > 0 && successAt > rejected && renderCall > successAt);
  assert.equal(html.includes(">Milk<"), false);
  assert.equal(source.includes("if (!chooseParent(li))"), false);
  assert.match(source, /function parentForNest\(li\)/);
  assert.match(source, /return 0;/);
  const toggleAt = source.indexOf("function toggleItem(id)");
  const toggleSrc = source.slice(toggleAt, source.indexOf("async function deleteItem", toggleAt));
  assert.match(toggleSrc, /requestAnimationFrame/);
  assert.match(toggleSrc, /applyCheckSpan/);
  assert.match(toggleSrc, /if \(!nestedRow\(li\)\)/);
  assert.match(toggleSrc, /spanLock/);
  assert.match(toggleSrc, /purchased: nowDone \? 1 : 0/);
  const spanSrc = source.slice(source.indexOf("function applyCheckSpan"), toggleAt);
  assert.match(spanSrc, /divider\.hidden = !items\.some\(isDone\)/);
  assert.equal(toggleSrc.split('op: "toggle"').length, 2);
});

test("parent_id is null on add, rejects a bad parent, and a parent check completes children", async () => {
  const db = createDb([
    { id: 1, text: "Parent", purchased: 0, created_at: "t", sort_order: 1, parent_id: null },
    { id: 2, text: "Child", purchased: 0, created_at: "t", sort_order: 2, parent_id: null },
    { id: 3, text: "Nested", purchased: 0, created_at: "t", sort_order: 3, parent_id: 2 },
  ]);

  const created = await handleRequest(
    authed("/api/items", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "Milk" }),
    }),
    envWith(db)
  );
  assert.equal((await created.json()).parent_id, null);

  const self = await handleRequest(
    authed("/api/items/1/parent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ parent_id: 1 }),
    }),
    envWith(db)
  );
  assert.equal(self.status, 400);
  assert.equal(db.snapshot().find((item) => item.id === 1).parent_id, null);

  const childParent = await handleRequest(
    authed("/api/items/1/parent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ parent_id: 3 }),
    }),
    envWith(db)
  );
  assert.equal(childParent.status, 400);
  assert.equal(db.snapshot().find((item) => item.id === 1).parent_id, null);

  const assigned = await handleRequest(
    authed("/api/items/2/parent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ parent_id: 1 }),
    }),
    envWith(db)
  );
  assert.equal(assigned.status, 200);
  assert.equal(db.snapshot().find((item) => item.id === 2).parent_id, 1);

  const toggled = await handleRequest(authed("/api/items/1/toggle", { method: "POST" }), envWith(db));
  assert.equal(toggled.status, 200);
  assert.equal(db.snapshot().find((item) => item.id === 1).purchased, 1);
  assert.equal(db.snapshot().find((item) => item.id === 2).purchased, 1);
  assert.equal(db.snapshot().find((item) => item.id === 3).purchased, 1);

  const cleared = await handleRequest(authed("/api/items/1/toggle", { method: "POST" }), envWith(db));
  assert.equal((await cleared.json()).purchased, 0);
  assert.equal(db.snapshot().find((item) => item.id === 1).purchased, 0);
  assert.equal(db.snapshot().find((item) => item.id === 2).purchased, 0);
  assert.equal(db.snapshot().find((item) => item.id === 3).purchased, 0);
});

test("toggle stops at the next top-level item", async () => {
  const db = createDb([
    { id: 1, text: "A", purchased: 0, created_at: "t", sort_order: 1, parent_id: null },
    { id: 2, text: "B", purchased: 0, created_at: "t", sort_order: 2, parent_id: 1 },
    { id: 3, text: "C", purchased: 0, created_at: "t", sort_order: 3, parent_id: 1 },
    { id: 4, text: "D", purchased: 0, created_at: "t", sort_order: 4, parent_id: null },
    { id: 5, text: "E", purchased: 0, created_at: "t", sort_order: 5, parent_id: 1 },
  ]);
  const toggled = await handleRequest(authed("/api/items/1/toggle", { method: "POST" }), envWith(db));
  assert.equal(toggled.status, 200);
  assert.equal(db.snapshot().find((item) => item.id === 1).purchased, 1);
  assert.equal(db.snapshot().find((item) => item.id === 2).purchased, 1);
  assert.equal(db.snapshot().find((item) => item.id === 3).purchased, 1);
  assert.equal(db.snapshot().find((item) => item.id === 4).purchased, 0);
  assert.equal(db.snapshot().find((item) => item.id === 5).purchased, 0);

  const cleared = await handleRequest(authed("/api/items/1/toggle", { method: "POST" }), envWith(db));
  assert.equal((await cleared.json()).purchased, 0);
  assert.equal(db.snapshot().every((item) => item.purchased === 0), true);

  const nested = await handleRequest(authed("/api/items/2/toggle", { method: "POST" }), envWith(db));
  assert.equal(nested.status, 200);
  assert.equal(db.snapshot().find((item) => item.id === 2).purchased, 1);
  assert.equal(db.snapshot().find((item) => item.id === 3).purchased, 0);
  assert.equal(db.snapshot().find((item) => item.id === 1).purchased, 0);

  const batchDb = createDb([
    { id: 1, text: "A", purchased: 0, created_at: "t", sort_order: 1, parent_id: null },
    { id: 2, text: "B", purchased: 0, created_at: "t", sort_order: 2, parent_id: 1 },
    { id: 3, text: "C", purchased: 0, created_at: "t", sort_order: 3, parent_id: 1 },
  ]);
  const nestedBatch = await handleRequest(
    authed("/api/items/batch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ actions: [{ op: "toggle", id: 2, purchased: 1 }] }),
    }),
    envWith(batchDb)
  );
  assert.equal(nestedBatch.status, 200);
  assert.equal(batchDb.snapshot().find((item) => item.id === 2).purchased, 1);
  assert.equal(batchDb.snapshot().find((item) => item.id === 3).purchased, 0);
  assert.equal(batchDb.snapshot().find((item) => item.id === 1).purchased, 0);
});

test("batch applies add, toggle, and parent in one request and rejects a bad action", async () => {
  const db = createDb([
    { id: 1, text: "A", purchased: 0, created_at: "t", sort_order: 1, parent_id: null },
    { id: 2, text: "B", purchased: 0, created_at: "t", sort_order: 2, parent_id: 1 },
    { id: 3, text: "C", purchased: 0, created_at: "t", sort_order: 3, parent_id: 1 },
    { id: 4, text: "D", purchased: 0, created_at: "t", sort_order: 4, parent_id: null },
    { id: 5, text: "E", purchased: 0, created_at: "t", sort_order: 5, parent_id: 1 },
  ]);
  const denied = await handleRequest(
    request("/api/items/batch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ actions: [{ op: "toggle", id: 1 }] }),
    }),
    envWith(db)
  );
  assert.equal(denied.status, 401);
  assert.equal(await denied.text(), "");
  assert.equal(db.state.prepareCalls, 0);

  const toggled = await handleRequest(
    authed("/api/items/batch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ actions: [{ op: "toggle", id: 1 }] }),
    }),
    envWith(db)
  );
  assert.equal(toggled.status, 200);
  assert.equal(db.snapshot().find((item) => item.id === 1).purchased, 1);
  assert.equal(db.snapshot().find((item) => item.id === 2).purchased, 1);
  assert.equal(db.snapshot().find((item) => item.id === 3).purchased, 1);
  assert.equal(db.snapshot().find((item) => item.id === 4).purchased, 0);
  assert.equal(db.snapshot().find((item) => item.id === 5).purchased, 0);

  const beforeBad = db.snapshot();
  const bad = await handleRequest(
    authed("/api/items/batch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        actions: [
          { op: "add", client_id: "c9", text: "Nope" },
          { op: "nope" },
        ],
      }),
    }),
    envWith(db)
  );
  assert.equal(bad.status, 400);
  assert.deepEqual(db.snapshot(), beforeBad);

  const saved = await handleRequest(
    authed("/api/items/batch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        actions: [
          { op: "add", client_id: "c1", text: " Milk " },
          { op: "toggle", id: "c1" },
          { op: "parent", id: "c1", parent_id: null },
          { op: "delete", id: 5 },
        ],
      }),
    }),
    envWith(db)
  );
  assert.equal(saved.status, 200);
  const ids = (await saved.json()).ids;
  assert.equal(typeof ids.c1, "number");
  const created = db.snapshot().find((item) => item.id === ids.c1);
  assert.equal(created.text, "Milk");
  assert.equal(created.purchased, 1);
  assert.equal(created.parent_id, null);
  assert.equal(db.snapshot().some((item) => item.id === 5), false);
});

test("parent_id 0 nests the first row and stays inside the checkbox span", async () => {
  const db = createDb([
    { id: 1, text: "A", purchased: 0, created_at: "t", sort_order: 1, parent_id: null },
    { id: 2, text: "B", purchased: 0, created_at: "t", sort_order: 2, parent_id: null },
    { id: 3, text: "C", purchased: 0, created_at: "t", sort_order: 3, parent_id: null },
    { id: 4, text: "D", purchased: 0, created_at: "t", sort_order: 4, parent_id: null },
  ]);
  const first = await handleRequest(
    authed("/api/items/1/parent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ parent_id: 0 }),
    }),
    envWith(db)
  );
  assert.equal(first.status, 200);
  assert.equal(db.snapshot().find((item) => item.id === 1).parent_id, 0);

  const cleared = await handleRequest(
    authed("/api/items/1/parent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ parent_id: null }),
    }),
    envWith(db)
  );
  assert.equal(cleared.status, 200);

  const batched = await handleRequest(
    authed("/api/items/batch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        actions: [
          { op: "parent", id: 2, parent_id: 0 },
          { op: "parent", id: 3, parent_id: 0 },
          { op: "add", client_id: "c1", text: "Top", parent_id: 0 },
        ],
      }),
    }),
    envWith(db)
  );
  assert.equal(batched.status, 200);
  assert.equal(db.snapshot().find((item) => item.id === 2).parent_id, 0);
  assert.equal(db.snapshot().find((item) => item.id === 3).parent_id, 0);
  const ids = (await batched.json()).ids;
  assert.equal(db.snapshot().find((item) => item.id === ids.c1).parent_id, 0);

  const toggled = await handleRequest(authed("/api/items/1/toggle", { method: "POST" }), envWith(db));
  assert.equal(toggled.status, 200);
  const bought = db.snapshot();
  assert.equal(bought.find((item) => item.id === 1).purchased, 1);
  assert.equal(bought.find((item) => item.id === 2).purchased, 1);
  assert.equal(bought.find((item) => item.id === 3).purchased, 1);
  assert.equal(bought.find((item) => item.id === 4).purchased, 0);
  assert.equal(bought.find((item) => item.id === ids.c1).purchased, 0);
});

test("a repeated purchased value stays set and does not cross into Done", async () => {
  const db = createDb([
    { id: 1, text: "H", purchased: 0, created_at: "t", sort_order: 1, parent_id: null },
    { id: 2, text: "N", purchased: 0, created_at: "t", sort_order: 2, parent_id: 1 },
    { id: 3, text: "D", purchased: 1, created_at: "t", sort_order: 1, parent_id: 1 },
  ]);
  const saved = await handleRequest(
    authed("/api/items/batch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        actions: [
          { op: "toggle", id: 1, purchased: 1 },
          { op: "toggle", id: 2, purchased: 1 },
          { op: "toggle", id: 1, purchased: 1 },
        ],
      }),
    }),
    envWith(db)
  );
  assert.equal(saved.status, 200);
  assert.equal(db.snapshot().find((item) => item.id === 1).purchased, 1);
  assert.equal(db.snapshot().find((item) => item.id === 2).purchased, 1);
  assert.equal(db.snapshot().find((item) => item.id === 3).purchased, 1);

  const open = createDb([
    { id: 1, text: "H", purchased: 0, created_at: "t", sort_order: 1, parent_id: null },
    { id: 2, text: "N", purchased: 0, created_at: "t", sort_order: 2, parent_id: 1 },
    { id: 3, text: "D", purchased: 1, created_at: "t", sort_order: 1, parent_id: 1 },
  ]);
  const held = await handleRequest(
    authed("/api/items/batch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        actions: [{ op: "toggle", id: 1, purchased: 0 }],
      }),
    }),
    envWith(open)
  );
  assert.equal(held.status, 200);
  assert.equal(open.snapshot().find((item) => item.id === 1).purchased, 0);
  assert.equal(open.snapshot().find((item) => item.id === 2).purchased, 0);
  assert.equal(open.snapshot().find((item) => item.id === 3).purchased, 1);
});

const BOT_API = "bot-api-test-token";

function botEnv(db, extra = {}) {
  return { ...envWith(db), BOT_API_TOKEN: BOT_API, ...extra };
}

function botCall(path, options = {}) {
  return request(path, {
    ...options,
    headers: { Authorization: `Bearer ${BOT_API}`, ...(options.headers || {}) },
  });
}

test("bot API token is scoped to item routes and cannot use Telegram auth", async () => {
  const seed = [{ id: 1, text: "Milk", purchased: 0, created_at: "t", sort_order: 1, parent_id: null }];
  const db = createDb(seed.map((row) => ({ ...row })));
  const listed = await handleRequest(botCall("/api/bot/items"), botEnv(db));
  assert.equal(listed.status, 200);
  assert.equal((await listed.json())[0].text, "Milk");

  const added = await handleRequest(
    botCall("/api/bot/items", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "Bread" }),
    }),
    botEnv(db)
  );
  assert.equal(added.status, 201);
  assert.equal((await added.json()).parent_id, null);

  const toggled = await handleRequest(botCall("/api/bot/items/1/toggle", { method: "POST" }), botEnv(db));
  assert.equal(toggled.status, 200);
  assert.equal(db.snapshot().find((item) => item.id === 1).purchased, 1);

  const parented = await handleRequest(
    botCall("/api/bot/items/2/parent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ parent_id: 0 }),
    }),
    botEnv(db)
  );
  assert.equal(parented.status, 200);
  assert.equal(db.snapshot().find((item) => item.id === 2).parent_id, 0);

  const reordered = await handleRequest(
    botCall("/api/bot/items/reorder", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify([{ id: 1, sort_order: 2 }, { id: 2, sort_order: 1 }]),
    }),
    botEnv(db)
  );
  assert.equal(reordered.status, 200);
  assert.equal(db.snapshot().find((item) => item.id === 2).sort_order, 1);

  const removed = await handleRequest(botCall("/api/bot/items/2", { method: "DELETE" }), botEnv(db));
  assert.equal(removed.status, 200);
  assert.equal(db.snapshot().some((item) => item.id === 2), false);

  const denied = createDb(seed.map((row) => ({ ...row })));
  const cases = [
    [botCall("/api/bot/items"), botEnv(denied, { BOT_API_TOKEN: undefined })],
    [botCall("/api/bot/items"), envWith(denied)],
    [request("/api/bot/items", { headers: { Authorization: `Bearer ${TOKEN}` } }), botEnv(denied)],
    [request("/api/bot/items", { headers: { Authorization: `Bearer ${BOT_API}` } }), botEnv(denied, { BOT_API_TOKEN: TOKEN, BOT_TOKEN: TOKEN })],
    [request("/api/bot/items", { headers: { Authorization: "Bearer wrong" } }), botEnv(denied)],
    [authed("/api/bot/items"), botEnv(denied)],
    [request("/api/items", { headers: { Authorization: `Bearer ${BOT_API}` } }), botEnv(denied)],
  ];
  for (const [req, env] of cases) {
    const response = await handleRequest(req, env);
    assert.equal(response.status, 401);
    assert.equal(await response.text(), "");
  }
  assert.equal(denied.state.prepareCalls, 0);
  assert.deepEqual(denied.snapshot(), seed);

  const source = readFileSync(new URL("./index.js", import.meta.url), "utf8");
  const config = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
  assert.equal(source.includes("sendMessage"), false);
  assert.equal(source.includes("editMessage"), false);
  assert.equal(source.includes(BOT_API), false);
  assert.equal(config.includes("BOT_API_TOKEN"), false);
});
