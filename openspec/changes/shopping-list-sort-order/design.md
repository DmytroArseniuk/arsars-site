# Design

## Context

See proposal.md for why this change exists. `openspec/specs/` has no published capabilities. An older in-flight change, `telegram-group-shopping-list`, stays untouched and is not the contract for this work.

Observed in the repo today:

- `wrangler.jsonc` names the Worker `shopping-list-worker`, sets `main` to `src/index.js`, and binds `DB` to D1 `shopping-list` (`b89470d6-ed97-474e-8f23-cbc548866994`).
- `shopping-list.html` calls `GET /api/items`, `POST /api/items`, `DELETE /api/items/:id`, and `POST /api/items/:id/toggle`. It renders one list, does not send initData, and has no divider or drag-and-drop.
- `src/index.js` does not exist. `index.html` is a separate greeting page.
- There is no `package.json`. The Worker must stay dependency-free.

## Goals / Non-Goals

**Goals:**

- One Worker module, `src/index.js`, shape `export default { async fetch(request, env) }`, that serves `shopping-list.html` and implements the shopping-list spec.
- Validate Telegram initData with Web Crypto before any D1 call on `/api/*`.
- Add and backfill remote `sort_order` without dropping `items`.

**Non-Goals:**

- `getChatMember`, group chat id, topic button, or a blank page until membership succeeds.
- Deploy, commit, or push.
- Editing `openspec/changes/telegram-group-shopping-list/` or replacing `index.html`.
- Creating the `items` table or adding an npm dependency.

## Decisions

### Keep the existing Wrangler binding and add a text rule for the page

`DB`, database name `shopping-list`, and database id stay as they are in `wrangler.jsonc`. `BOT_TOKEN` is an environment secret, not a config key.

`GET /` responds with the bytes of `shopping-list.html`. Wrangler bundles that file with a `Text` rule (`**/*.html`) and `src/index.js` imports it. A second copy of the markup inside the Worker would drift from the file.

Alternative: an assets directory pointed at the repo root. Rejected. Requests could be served for files other than the shopping-list page.

Alternative: inline the HTML string in `src/index.js`. Rejected. The spec says `GET /` returns the `shopping-list.html` document.

### Routes

Auth runs first for every path under `/api/`. Failure is HTTP 401, empty body, and no `env.DB` use. `GET /` does not check initData.

| Method and path | Behavior |
| --- | --- |
| `GET /` | `shopping-list.html` |
| `GET /api/items` | JSON array, `ORDER BY sort_order ASC, id ASC` |
| `POST /api/items` | Insert trimmed text |
| `POST /api/items/reorder` | One `env.DB.batch` transaction |
| `POST /api/items/:id/toggle` | Flip 0 and 1 |
| `DELETE /api/items/:id` | Delete that id |

`reorder` is matched before `:id`. SQL uses bound parameters only. No `CREATE TABLE` and no `DROP TABLE`.

Add:

```sql
INSERT INTO items (text, purchased, sort_order)
VALUES (?1, 0, COALESCE((SELECT MAX(sort_order) FROM items), 0) + 1)
```

Toggle:

```sql
UPDATE items
SET purchased = CASE purchased WHEN 0 THEN 1 WHEN 1 THEN 0 ELSE purchased END
WHERE id = ?1
```

Reorder: one `UPDATE items SET sort_order = ?1 WHERE id = ?2` per array element, submitted together with `env.DB.batch`, which D1 runs as a single transaction. An id that matches no row updates nothing and inserts nothing. A body that is not an array of integer `id` and integer `sort_order` writes nothing.

Blank text returns 400 and writes nothing. The spec does not fix success status bodies beyond the list JSON and the empty 401; successful mutations may return the stored JSON row or an empty 200.

### initData

Header first. If `Authorization` is non-empty, a leading `tma ` is stripped and the rest is initData; any other non-empty value is initData as a whole. Otherwise the `initData` query parameter is used.

Validation follows Telegram's Mini App check, implemented with `crypto.subtle`:

1. Parse with `URLSearchParams` (one decode). Reject a missing `hash` or a non-integer `auth_date`.
2. Reject when `abs(now - auth_date) > 86400`.
3. Data-check string: every remaining field, sorted by key, `key=value`, joined with `\n`.
4. `secret = HMAC_SHA256(key "WebAppData", message bot token)`.
5. Accept only when hex `HMAC_SHA256(key secret, message data-check string)` equals `hash`.

A missing `BOT_TOKEN` fails closed with 401. Comparison of the hex digest is constant-time. The page sends `Authorization: tma <Telegram.WebApp.initData>` on every API call. Outside Telegram the header is omitted and the API returns 401, so the page shows no item text.

Alternative: query-parameter only. Rejected. The spec accepts either source, and the header avoids putting initData on the page URL.

### Page sections and drag-and-drop

`shopping-list.html` keeps the existing add, checkbox, and delete controls. Render splits the JSON array into `purchased` 0 and `purchased` 1. The done list and its divider are shown only when at least one purchased item exists. Each section is ordered by `sort_order`, then `id`.

Rows are draggable only within their own list. On drop, the page posts `{id, sort_order}` for that section, using position starting at 1, then reloads. A drop aimed at the other section is ignored, so `purchased` does not change.

### Remote migration

Run from this repo, remote only:

1. `PRAGMA table_info(items)`. If `sort_order` is absent, run `ALTER TABLE items ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0`. If the column is present, skip that `ALTER`.
2. Always backfill:

```sql
UPDATE items
SET sort_order = (
  SELECT COUNT(*)
  FROM items AS earlier
  WHERE earlier.sort_order < items.sort_order
     OR (earlier.sort_order = items.sort_order AND earlier.id <= items.id)
)
```

That assigns 1..n in current `sort_order`, then `id`, order. Do not issue `DROP`.

## Risks / Trade-offs

- [Header and query both carry initData] → The header wins, matching the spec. The page uses the header only.
- [Overlapping `sort_order` values across the open and done sections] → Display groups by `purchased` first. `MAX(sort_order) + 1` still appends a new item.
- [`env.DB.batch` is the transaction] → An empty reorder array performs no batch and writes nothing. A thrown batch leaves the previous `sort_order` values in place.
- [Remote `ALTER` fails for a reason other than an existing column] → Do not backfill on that failure, and do not drop or recreate the table.
- [Bot token in the Worker] → `env.BOT_TOKEN` only. Wrong or absent token fails closed with an empty 401.
- [In-flight change describes a different API] → This design does not implement that change and does not edit its files.

## Migration Plan

1. Add `src/index.js`, the Wrangler text rule, and the page updates. Do not deploy.
2. Add the remote column when it is missing, then backfill. Rollback of the column is not required for this change; do not drop `items` to undo it.
3. `index.html` stays in place. Stopping use of the Worker leaves the greeting page and the existing rows.

## Open Questions

None. The proposal records the transport, the 24-hour window, and the backfill order.
