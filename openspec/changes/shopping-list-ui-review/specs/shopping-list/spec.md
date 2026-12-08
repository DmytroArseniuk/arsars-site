# Spec Delta

## Purpose

Phone presentation of the live shopping list: touch targets, color, type, motion, and the empty, error, Done, subgroup, editor, add, and status-icon states.

## ADDED Requirements

### Requirement: Checkbox hit area
The visible checkbox MUST stay 18px. Its tappable area MUST be at least 48 by 48 CSS pixels and MUST NOT cover the reorder handle. Expanding it MUST NOT move the handle, the label, or the row. The reorder handle MUST stay 48 by 48, and the add button MUST stay 56 by 56.

#### Scenario: A tap beside the checkbox checks the row
- **WHEN** the user taps within the checkbox hit area and not on the reorder handle
- **THEN** that checkbox toggles and the row layout does not shift

### Requirement: Row hover does not stick
A row background tint on hover MUST apply only when the primary pointer can hover. A touch tap MUST NOT leave the row in the hover tint.

#### Scenario: A touch tap does not tint the row
- **WHEN** the user taps a row on a touch screen and lifts
- **THEN** the row does not keep a hover background

### Requirement: Nested row divider follows the indent
The hairline between rows MUST start at that row's label. A nested row's indent MUST move its hairline with the label. A top-level row's hairline MUST stay aligned with its own label.

#### Scenario: Nested hairline
- **WHEN** a row is nested
- **THEN** the hairline above that row starts at the same horizontal position as its label

### Requirement: Empty list is named
When the list has no items, the page MUST show the cart mark and the visible text "Nothing to buy". The add button MUST stay available. The empty state MUST NOT be only an unlabeled icon.

#### Scenario: Empty list
- **WHEN** the list has no items
- **THEN** the cart mark and the text "Nothing to buy" are visible, and the add button is visible

### Requirement: Save errors use the denied colors
A load or save error under the title MUST use the same error-container background and on-error text color as the not-authorized card. That card MUST stay unchanged. The error text MUST remain until a later successful load or save clears it.

#### Scenario: A failed save is visible
- **WHEN** saving the list fails
- **THEN** the error text is shown on the error-container color under the title and stays until a later success clears it

### Requirement: One error red
The delete-swipe reveal MUST use the same error color as the error text. It MUST NOT use a second red.

#### Scenario: Swipe reveal matches the error color
- **WHEN** the user swipes a row toward delete
- **THEN** the revealed background is the page error color

### Requirement: Status icon stays
The status icon MUST stay immediately after the title and MUST be hidden when idle. In flight it MUST show the spinning mark. On success it MUST show a green check, then hide. On failure it MUST show a red mark, then hide. The visible title text MUST stay "Shopping List".

#### Scenario: Success then rest
- **WHEN** a list request succeeds and no other request is in flight
- **THEN** a green check shows, then the icon hides, and the visible title is "Shopping List"

### Requirement: Status icon is announced
The status icon MUST expose Saving, Saved, or Not saved to assistive tech. That name MUST NOT add visible words to the title.

#### Scenario: Saving is announced
- **WHEN** a list request is in flight
- **THEN** assistive tech can read that the list is saving, and the visible title text is still "Shopping List"

### Requirement: Reduced motion
When the user prefers reduced motion, the page MUST NOT spin the status icon, fade it, scale a dragged row, or animate an indent or a swipe. The same states MUST still appear and disappear.

#### Scenario: Reduced motion shows the check without a spin
- **WHEN** the user prefers reduced motion and a request succeeds
- **THEN** the green check shows without a spin or a fade, then the icon hides

### Requirement: Safe areas clear the last row
The top bar MUST include the top safe-area inset. The list bottom margin MUST clear the add button plus the bottom safe-area inset. The add button MUST stay fixed at the bottom-right, above that inset.

#### Scenario: The home indicator does not cover the last row
- **WHEN** the bottom safe area is larger than zero and the list is scrolled to the end
- **THEN** the last row sits fully above the add button

### Requirement: Fonts do not block the first paint
The page MUST NOT load a stylesheet from fonts.googleapis.com or fonts.gstatic.com. Type MUST use Roboto when the device has it, otherwise the platform UI font. The title MUST stay 24px/32px regular, body and item text 16px/24px, a group title 18px/26px medium, and the Done label 14px/20px medium.

#### Scenario: No font request
- **WHEN** the shopping-list page loads
- **THEN** the document does not request a stylesheet from fonts.googleapis.com

### Requirement: Editing row is obvious
An item editor MUST stay 16px text with a primary underline, autocomplete one-time-code, and no delete icon. While the editor is open, its row background MUST differ from a resting row. Leaving the field MUST still save, including empty text.

#### Scenario: The editing row is tinted
- **WHEN** an item text field is open
- **THEN** that row's background is not the resting white and the field text is 16px

### Requirement: Checked rows still move under Done
Checking a row MUST move it under the Done label with muted strikethrough text, and the Done label MUST show. Unchecking MUST return it to the open list. The move MUST stay immediate, with no position animation. Only a header row toggles the nested rows directly under it.

#### Scenario: A check lands under Done
- **WHEN** the user checks an open item
- **THEN** that row moves under the visible Done label and its text is muted and struck through

### Requirement: Drag still works after a check
After a checkbox toggle, and after a reorder response, dragging MUST still start from the reorder handle. The page MUST NOT attach a second pointer listener to a row that already has one.

#### Scenario: Drag after a check
- **WHEN** the user checks an item and then drags a row by its reorder handle without reloading
- **THEN** that row lifts and can be reordered
