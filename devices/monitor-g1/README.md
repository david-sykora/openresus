# @openresus/device-monitor-g1

The MonitorG1 plugin: our own generic monitor/defibrillator. One touch
screen without housing on a landscape and a portrait stage, with ECG, SpO2, CO2, NIBP on demand,
manual defibrillation with SYNC and demand pacing.

- **Use:** registered in `apps/web/src/devices/registry.ts`. In the running app (`pnpm dev`,
  `pnpm dev:server`) a participant chooses the model on the device page (`/d/<code>`).
- **Test:** `pnpm exec vitest run devices/monitor-g1` and
  `pnpm --filter @openresus/device-monitor-g1 typecheck` from the repository root. Browser tests:
  `e2e/journeys/monitor-g1-*.spec.ts` and `e2e/visual/monitor-g1-*.spec.ts`.
- **Docs:** the specification, its conformance matrix and its open questions in
  [`docs/devices/monitor-g1/`](../../docs/devices/monitor-g1/).
- **Before changing:** specification first. Behaviour comes only from that folder, and a requirement
  changes together with its test and its row in `conformance.md` ("Hard rules" in
  [`AGENTS.md`](../../AGENTS.md)). It has no front art and no `layout.config.json`: its two stages
  are specified in [`01-stage-and-layout.md`](../../docs/devices/monitor-g1/01-stage-and-layout.md).
  A device never imports `apps/*`, `physiology` or another device (`pnpm deps:check`).
