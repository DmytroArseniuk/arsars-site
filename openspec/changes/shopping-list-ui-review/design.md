# Design

## Context

The live page is `shopping-list.html` plus the classic scripts in `shopping-list/*.js`. The Worker serves those scripts as text. See proposal.md for why this change exists. Auth, D1, and the bot API stay as they are.

## Goals / Non-Goals

**Goals:**

- Fix the phone presentation defects in the proposal without changing list operations.
- Keep the current paper palette, type sizes, Done move, subgroup rules, and status-icon sequence.

**Non-Goals:**

- Editing `src/index.js`, `src/items.js`, D1, or `BOT_API.md`.
- Restyling `mockup/index.html`.
- Changing swipe distances, batch timing, or which row a header checkbox toggles.
- Animating a checked row's move into Done.

## Decisions

### Checkbox hit area

Keep the 18px painted box. Add padding and a matching negative margin so the hit area is at least 48px and extends toward the label, not over the reorder handle.

Alternative: make the whole row toggle. Rejected. The right half is the delete swipe, and the label opens the editor.

### Hover

Wrap `.row:hover` in `@media (hover: hover) and (pointer: fine)`.

Alternative: remove the hover tint. Rejected. It is useful with a mouse.

### Hairline

Replace the fixed `left: 102px` with an inset that tracks the label. Nested `padding-left: 28px` must move that inset by the same 28px.

### Empty and error

Add the text "Nothing to buy" next to the cart mark. Keep the mark. Style `#error` with the existing error-container tokens used by `.denied`. Point `.remove-reveal` at `--md-sys-color-error` instead of `#b3261e`.

### Status and motion

Keep the class sequence `busy`, `ok` or `bad`, `leaving`, then hidden. Set `aria-label` to Saving, Saved, or Not saved while the icon is showing, and remove it when hidden. Under `prefers-reduced-motion: reduce`, disable the spin, the opacity and transform transitions, and the drag scale. Still add and remove the same classes.

### Safe area and type

Pad the top bar with `env(safe-area-inset-top)`. Set the list bottom margin to `calc(88px + env(safe-area-inset-bottom))`. Remove the Google Fonts `<link>` tags. Set the font stack to `Roboto, system-ui, sans-serif`.

### Editor

Add a background on `li.item.editing` that is not the resting white. Do not change blur-to-save, the 16px size, or `autocomplete="one-time-code"`.

## Risks / Trade-offs

- [A larger checkbox hit area overlaps the label] → Extend it only into the gap beside the handle, and keep label clicks on the editor.
- [Removing Google Fonts changes iOS from Roboto to the system font] → Android already has Roboto. The gain is a first paint that does not wait on a third-party stylesheet.
- [Reduced motion hides the check too abruptly] → Keep the same hold before hiding. Only the spin and the fade animation stop.
- [Error-container on `#error` makes short failures taller] → The text already pushes the list. The container makes the same message readable.

## Migration Plan

Ship with the shopping-list page. Rollback is the previous HTML and client scripts. No data migration.

## Open Questions

None. Dmytro confirms this change before any production edit.
