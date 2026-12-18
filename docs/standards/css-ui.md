# CSS and UI standard (binding)

Rules for CSS and Solid components (UI-xx). Each table names its scope.

## Device scenes (`devices/**`, `packages/device-sdk/**`)

| ID    | Rule                                                                                                                     | Enforced by                                                                               |
| ----- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| UI-01 | Units: `px` only (and unitless numbers, `deg`, `ms`, `s`). No `%`, `em`, `rem`, `vw`, `vh`, `vmin`, `vmax`, `fr`, `ch`.  | stylelint `unit-allowed-list`                                                             |
| UI-02 | No media queries, no container queries.                                                                                  | stylelint `at-rule-disallowed-list`                                                       |
| UI-03 | Layout coordinates come from the device spec layout files or from `layout.generated.ts`; no magic numbers in components. | review                                                                                    |
| UI-04 | The only code reading the viewport is `FixedStage`.                                                                      | lint: `no-restricted-properties` (`window.innerWidth`, `innerHeight`, `screen.*`), review |
| UI-05 | Colours of device screens are tokens in the device's `screen/theme.ts`, both for full colour and high-contrast modes.    | review                                                                                    |
| UI-06 | Fonts are bundled (no CDN).                                                                                              | review                                                                                    |

## Control panel and landing (`apps/web/**` outside device host)

| ID    | Rule                                                                                                                                                          | Enforced by                          |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| UI-20 | CSS Modules (`*.module.css`), one per component. No global CSS except `tokens.css` and `reset.css`.                                                           | stylelint, review                    |
| UI-21 | Values from design tokens (`var(--space-3)`, `var(--color-danger)`); no raw hex colours or spacing literals in modules.                                       | stylelint `declaration-strict-value` |
| UI-22 | Mobile first; breakpoints only through `@custom-media --split` (1100px), `--wide` (1360px) and `--large` (1600px) from tokens, plus `prefers-reduced-motion`. | stylelint, review                    |
| UI-23 | WCAG 2.2 AA: contrast, visible focus, keyboard reachable, labelled controls, `prefers-reduced-motion` honoured.                                               | Playwright axe check, review         |
| UI-24 | No inline `style` attributes except dynamic values that cannot be expressed with classes (e.g. computed transforms in `FixedStage`).                          | lint: custom rule / review           |

### Visual conventions (control panel and landing)

These rules say how a screen looks. The layout that a document in `docs/architecture/` describes
for one screen wins where it is more specific.

| ID    | Rule                                                                                                                                                                                                                                                                                | Enforced by       |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| UI-25 | Controls are drawn with the `apps/web/src/ui/` components. A control reads as a control: `--color-raised` surface, `--color-border` edge, `--radius` corners, at least `--target-min` high. Neighbouring controls are separated by at least `--app-space-2`.                        | review, baselines |
| UI-26 | One primary action per screen region (`Button` variant `primary`: selected colours, bold label, at least `--target-primary` high). Pressed / selected states use the same selected colours. Everything else is secondary or quiet.                                                  | review, baselines |
| UI-27 | Quiet actions (links to dialogs, "Rename" inside a list row, "Edit in …") use the quiet variant without a raised surface, never full width.                                                                                                                                         | review, baselines |
| UI-28 | Hierarchy by weight and size: section titles, card headings, tab labels and primary values (vital values, timers, codes) are bold; primary values use the large size; hints and secondary lines are `--font-size-small` in `--color-muted`.                                         | review, baselines |
| UI-29 | Repeated items (devices, list rows with actions, category cards) are cards: `--color-surface`, `--color-border` edge, `--radius`, `--app-space-3` padding; the item's name on the left, its actions right-aligned. Plain lists without actions use `--color-line` dividers instead. | review, baselines |
| UI-30 | Numbered sections show the number in a circle, the title bold and the hint muted on the same line; sections are separated by `--app-space-5`.                                                                                                                                       | review, baselines |
| UI-31 | Selects and text fields fill the width of their column or card unless the layout description gives a width; no option, label or button text is cut at 1180 px (wrap or ellipsis with the full text as the accessible name).                                                         | review, baselines |
| UI-32 | Status is a word plus colour (and a dot or symbol where useful), right-aligned in its row; colour alone never carries meaning (UI-23).                                                                                                                                              | axe, review       |
| UI-33 | Session codes, links and run times use `--font-mono`; a session code shown as an identifier has letter spacing 0.1em.                                                                                                                                                               | review            |
| UI-34 | Look at every baseline you add or change before you commit it: nothing overlaps, nothing is cut off, primary actions stand out, and the screen matches the layout description region by region.                                                                                     | review            |

## Components (Solid)

| ID    | Rule                                                                                                                     | Enforced by  |
| ----- | ------------------------------------------------------------------------------------------------------------------------ | ------------ |
| UI-40 | Components are functions typed `Component<TProps>` with a named props interface.                                         | lint, review |
| UI-41 | No logic deciding device behaviour inside components; they render machine/model state and emit events.                   | review       |
| UI-42 | No literal user-visible text; use `t()`.                                                                                 | lint         |
| UI-43 | `eslint-plugin-solid` recommended rules are on (reactivity, no destructuring props, etc.).                               | lint         |
| UI-44 | Every interactive element has an accessible name and a stable `data-testid` only where role/name queries are not enough. | review       |
