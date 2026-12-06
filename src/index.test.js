import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { callerIsAllowed, handleRequest, isValidInitData, readInitData } from "./index.js";

const TOKEN = "test-bot-token";
const NOW = 1_700_000_000;
const ALLOWED_USERS = "7,8";
const ALLOWED_CHAT = "-1001";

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
    if (sql.startsWith("INSERT")) {
      const maxOrder = items.reduce((max, row) => Math.max(max, row.sort_order), 0);
      const row = {
        id: nextId,
        text: args[0],
        purchased: 0,
        created_at: "2026-12-06 12:00:00",
        sort_order: maxOrder + 1,
      };
      nextId += 1;
      items.push(row);
      return row;
    }
    if (sql.includes("SET purchased")) {
      const row = items.find((item) => item.id === args[0]);
      if (!row) return null;
      if (row.purchased === 0) row.purchased = 1;
      else if (row.purchased === 1) row.purchased = 0;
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
            .map((row) => ({ ...row }))
            .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
          return { results };
        },
        async first() {
          const row = apply(sql, this.args);
          return row ? { ...row } : null;
        },
        async run() {
          apply(sql, this.args);
          return { success: true };
        },
      };
      return statement;
    },
    async batch(statements) {
      state.batchCalls += 1;
      if (state.failBatch) throw new Error("batch failed");
      for (const statement of statements) {
        await statement.run();
      }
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
  ]);

  for (const path of ["/shopping-list", "/shopping-list/"]) {
    const routed = await handleRequest(request(path), { DB: { prepare() { throw new Error("db"); } } });
    assert.equal(routed.status, 200);
    assert.match(routed.headers.get("content-type"), /text\/html/);
    assert.equal(await routed.text(), page);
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
  assert.deepEqual(Object.keys(items[0]).sort(), ["created_at", "id", "purchased", "sort_order", "text"]);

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

  const blank = await handleRequest(
    authed("/api/items", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "   " }),
    }),
    envWith(db)
  );
  assert.equal(blank.status, 400);
  assert.equal(db.snapshot().some((item) => item.text.trim() === ""), false);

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
  assert.equal(html, page);
  assert.match(html, /id="done-divider"/);
  assert.match(html, /\/api\/items\/reorder/);
  assert.match(html, /headers\.Authorization = "tma "/);
  assert.match(html, /if \(!res\.ok\)/);
  assert.match(html, /telegram-web-app\.js/);
  assert.match(html, /tgWebAppData/);
  assert.match(html, /id="error"/);
  assert.match(html, /showError\(failureText\("add the item", res\.status\)\)/);
  const itemFn = html.indexOf("function renderItem(item)");
  const textAt = html.indexOf("span.textContent = item.text");
  const renderFn = html.indexOf("function render(items)");
  const successAt = html.indexOf("const items = await res.json()");
  const renderCall = html.indexOf("render(items);");
  const rejected = html.indexOf("if (!res.ok)");
  assert.ok(itemFn > 0 && textAt > itemFn && renderFn > textAt);
  assert.ok(rejected > 0 && successAt > rejected && renderCall > successAt);
  assert.equal(html.includes(">Milk<"), false);
});
