# tools/verify-gate

Runs `pnpm verify` and both browser suites at once and writes a stamp for the tested tree.

- **Use:** `pnpm gate` and `pnpm gate:check`.
- **Test:** `pnpm exec vitest run tools/verify-gate` and
  `pnpm --filter @openresus/tool-verify-gate typecheck` from the repository root.
- **Docs:** the row of this tool in [`tools/README.md`](../README.md) says what it reads and writes.
- **Before changing:** `tools/**` is a guard path: the pull request says that it changes the tool
  and why ([`AGENTS.md`](../../AGENTS.md)).
