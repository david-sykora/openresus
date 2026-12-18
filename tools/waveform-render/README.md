# tools/waveform-render

Renders review figures and the golden files of the waveform generators and checks the golden files.

- **Use:** `pnpm waveforms:render`, `pnpm waveforms:figures`, `pnpm waveforms:golden` and
  `pnpm waveforms:check`.
- **Test:** `pnpm exec vitest run tools/waveform-render` and
  `pnpm --filter @openresus/tool-waveform-render typecheck` from the repository root.
- **Docs:** the row of this tool in [`tools/README.md`](../README.md) says what it reads and writes.
- **Before changing:** the figure sets are described in
  [`docs/figures/README.md`](../../docs/figures/README.md). `tools/**` is a guard path: the pull
  request says that it changes the tool and why ([`AGENTS.md`](../../AGENTS.md)).
