# 0021 A design system, the control panel layout by width and modals over the dock

Status: accepted (2026-10-29), partly superseded by 0028 and 0030

Supersedes:

- of 0013: the 125 % root font size at `--large`, the two-pane layout and its toggle (the
  breakpoints `--split`, `--wide`, `--large` and the device-page rules of 0013 stay);
- of 0020: point 2 for the control panel routes (the device routes stay dark);
- the former modal rules (the bar stayed usable under a dialog).

## Context

The control panel was styled screen by screen: each tab had its own CSS values, selections were
drawn with an inverted white fill, the bottom bar changed its content with the state of the run,
and the layout offered a "1 panel / 2 panels" toggle with a monitor pane. The landing page and
session setup introduced a clearer look (tokens, accent buttons, cards, status pills) that the
panel did not share.

## Decision

1. **One design system.** `apps/web/src/styles/tokens.css` is the single source of colour (dark
   and light sets), shape (`--radius-sm/md/card/pill`, `--border-width`), control heights
   (`--control-sm/md/lg`, 36 / 44 / 56 px), the type scale and the state tints. The base
   components in `apps/web/src/ui/` (Button, SegmentedControl, Tabs, Select, StatusBadge, Stepper,
   MenuButton, Dialog and Sheet, Card, Switch, ListRow) own their CSS. A screen composes them and
   never restyles them; a variant is a prop of the component. Texts come from the catalogue in
   sentence case; CSS never changes the case of a word. The gallery `/dev/ui` shows every
   component in both themes.
2. **Light theme everywhere in the app.** Every app route (landing, setup, control panel,
   debriefing, gallery) follows the viewer's theme (0020 points 1, 3, 4); only the device routes
   (`/d/**`, `/dev/layout/**`) set `data-theme="dark"`. One toggle in the page header.
3. **Control panel layout by width, no toggle.** Below `--split`: one column with the navigation
   as a row under the header. From `--split`: a navigation rail on the left, the content in the
   middle and the run log on the right, always visible. There is no pane toggle and no monitor
   pane in the panel. The root font size is 100 % at every width; the `--large` rule of 0013 is
   removed. Spacing, type and targets stay `rem`.
4. **A stable dock.** The bottom bar of the run screen has three slots that never change their
   place or meaning: CPR, the run timer (start, pause, resume; the "since analysis" row) and
   "+ Event". Only the state of a slot changes.
5. **Modals cover the dock.** A dialog or sheet covers the whole window; the header, the
   navigation, the content and the dock are inert under it. It closes with Escape, × and a click
   outside. A sheet comes up from the bottom below 700 px, is centred between 700 px and
   `--split`, and opens from the right, full height, from `--split`. Menus and popovers close on
   an outside click.

## Consequences

- ADR 0013 keeps the breakpoints and the device-page rules; its 125 % scaling and two-pane layout
  are gone. 0020 point 2 is narrowed to the device routes.
- The bar is no longer usable under a dialog; the `data-modal-companion`
  mechanism goes away.
- The e2e page objects, journeys and visual baselines of the control panel, the landing page and
  the setup page are rewritten.
- A screen that needs a new look for a shared component changes the component (a new variant with
  a gallery sample), never its own CSS, which the review checks.

## Notes

**Note (1.0).** Point 1 lists a `Tabs` component, and point 5 popovers. `Tabs` and
`Popover` were removed from `apps/web/src/ui/`, because only the gallery and their own tests used
them: tab lists are drawn with `SegmentedControl` (with `tablist`, `tab` and `tabpanel` roles), and
the menus are `MenuButton`. The base components are Button, SegmentedControl, Select, StatusBadge,
Stepper, MenuButton, Dialog and Sheet, Card, Switch and ListRow. The rule that menus close on an
outside click stands.

**Note (1.0).** The store of the latest device statuses, conditions, trends, shock
state and scenario progress of the control panel is `DeviceViewStore`
(`apps/web/src/control-panel/client/device-view-store.ts`), formerly `ReportStore`. The storage
keys of before 1.0 are no longer migrated.
