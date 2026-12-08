# Spec Delta

## Purpose

Opens the shopping-list Web App from an inline button in a topic of Dmytro's Telegram group.

## ADDED Requirements

### Requirement: Inline button in the group topic
The configured forum topic of Dmytro's Telegram group SHALL contain an inline button that opens the shopping-list Web App. The control SHALL be an inline keyboard button in that topic. It SHALL NOT be the Telegram chat menu button.

#### Scenario: Member sees the button in the topic
- **WHEN** a group member opens the configured forum topic
- **THEN** the topic shows an inline button for the shopping-list Web App

#### Scenario: Chat menu button is not the entry
- **WHEN** a group member looks for the shopping list
- **THEN** the entry that opens it is the inline button in the topic, not the chat menu button

### Requirement: Button opens the Worker Web App
The inline button SHALL open the shopping-list Web App URL served by the Cloudflare Worker.

#### Scenario: Member presses the button
- **WHEN** a group member presses the inline button inside Telegram
- **THEN** Telegram opens the shopping-list Web App at the Worker URL
