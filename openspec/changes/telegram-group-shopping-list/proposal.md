# Proposal

## Why

Dmytro's Telegram group needs a shared shopping list that members can change from inside Telegram. The repository today is a static greeting page (`index.html`) with no shared items, no membership check, and no way to open a list from a group topic.

## What Changes

- Add a Telegram Web App shopping list. Group members add items, delete items, and mark items purchased with checkboxes.
- Authenticate every use with Telegram `initData`. Only members of Dmytro's Telegram group can use the app. Anyone else sees a blank page.
- Persist items in the existing Cloudflare D1 database `shopping-list` (`b89470d6-ed97-474e-8f23-cbc548866994`), table `items`, with `purchased` stored as `0` or `1`.
- Serve the shopping-list page from a Cloudflare Worker that exposes list, add, delete, and toggle-purchased operations and validates `initData`.
- Open the Web App from an inline button in the Telegram group topic.
- Configure the Worker with Wrangler and a D1 binding to `shopping-list`.
- Replace the access path described in `docs/README.md` (Telegram chat menu button) with the inline topic button. The public greeting page stays the static `index.html`.

Table creation is out of scope. Another job creates `items`. This change specifies the schema and binds the Worker to the database. It does not run Wrangler, D1, or other database commands to create the table.

Assumptions recorded here (no chat id, topic id, or bot token was provided):

- The allowed group is one configured Telegram chat id for Dmytro's group, supplied to the Worker as configuration, not hard-coded in source.
- The topic is one configured forum topic id in that group.
- A bot that is a member of the group posts the inline button. The bot token is a Worker secret.
- Missing, invalid, or non-member `initData` all produce the same blank page. The app does not explain which check failed.
- The list is shared. Any allowed member can add, delete, or toggle any item.
- Item text is required after trimming and is limited to 500 characters.
- The list is returned oldest-first (`created_at`, then `id`).
- `initData` older than 24 hours is rejected.

## Capabilities

### New Capabilities

- `shopping-list`: Shared list behavior (add, delete, mark purchased), the D1 `items` contract, and the Worker's list, add, delete, and toggle-purchased operations, including Wrangler configuration of the D1 binding.
- `telegram-group-access`: Validation of Telegram `initData` and the rule that only current members of Dmytro's group can use the app; everyone else gets a blank page.
- `telegram-topic-launch`: An inline button in the group topic that opens the shopping-list Web App.

### Modified Capabilities

None. `openspec/specs/` has no capabilities yet.

## Impact

- New Worker application and Wrangler config in this repository. No Worker or `wrangler.toml` exists today.
- D1 database `shopping-list` (`b89470d6-ed97-474e-8f23-cbc548866994`) is read and written at runtime. The `items` table is created elsewhere and must match the schema in the `shopping-list` spec.
- Telegram Bot API is used to validate membership and to place the inline button. Bot token, chat id, and topic id are configuration, not committed secrets.
- `docs/README.md` still says access is a chat menu button. That description is updated to the inline topic button.
- `.cursor/rules/project.mdc` currently says not to add a backend until one exists and that access is the chat menu button. Implementation updates that rule once the Worker is part of the repository.
- `index.html` remains the public static greeting. The shopping list is the Worker-served Web App, not a replacement of that greeting.
