# Device specification template

Copy this folder to `docs/devices/<id>/` when you start a new device ("Adding a device" in
[`../../architecture/device-sdk.md`](../../architecture/device-sdk.md)), then replace this text with
the specification of your device. Write the specification and the conformance matrix before the
code.

## Rules

- Write the specification in your own words, without manufacturer or trademark names
  (`docs/standards/naming-and-legal.md`).
- Where nobody knows the behaviour, specify the smallest reasonable, safe behaviour and add an entry
  to [`open-questions.md`](open-questions.md) with status `open` that names it as the working
  default.
- Split the specification into numbered files (`01-controls.md`, `02-screen.md`, ...).
  `pnpm conformance:check` reads every file except `README.md`, `conformance.md` and
  `open-questions.md` for requirement IDs.

## Files

| File                                     | Content                                                              |
| ---------------------------------------- | -------------------------------------------------------------------- |
| [`conformance.md`](conformance.md)       | Requirement -> test -> status matrix (empty here)                    |
| [`open-questions.md`](open-questions.md) | Behaviour that is not settled, with its working default (empty here) |

## Requirement format

Every testable behaviour has an ID `<DEV>-<AREA>-<NNN>`:

- `<DEV>` is a short device prefix in capitals (MonitorL15 uses `L15`).
- `<AREA>` is a short capital code for the topic, for example `CTL` for controls and LEDs or `SCR`
  for the screen. List the areas of your device in a table in this README.
- `<NNN>` is a three-digit number.

A specification file defines a requirement in one of three forms:

- a table row whose first cell is the ID,
- a table row whose last cell is the ID (a trailing `Req` column),
- a line that ends with `(<ID>)`.

Rules:

- IDs are never reused or renumbered. Retired requirements are marked `RETIRED` in place.
- Patient-side facts (rhythm, vitals, attachments) come from the server. Device-side facts (mode,
  menus, settings) are owned by the device statechart.
- Every requirement gets a row in [`conformance.md`](conformance.md) and a test whose name starts
  with the ID, for example `it("<DEV>-CTL-001 ...", ...)`. `pnpm conformance:check` verifies both.
