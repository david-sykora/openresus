# tools/lint-disable-check

Fails on a lint suppression comment that its allowlist does not approve.

- **Use:** `pnpm lint:disables`.
- **Test:** `pnpm exec vitest run tools/lint-disable-check` and
  `pnpm --filter @openresus/tool-lint-disable-check typecheck` from the repository root.
- **Docs:** the row of this tool in [`tools/README.md`](../README.md) says what it reads and writes.
- **Before changing:** the allowlist is
  [`tools/eslint-disable-allowlist.json`](../eslint-disable-allowlist.json). `tools/**` is a guard
  path: the pull request says that it changes the tool and why ([`AGENTS.md`](../../AGENTS.md)).
