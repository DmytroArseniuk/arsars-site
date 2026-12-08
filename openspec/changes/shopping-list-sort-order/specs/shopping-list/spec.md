# Spec Delta

## Purpose

Shared Telegram Web App shopping list: serve the page, store items in D1 with a manual order, and reject invalid Telegram initData on the API.

## ADDED Requirements

### Requirement: Serve the shopping-list page
`GET /` SHALL return the document `shopping-list.html` with an HTML content type and status 200. `GET /` MUST NOT require Telegram initData.

#### Scenario: Root request returns the page
- **WHEN** a client sends `GET /` with no initData
- **THEN** the response status is 200 and the body is the `shopping-list.html` document

### Requirement: List items by sort order
`GET /api/items` SHALL return status 200 and a JSON array of every stored item, ordered by `sort_order` ascending and then `id` ascending. Each object MUST include `id`, `text`, `purchased`, `created_at`, and `sort_order`.

#### Scenario: Items are ordered by sort_order
- **WHEN** a caller with valid initData sends `GET /api/items` and the stored items have `sort_order` 2 and 1
- **THEN** the response is a JSON array whose first object is the item with `sort_order` 1, and every object includes `id`, `text`, `purchased`, `created_at`, and `sort_order`

#### Scenario: Equal sort_order uses id
- **WHEN** a caller with valid initData sends `GET /api/items` and two items share the same `sort_order`
- **THEN** the item with the smaller `id` comes first

### Requirement: Add an item at the next sort order
`POST /api/items` SHALL accept a JSON body `{text}`. The Worker MUST trim `text` and MUST insert one row with that text, `purchased` 0, and `sort_order` equal to one plus the current maximum `sort_order`, or 1 when no row exists.

#### Scenario: First item
- **WHEN** a caller with valid initData posts `{ "text": "Milk" }` and no items are stored
- **THEN** one row is stored with `text` "Milk", `purchased` 0, and `sort_order` 1

#### Scenario: Later item uses max plus one
- **WHEN** a caller with valid initData posts `{ "text": "Bread" }` and the maximum stored `sort_order` is 4
- **THEN** the new row has `text` "Bread", `purchased` 0, and `sort_order` 5

#### Scenario: Blank text stores nothing
- **WHEN** a caller with valid initData posts text that is missing or empty after trimming
- **THEN** no row is inserted and the stored items are unchanged

### Requirement: Toggle purchased
`POST /api/items/:id/toggle` SHALL flip that item's `purchased` from 0 to 1 or from 1 to 0. A missing id MUST NOT create a row and MUST leave every stored item unchanged.

#### Scenario: Unpurchased item becomes purchased
- **WHEN** a caller with valid initData toggles an item whose `purchased` is 0
- **THEN** that item's `purchased` is 1 and its other fields stay the same

#### Scenario: Purchased item becomes unpurchased
- **WHEN** a caller with valid initData toggles an item whose `purchased` is 1
- **THEN** that item's `purchased` is 0 and its other fields stay the same

#### Scenario: Toggle of a missing id
- **WHEN** a caller with valid initData toggles an id that is not stored
- **THEN** no item is created and the stored items are unchanged

### Requirement: Delete an item
`DELETE /api/items/:id` SHALL remove only the item with that id. A missing id MUST leave the stored items unchanged.

#### Scenario: Delete an existing id
- **WHEN** a caller with valid initData deletes an existing item id
- **THEN** that item is no longer stored and every other item remains

#### Scenario: Delete a missing id
- **WHEN** a caller with valid initData deletes an id that is not stored
- **THEN** the stored items are unchanged

### Requirement: Reorder in one transaction
`POST /api/items/reorder` SHALL accept a JSON array of objects `{id, sort_order}` and MUST apply those `sort_order` updates in one database transaction. A failure before commit MUST leave every `sort_order` unchanged. An id that is not stored MUST NOT create a row.

#### Scenario: Two items exchange sort_order
- **WHEN** a caller with valid initData posts `[{"id": 1, "sort_order": 2}, {"id": 2, "sort_order": 1}]` and both ids exist
- **THEN** item 1 has `sort_order` 2 and item 2 has `sort_order` 1

#### Scenario: Failed transaction keeps the previous order
- **WHEN** a reorder transaction fails before commit
- **THEN** every item keeps the `sort_order` it had before the request

#### Scenario: Unknown id does not insert a row
- **WHEN** a caller with valid initData posts a reorder array that includes an id that is not stored
- **THEN** no new row is created

#### Scenario: Body is not an array
- **WHEN** a caller with valid initData posts a JSON value that is not an array of objects with `id` and `sort_order`
- **THEN** every `sort_order` stays unchanged

### Requirement: Read initData from the header or query
The Worker SHALL take initData from the `Authorization` header when that header is present and non-empty, and otherwise from the `initData` query parameter. When the header value begins with `tma` followed by a space, the remainder MUST be the initData. Otherwise the whole header value MUST be the initData.

#### Scenario: Header wins over the query parameter
- **WHEN** a request has an `Authorization` header and also an `initData` query parameter
- **THEN** the Worker validates the header value and does not validate the query value

#### Scenario: Query parameter is used when the header is absent
- **WHEN** a request has no `Authorization` header and has an `initData` query parameter
- **THEN** the Worker validates that query value

#### Scenario: tma prefix is stripped
- **WHEN** the `Authorization` value is `tma` followed by a space and then an initData string
- **THEN** the Worker validates that initData string

