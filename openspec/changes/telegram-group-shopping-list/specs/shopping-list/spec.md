# Spec Delta

## Purpose

Stores the shared shopping list for Dmytro's Telegram group and lets members add, delete, and mark items purchased.

## ADDED Requirements

### Requirement: Worker serves the shopping-list page
The Cloudflare Worker SHALL serve the shopping-list Web App page. For an allowed group member, that page SHALL include the shopping-list interface.

#### Scenario: Allowed member opens the Web App
- **WHEN** an allowed group member opens the shopping-list Web App
- **THEN** the Worker serves the shopping-list page and the member sees the list interface

### Requirement: List endpoint
The Worker SHALL expose a list endpoint. For an allowed group member it SHALL return every stored item, ordered by `created_at` ascending and then `id` ascending. Each item SHALL include `id`, `text`, `purchased`, and `created_at`.

#### Scenario: Member loads the shared list
- **WHEN** an allowed group member calls the list endpoint and two items exist
- **THEN** the response contains both items, with the older `created_at` first, and each item includes `id`, `text`, `purchased`, and `created_at`

### Requirement: Add endpoint
The Worker SHALL expose an add endpoint. When an allowed group member submits trimmed text of 1 to 500 characters, the Worker SHALL create exactly one item with that text and `purchased` 0.

#### Scenario: Member adds an item
- **WHEN** an allowed group member adds the text "Bread"
- **THEN** the list contains a new item whose `text` is "Bread" and whose `purchased` is 0

### Requirement: Reject empty or oversized text
The add endpoint SHALL NOT create an item when the trimmed text is empty or longer than 500 characters.

#### Scenario: Member submits blank text
- **WHEN** an allowed group member submits text that is empty after trimming
- **THEN** no new item is stored

#### Scenario: Member submits text over 500 characters
- **WHEN** an allowed group member submits text longer than 500 characters
- **THEN** no new item is stored

### Requirement: Delete endpoint
The Worker SHALL expose a delete endpoint. For an allowed group member it SHALL remove only the item with the given `id`.

#### Scenario: Member deletes an existing item
- **WHEN** an allowed group member deletes an existing item id
- **THEN** that item is no longer stored and every other item remains

#### Scenario: Member deletes a missing id
- **WHEN** an allowed group member deletes an id that is not stored
- **THEN** the stored items are unchanged

### Requirement: Toggle-purchased endpoint
The Worker SHALL expose a toggle-purchased endpoint. For an allowed group member it SHALL flip that item's `purchased` value from 0 to 1 or from 1 to 0.

#### Scenario: Member marks an item purchased
- **WHEN** an allowed group member toggles an item whose `purchased` is 0
- **THEN** that item's `purchased` becomes 1

#### Scenario: Member clears a purchased item
- **WHEN** an allowed group member toggles an item whose `purchased` is 1
- **THEN** that item's `purchased` becomes 0

#### Scenario: Member toggles a missing id
- **WHEN** an allowed group member toggles an id that is not stored
- **THEN** no item is created and the stored items are unchanged

### Requirement: Checkbox shows purchased state
The shopping-list page SHALL show each item with a checkbox. An unchecked checkbox SHALL mean `purchased` is 0. A checked checkbox SHALL mean `purchased` is 1. Changing a checkbox SHALL call the toggle-purchased endpoint for that item.

#### Scenario: Member checks an item
- **WHEN** an allowed group member checks the checkbox of an unchecked item
- **THEN** the page calls the toggle-purchased endpoint and the checkbox is shown checked

#### Scenario: Member unchecks an item
- **WHEN** an allowed group member clears the checkbox of a checked item
- **THEN** the page calls the toggle-purchased endpoint and the checkbox is shown unchecked

### Requirement: Item row shape in D1
The system SHALL store each item as a row in Cloudflare D1 database `shopping-list` (id `b89470d6-ed97-474e-8f23-cbc548866994`), table `items`, with `id INTEGER PRIMARY KEY AUTOINCREMENT`, `text TEXT NOT NULL`, `purchased INTEGER NOT NULL DEFAULT 0`, and `created_at TEXT NOT NULL DEFAULT (datetime('now'))`.

#### Scenario: Added item matches the row shape
- **WHEN** an allowed group member adds an item
- **THEN** the new `items` row has a positive integer `id`, non-empty `text`, `purchased` 0, and a `created_at` value

### Requirement: Purchased is zero or one
The system SHALL store `purchased` only as the integer 0 or the integer 1. D1 has no BOOLEAN type, so the system SHALL NOT use a BOOLEAN column for `purchased`.

#### Scenario: Unpurchased item stores zero
- **WHEN** an item is not purchased
- **THEN** its `purchased` value is the integer 0

#### Scenario: Purchased item stores one
- **WHEN** an item is purchased
- **THEN** its `purchased` value is the integer 1

### Requirement: No item data for other callers
The list, add, delete, and toggle-purchased endpoints SHALL NOT return item text and SHALL NOT add, delete, or toggle an item when the caller is not an allowed group member.

#### Scenario: Non-member calls the list endpoint
- **WHEN** a caller who is not an allowed group member calls the list endpoint
- **THEN** the response body contains no item text and the stored items are unchanged

#### Scenario: Non-member calls a mutating endpoint
- **WHEN** a caller who is not an allowed group member calls add, delete, or toggle-purchased
- **THEN** the stored items are unchanged

### Requirement: Wrangler binds the D1 database
The Worker SHALL be configured with Wrangler. That configuration SHALL bind D1 database `shopping-list` (id `b89470d6-ed97-474e-8f23-cbc548866994`) for reads and writes of `items`.

#### Scenario: Allowed member changes the list
- **WHEN** an allowed group member uses the list, add, delete, or toggle-purchased endpoint
- **THEN** the Worker reads or writes table `items` through the Wrangler D1 binding to database `shopping-list`
