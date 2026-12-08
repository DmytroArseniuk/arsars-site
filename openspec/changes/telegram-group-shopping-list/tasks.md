# Tasks

## 1. Worker entry and D1 binding

- [ ] 1.1 Keep the existing `wrangler.jsonc` binding `DB` to database `shopping-list` id `b89470d6-ed97-474e-8f23-cbc548866994`, and verify those three values are still the only D1 binding. Do not run Wrangler, npm, or any D1 or database command, and do not add a migration or `CREATE TABLE`.
- [ ] 1.2 Add `src/index.js` as the Worker `fetch` handler for `GET /`, `GET /api/items`, `POST /api/items`, `DELETE /api/items/:id`, and `POST /api/items/:id/toggle`, and verify with `node --test` that those paths are dispatched and that `index.html` is not the handler's page.

## 2. Telegram access

- [ ] 2.1 Validate Telegram `initData` with HMAC-SHA256 (data-check string, key `"WebAppData"`, 24-hour `auth_date`) and verify with `node --test` that a matching fresh payload is accepted and that a missing payload, a bad hash, and an `auth_date` older than 24 hours are rejected.
- [ ] 2.2 Allow the caller only when `getChatMember` for the configured group returns `creator`, `administrator`, `member`, or `restricted` with `is_member` true, and verify with `node --test` and a fake Bot API that those statuses pass and that `left`, `kicked`, and a failed Bot API call are denied.
- [ ] 2.3 Return HTTP 401 with an empty body and perform no D1 read or write when validation or membership fails, and verify with `node --test` that a fake `DB.prepare` is not called and the body is empty.
- [ ] 2.4 Read `BOT_TOKEN` and `GROUP_CHAT_ID` from Worker environment only, and verify by search that `src/` and `wrangler.jsonc` contain neither a bot token nor a group chat id literal. Update `.cursor/rules/project.mdc` so it allows this Worker, and verify the rule no longer says a backend must not be added.

## 3. Shopping-list behavior

- [ ] 3.1 Implement list, add, delete, and toggle against `env.DB` using the SQL in `design.md` (oldest-first list, trim and 500-character limit, `purchased` flipped only between 0 and 1, delete of one id, no `CREATE TABLE`), and verify with `node --test` on a fake D1 that those cases hold and that a search of `src/` finds no `CREATE TABLE`.
- [ ] 3.2 Serve `GET /` as an empty document that renders the checkbox list, add control, and delete control only after `GET /api/items` returns 200, sending `Authorization: tma <initData>` on every API call, and verify with `node --test` that the served HTML body is empty of list markup, that a non-200 list leaves it empty, and that the script calls `GET /api/items`, `POST /api/items`, `DELETE /api/items/:id`, and `POST /api/items/:id/toggle`.

## 4. Topic button and docs

- [ ] 4.1 Add a payload builder for the forum-topic message: inline keyboard, `web_app` URL of the Worker `GET /`, and `message_thread_id`. Verify with `node --test` that the payload has those fields and does not call `setChatMenuButton`. Do not send the message and do not touch D1.
- [ ] 4.2 Update `docs/README.md` so access is the inline button in the group topic, and verify the page no longer tells readers to open the shopping list from the chat menu button.

## 5. Integration

- [ ] 5.1 Verify with one `node --test` that a non-member `GET /api/items` returns an empty 401 and does not touch D1, and that an allowed member can list, add, delete, and toggle `purchased` between 0 and 1 on a fake D1.

## Workflow follow-up

- Deploy the Worker and set `BOT_TOKEN` and `GROUP_CHAT_ID` only after the separate job has created table `items`. Do not create or migrate that table from this change.
- Post the inline topic button once the Worker URL is known.
- Archive this change after review.
