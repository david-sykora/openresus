# tools/layout-codegen

Measures the layout SVG of a device and writes its `layout.generated.ts`; its check fails when the
file is stale.

- **Use:** `pnpm layout:gen` and `pnpm layout:check`.
- **Test:** `pnpm exec vitest run tools/layout-codegen` and
  `pnpm --filter @openresus/tool-layout-codegen typecheck` from the repository root.
- **Docs:** the row of this tool in [`tools/README.md`](../README.md) says what it reads and writes.
- **Before changing:** the generated files are committed: after a change of the generator run
  `pnpm layout:gen` and commit its output. `tools/**` is a guard path: the pull request says that it
  changes the tool and why ([`AGENTS.md`](../../AGENTS.md)).
