# @openresus/waveforms

Seeded, phase-continuous waveform generators and beat schedules (ECG in every lead, pleth,
capnogram, CPR and shock artefacts). The devices draw from them; the server never streams samples.

- **Use:** import from `@openresus/waveforms`.
- **Test:** `pnpm exec vitest run packages/waveforms` and
  `pnpm --filter @openresus/waveforms typecheck` from the repository root.
- **Docs:** [Waveforms](../../docs/architecture/waveforms.md); repository layout and dependency
  rules in the [architecture overview](../../docs/architecture/overview.md).
- **Before changing:** the package stays pure: no DOM, no Node APIs, no I/O, no `Date.now`, no
  `Math.random` (`pnpm deps:check`, `pnpm lint`). `pnpm waveforms:check` compares the generators
  with the committed golden files; after an intended change of a waveform, `pnpm waveforms:golden`
  rewrites them.
