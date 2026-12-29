# Spec Delta

## ADDED Requirements

### Requirement: Origami avatars
Avatars without a photo SHALL be drawn in the origami style: an animal folded from one sheet of paper, without outlines, its folds shown by a light, middle and dark face of one paper color and by the paper's white back, on a pale tint of that color. They SHALL keep this style everywhere, including in the line-art chrome, as a photo would.

#### Scenario: Profile control in the header
- **WHEN** Mia, who has no photo, looks at the header on her board
- **THEN** the profile control shows her origami animal while the other header icons stay line art

#### Scenario: No outlines
- **WHEN** any origami avatar is shown
- **THEN** its folds have no dark outline and its eyes are small folds, not dots

#### Scenario: Dark mode
- **WHEN** the app is in dark mode
- **THEN** avatars keep their paper colors and stay clearly visible on the dark background

#### Scenario: Demo board
- **WHEN** a visitor opens the sign-in page
- **THEN** Lena, Sam and Ana on the demo board are origami animals, drawn as real accounts' animals are

## MODIFIED Requirements

### Requirement: Paper art everywhere else
Every icon, sticker, tape, drawn paper and emoji outside the chrome, except the app's logo and origami avatars, SHALL be drawn in the paper style from the Papelito set. This covers notes, the todo screen, the frame and emoji pickers, panels, toasts, the timeline, attachments, the sign-in page and the demo board. Today's art is no longer shown where the set has a drawing.

#### Scenario: Todo screen
- **WHEN** a user opens a todo
- **THEN** its controls, checkbox, timeline icons and emoji are paper art

#### Scenario: Sign-in page
- **WHEN** a visitor opens the sign-in page
- **THEN** the demo board's stickers and emoji are paper art, its avatars are origami, and the logo is the app's own mark
