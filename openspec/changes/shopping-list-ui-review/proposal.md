# Proposal

## Why

The live phone list at `https://keryx.arsars.com/shopping-list` is usable, and its gestures should stay. A few layout details make it harder to use on a phone: the checkbox is an 18px target, a touch can leave a hover tint, a nested hairline ignores the indent, the empty list is an unlabeled icon, a save error is faint next to the not-authorized card, and the last row can sit under the add button when the home indicator is inset.

## What Changes

What stays:

- Document scroll, with the 56px add button fixed at the bottom-right.
- Warm paper background `#f4f3ef`, white list card, ink `#1e1d1a`, and the current type sizes.
- Status icon after the title: spinner while a request is in flight, green check or red mark, then fade, hidden at rest.
- Done label, muted strikethrough, and an immediate move under Done. No new move animation.
- Group title at 18px medium, 28px nested indent, header-only subgroup toggle, and drag that still works after a toggle.
- No delete icon. Right-half swipe still reveals a remove action and deletes past 72px.
- Item fields stay 16px with `autocomplete="one-time-code"`, so iOS does not zoom or offer to save a password.
- The not-authorized card stays.

What changes, and only these:

- The checkbox keeps an 18px mark and gains a 48px hit area that does not cover the reorder handle and does not shift the row.
- Hover tint applies only for a fine pointer that can hover, so a tap does not leave the row darkened.
- The hairline on a nested row starts at that row's label, following the 28px indent.
- An empty list shows the cart mark and the words "Nothing to buy".
- A save or load error uses the same error-container colors as the not-authorized card.
- The delete reveal uses that page error color, not `#b3261e`.
- The status icon gains a non-visible name of Saving, Saved, or Not saved, with no extra title text. When `prefers-reduced-motion` is on, skip the spin, fade, drag scale, and swipe animation. The states still change.
- The top app bar includes the top safe-area inset. The list bottom margin adds the bottom inset so the last row clears the add button and the home indicator.
- The page does not request Google Fonts. The font stack is Roboto, then the platform UI font.
- The row being edited is tinted. Blur still saves, including empty text.

## Capabilities

### New Capabilities

- `shopping-list`: Phone presentation of the live list: touch targets, color, type, motion, empty and error states, Done, subgroups, the editor, the add button, and the status icon.

### Modified Capabilities

## Impact

- `shopping-list.html` and `shopping-list/*.js` only.
- No change to Telegram initData auth, D1, the bot API, or `BOT_API.md`.
- No change to `mockup/index.html`.
- No secrets in this change.
