# Design

## Context

`shopping-list.html` locks `main` to `100dvh` with `overflow: hidden` and scrolls an inner list. On a phone that inner scroller does not move. A drag lifts the row onto `document.body`, so the row picks up the user-agent list bullet, and the gray `.slot` placeholder can remain. Item text is a single `items` table (`id`, `text`, `purchased`, `created_at`, `sort_order`) behind Telegram initData. See proposal.md for why.

## Goals / Non-Goals

**Goals:**

- Document scroll, with the add button fixed.
- Blur the focused item field when the visual viewport grows after the keyboard closes.
- Vertical-only drag, no bullet, no leftover placeholder. Empty text stays a normal row.
- One-level subgroups via nullable `parent_id`, persisted through the existing auth gate.

**Non-Goals:**

- Nested subgroups deeper than one level.
- Changing `BOT_TOKEN`, allowlists, or HMAC rules.
- Sending or editing a Telegram message. This Worker never does that. `BOT_TOKEN` only checks initData.
- Replacing D1 or dropping `items`.

## Decisions

### Document scroll, fixed add button

Remove the viewport lock on `main`. The document scrolls. The add button uses fixed positioning so it stays at the bottom-right.

Alternative: keep the inner scroller and add `-webkit-overflow-scrolling: touch`. Rejected. The phone report is that the page itself cannot scroll, and the inner scroller is what failed.

### Keyboard dismiss

Listen to `visualViewport` resize. If the height grows by more than 80px while an item editor is the active element, blur it. Blur saves the field, including when the trimmed text is empty.

Alternative: blur on every `visibilitychange`. Rejected. That also fires when switching apps.

### Drag

Keep the pointer lift, but write only `top`. `left` stays at the row's starting edge. `li.item` sets `list-style: none` so a row on `document.body` has no bullet. `pointerup` and `pointercancel` always remove the placeholder before persist. The placeholder is a thin line, not a gray block. Empty text uses the same row markup as any other item.

### parent_id

`ALTER TABLE items ADD COLUMN parent_id INTEGER` on remote D1, skipped when `PRAGMA table_info` already lists it. `GET /api/items` and `POST /api/items` include `parent_id` (null on add). `POST /api/items/:id/parent` with `{ "parent_id": <id|0|null> }` sets the parent after the usual initData check. `parent_id` 0 means nested with no row above, and both the parent route and the batch parent action store it without looking up a parent. Any other parent must exist, must not be the item itself, and must have a null `parent_id`. Otherwise the handler returns 400 and does not write.

Checking a parent (`purchased` becomes 1) sets `purchased` to 1 on every row with that `parent_id` in the same request. Unchecking sets those children to 0. Children keep their own ids.

The left half of a row is the subgroup zone, including the label. A right swipe sets only that row's `parent_id` to the nearest top-level row above it in the same section, found by walking previous rows, not by copying a stored parent that may sit elsewhere. When no row is above, including the first row of a section, the swipe stores `parent_id` 0 and still indents. A left swipe sends `{ "parent_id": null }` for that row only. Nesting is that indent plus the header checkbox span and the header style. It does not require a parent row. The row is not moved. The right half is delete: a left swipe reveals the red remove layer, and past 72px it deletes. The gesture is not limited to the handle or the last 24px. A vertical move on the handle still reorders. Horizontal moves capture the pointer after 10px so the page can still scroll.

Rendering keeps `sort_order` inside each purchased section and indents a row only when its own `parent_id` is set. It does not gather every child of a parent into one block. That gather is what made one swipe look like it nested other items.

Checking an item sets `purchased` on that item and on each following row in list order while `parent_id` is not null, then stops at the next top-level row. `parent_id` 0 counts as nested. Unchecking clears that same span. `WHERE parent_id = ?` is not used, so a nested row after a later top-level item is left alone.

The page applies that same span to the checkboxes after the header's change event, in a later frame, and ignores checkbox events raised by that update. Setting them inside the header's change handler did not stick on the phone, so only the header stayed checked. One toggle is queued for the header.

