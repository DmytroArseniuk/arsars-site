# Shopping list bot API

Base URL: `https://keryx.arsars.com`

Every path below is implemented by rewriting `/api/bot/...` onto the existing item handlers. No other bot operation exists. Telegram `initData` does not authorize these routes, and this bearer token does not authorize `/api/items`.

## Auth

Send this header on every request:

```
Authorization: Bearer <BOT_API_TOKEN>
```

`BOT_API_TOKEN` is the Worker secret of that name. The header is trimmed, then must match `Bearer` plus one space plus the token. The token cannot contain whitespace. The scheme is case-sensitive.

The call is rejected with an empty `401` and no database read when any of these is true:

- the header is missing or is not `Bearer <token>`
- `BOT_API_TOKEN` is unset or empty
- `BOT_API_TOKEN` is equal to `BOT_TOKEN`
- the bearer value is equal to `BOT_TOKEN`

There is no admin route and no Telegram send or edit route. A path under `/api/bot` that is not listed here, including `/api/bot` itself, is an empty `404` after the bearer check.

JSON responses use `content-type: application/json; charset=utf-8`. Empty responses have an empty body. A body that is not JSON is treated as missing and fails the routes that require one.

## Item

List, add, and toggle return this object. `parent_id` is `null` for a regular row. `0` means the row is nested and has no parent row. Any other integer is the parent row id.

| Field | Type |
| --- | --- |
| `id` | integer |
| `text` | string |
| `purchased` | integer, `0` or `1` |
| `created_at` | string |
| `sort_order` | integer |
| `parent_id` | integer or `null` |

## GET /api/bot/items

Lists every item, ordered by `sort_order` ascending, then `id` ascending.

Headers: `Authorization: Bearer <BOT_API_TOKEN>`

Request body: none

Response `200`: array of Item. An empty list is `[]`.

Example request:

```http
GET /api/bot/items HTTP/1.1
Host: keryx.arsars.com
Authorization: Bearer <BOT_API_TOKEN>
```

Example response `200`:

```json
[
  {
    "id": 1,
    "text": "Milk",
    "purchased": 0,
    "created_at": "2026-12-06 15:00:00",
    "sort_order": 1,
    "parent_id": null
  }
]
```

## POST /api/bot/items

Adds one row. Only `text` is read. `purchased` is stored as `0`, `parent_id` as `null`, and `sort_order` as one more than the current maximum (or `1` when the table is empty). `text` is trimmed. A string that is empty after trimming is stored as `""`.

Headers: `Authorization: Bearer <BOT_API_TOKEN>`

Request body:

| Field | Type | Required |
| --- | --- | --- |
| `text` | string | yes |

Any other field is ignored. Missing `text`, or a `text` that is not a string, is an empty `400` and does not insert.

Response `201`: the new Item.

Example request:

```http
POST /api/bot/items HTTP/1.1
Host: keryx.arsars.com
Authorization: Bearer <BOT_API_TOKEN>
Content-Type: application/json

{"text": "Milk"}
```

Example response `201`:

```json
{
  "id": 4,
  "text": "Milk",
  "purchased": 0,
  "created_at": "2026-12-06 15:04:00",
  "sort_order": 4,
  "parent_id": null
}
```

## POST /api/bot/items/{id}/toggle

`id` is one or more digits.

Flips that row's `purchased` between `0` and `1`. The body is ignored.

The same new value is then written onto each following row in list order whose `parent_id` is not null, while that row is still in the same purchased section as the toggled row was before the flip. Order is unpurchased rows by `sort_order`, then `id`, followed by purchased rows by `sort_order`, then `id`. The walk stops at the next row with `parent_id` null, or at the next section.

A missing id is an empty `404`.

Headers: `Authorization: Bearer <BOT_API_TOKEN>`

Request body: none

Response `200`: the toggled Item after the flip. Follower updates are stored and are not included in this object.

Example request:

```http
POST /api/bot/items/1/toggle HTTP/1.1
Host: keryx.arsars.com
Authorization: Bearer <BOT_API_TOKEN>
```

Example response `200`:

```json
{
  "id": 1,
  "text": "Milk",
  "purchased": 1,
  "created_at": "2026-12-06 15:00:00",
  "sort_order": 1,
  "parent_id": null
}
```

## DELETE /api/bot/items/{id}

`id` is one or more digits. Deletes that row. A missing id still returns `200` and changes nothing.

Headers: `Authorization: Bearer <BOT_API_TOKEN>`

Request body: none

Response `200`: empty body

Example request:

```http
DELETE /api/bot/items/4 HTTP/1.1
Host: keryx.arsars.com
Authorization: Bearer <BOT_API_TOKEN>
```

Example response `200`: empty body

## POST /api/bot/items/reorder

