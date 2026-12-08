# Design

## Context

See proposal.md for why this change exists. The repository on `main` is a static greeting (`index.html`) plus `docs/README.md`, which still describes a Telegram chat menu button. There is no Worker script and no OpenSpec capability under `openspec/specs/`.

Two untracked files are already in the working tree and this change does not modify them:

- `wrangler.jsonc` names the Worker `shopping-list-worker`, sets `main` to `src/index.js`, and binds `DB` to D1 database `shopping-list` (`b89470d6-ed97-474e-8f23-cbc548866994`).
- `shopping-list.html` is the member interface. It already calls `GET /api/items`, `POST /api/items`, `DELETE /api/items/:id`, and `POST /api/items/:id/toggle`. It renders that interface immediately and does not send Telegram `initData`.

`src/index.js` does not exist yet. The `items` table is created by a separate job. This design does not create it.

## Goals / Non-Goals

**Goals:**

- Implement the three capabilities in this change's specs on top of the Worker entry and D1 binding already declared in `wrangler.jsonc`.
- Keep the API paths `shopping-list.html` already uses, and add the membership gate those files do not implement yet.
- Leave `index.html` as the public greeting.

**Non-Goals:**

- Creating, migrating, or altering the D1 table `items`. No Wrangler D1 command and no `CREATE TABLE` in the Worker.
- Replacing `index.html` or introducing a frontend framework.
- Using the Telegram chat menu button.
- Committing the bot token, group chat id, or topic id.

## Decisions

### Use the existing Wrangler file and binding

The Worker is configured with the `wrangler.jsonc` already in the tree. Binding name `DB`. Database name `shopping-list`. Database id `b89470d6-ed97-474e-8f23-cbc548866994`.

Alternative: add a `wrangler.toml` with the same binding. Rejected. A second config would disagree with the file that is already present.

`BOT_TOKEN` and `GROUP_CHAT_ID` are Wrangler secrets. They are not keys in `wrangler.jsonc`. `TOPIC_ID` and the public Web App URL are supplied the same way when the inline button is posted. They are not written into source.

### Worker entry is `src/index.js`

`wrangler.jsonc` already sets `main` to `src/index.js`. That module serves the page and the four operations. It uses the D1 binding `env.DB` and Web Crypto for HMAC. It does not take a Node dependency.

Alternative: a TypeScript Worker and a build step. Rejected. The repo has no `package.json`, and the script is small enough as one module.

### API paths match `shopping-list.html`

| Operation | Method and path |
| --- | --- |
| list | `GET /api/items` |
| add | `POST /api/items` with JSON `{ "text": string }` |
| delete | `DELETE /api/items/:id` |
| toggle-purchased | `POST /api/items/:id/toggle` |

The spec name is toggle-purchased. The path is `/toggle` because that is what `shopping-list.html` already calls.

Alternative: `POST /api/items/:id/toggle-purchased`. Rejected. The page would miss the Worker and the checkbox would not persist.

SQL, using bound parameters only:

- List: `SELECT id, text, purchased, created_at FROM items ORDER BY created_at ASC, id ASC`
- Add: `INSERT INTO items (text) VALUES (?)` after trim, rejecting empty text and text longer than 500 characters
- Delete: `DELETE FROM items WHERE id = ?` (a missing id changes nothing)
- Toggle: `UPDATE items SET purchased = 1 - purchased WHERE id = ? AND purchased IN (0, 1)`

`purchased` stays the integer 0 or 1. The insert relies on the table default `0` and on `created_at` default `(datetime('now'))`. The Worker does not create the table.

An allowed member receives JSON for list and for a successful add or toggle. A missing id on toggle returns 404 and writes nothing. Delete of a missing id returns 200 and writes nothing. Rejected text returns 400 and writes nothing.

### `initData` on every API call

The client sends the raw Telegram Web App `initData` as `Authorization: tma <initData>` on list, add, delete, and toggle. The Worker validates it before any D1 read or write.