That move has to land after the Done label, and the label has to be shown. It stayed `hidden` until the next full render, so a check with an empty Done section left the rows at the bottom of the open list. The batch toggle also flipped `purchased`. A nested checkbox event from the span joined the same 1 second batch and flipped those rows back to 0, so the next load put them in the open list. A toggle that includes `purchased` 0 or 1 now sets that value, and the follower walk stops at the section boundary. Programmatic checks are locked until the next real press, so they do not enqueue another toggle.

New drafts from the add button, and the blank row created by committing an edit, are inserted before Done (or at the end of Done), not with `insertBefore` on the first child. A saved new item keeps that end position via the previous row's id. `placeAtTop` stays only when an edited row was already first, so saving it does not send it to the end.

Item editors use `type="text"`, `autocomplete="one-time-code"`, `name="shopping-item"`, `autocapitalize="off"`, and `spellcheck="false"`. Safari ignores `autocomplete="off"` and still offers to save a password; `one-time-code` plus a non-password name does not.

Alternative: encode the group only in the page. Rejected. A reload would lose the group.

### Empty string

`items.text` is `TEXT NOT NULL` with no check constraint, so `''` is a valid value and the table is not altered. `POST /api/items` trims `text` and inserts `''` when the trimmed string is empty. A missing or non-string `text` is still 400 with no write. The page used to delete a row when the editor was blank (`input`, Backspace, blur, and the add button). Blur, Enter, and the add button now save that blank value. Empty text keeps the normal checkbox row markup. Deletion is the right-edge swipe, not a row icon.

## Risks / Trade-offs

- [Keyboard resize also fires for browser chrome] → Require a growth of more than 80px and an active item editor.
- [ALTER fails if the column exists] → Read `PRAGMA table_info(items)` first and skip.
- [Parent check moves the whole group into Done] → Render children under their parent inside each purchased section, so the group stays visible.

## Migration Plan

1. Run the `parent_id` alter on remote `shopping-list` when the column is absent.
2. Deploy the Worker.
3. Rollback is a previous Worker version. Leave `parent_id` in place; do not drop the table.

### Bot API

`BOT_API_TOKEN` is a Worker secret, separate from `BOT_TOKEN`. It is not in `wrangler.jsonc` or source. Callers send `Authorization: Bearer <token>`. Comparison is constant-time. The secret must be non-empty and must not equal `BOT_TOKEN`, or every bot call is an empty 401 with no D1 read.

Bot paths are only `/api/bot/...`. They rewrite onto the existing item handlers: list, add, toggle, delete, reorder, parent, and batch. The same SQL, status codes, and bodies apply. A Bearer token on `/api/items` still goes through initData and fails. initData on `/api/bot` fails. There is no admin route and no Telegram `sendMessage` or `editMessage`. The Home Stuff group stays the `ALLOWED_CHAT_ID` check on the shopping page.

### Group header

A top-level row whose next sibling in the same section is nested gets `group-title`. That class sets the row text to weight 500 and 18px. A normal row stays 400 and 16px. The page title stays 24px. Nested rows do not get the class. The row is still an `li` in the list.

### One-second batch

The page updates the DOM first, then appends an action to a queue. The first action starts a 1 second timer. Actions that arrive before it fires go in the same `POST /api/items/batch`. The body is `{ "actions": [...] }` with `add`, `toggle`, `parent`, `delete`, and `reorder`, applied in order. `add` carries `client_id` so a later toggle, parent, or reorder in that batch can name the new row. The response `{ "ids": { "c1": 12 } }` replaces those temporary ids in the DOM. A failed batch reloads the list and drops the queue.

The route reads the current rows, applies every action in memory, and writes once. An invalid action returns 400 before that write. InitData failure stays an empty 401 with no D1 use. `toggle` uses the same visual order and stop-at-next-top-level rule as the single toggle route.

## Open Questions

None.
