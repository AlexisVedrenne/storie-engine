# UI/UX guide for the Stories Engine editor

The reference for every editor screen (`src/editor/**`). It replaces the July 2026 version, which got tokens, contrast and focus right but said nothing about effort: an interface could pass its whole checklist and still take seven clicks to write one line of dialogue.

**Status:** target direction. The shipped editor does not follow it yet. Section 9 lists the gap, and [writing-screen.html](prototypes/writing-screen.html) shows the main screen (open it in a browser). Section numbers 2, 3, 4 and 6 are referenced from code comments: keep them stable.

## 1. Who it is for, and the three rules

Our user is a writer. They think in scenes, voices and choices, not in entries, flags and schemas. They spend hours in the app, mostly typing.

1. **Writing is typing.** The most frequent action needs no mouse. Everything else can cost more.
2. **Show what is used, offer the rest.** A field earns permanent space by being filled in often, not by existing.
3. **Color belongs to the characters.** The interface is neutral so that each voice can be recognized at a glance.

### What the evidence says

Measured on one real project (16 chapters, 1,010 timeline entries):

| Fact                                                                          | Consequence                                                                      |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| 66% of entries are messages, 26% are choices                                  | These two get a dedicated writing flow. The other 15 types share one insert menu |
| 226 of 663 messages follow one with the same speaker                          | A new line keeps the current speaker                                             |
| "Delete after" is used on 1 message out of 663, images on 10, conditions on 7 | They move behind the message's own menu                                          |
| Choices nest up to 4 levels deep                                              | Show one branch at a time, never every level unfolded                            |

One project is not a user study. Recount on other projects before cutting anything for good.

External guidance used here:

