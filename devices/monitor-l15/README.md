# @openresus/device-monitor-l15

The MonitorL15 plugin: a monitor/defibrillator with monitoring, AED, manual defibrillation,
synchronised cardioversion, pacing, the 12-lead ECG and its transmission, shown on a vector front.

- **Use:** registered in `apps/web/src/devices/registry.ts`. In the running app (`pnpm dev`,
  `pnpm dev:server`) a participant chooses the model on the device page (`/d/<code>`).
- **Test:** `pnpm exec vitest run devices/monitor-l15` and
  `pnpm --filter @openresus/device-monitor-l15 typecheck` from the repository root. Browser tests:
  `e2e/journeys/monitor-l15-*.spec.ts` and `e2e/visual/monitor-l15-*.spec.ts`.
- **Docs:** the specification, its conformance matrix and its open questions in
  [`docs/devices/monitor-l15/`](../../docs/devices/monitor-l15/).
- **Before changing:** specification first. Behaviour comes only from that folder, and a requirement
  changes together with its test and its row in `conformance.md` ("Hard rules" in
  [`AGENTS.md`](../../AGENTS.md)). `src/layout.generated.ts` is generated from `layout.config.json`
  and the layout SVG: run `pnpm layout:gen`, never edit it. A device never imports `apps/*`,
  `physiology` or another device (`pnpm deps:check`).
