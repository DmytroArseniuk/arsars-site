# Spec Delta

## Purpose

Phone shopping list: the page scrolls, the keyboard releases focus, rows drag on a vertical line, and a right swipe groups checkboxes under the item above.

## ADDED Requirements

### Requirement: The page scrolls
The shopping-list document SHALL scroll vertically when its content is taller than the viewport. The add control MUST stay fixed to the bottom-right of the viewport while the list scrolls.

#### Scenario: A long list scrolls
- **WHEN** the open list is taller than the phone viewport
- **THEN** the user can scroll the page to reach the last item and the add control remains at the bottom-right

### Requirement: Keyboard dismiss blurs the field
When the on-screen keyboard closes while an item text field is focused, the page MUST blur that field.

#### Scenario: Keyboard hides
- **WHEN** an item text field is focused and the visual viewport grows because the keyboard closed
- **THEN** that field loses focus

### Requirement: Empty text is a checkbox row
An item whose text is empty MUST render as a normal checkbox row with a drag handle and no delete icon. It MUST NOT render as a gray gap. Leaving a blank item field MUST save that row. The page MUST NOT delete a row only because its text is empty.

#### Scenario: Empty saved or draft row
- **WHEN** an item has empty text
- **THEN** the row shows a checkbox and a drag handle to the left of the checkbox, on the same surface as other rows, and no delete icon

#### Scenario: A blank field is saved
- **WHEN** the user leaves an item field whose text is empty or only whitespace
- **THEN** the row stays in the list as a normal checkbox item whose stored text is an empty string

### Requirement: Empty string is stored
`POST /api/items` MUST trim `text`. When `text` is a string that is empty after trimming, the Worker MUST insert one row with `text` `""`, `purchased` 0, and `parent_id` null. `items.text` stays `NOT NULL`; the empty string satisfies that constraint, so the table MUST NOT be rebuilt. A missing `text` or a non-string `text` MUST return 400 and MUST NOT insert a row.

#### Scenario: Empty string is inserted
- **WHEN** a caller with valid initData posts `{ "text": "" }` or `{ "text": "   " }`
- **THEN** one new row is stored with `text` `""` and `parent_id` null

#### Scenario: Missing text stores nothing
- **WHEN** a caller with valid initData posts a body with no string `text`
- **THEN** no row is inserted and the status is 400

### Requirement: Vertical drag has no bullet and no leftover gap
Dragging an item MUST move it only vertically, inside its current purchased section. The dragged row MUST NOT show a list bullet. When the drag ends or is cancelled, every drag placeholder MUST be removed.

#### Scenario: Horizontal finger movement does not shift the row
- **WHEN** the user drags an item and the pointer moves sideways
- **THEN** the row's horizontal position stays at its starting left edge and only its vertical position follows the pointer

#### Scenario: Drag ends without a gray slot
- **WHEN** the user drops or cancels a drag
- **THEN** no gray placeholder remains in the list

#### Scenario: Dragged row has no marker
- **WHEN** a row is lifted out of the list during a drag
- **THEN** that row does not display a list bullet

### Requirement: Left half of a row groups that item
The left half of a row is the subgroup zone, including the label, not only the reorder handle. A right swipe there SHALL set only that item's `parent_id` to the nearest top-level item above it in the same section, or to 0 when no item is above. A left swipe there SHALL set only that item's `parent_id` to null. No other item's `parent_id` or position changes. The indent MUST follow the finger, then animate.

#### Scenario: Right swipe nests only that row
- **WHEN** the user swipes right on the left half of an item and a top-level item is above it
- **THEN** only that item's `parent_id` becomes the id of that top-level item, the row stays in sort order, and its indent follows the finger then settles nested

#### Scenario: Left swipe clears only that row
- **WHEN** the user swipes left on the left half of a nested item
- **THEN** only that item's `parent_id` becomes null and the indent settles as a top-level row

#### Scenario: First row can be nested
- **WHEN** the user swipes the left half of the first item in a section right
- **THEN** that item's `parent_id` becomes 0 and the row is indented

### Requirement: Right half of a row deletes
The right half of a row is the delete zone. The row MUST NOT show a delete icon, and the swipe MUST NOT be limited to the last 24px. A left swipe that starts in the right half MUST reveal a red background and a remove icon. Releasing after more than 72px left MUST delete the item. A shorter swipe MUST slide the row back.

#### Scenario: A long swipe on the right half deletes
- **WHEN** the user starts in the right half of a row and swipes left more than 72px
- **THEN** a red background and a remove icon show during the swipe and the item is deleted on release

#### Scenario: A short swipe cancels
- **WHEN** the user starts in the right half and swipes left 72px or less
- **THEN** the row slides back and the item remains

