# Tasks

## 1. parent_id API

- [x] 1.1 Add nullable `parent_id` to list and add results, `POST /api/items/:id/parent`, and parent check/uncheck that sets the same `purchased` on direct children. Verify with `node --test` that a new item has `parent_id` null, a valid parent is stored, a self parent and a child parent return 400 with no write, and checking a parent sets its children to purchased 1.
- [x] 1.2 Add `parent_id` on the remote `items` table when `PRAGMA table_info` does not already list it, without dropping the table. Verify the pragma lists `parent_id` after the command.

## 2. Phone page

- [x] 2.1 Let the shopping-list document scroll and keep the add button fixed. Verify the page CSS no longer locks `main` to `overflow: hidden` at `100dvh` and the add button is `position: fixed`.
- [x] 2.2 Blur an item editor when the visual viewport grows by more than 80px. Verify the page script contains that viewport check and calls `blur` on `.editor`.
- [x] 2.3 Drag vertically only, suppress the list bullet, and remove the drag placeholder when the gesture ends or is cancelled. An empty text row uses the normal checkbox row. Verify `node --test` still serves the page with the done divider, reorder request, and initData header, and the stylesheet sets `list-style: none` on `li.item`.
- [x] 2.4 Swipe a row right to assign the parent from the spec, indent children, and reload after toggle so a checked parent and its children render together under Done. Verify the page calls `POST /api/items/:id/parent` and still renders item text only from `item.text` after a successful list response.

## 3. Deploy

- [x] 3.1 Deploy the Worker with wrangler and verify `https://keryx.arsars.com/shopping-list` returns the updated page. Do not print secrets.

## 4. Empty items and swipe delivery

- [x] 4.1 Store a trimmed empty string on `POST /api/items` without altering `items`. Reject a missing or non-string `text` with 400 and no write. Verify with `node --test`.
- [x] 4.2 Save a blank editor on blur, Enter, and the add button, and render it as a normal checkbox row. Do not delete a row only because its text is empty.
- [x] 4.3 Capture a right swipe (`touch-action: pan-y`, `setPointerCapture`, `dx > 48` and `dx > |dy|`) and indent the child after `POST /api/items/:id/parent`.
- [x] 4.4 Deploy again after the tests pass and verify the live page contains the empty-string save and the pointer capture. Do not print secrets.

## 5. Handle grouping, edge delete, plain text

- [x] 5.1 Nest only from a right swipe on the reorder handle, and clear `parent_id` from a left swipe on that handle. The indent follows the finger, then animates to 28px or 0. A swipe on the label does not change `parent_id`.
- [x] 5.2 Remove the row delete icon. A left swipe starting within 24px of the right edge reveals a red remove icon and deletes past 72px.
- [x] 5.3 Mark item editors as `type` text with `autocomplete` `one-time-code`, `name` `shopping-item`, `autocapitalize` off, and `spellcheck` false.
- [x] 5.4 Deploy after `node --test` passes and verify the live page. Do not print secrets.

## 6. Half-row swipes, append, positional subgroup

- [x] 6.1 Left half of a row nests or un-nests only that row. Right half swipes left to reveal delete. Do not require the handle or the last 24px.
- [x] 6.2 Append the add-button draft and a committed new row at the end of the section, not the first position.
- [x] 6.3 Render in sort order, indent only the row's own `parent_id`, and on toggle mark or clear the following nested rows until the next top-level row. Verify with `node --test` that a nested row after a later top-level item is not changed.
- [x] 6.4 Deploy after the tests pass and verify the live page. Do not print secrets.

## 7. Group header and one-second batch

- [x] 7.1 Style only the top-level row that has a nested row directly under it as a secondary title (heavier, slightly larger than a normal row, smaller than the page title). Nested rows keep the normal text.
- [x] 7.2 Apply toggle, parent, delete, add, and reorder on screen immediately. Send the actions that start inside one 1 second window as one `POST /api/items/batch`.
- [x] 7.3 Implement that route with the same initData check. Apply the actions in order, return client ids, and write nothing on 400 or 401. Verify with `node --test`.
- [x] 7.4 Deploy after the tests pass and verify the live page. Do not print secrets.

## 8. Header checkboxes and the first row

- [x] 8.1 Checking or unchecking a header updates the nested checkboxes directly below it, until the next regular row or the end of that section, after the change event. One toggle is sent for the header.
- [x] 8.2 A right swipe on the first row stores `parent_id` 0. The parent route and the batch parent action accept 0 without a parent row. Verify with `node --test`.
- [x] 8.3 Deploy after the tests pass and verify the live page. Do not print secrets.

## 9. Done section after a check

- [x] 9.1 Move a checked span to after the Done label and show that label, including when Done was empty. Ignore checkbox events caused by that update so they do not join the batch.
- [x] 9.2 A batch toggle with `purchased` 0 or 1 sets that value on the span and does not flip when repeated. The walk stops at the next section. Verify with `node --test`.
- [x] 9.3 Deploy after the tests pass and verify the live page. Do not print secrets.

## 10. Bot API

- [ ] 10.1 Authorize only `/api/bot` with Worker secret `BOT_API_TOKEN` and `Authorization: Bearer`. Reject that token on `/api/items`, reject initData on `/api/bot`, and reject a token equal to `BOT_TOKEN`. Empty 401 must not touch D1.
- [ ] 10.2 Expose list, add, toggle, delete, reorder, parent, and batch on `/api/bot` by reusing the item handlers. Do not add admin or Telegram send/edit routes. Verify with `node --test`.
- [ ] 10.3 Deploy. Do not print the token. If `BOT_API_TOKEN` is unset, name the wrangler secret command.
