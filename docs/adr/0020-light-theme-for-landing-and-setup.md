# 0020 A light theme for the landing page and the session setup page

Status: accepted (2026-10-28), partly superseded by 0021, 0028

Supersedes: the sentence "There is no light theme" of 0013 (the rest of 0013 stays)

## Context

ADR 0013 states that the app has no light theme. The landing page and the session setup page
need one:

- these two pages get a light and a dark theme;
- the control panel and the device pages stay dark for now;
- the default follows the operating system, and a toggle in the page header changes it.

CSS-UI rule UI-22 and the stylelint configuration allow only the media features `--split`,
`--wide`, `--large` and `prefers-reduced-motion` in CSS Modules, so `prefers-color-scheme` cannot
be used in CSS.

## Decision

1. `apps/web/src/styles/tokens.css` keeps today's dark values as the default on `:root`. A second
   token set for the light theme is declared under `:root[data-theme="light"]` in the same file.
   Only colour tokens differ between the sets; spacing, type, targets and breakpoints stay shared.
2. The theme is applied by setting `data-theme` on `document.documentElement`. Only the landing
   page and the session setup page set it to the viewer's theme. Every other route (control panel
   run view, debriefing, device pages, device picker) sets `data-theme="dark"` when it mounts, so
   a light choice never leaks into them.
3. The viewer's choice is stored under the key `openresus.theme` (`"light"` or `"dark"`) through
   the existing `KeyValueStore` and read with a Zod schema. Without a stored choice the theme
   follows `window.matchMedia("(prefers-color-scheme: light)")`, read in TypeScript, not in CSS,
   so UI-22 and stylelint stay unchanged.
4. The toggle is one shared component in `apps/web/src/ui/`.
5. Device scenes are not themed (UI-01..UI-06 unchanged).

## Consequences

- A light theme for the control panel needs its own palette (vital value colours on a light
  surface) and a new decision.
- Visual baselines of the landing and setup pages exist per theme.
- Contrast (UI-23, WCAG 2.2 AA) is checked by axe for both themes.