Sets `sort_order` for each pair. The JSON body is the array itself, not an object. An unknown `id` is sent to the database and does not fail the request. An empty array is `200` and does not write.

Headers: `Authorization: Bearer <BOT_API_TOKEN>`

Request body: array of

| Field | Type | Required |
| --- | --- | --- |
| `id` | integer | yes |
| `sort_order` | integer | yes |

A body that is not a JSON array, or any pair whose `id` or `sort_order` is not an integer, is an empty `400` and does not write. A database failure is an empty `500`.

Response `200`: empty body

Example request:

```http
POST /api/bot/items/reorder HTTP/1.1
Host: keryx.arsars.com
Authorization: Bearer <BOT_API_TOKEN>
Content-Type: application/json

[{"id": 2, "sort_order": 1}, {"id": 1, "sort_order": 2}]
```

Example response `200`: empty body

## POST /api/bot/items/{id}/parent

`id` is one or more digits. Sets that row's `parent_id`.

Headers: `Authorization: Bearer <BOT_API_TOKEN>`

Request body:

| Field | Type | Required |
| --- | --- | --- |
| `parent_id` | integer, `0`, or `null` | yes |

`null` clears the parent. `0` stores `0` and does not look up a parent row. Any other integer must be a different row that exists and whose own `parent_id` is null.

Empty `400` and no write when the body is not a JSON object, `parent_id` is absent, `parent_id` is not an integer or `null`, `parent_id` is this row's id, or the parent row is missing or itself nested. Empty `404` when this id does not exist.

Response `200`: empty body

Example request:

```http
POST /api/bot/items/2/parent HTTP/1.1
Host: keryx.arsars.com
Authorization: Bearer <BOT_API_TOKEN>
Content-Type: application/json

{"parent_id": 1}
```

Example response `200`: empty body

## POST /api/bot/items/batch

Applies `actions` in order in one request. If any action is invalid, the response is an empty `400` and nothing is written. An empty `actions` array does not read the database and returns `{ "ids": {} }`.

Headers: `Authorization: Bearer <BOT_API_TOKEN>`

Request body:

| Field | Type | Required |
| --- | --- | --- |
| `actions` | array of actions | yes |

An action is one of the objects below. `id` and `parent_id` may be an integer row id or a `client_id` string created by an earlier `add` in this same batch.

### add

| Field | Type | Required |
| --- | --- | --- |
| `op` | `"add"` | yes |
| `client_id` | non-empty string, unique in this batch | yes |
| `text` | string, trimmed before storage | yes |
| `purchased` | `0` or `1` | no, default `0` |
| `parent_id` | integer, `0`, `null`, or a `client_id` | no, default `null` |

`parent_id` `0` is stored as `0`. Any other non-null parent must already exist in this batch and must itself have `parent_id` null. `sort_order` is one more than the current maximum.

### toggle

| Field | Type | Required |
| --- | --- | --- |
| `op` | `"toggle"` | yes |
| `id` | integer or `client_id` | yes |
| `purchased` | `0` or `1` | no |

When `purchased` is omitted, the row flips between `0` and `1`. When it is `0` or `1`, the row is set to that value. Any other `purchased` is invalid. The same value is applied to the following nested rows in that row's previous section, using the same stop rule as `POST /api/bot/items/{id}/toggle`.

### parent

| Field | Type | Required |
| --- | --- | --- |
| `op` | `"parent"` | yes |
| `id` | integer or `client_id` | yes |
| `parent_id` | integer, `0`, `null`, or a `client_id` | yes |

`null` clears it. `0` stores `0`. Any other parent must exist, must not be the row itself, and must have `parent_id` null.

### delete

| Field | Type | Required |
| --- | --- | --- |
| `op` | `"delete"` | yes |
| `id` | integer or `client_id` | yes |

The id must exist in the batch. A missing id fails the whole batch.

### reorder

| Field | Type | Required |
| --- | --- | --- |
| `op` | `"reorder"` | yes |
| `items` | array of `{ "id": integer or client_id, "sort_order": integer }` | yes |

Every id must exist. This is stricter than `POST /api/bot/items/reorder`, which does not fail on an unknown id.

Any other `op`, a missing row, or a failed parent link is an empty `400` and no write.

Response `200`:

| Field | Type |
| --- | --- |
| `ids` | object mapping each created `client_id` that still exists to its new integer `id` |

Example request:

```http
POST /api/bot/items/batch HTTP/1.1
Host: keryx.arsars.com
Authorization: Bearer <BOT_API_TOKEN>
Content-Type: application/json

{"actions":[{"op":"add","client_id":"c1","text":" Milk "},{"op":"toggle","id":"c1","purchased":1}]}
```

Example response `200`:

```json
{"ids":{"c1":5}}
```

The stored text for that add is `"Milk"` and `purchased` is `1`.