Validation follows Telegram's Mini App check:

1. Parse `initData` as a query string. Reject it when `hash` or `auth_date` is missing, or when `auth_date` is more than 86400 seconds behind the current time.
2. Build the data-check string from every field except `hash`, sorted by key, joined with `\n` as `key=value`.
3. `secret_key = HMAC_SHA256(key "WebAppData", message bot token)`.
4. Accept the payload only when hex HMAC-SHA256 of the data-check string, keyed by `secret_key`, equals `hash`.

The Telegram user id comes from the validated `user` field. The Worker then calls Bot API `getChatMember` for `GROUP_CHAT_ID` and that user id. Status `creator`, `administrator`, or `member` is allowed. Status `restricted` is allowed only when `is_member` is true. Status `left` or `kicked`, any other status, and a failed Bot API call are denied.

There is no membership cache. A member who leaves or is removed is denied on the next request.

Alternative: put `initData` in the query string. Rejected. It would show up in request logs. Alternative: cache `getChatMember` for a minute. Rejected. A removed member would keep access until the cache expired.

A caller who fails validation or membership receives HTTP 401 with an empty body for every API operation. The body contains no item text. The Worker does not indicate which check failed.

### Blank page until access is granted

`GET /` returns an HTML document whose body is empty, plus the script that asks Telegram for `initData` and calls `GET /api/items`. The shopping-list interface from `shopping-list.html` is rendered into the page only after that call returns 200. A 401, a network failure, or a missing `Telegram.WebApp.initData` leaves the document empty. No error string is shown.

Alternative: serve `shopping-list.html` as it stands and hide the list with CSS when auth fails. Rejected. The interface markup would already be on the page for anyone who opens the URL.

`index.html` is not the Web App and is not served by this Worker.

### Inline button in the forum topic

A bot message in the configured topic uses an inline keyboard. The button is a `web_app` button whose URL is the Worker URL of `GET /`. The message is sent with `message_thread_id` set to the configured topic id. The bot does not call `setChatMenuButton`.

The button is posted once the Worker URL is known. Posting it is a Bot API `sendMessage`. It is not a D1 operation.

### Table ownership

The separate job that creates `items` owns the schema. The expected columns are `id INTEGER PRIMARY KEY AUTOINCREMENT`, `text TEXT NOT NULL`, `purchased INTEGER NOT NULL DEFAULT 0`, `created_at TEXT NOT NULL DEFAULT (datetime('now'))`. If the table is missing, the Worker fails the request. It does not run `CREATE TABLE` or a Wrangler D1 migration to repair that.

## Risks / Trade-offs

- [Untracked `shopping-list.html` shows the list with no auth] → Apply changes the served page so the interface appears only after `GET /api/items` succeeds. Do not leave the current static body as the document non-members receive.
- [Untracked `wrangler.jsonc` is the binding source of truth] → Implementation keeps that database name, id, and binding. It does not add a second D1 config.
- [Table may not exist when the Worker is first called] → Do not create it here. List and writes fail until the other job has created `items`.
- [`getChatMember` on every API call] → Accepted for a single small group. A Telegram outage denies everyone, including members, which fails closed.
- [Bot token in the Worker] → Secret only. A wrong token fails closed with the blank page.
- [Delete is idempotent and toggle of a missing id is 404] → The page reloads the list after either call, so the checkbox matches stored `purchased`.

## Migration Plan

1. Keep `wrangler.jsonc` and its D1 binding. Do not run Wrangler D1 commands and do not create `items`.
2. Add `src/index.js` and serve the blank-until-authorized page. Keep `index.html` unchanged.
3. Set `BOT_TOKEN` and `GROUP_CHAT_ID` as Worker secrets outside the repository.
4. After the Worker URL exists, post the inline `web_app` button in the configured topic.
5. Rollback is to stop routing traffic to the Worker. `index.html` stays in place. Rows already in `items` stay; this change does not delete the database.
