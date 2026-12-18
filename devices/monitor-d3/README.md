# @openresus/device-monitor-d3

The MonitorD3 plugin: a compact monitor/defibrillator with a 7-inch screen, a mode knob and three
soft keys, with a full alarm system. It has no 12-lead ECG.

- **Use:** registered in `apps/web/src/devices/registry.ts`. In the running app (`pnpm dev`,
  `pnpm dev:server`) a participant chooses the model on the device page (`/d/<code>`).
- **Test:** `pnpm exec vitest run devices/monitor-d3` and
  `pnpm --filter @openresus/device-monitor-d3 typecheck` from the repository root. Browser tests:
  `e2e/journeys/monitor-d3-*.spec.ts` and `e2e/visual/monitor-d3-*.spec.ts`.
- **Docs:** the specification, its conformance matrix and its open questions in
  [`docs/devices/monitor-d3/`](../../docs/devices/monitor-d3/).
- **Before changing:** specification first. Behaviour comes only from that folder, and a requirement
  changes together with its test and its row in `conformance.md` ("Hard rules" in
  [`AGENTS.md`](../../AGENTS.md)). `src/layout.generated.ts` is generated from `layout.config.json`
  and the layout SVG: run `pnpm layout:gen`, never edit it. A device never imports `apps/*`,
  `physiology` or another device (`pnpm deps:check`).
