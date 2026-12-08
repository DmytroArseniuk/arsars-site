# Spec Delta

## Purpose

Allows the shopping list only for current members of Dmytro's Telegram group, using Telegram initData, and shows a blank page to everyone else.

## ADDED Requirements

### Requirement: Validate Telegram initData
The Worker SHALL validate Telegram Web App `initData` with the bot token before it treats the caller as a known user. Validation SHALL use Telegram's Mini App data-check (HMAC-SHA256 over the data-check string). The Worker SHALL reject missing `initData`, a missing or mismatched hash, and `initData` whose `auth_date` is more than 24 hours old.

#### Scenario: initData is missing
- **WHEN** a caller opens the app or calls an endpoint with no `initData`
- **THEN** the Worker rejects the caller and does not treat them as a group member

#### Scenario: initData hash is invalid
- **WHEN** a caller presents `initData` whose hash does not match the bot token
- **THEN** the Worker rejects the caller and does not treat them as a group member

#### Scenario: initData is older than 24 hours
- **WHEN** a caller presents `initData` whose `auth_date` is more than 24 hours old
- **THEN** the Worker rejects the caller and does not treat them as a group member

#### Scenario: initData is valid and fresh
- **WHEN** a caller presents `initData` with a matching hash and an `auth_date` within 24 hours
- **THEN** the Worker accepts the Telegram user id from that `initData` and checks group membership

### Requirement: Allow only Dmytro's group members
The Worker SHALL allow the shopping list only when the validated user is a current member of the configured Telegram group (Dmytro's group). Membership SHALL be read from Telegram for that configured chat id. The Worker SHALL allow statuses `creator`, `administrator`, `member`, and `restricted` while the user is still in the chat. The Worker SHALL deny statuses `left` and `kicked`.

#### Scenario: Current member is allowed
- **WHEN** the validated user's membership status in the configured group is `creator`, `administrator`, or `member`
- **THEN** the Worker treats the caller as an allowed group member

#### Scenario: Restricted user still in the chat is allowed
- **WHEN** the validated user's membership status is `restricted` and Telegram still counts the user as in the chat
- **THEN** the Worker treats the caller as an allowed group member

#### Scenario: User who left or was removed is denied
- **WHEN** the validated user's membership status in the configured group is `left` or `kicked`
- **THEN** the Worker does not treat the caller as an allowed group member

#### Scenario: User from another chat is denied
- **WHEN** the validated user is not a member of the configured group chat
- **THEN** the Worker does not treat the caller as an allowed group member

### Requirement: Blank page for everyone else
A caller who is not an allowed group member SHALL see a blank page. The page SHALL be an empty document with no shopping-list interface and no error text. Missing `initData`, invalid `initData`, and non-membership SHALL produce that same blank page. The page SHALL stay blank until the Worker accepts the caller as an allowed group member.

#### Scenario: Non-member sees a blank page
- **WHEN** someone who is not an allowed group member opens the Web App
- **THEN** the page is blank and shows no shopping-list interface and no error text

#### Scenario: Invalid initData sees a blank page
- **WHEN** someone opens the Web App with missing or invalid `initData`
- **THEN** the page is blank and shows no shopping-list interface and no error text

#### Scenario: Allowed member sees the list
- **WHEN** the Worker accepts the caller as an allowed group member
- **THEN** the page is no longer required to stay blank and shows the shopping-list interface

### Requirement: Secrets stay out of source
The bot token and the configured group chat id SHALL be supplied as Worker configuration. They SHALL NOT be committed in source.

#### Scenario: Repository does not contain the bot token
- **WHEN** the application source is read from the repository
- **THEN** the bot token and the group chat id are not present in that source