### Requirement: New items append
The add button and a new row created by committing an edit MUST appear at the end of that section, after the existing rows, not as the first row.

#### Scenario: Add button appends
- **WHEN** the user adds an item while other open items exist
- **THEN** the new row is after those open items and before Done

#### Scenario: Commit appends
- **WHEN** the user commits a new row from an edit
- **THEN** that new row is at the end of its section, not the first row

### Requirement: Item fields are not passwords
An item text field MUST use `type` text. It MUST set `autocomplete` to `one-time-code`, `name` to `shopping-item`, `autocapitalize` to `off`, and `spellcheck` to false, so a password manager does not offer to save it.

#### Scenario: Editing an item
- **WHEN** the user edits an item's text
- **THEN** the field is plain text with those attributes and is not `type` password

### Requirement: Checking marks the rows below in the subgroup
Marking an item done MUST set `purchased` to 1 on that item and on each following item in list order whose `parent_id` is not null, and MUST stop before the next top-level item or at the end of the list. It MUST NOT mark a nested item that sits after a later top-level item. Unchecking MUST set `purchased` to 0 on that same span. The page MUST render each section in `sort_order` and indent only a row whose own `parent_id` is set. It MUST NOT move other rows under the swiped item.

#### Scenario: Check stops at the next regular item
- **WHEN** the user checks a top-level item and the next rows are nested, nested, then top-level, then nested
- **THEN** the checked item and the two nested rows below it are purchased, and the later top-level item and the nested item after it stay unpurchased

#### Scenario: Uncheck clears that same span
- **WHEN** the user unchecks that item
- **THEN** that item and the nested rows directly below it, up to the next top-level item, have `purchased` 0

#### Scenario: One swipe does not regroup other rows
- **WHEN** the user nests one item
- **THEN** other items keep their order and only the swiped row gains that `parent_id`

### Requirement: Checked rows move under Done
Checking a row MUST set `purchased` to 1 on that row and on the nested rows directly below it in the same section, and the page MUST move that span to after the Done label. The Done label MUST show, including when it was hidden. Unchecking MUST set `purchased` to 0 and move that span back before Done. A toggle that names `purchased` MUST set that value, and repeating it in one batch MUST NOT flip it.

#### Scenario: The first check reveals Done
- **WHEN** the user checks a row while no item is done yet
- **THEN** that row is after the Done label, the label is visible, and `purchased` is 1

#### Scenario: The same purchased value does not flip
- **WHEN** one batch sets the same row's `purchased` to 1 twice, including a nested row in that span
- **THEN** that row and the nested row stay `purchased` 1, and a nested row already in Done is unchanged

### Requirement: A header check updates the nested checkboxes
Checking a group header MUST check that header and each nested row directly below it in the same section, until the next regular row or the end of the list. Unchecking MUST clear that same span on screen. The page MUST update those checkboxes after the header's change event and MUST send one toggle for the header.

#### Scenario: Header check marks the rows under it
- **WHEN** the user checks a header whose next rows are nested
- **THEN** those nested checkboxes become checked with the header, and the next regular row stays unchecked

#### Scenario: Header uncheck clears that span
- **WHEN** the user unchecks that header
- **THEN** the header and the nested rows directly below it are unchecked

### Requirement: The first row may have parent_id
The first item in a section MAY have `parent_id` 0. A right swipe with no item above MUST store 0. The parent route and a batch parent action MUST accept 0 and MUST NOT require a parent row. A non-null `parent_id` only indents the row and includes it in the checkbox span. Header style stays on a top-level row with a nested row directly below it.

#### Scenario: First row stores parent_id 0
- **WHEN** the user nests the first item in a section
- **THEN** `parent_id` is 0, the request succeeds, and the row is indented

#### Scenario: Zero does not need a parent row
- **WHEN** a parent update sets `parent_id` to 0
- **THEN** the row is stored with `parent_id` 0 and the response is not 400

### Requirement: A group header is a secondary title
When a top-level item has a nested item directly below it in the same section, that header item's text MUST be a secondary title: heavier and a little larger than a normal row, and smaller than the page title. Nested rows MUST keep the normal row text. The header MUST stay a list row.

#### Scenario: Header text is stronger
- **WHEN** a top-level item has a nested row directly under it
- **THEN** the header text is a secondary title and the nested row uses the normal row text

#### Scenario: A row with no nested row under it
- **WHEN** the next row is not nested under the item
- **THEN** that item's text stays the normal row style

### Requirement: Actions in one second share one request
The page MUST show a toggle, parent change, delete, add, or reorder on screen immediately. The first of those actions MUST open a 1 second window, and every further action that starts before the window ends MUST join the same batch. The page MUST send that batch once, as one `POST /api/items/batch`. An action after the window MUST open a new window.

