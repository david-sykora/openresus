# @openresus/device-monitor-b8

The MonitorB8 plugin: a bedside patient monitor with a 19-inch touch display and a rotary knob (ECG,
SpO2, NIBP, CO2, temperature, 12-lead) and a full alarm system. It has no therapy.

**Missing sounds.** The three alarm tones and the tone after a NIBP measurement are heard. Six tones
are planned but silent, because their form is an open question: the beat tone (`tone-beat`), the
pulse tone (`tone-pulse`), the touch tone (`tone-touch`), the start-up tone (`tone-startup`), the
power-fail tone (`tone-power-fail`) and the reminder of switched-off alarms (`tone-alarm-reminder`).
See [`docs/sounds.md`](../../docs/sounds.md#monitorb8).

- **Use:** registered in `apps/web/src/devices/registry.ts`. In the running app (`pnpm dev`,
  `pnpm dev:server`) a participant chooses the model on the device page (`/d/<code>`).
- **Test:** `pnpm exec vitest run devices/monitor-b8` and
  `pnpm --filter @openresus/device-monitor-b8 typecheck` from the repository root. Browser tests:
  `e2e/journeys/monitor-b8-*.spec.ts` and `e2e/visual/monitor-b8-*.spec.ts`.
- **Docs:** the specification, its conformance matrix and its open questions in
  [`docs/devices/monitor-b8/`](../../docs/devices/monitor-b8/).
- **Before changing:** specification first. Behaviour comes from that folder, and a requirement
  changes together with its test and its row in `conformance.md` ("Hard rules" in
  [`AGENTS.md`](../../AGENTS.md)). `src/layout.generated.ts` is generated from `layout.config.json`
  and the layout SVG: run `pnpm layout:gen`, never edit it. A device never imports `apps/*`,
  `physiology` or another device (`pnpm deps:check`).
