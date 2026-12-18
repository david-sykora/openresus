# 0013 Control panel breakpoints

Status: accepted, partly superseded by 0020, 0021

## Context

The control panel and the landing page have to stay usable on a phone, a tablet and a desktop, and
a large monitor should not leave the controls at a phone size. An earlier note in the rendering
document named 768 px and 1200 px; those widths were never implemented. Three widths are used
instead: two panes become possible at 1100 px, they are on by default at 1360 px, and from 1600 px
the root font size is 125 %, so every `rem` size grows by 1.25.

## Decision

The app is mobile first. Below 1100 px is the compact layout. Three custom media queries live in
`apps/web/src/styles/tokens.css`:

- `--split` at `min-width: 1100px`
- `--wide` at `min-width: 1360px`
- `--large` at `min-width: 1600px`, which sets the root font size to 125 %

Spacing, type and targets of the app are `rem`, so the large breakpoint scales them. Device pages
stay in `px` and do not use these queries. `prefers-reduced-motion` sets the motion token to 0 ms.
There is no light theme; for the landing page and the session setup page this sentence is superseded
by 0020.

## Consequences

- App pages are captured at 1180 x 820 and 1920 x 1080. The second is 1.25 times the first for
  every `rem` size.
- A TypeScript constant `BREAKPOINTS_PX` is tested against the CSS.
- Later control-panel tasks use `--split`, `--wide` and `--large` and no other width queries.