- Nielsen Norman Group, [Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/): show the few most important options first, give advanced ones a clearly labeled path, and avoid going beyond two levels.
- Linear, [design refresh](https://linear.app/now/behind-the-latest-design-refresh): navigation should recede behind content, with fewer and smaller icons, and structure "felt not seen".
- [TextingStory](https://apps.apple.com/us/app/id1083676922), a chat story maker: stories are written in the shape of a conversation, and changing speaker is a single gesture.

### Effort budget

Count clicks and special keys, not the text itself. A change that exceeds its budget needs a reason in the pull request.

| Task                           | Today                     | Budget                       |
| ------------------------------ | ------------------------- | ---------------------------- |
| Next message, same speaker     | 3 to 7 clicks             | 1 key (Enter)                |
| Next message, other speaker    | 5 to 7 clicks             | 2 keys (Enter, Tab)          |
| Paste a 20-line dialogue       | Not possible              | 1 paste                      |
| Add a choice with two answers  | About 6 clicks            | 4 keys                       |
| Go from one chapter to another | 2 clicks, through the map | 1 click                      |
| Reach any screen or item       | 1 to 3 clicks             | Ctrl+K, a few letters, Enter |

"Today" is counted from the current forms. The high figure is a direct message whose conversation and sender both need changing.

## 2. Space and shape

- Spacing comes from the 4/8/12/16/24/32 scale (`--space-*`). No hardcoded values.
- Radius follows size: 6px for controls, 10px for grouped fields and menus, 16px for dialogs.
- Group with space first, then with a slightly different background. A border is the last resort, and boxes never nest inside boxes.
- Text columns stop at 680px, even on a wide window.
- A pane with nothing to show is removed. Never fill it with a sentence explaining that it is empty.

## 3. Typography

| Role            | Font                         | Use                                               |
| --------------- | ---------------------------- | ------------------------------------------------- |
| Titles          | Bricolage Grotesque, 600     | Project name, chapter and screen titles only      |
| Everything else | Instrument Sans, 400 and 600 | Dialogue, labels, buttons                         |
| Code            | Fira Code                    | File paths and raw values, in advanced views only |

Both new fonts are under the Open Font License and ship through `@fontsource-variable`, so the app stays usable offline. Before adopting them, check every language the editor supports.

Sizes: 12 for secondary information, 14 for the interface, 15 for dialogue, 17 for the project name, 30 for the screen title. Dialogue is larger than the interface around it because it is the work. Sentence case everywhere, no uppercase labels.

## 4. Color

Neutral grays with a slight violet cast, which matches the default phone wallpaper. The main action is the text color inverted, not a brand hue. That leaves hue free to mean "who is speaking".

| Role               | Dark      | Light     |
| ------------------ | --------- | --------- |
| Background         | `#1b191f` | `#f7f6f8` |
| Navigation         | `#151318` | `#eceaef` |
| Raised, selected   | `#26232b` | `#ffffff` |
| Hover              | `#312d37` | `#e3e0e8` |
| Line               | `#3a3541` | `#d3ced9` |
| Text, main action  | `#f1eef4` | `#211e26` |
| Secondary text     | `#aaa3b3` | `#625b6c` |
| Error, destructive | `#ff8a80` | `#b3261e` |
| Success            | `#7fd6a4` | `#1d7044` |

Every text role above reaches at least 4.5:1 on all four surfaces of its theme (lowest measured: 4.7:1).

- Character colors are chosen by authors, so they can be unreadable. Adjust lightness for display, keep the hue, and never change the saved value.
- Always pair a character's color with their name. Color alone is not information.
- Red is for errors and for confirming a destruction, not for a delete icon sitting in a list.
- A field at rest has no colored line. Only the focused one stands out.

## 5. Structure

### Navigation

Nine unlabeled icons become six named sections, in the order a story gets built. Labels are always visible.

| Section     | Contains                                    | Replaces                                       |
| ----------- | ------------------------------------------- | ---------------------------------------------- |
| Histoire    | Chapters, story map, writing                | Chapters                                       |
| Personnages | Contacts and groups in one list             | Data > Contacts, Groups                        |
| Téléphone   | Look, apps, content present at the start    | Apps, Seed, part of Game                       |
| Logique     | Variables, reactions, gestures, data sheets | Reactions, Interactions, Data > Flags, Schemas |
| Médias      | Images, sounds, videos                      | Assets                                         |
| Langues     | Translations, unfinished ones first         | i18n                                           |

Title, credits, starting chapter and icon go to "Réglages du jeu". Validation, phone preview and export go to "Publier". Search stays on Ctrl+K and also runs commands.

### Writing screen

- The chapter reads like a script: speaker on the left, text on the right. There is no form to open.
- Enter adds a line, Tab changes speaker, `/` inserts anything else, Backspace on an empty line removes it.
- Pasting `Name: text` lines creates one message per line.
- A choice shows its answers together and the continuation of the selected one below.
- Escape leaves the text field, so that Tab can move through the page again. Every shortcut has a clickable equivalent.
- The phone follows the line being edited. It never shows the setup screen while someone is writing.

### Story map

- It opens fitted to all chapters. An empty view of a project that has chapters is a bug.
- The chapter list stays available next to the map.

### Forms

- Two levels at most: the usual fields, then one named "Plus d'options" group. If a third level seems necessary, split the screen.
- Identifiers are generated and hidden. They appear in an advanced view for those who need them.
- Durations are typed in seconds, not milliseconds.
- Choices with two or three values are visible buttons, not a dropdown.

## 6. Feedback

- Save automatically and show the state quietly ("Enregistré", "Enregistrement…"). No toast for a success nobody asked about.
- A failure stays on screen, says what happened and offers the next step.
- Prefer undo to confirmation. Confirm only what undo cannot restore, such as deleting a file.
- Every control has hover, focus, active and disabled states. Focus is a 2px outline in the text color.
- Transitions stay under 200ms and are disabled by `prefers-reduced-motion`.

## 7. Words

Use the writer's vocabulary, the same everywhere, in all five languages.

| Instead of                | Write                                              |
| ------------------------- | -------------------------------------------------- |
| Flag                      | Variable                                           |
| Entry                     | Line, or its real name: message, choice, pause     |
| Schema, entity            | Data sheet                                         |
| Then / Effects / Requires | What happens next / What it changes / Show only if |
| Blocking                  | Wait until it ends                                 |
| Build                     | Publish                                            |

- A button says what it does: "Ajouter une réponse", not "Ajouter".
- If a label needs a help icon, rewrite the label first.
- An icon without text is acceptable only for universal actions (close, undo, redo). Two different actions never share an icon.
- An empty screen says what goes there and offers the action to start.

## 8. Checklist

Try the change with a real project, not an empty one.

- [ ] The task fits its effort budget (section 1)
- [ ] It can be done with the keyboard, and with the mouse
- [ ] Rare fields are out of the way but easy to find
- [ ] No more than two levels of disclosure
- [ ] No identifier, millisecond or internal term is visible by default
- [ ] No color except characters, errors and success
- [ ] Contrast is at least 4.5:1 in both themes
- [ ] Empty, loading, error and very long states are designed
- [ ] It works from 1000px wide, and with the longest translation
- [ ] Spacing, radius, color and type use the tokens

## 9. What to change, in order

Each step is usable on its own and keeps the project file format unchanged.

1. **Quick repairs.** Fit the story map on open, name the tabs, separate the two identical phone icons, remove the blue lines on resting fields and the empty pane in Game.
2. **Look.** New tokens, fonts, both themes.
3. **Writing screen.** Script-style editing for messages and choices, insert menu, paste. The current forms remain for the other types.
4. **Navigation.** Six sections, chapter list, commands in Ctrl+K.
5. **Forms and words.** Second-level options, seconds, vocabulary in five languages.

### Known gaps in this guide

- The keyboard flow has been tested by script, not yet with writers.
- Where the conversation (Messages, Pixly, a custom app) is chosen while writing still needs to be designed. The prototype covers a single conversation.
- The Logic section groups four tools that have never been shown together. It needs its own prototype.
