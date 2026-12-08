# Tasks

## 1. Approved phone UI fixes

- [x] 1.1 Keep the checkbox mark at 18px and give it a hit area of at least 48px that does not cover the reorder handle or shift the row. Leave the handle at 48px and the add button at 56px. Verify the stylesheet and `node --import ./test/html-register.mjs --test src/index.test.js`.
- [x] 1.2 Apply the row hover tint only inside `@media (hover: hover) and (pointer: fine)`. Verify that media query wraps the hover rule.
- [x] 1.3 Start a nested row's hairline at that row's label, including the 28px indent. Verify the nested divider offset includes 28px and a top-level row's hairline stays at its own label.
- [x] 1.4 When the list has no items, show the cart mark and the visible text "Nothing to buy", and keep the add button available. Verify the served page contains "Nothing to buy" and the local test command passes.
- [x] 1.5 Paint a save or load error with the same error-container background and on-error text color as the not-authorized card. Leave that card unchanged. Verify `#error` uses those tokens and a failed save still calls `showError`.
- [x] 1.6 Paint the delete reveal with the page error color, not `#b3261e`. Verify the stylesheet no longer contains `#b3261e`.
- [x] 1.7 Give the status icon a non-visible name of Saving, Saved, or Not saved, with no extra visible title text. When `prefers-reduced-motion: reduce` is set, skip the spin, fade, drag scale, and swipe animation. Verify the status script still adds `busy`, `ok`, and `bad`, the title text stays "Shopping List", and the stylesheet has the reduced-motion rule.
- [x] 1.8 Pad the top app bar with `env(safe-area-inset-top)`. Add `env(safe-area-inset-bottom)` to the list bottom margin so the last row clears the add button and the home indicator. Keep the add button fixed above that inset. Verify those CSS expressions are in `shopping-list.html`.
- [x] 1.9 Remove the Google Fonts stylesheets. Use `Roboto, system-ui, sans-serif`. Keep the current type sizes. Verify the page source does not contain `fonts.googleapis.com` and the local test still serves the page.
- [x] 1.10 Tint the row that is being edited so its background is not the resting white. Blur still saves, including empty text. Keep 16px text, the primary underline, `autocomplete="one-time-code"`, and no delete icon. Verify the editing row has a distinct background and the editor still sets `autocomplete` to `one-time-code`.

## Workflow follow-up

- Do not change Telegram auth, D1, the bot API, or `BOT_API.md`.
- Do not deploy as part of these tasks. Implementation is a later turn.