### Requirement: Validate initData with Web Crypto HMAC-SHA256
The Worker MUST validate initData with `BOT_TOKEN` using Web Crypto HMAC-SHA256. The data-check string MUST be every field except `hash`, sorted by key, as `key=value` joined by a newline. The secret key MUST be HMAC-SHA256 of the bot token with key `WebAppData`. The hex HMAC-SHA256 of that string, keyed by the secret, MUST equal `hash`.

#### Scenario: Matching hash is accepted
- **WHEN** initData has a hash that matches this algorithm and `auth_date` is within 86400 seconds of the current Unix time
- **THEN** the Worker accepts the caller and performs the requested `/api` operation

#### Scenario: Hash does not match
- **WHEN** initData has `auth_date` within 86400 seconds and a `hash` that does not match this algorithm
- **THEN** the Worker rejects the caller

#### Scenario: hash is missing
- **WHEN** initData includes `auth_date` and omits `hash`
- **THEN** the Worker rejects the caller

### Requirement: auth_date is within 24 hours
`auth_date` MUST be an integer Unix time. The Worker MUST reject initData when the absolute difference between `auth_date` and the current Unix time is greater than 86400 seconds.

#### Scenario: Boundary auth_date is accepted
- **WHEN** initData has a matching hash and `auth_date` is exactly 86400 seconds from the current Unix time
- **THEN** the Worker accepts the caller

#### Scenario: auth_date is outside 24 hours
- **WHEN** initData has a matching hash and `auth_date` is 86401 seconds from the current Unix time
- **THEN** the Worker rejects the caller

#### Scenario: auth_date is missing
- **WHEN** initData includes `hash` and omits `auth_date`
- **THEN** the Worker rejects the caller

### Requirement: Failed validation returns an empty 401
Every `/api/*` route MUST return HTTP 401 with an empty body when initData is missing or rejected, and MUST NOT read or write D1 on that request.

#### Scenario: List without initData
- **WHEN** a caller sends `GET /api/items` with no initData
- **THEN** the status is 401, the body is empty, and D1 is not read or written

#### Scenario: Mutating route with a bad hash
- **WHEN** a caller sends `POST /api/items`, `POST /api/items/1/toggle`, `DELETE /api/items/1`, or `POST /api/items/reorder` with a rejected initData
- **THEN** the status is 401, the body is empty, and the stored items are unchanged

### Requirement: Bot token stays out of source
The Worker MUST read the bot token from the `BOT_TOKEN` environment binding. The repository source MUST NOT contain the bot token.

#### Scenario: Source does not include the token
- **WHEN** the Worker source and Wrangler config are read
- **THEN** they do not contain a bot token value

### Requirement: Purchased items sit below a divider
The page SHALL show each item with `purchased` 0 above a divider and each item with `purchased` 1 below that divider, in the done section. Within each section the page MUST order items by `sort_order` ascending and then `id` ascending. The page MUST send `Telegram.WebApp.initData` on every `/api` call in the `Authorization` header.

#### Scenario: Mixed list shows a done section
- **WHEN** the list contains one item with `purchased` 0 and one item with `purchased` 1
- **THEN** the unpurchased item is above the divider and the purchased item is below it

#### Scenario: No purchased items
- **WHEN** every item has `purchased` 0
- **THEN** the page shows those items and does not show a done section below a divider

#### Scenario: Page calls the API with initData
- **WHEN** the page runs where `Telegram.WebApp.initData` is non-empty
- **THEN** its `GET /api/items` request sends that value in the `Authorization` header

### Requirement: Drag-and-drop persists sort order
The page MUST let the user drag and drop an item to a new position inside its current section, and MUST persist that order with `POST /api/items/reorder` whose JSON body is an array of `{id, sort_order}` for that section. A drop onto the other section MUST NOT flip `purchased`.

#### Scenario: Drop in the open section
- **WHEN** the user drops an unpurchased item into a new position among unpurchased items
- **THEN** the page sends `POST /api/items/reorder` and a following `GET /api/items` returns those unpurchased items in the dropped order

#### Scenario: Drop does not change purchased
- **WHEN** the user drags an item
- **THEN** that item's `purchased` value stays the same

### Requirement: D1 binding
The Worker configuration MUST bind the name `DB` to D1 database `shopping-list` with id `b89470d6-ed97-474e-8f23-cbc548866994`. Item reads and writes MUST use that binding. `purchased` MUST be stored as the integer 0 or the integer 1.

#### Scenario: Binding name and database id
- **WHEN** the Worker configuration is read
- **THEN** it has one D1 binding named `DB` for database `shopping-list` id `b89470d6-ed97-474e-8f23-cbc548866994`

#### Scenario: Unpurchased value is zero
- **WHEN** an item is not purchased
- **THEN** its `purchased` value is the integer 0

### Requirement: Remote sort_order column
The remote `items` table MUST gain `sort_order INTEGER NOT NULL DEFAULT 0` by `ALTER TABLE` and MUST NOT be dropped. When `sort_order` already exists, that `ALTER` MUST be skipped. Existing rows MUST then receive sequential `sort_order` values starting at 1, ordered by the current `sort_order` ascending and then `id` ascending.

#### Scenario: Column is added
- **WHEN** remote `items` has no `sort_order` column
- **THEN** the column is added as `INTEGER NOT NULL DEFAULT 0` and the table is not dropped

#### Scenario: Existing column skips alter and still backfills
- **WHEN** remote `items` already has `sort_order`
- **THEN** no second column is added, the table is not dropped, and every existing row receives a sequential `sort_order` starting at 1
