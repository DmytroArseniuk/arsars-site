import shoppingListPage from "../shopping-list.html";
import xmasPage from "../xmas.html";
import { empty, handleItems } from "./items.js";
import stateScript from "../shopping-list/state.js";
import authScript from "../shopping-list/auth.js";
import statusScript from "../shopping-list/status.js";
import apiScript from "../shopping-list/api.js";
import renderScript from "../shopping-list/render.js";
import editorScript from "../shopping-list/editor.js";
import batchScript from "../shopping-list/batch.js";
import dragScript from "../shopping-list/drag.js";
import nestScript from "../shopping-list/nest.js";
import rowsScript from "../shopping-list/rows.js";
import toggleScript from "../shopping-list/toggle.js";
import bootScript from "../shopping-list/boot.js";

const clientScripts = {
  "/shopping-list/state.js": stateScript,
  "/shopping-list/auth.js": authScript,
  "/shopping-list/status.js": statusScript,
  "/shopping-list/api.js": apiScript,
  "/shopping-list/render.js": renderScript,
  "/shopping-list/editor.js": editorScript,
  "/shopping-list/batch.js": batchScript,
  "/shopping-list/drag.js": dragScript,
  "/shopping-list/nest.js": nestScript,
  "/shopping-list/rows.js": rowsScript,
  "/shopping-list/toggle.js": toggleScript,
  "/shopping-list/boot.js": bootScript,
};

const encoder = new TextEncoder();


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

function botApiAuthorized(request, env) {
  if (!env || typeof env.BOT_API_TOKEN !== "string" || env.BOT_API_TOKEN === "") return false;
  if (typeof env.BOT_TOKEN === "string" && env.BOT_TOKEN !== "" && timingSafeEqual(env.BOT_API_TOKEN, env.BOT_TOKEN)) {
    return false;
  }
  const header = request.headers.get("Authorization");
  if (!header) return false;
  const match = /^Bearer ([^\s]+)$/.exec(header.trim());
  if (!match) return false;
  if (typeof env.BOT_TOKEN === "string" && env.BOT_TOKEN !== "" && timingSafeEqual(match[1], env.BOT_TOKEN)) {
    return false;
  }
  return timingSafeEqual(match[1], env.BOT_API_TOKEN);
}

function botItemPath(pathname) {
  if (pathname === "/api/bot") return "/api";
  return `/api/${pathname.slice("/api/bot/".length)}`;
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


export async function handleRequest(request, env, pageHtml = shoppingListPage) {
  const url = new URL(request.url);
  const { pathname } = url;

  if (request.method === "GET" && (pathname === "/xmas" || pathname === "/xmas/")) {
    return new Response(xmasPage, {
      status: 200,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }

  if (
    request.method === "GET" &&
    (pathname === "/" || pathname === "/shopping-list" || pathname === "/shopping-list/")
  ) {
    return new Response(pageHtml, {
      status: 200,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }

  if (request.method === "GET" && Object.prototype.hasOwnProperty.call(clientScripts, pathname)) {
    return new Response(clientScripts[pathname], {
      status: 200,
      headers: { "content-type": "text/javascript; charset=utf-8" },
    });
  }

  if (pathname === "/api/bot" || pathname.startsWith("/api/bot/")) {
    if (!botApiAuthorized(request, env)) return empty(401);
    const handled = await handleItems(request, env, botItemPath(pathname));
    return handled || empty(404);
  }

  if (pathname === "/api" || pathname.startsWith("/api/")) {
    const initData = readInitData(request);
    const signatureOk = await isValidInitData(initData, env && env.BOT_TOKEN);
    if (!signatureOk || !callerIsAllowed(initData, env)) return empty(401);
    const handled = await handleItems(request, env, pathname);
    return handled || empty(404);
  }

  return empty(404);
}

export default {
  async fetch(request, env) {
    return handleRequest(request, env, shoppingListPage);
  },
};
