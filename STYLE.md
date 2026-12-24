# Leetrack style

How the interface looks and why. Update this file in the same change as the style.

Token values live in `src/index.css`. `tailwind.config.js` turns them into classes such as `bg-surface`, and replaces Tailwind's own palette, so `bg-blue-500` does not exist.

## Principles

1. **Code first.** The interface is quiet; the user's code and the feedback on it stand out.
2. **One accent.** Orange marks the main action, the selected item, links and focus. Nothing else.
3. **Lines, not shadows.** Areas are separated by a thin line or a change of background. Only floating elements have a shadow.
4. **Honest states.** What does not work yet is disabled and says so.

## Colour

| Token | Light | Dark | Use |
|---|---|---|---|
| `canvas` | `#F3F4F6` | `#15161A` | Page background, inset blocks |
| `surface` | `#FFFFFF` | `#1C1E23` | Panels, bars, lists, fields |
| `hover` | `#E8EAEE` | `#2A2D34` | Hovered and selected backgrounds |
| `line` | `#D8DBE1` | `#34373F` | Dividers, disabled borders |
| `control` | `#808591` | `#747985` | Borders of buttons and fields |
| `ink` | `#1B1D22` | `#E2E4E9` | Text |
| `muted` | `#565B66` | `#A0A4AF` | Secondary text, icons |
| `accent` | `#BE420A` | `#F28C42` | See principle 2 |
| `accent-strong` | `#9C3406` | `#FAA769` | Hovered accent |
| `on-accent` | `#FFFFFF` | `#1C1108` | Text on accent |
| `success` | `#166D3E` | `#68C28D` | Passed, easy |
| `warning` | `#855300` | `#DEB050` | Warnings, medium |
| `danger` | `#B02020` | `#F48780` | Errors, hard, delete |

The theme follows the system until the user switches it. The choice is stored in `localStorage`; `public/theme.js` applies it before the page is drawn, as `data-theme` on `<html>`.

## Type

System fonts, so nothing is downloaded: `font-sans` for the interface, `font-mono` for code and values.

| Use | Classes |
|---|---|
| Landing headline | `text-3xl md:text-5xl font-semibold` |
| Landing introduction | `text-base leading-relaxed` |
| Page title | `text-xl font-semibold` |
| Section title | `font-semibold` |
| Interface text | 14 px, the default |
| Small print | `text-xs`, the minimum |
| Code | `font-mono text-[13px] leading-6` |

Sentence case everywhere; no all-caps labels.

## Spacing and shape

- Tailwind's 4 px scale. Inside panels 12 to 16 px, between sections 20 to 24 px.
- Corner radius 4 px (`rounded`) on everything.
- Text width: `max-w-prose` or less.

## Components

| Component | Where | Rule |
|---|---|---|
| Button | `.btn` | Default for actions |
| Main button | `.btn .btn-primary` | At most one per view |
| Icon button | `.btn-icon` | Needs `aria-label` and `title` |
| Quiet button | `.btn-quiet` | Small print, no border. For actions that repeat, such as in every notebook cell |
| Field | `.field` | Needs a visible label or an `aria-label`. A rule to meet, such as the password length, is a `muted` line below, linked with `aria-describedby` |
| Link in text | `.link` | Always underlined |
| Icon | `Icon.jsx` | 24-unit grid, 1.75 stroke; no emoji |
| Switcher | `Switcher.jsx` | Picks one of a few views in a panel |
| Splitter | `Splitter.jsx` | Resizes a panel, 15 to 40 percent |
| Code block | `CodeBlock.jsx` | Read-only code |
| Difficulty | `Difficulty.jsx` | Always the word, never colour alone |
| Markdown | `Markdown.jsx`, `.markdown` | Notes and summaries. Raw HTML stays text; links open in a new tab |
| Note | `Notes.jsx` | Edit or preview, with the save state below |
| Editor | `CodeEditor.jsx`, theme in `editor/monaco.js` | Built from the tokens; comments are `muted`, other syntax colours are Monaco's. No minimap or coloured brackets |
| Notebook | `Notebook.jsx` | Same file as the editor. Each cell has a `line` border and a header with number, kind and actions; output is below the code. Line numbers are those of the file |
| Found problems | `ProblemList.jsx` | Line, severity as a word, message, then the tool in small print. A click leads to the line |
| Test results | `TestResults.jsx` | A sentence with the result, then one row per test with its status as a word. The first test that did not pass is open |
| Save state | `SaveStatus.jsx` | Below every field that saves itself |
| Tutor | `Tutor.jsx` | Chat picker, messages, hint buttons, question field, and where the text goes. Questions are on `canvas`; answers are Markdown without images or a background |

## States

- **Hover:** `hover` background, or `accent-strong` on accent.
- **Selected:** accent underline (switcher), or accent icon on `hover` (rail).
- **Disabled:** `line` border, `muted` text, `not-allowed` cursor. Quiet buttons and the icons in cells fade to 40 percent instead.
- **Empty or unavailable:** one `muted` sentence saying what is missing, and what to do if there is something.
- **Error and success:** coloured text and border, worded as what happened.
- **Running:** the main button becomes "Stop", and the results panel says what is happening.
- **Saving:** a small `muted` line under the field. It turns `danger` when something needs attention, and says where the text is meanwhile.

## Layout

- **Public pages:** top bar, content at most `max-w-5xl`, forms `max-w-sm`.
- **Problem list:** search and filters above the list; they wrap on narrow screens.
- **Problem form:** one column, `max-w-2xl`, the save button at the end and delete apart from it.
- **App pages:** icon rail on the left; below 768 px it moves to the top.
- **Workbench:** problem, code with results below it, notes and tutor. Panels can be resized and hidden. A switcher above the code picks editor or notebook.
- **Below 1024 px:** the workbench shows one panel at a time, chosen with a switcher.
- Hidden panels stay mounted, so they keep their content.

## Accessibility

- Text contrast at least 4.5:1 on `canvas` and `surface`; control borders and icons at least 3:1.
- Everything works with the keyboard. Splitters move with the arrow keys.
- In the editor, Tab indents. Control M switches it to moving the focus; the editor's label says so.
- Focus shows a 2 px accent outline. Never remove it.
- Colour never carries meaning alone.
- Transitions only change colour, and are off with `prefers-reduced-motion`.

## Change log

- **2026-12-23:** First version.
- **2026-12-23:** Markdown, notes, save states, problem filters and form.
- **2026-12-23:** Code editor and list of found problems.
- **2026-12-24:** Test results and the running state.
- **2026-12-24:** Notebook cells and the quiet button.
- **2026-12-24:** Tutor in the side panel; the floating chat box is gone.
- **2026-12-24:** Rule line below a field.
