# Proposal

## Why

The shopping-list Web App needs a stable manual order and a Telegram `initData` check before anyone can read or change items. The page already calls list, add, delete, and toggle, but nothing serves it, nothing stores `sort_order`, and nothing rejects a bad Telegram payload.

## What Changes

- Serve `shopping-list.html` from the Worker on `GET /`.
- Add list, add, toggle, delete, and reorder operations under `/api/items`. List order is `sort_order` ascending. New items start unpurchased with `sort_order` one past the current maximum. Reorder writes every supplied `{id, sort_order}` pair in one transaction.
- Require Telegram `initData` on every `/api/*` request, from the `Authorization` header or the `initData` query parameter. Validate it with `BOT_TOKEN` using Telegram's Web Crypto HMAC-SHA256 data-check. `auth_date` must be within 24 hours. Failure returns HTTP 401 with an empty body and does not touch D1.
- Show purchased items below a divider (the done section). Drag-and-drop reorder persists through `sort_order`.
- Add `sort_order` on the existing remote D1 table `items` and backfill sequential values. Do not drop the table.

Assumptions:

- The `Authorization` value is raw `initData`, or `tma` plus a space plus `initData`. The query parameter name is `initData`. When the header is present and non-empty, it wins; otherwise the query parameter is used.
- "Within 24 hours" means the absolute difference between `auth_date` and the current Unix time is at most 86400 seconds.
- Valid `initData` is sufficient. This change does not call `getChatMember`.
- `GET /` does not require `initData`. Only `/api/*` returns 401.
- Item `text` is trimmed. Missing text, or text empty after trim, stores nothing.
- Equal `sort_order` values are ordered by `id` ascending.
- Drag-and-drop reorders items inside the section they already belong to (open or done). Dropping onto the other section does not flip `purchased`.
- Remote backfill sets `sort_order` to 1..n in current `sort_order`, then `id`, order. If the column already exists, the `ALTER` is skipped and the backfill still runs.
- Files under `openspec/changes/telegram-group-shopping-list/` stay as they are. `openspec/specs/` has no capabilities yet, so this change adds `shopping-list` rather than modifying a published spec.

## Capabilities

### New Capabilities

- `shopping-list`: Telegram Web App shopping list: page, item API, `sort_order`, done section, drag-and-drop, `initData` validation, and the D1 `items` column.

### Modified Capabilities

None. `openspec list --specs` returns no capabilities.

## Impact

- New `src/index.js` Worker (`export default { async fetch(request, env) }`), no npm dependencies. `wrangler.jsonc` already sets `main` to that file and binds `DB` to D1 database `shopping-list` (`b89470d6-ed97-474e-8f23-cbc548866994`).
- `shopping-list.html` gains the done-section divider, drag-and-drop, and an `Authorization` header on API calls. `index.html` stays the public greeting and is not served by this Worker.
- Remote D1 only: `ALTER TABLE items ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0`, then a backfill. No `DROP TABLE`. No deploy, commit, or push in this change.
- `BOT_TOKEN` is a Worker secret, not a value in the repository.
