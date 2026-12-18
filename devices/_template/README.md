# @openresus/device-template

A minimal working device to copy when adding a new one: one setup profile, one status field, a
two-state machine, a view with one hotspot and a layout configuration. It is type-checked, linted
and tested but not registered in the web app.

- **Use:** copy the folder as the checklist "Adding a device" in
  [`device-sdk.md`](../../docs/architecture/device-sdk.md) describes.
- **Test:** `pnpm exec vitest run devices/_template` and
  `pnpm --filter @openresus/device-template typecheck` from the repository root.
- **Docs:** the same checklist; its specification folder is
  [`docs/devices/_template/`](../../docs/devices/_template/).
- **Before changing:** its tests run, but its coverage is not measured. `src/layout.generated.ts` is
  generated from `layout.config.json` and the layout SVG: run `pnpm layout:gen`, never edit it.
