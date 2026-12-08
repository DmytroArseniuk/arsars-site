# Tasks

## 1. Worker page

- [x] 1.1 Add a Wrangler `Text` rule for `**/*.html` and `src/index.js` with `export default { async fetch(request, env) }` that serves the imported `shopping-list.html` for `GET /` without initData. Verify with `node --test` that `GET /` is status 200, the body equals `shopping-list.html`, and `wrangler.jsonc` still binds `DB` to database `shopping-list` id `b89470d6-ed97-474e-8f23-cbc548866994`.

## 2. Telegram initData

- [x] 2.1 Accept initData from a non-empty `Authorization` header (`tma` plus a space, or the raw value) and otherwise from the `initData` query parameter. Validate it with Web Crypto HMAC-SHA256 (data-check string, key `WebAppData`, `BOT_TOKEN`) and reject `auth_date` more than 86400 seconds from now. Verify with `node --test` that a matching payload at exactly 86400 seconds is accepted, a header wins over the query, and a missing hash, a bad hash, and a payload 86401 seconds away are rejected.
- [x] 2.2 Return HTTP 401 with an empty body and do not call D1 when validation fails on any `/api/*` route. Verify with `node --test` that `GET /api/items`, `POST /api/items`, `POST /api/items/1/toggle`, `DELETE /api/items/1`, and `POST /api/items/reorder` each return an empty 401 and that a fake `DB.prepare` is not called.

## 3. Item API

- [x] 3.1 Implement list, add, toggle, delete, and reorder on `env.DB` using the SQL in `design.md` (sort order, trim, `purchased` 0 or 1, one `DB.batch` for reorder, no `CREATE TABLE` or `DROP TABLE`). Verify with `node --test` on a fake D1 that list order, `max+1`, blank text, toggle, delete, a single reorder batch, an unknown reorder id, and a non-array reorder body match the shopping-list spec.

## 4. Shopping-list page

- [x] 4.1 Update `shopping-list.html` so items with `purchased` 1 render below a divider, drag-and-drop inside a section posts `POST /api/items/reorder`, and every API call sends `Authorization: tma <initData>`. Verify with `node --test` that the served HTML contains the done-section divider, the reorder request, and the `Authorization` header, and that item text is rendered only from a successful list response.

## 5. Remote D1

- [x] 5.1 On remote D1 database `shopping-list`, add `sort_order INTEGER NOT NULL DEFAULT 0` when the column is missing, then backfill sequential values from 1 in current `sort_order`, then `id`, order. If the column already exists, skip the `ALTER` and still backfill. Verify with `PRAGMA table_info(items)` and a row read that `sort_order` exists, values are 1..n in that order, and `items` was not dropped. Do not deploy, commit, or push.

## Workflow follow-up

- Review the change, then archive it. Do not deploy, commit, or push as part of this change.
