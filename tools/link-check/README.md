# tools/link-check

Checks that every relative link of the Markdown files points at a tracked file and an existing
heading, and that every file named by a script of the root `package.json` is there.

- **Use:** `pnpm links:check`.
- **Test:** `pnpm exec vitest run tools/link-check` and
  `pnpm --filter @openresus/tool-link-check typecheck` from the repository root.
- **Docs:** the row of this tool in [`tools/README.md`](../README.md) says what it reads and writes.
- **Before changing:** a file with the git attribute `export-ignore` is not part of the published
  tree, so a link to it is reported. `tools/**` is a guard path: the pull request says that it
  changes the tool and why ([`AGENTS.md`](../../AGENTS.md)).
