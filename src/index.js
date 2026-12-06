import shoppingListPage from "../shopping-list.html";

const encoder = new TextEncoder();

const LIST_SQL =
  "SELECT id, text, purchased, created_at, sort_order FROM items ORDER BY sort_order ASC, id ASC";

const ADD_SQL =
  "INSERT INTO items (text, purchased, sort_order) VALUES (?1, 0, COALESCE((SELECT MAX(sort_order) FROM items), 0) + 1) RETURNING id, text, purchased, created_at, sort_order";

const TOGGLE_SQL =
  "UPDATE items SET purchased = CASE purchased WHEN 0 THEN 1 WHEN 1 THEN 0 ELSE purchased END WHERE id = ?1 RETURNING id, text, purchased, created_at, sort_order";

const DELETE_SQL = "DELETE FROM items WHERE id = ?1";

const REORDER_SQL = "UPDATE items SET sort_order = ?1 WHERE id = ?2";

export function readInitData(request) {
  const header = request.headers.get("Authorization");
  if (header && header.trim() !== "") {
    const trimmed = header.trim();
    if (trimmed.startsWith("tma ")) return trimmed.slice(4);
    return trimmed;
  }
  return new URL(request.url).searchParams.get("initData");
}

function timingSafeEqual(left, right) {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) {
    diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return diff === 0;
}

async function hmacSha256(keyBytes, messageBytes) {
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, messageBytes));
}

function toHex(bytes) {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function isValidInitData(initData, botToken, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!initData || !botToken) return false;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  const authDateRaw = params.get("auth_date");
  if (!hash || authDateRaw === null || !/^\d+$/.test(authDateRaw)) return false;
  const authDate = Number(authDateRaw);
  if (Math.abs(nowSeconds - authDate) > 86400) return false;

  const pairs = [];
  for (const [key, value] of params.entries()) {
    if (key !== "hash") pairs.push([key, value]);
  }
  pairs.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const dataCheckString = pairs.map(([key, value]) => `${key}=${value}`).join("\n");
  const secret = await hmacSha256(encoder.encode("WebAppData"), encoder.encode(botToken));
  const signature = await hmacSha256(secret, encoder.encode(dataCheckString));
  return timingSafeEqual(toHex(signature), hash.toLowerCase());
}

function allowedUserIds(value) {
  if (typeof value !== "string") return null;
  const ids = value
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part !== "");
  return ids.length > 0 ? ids : null;
}

function fieldId(raw) {
  if (typeof raw !== "string" || raw === "") return null;
  const match = /(?:^|[{,])\s*"id"\s*:\s*"?(-?\d+)"?/.exec(raw);
  return match ? match[1] : null;
}

export function callerIsAllowed(initData, env) {
  if (!initData || !env) return false;
  const allowed = allowedUserIds(env.ALLOWED_USER_IDS);
  if (!allowed) return false;
  const params = new URLSearchParams(initData);
  const userId = fieldId(params.get("user"));
  if (!userId || !allowed.includes(userId)) return false;
  const chatId = fieldId(params.get("chat"));
  if (chatId === null) return true;
  if (typeof env.ALLOWED_CHAT_ID !== "string") return false;
  return chatId === env.ALLOWED_CHAT_ID.trim();
}

function empty(status) {
  return new Response("", { status });
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function isInteger(value) {
  return Number.isInteger(value);
}

async function readJson(request) {
  try {
    return { ok: true, value: await request.json() };
  } catch {
    return { ok: false, value: null };
  }
}

export async function handleRequest(request, env, pageHtml = shoppingListPage) {
  const url = new URL(request.url);
  const { pathname } = url;

  if (
    request.method === "GET" &&
    (pathname === "/" || pathname === "/shopping-list" || pathname === "/shopping-list/")
  ) {
    return new Response(pageHtml, {
      status: 200,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }

  if (pathname === "/api" || pathname.startsWith("/api/")) {
    const initData = readInitData(request);
    const signatureOk = await isValidInitData(initData, env && env.BOT_TOKEN);
    if (!signatureOk || !callerIsAllowed(initData, env)) return empty(401);

    if (request.method === "GET" && pathname === "/api/items") {
      const result = await env.DB.prepare(LIST_SQL).all();
      return json(result.results ?? []);
    }

    if (request.method === "POST" && pathname === "/api/items") {
      const body = await readJson(request);
      const text = body.ok && typeof body.value?.text === "string" ? body.value.text.trim() : "";
      if (!text) return empty(400);
      const row = await env.DB.prepare(ADD_SQL).bind(text).first();
      return json(row, 201);
    }

    if (request.method === "POST" && pathname === "/api/items/reorder") {
      const body = await readJson(request);
      const pairs = body.value;
      if (!body.ok || !Array.isArray(pairs)) return empty(400);
      if (pairs.some((item) => !item || !isInteger(item.id) || !isInteger(item.sort_order))) {
        return empty(400);
      }
      if (pairs.length === 0) return empty(200);
      try {
        await env.DB.batch(pairs.map((item) => env.DB.prepare(REORDER_SQL).bind(item.sort_order, item.id)));
      } catch {
        return empty(500);
      }
      return empty(200);
    }

    const toggle = pathname.match(/^\/api\/items\/(\d+)\/toggle$/);
    if (request.method === "POST" && toggle) {
      const row = await env.DB.prepare(TOGGLE_SQL).bind(Number(toggle[1])).first();
      if (!row) return empty(404);
      return json(row);
    }

    const item = pathname.match(/^\/api\/items\/(\d+)$/);
    if (request.method === "DELETE" && item) {
      await env.DB.prepare(DELETE_SQL).bind(Number(item[1])).run();
      return empty(200);
    }

    return empty(404);
  }

  return empty(404);
}

export default {
  async fetch(request, env) {
    return handleRequest(request, env, shoppingListPage);
  },
};
