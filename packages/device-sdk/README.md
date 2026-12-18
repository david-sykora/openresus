# @openresus/device-sdk

The plugin contract of a simulated device (`DeviceDefinition`), the fixed stage, the canvas sweep
renderer, the audio service, the menu framework and the building blocks that several devices share
(12-lead view, alarms, shock advisory).

- **Use:** import from `@openresus/device-sdk` or one of its entries: `/stage`, `/controls`,
  `/sweep`, `/shock-advisory`, `/alarms`, `/twelve-lead`.
- **Test:** `pnpm exec vitest run packages/device-sdk` and
  `pnpm --filter @openresus/device-sdk typecheck` from the repository root.
- **Docs:**
  [Device SDK and the checklist for adding a device](../../docs/architecture/device-sdk.md);
  repository layout and dependency rules in the
  [architecture overview](../../docs/architecture/overview.md).
- **Before changing:** the root entry stays free of JSX; a module with components gets a subpath
  entry `src/<name>/index.ts` listed in `exports`. `apps/server` never imports `device-sdk`
  (`pnpm deps:check`).