#### Scenario: Two quick toggles are one request
- **WHEN** the user toggles two items less than 1 second apart
- **THEN** both checkboxes change immediately and the page sends one batch request

#### Scenario: A later action is a new batch
- **WHEN** the user toggles an item more than 1 second after the previous batch window opened
- **THEN** that toggle is sent in a new batch request

### Requirement: The batch route applies the queued actions
`POST /api/items/batch` MUST use the same initData check as the other item routes. The body MUST be `{ "actions": [ ... ] }`, applied in order. Each action is `add`, `toggle`, `parent`, `delete`, or `reorder`. `add` carries `client_id` and `text`, and MAY carry `purchased` and `parent_id`. A later action MAY use that `client_id`. The response MUST map each remaining `client_id` to its new numeric id.

#### Scenario: Add then toggle in one batch
- **WHEN** a valid caller posts an add with `client_id` `c1` and then a toggle of `c1`
- **THEN** one row is stored, its `purchased` is 1, and `ids.c1` is that row's id

#### Scenario: Toggle stops at the next top-level item
- **WHEN** a batch toggles a top-level item whose following rows are nested, nested, top-level, then nested
- **THEN** only the toggled item and the two nested rows directly below it change `purchased`

### Requirement: A bad batch writes nothing
An invalid action MUST return 400 and MUST NOT write. Failed initData MUST return 401 with an empty body and MUST NOT touch D1.

#### Scenario: A bad action writes nothing
- **WHEN** a batch contains a valid add and then an action whose `op` is unknown
- **THEN** the status is 400 and the stored items are unchanged

#### Scenario: Missing initData
- **WHEN** the batch route is called without valid initData
- **THEN** the status is 401, the body is empty, and D1 is not read or written

### Requirement: parent_id column
The remote `items` table MUST gain `parent_id INTEGER` by `ALTER TABLE` and MUST NOT be dropped. When `parent_id` already exists, that `ALTER` MUST be skipped. Existing rows MUST keep a null `parent_id` until a swipe assigns one. Adding an item without a parent MUST store `parent_id` null.

#### Scenario: Column is added
- **WHEN** remote `items` has no `parent_id` column
- **THEN** the column is added as `INTEGER` and the table is not dropped

#### Scenario: Existing column skips alter
- **WHEN** remote `items` already has `parent_id`
- **THEN** no second column is added and the table is not dropped

#### Scenario: New item has no parent
- **WHEN** a caller with valid initData posts `{ "text": "Milk" }`
- **THEN** the new row has `parent_id` null

### Requirement: Bot API token
The Worker secret `BOT_API_TOKEN` is the only credential for `/api/bot`. The request MUST send `Authorization: Bearer` plus that token. This token MUST NOT authorize `/api/items` or the shopping page. Telegram initData MUST NOT authorize `/api/bot`. A missing, wrong, or non-Bearer credential MUST return an empty 401 and MUST NOT touch D1. The value MUST NOT equal `BOT_TOKEN` and MUST NOT appear in the repo.

#### Scenario: Bearer token lists items
- **WHEN** a request to `GET /api/bot/items` sends `Authorization: Bearer` and the configured `BOT_API_TOKEN`
- **THEN** the status is 200 and the body is the item list

#### Scenario: The token cannot open the shopping API
- **WHEN** the same Bearer token is sent to `GET /api/items`
- **THEN** the status is 401, the body is empty, and D1 is not read

#### Scenario: initData cannot open the bot API
- **WHEN** a valid Telegram initData header is sent to `GET /api/bot/items`
- **THEN** the status is 401, the body is empty, and D1 is not read

#### Scenario: The Telegram bot token is rejected
- **WHEN** `Authorization: Bearer` carries `BOT_TOKEN`, or `BOT_API_TOKEN` is unset or equal to `BOT_TOKEN`
- **THEN** the status is 401 and D1 is not read

### Requirement: Bot item routes
`/api/bot` MUST repeat the existing item operations and no others: `GET /api/bot/items`, `POST /api/bot/items`, `POST /api/bot/items/:id/toggle`, `DELETE /api/bot/items/:id`, `POST /api/bot/items/reorder`, `POST /api/bot/items/:id/parent`, and `POST /api/bot/items/batch`. Bodies and results MUST match the shopping routes. There is no admin route. The Worker does not send or edit Telegram messages, so the bot API MUST NOT add that.

#### Scenario: Bot add matches the shopping add
- **WHEN** the bot posts `{ "text": "Milk" }` to `POST /api/bot/items`
- **THEN** the new row matches a shopping-list add, including `parent_id` null

#### Scenario: No group message route
- **WHEN** the bot calls any `/api/bot` path
- **THEN** the Worker does not call Telegram `sendMessage` or `editMessage`
