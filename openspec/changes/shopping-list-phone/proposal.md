# Proposal

## Why

Dmytro opened the live shopping list on his phone and could not scroll the page, dismiss the keyboard cleanly, or drag a row without a gray gap and a stray bullet. The list also has no way to group items under a parent checkbox.

## What Changes

- The shopping-list page scrolls with the document, and the add button stays fixed.
- Hiding the on-screen keyboard blurs the item field that still has focus.
- Dragging moves a row on the vertical axis only, inside its section, without leaving a gray placeholder or a list bullet.
- An item whose text is empty is stored as `''` and renders as a normal checkbox row. Blank editors are saved, not deleted. `text` stays `NOT NULL`.
- A right swipe on the reorder handle nests that item under the item above it, with the indent following the finger. A left swipe on the handle makes it top-level again. Checking that parent marks every child in its sublist done.
- The row has no delete icon. A left swipe from the right edge reveals a red remove action and deletes the item.
- Item text fields are plain text with `autocomplete="one-time-code"` so iOS does not offer to save a password.
- The items table gains a nullable `parent_id`. List, add, and a parent update keep Telegram initData checks. Secrets stay out of the repo.

## Capabilities

### New Capabilities

- `shopping-list`: Phone scrolling, keyboard blur, vertical drag, empty rows, and one-level checkbox subgroups for the shared shopping list.

### Modified Capabilities

## Impact

- `shopping-list.html` layout, drag, focus, and subgroup gestures.
- `src/index.js` list and add SQL, plus a parent assignment route, only as far as subgroups need persistence.
- Remote D1 `items.parent_id` via `ALTER TABLE` that is skipped when the column already exists.
- `src/index.test.js` for the new parent field and parent behavior.
- No changes to `BOT_TOKEN`, the allowlists, or initData HMAC. A separate Worker secret, `BOT_API_TOKEN`, authorizes only `/api/bot` item routes.
