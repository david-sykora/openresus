# tools/data-codegen

Validates the rhythm, preset and scenario YAML files and writes the generated catalogue modules; its
check fails when they are stale.

- **Use:** `pnpm data:gen` and `pnpm data:check`.
- **Test:** `pnpm exec vitest run tools/data-codegen` and
  `pnpm --filter @openresus/tool-data-codegen typecheck` from the repository root.
- **Docs:** the row of this tool in [`tools/README.md`](../README.md) says what it reads and writes.
- **Before changing:** the generated modules are committed: after a change of the generator run
  `pnpm data:gen` and commit its output. `tools/**` is a guard path: the pull request says that it
  changes the tool and why ([`AGENTS.md`](../../AGENTS.md)).
