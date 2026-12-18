# tools/verify-runner

Runs the checks of `pnpm verify` in parallel and prints a summary.

- **Use:** `pnpm verify`; `pnpm lint` starts ESLint through `src/lint-main.ts`.
- **Test:** `pnpm exec vitest run tools/verify-runner` and
  `pnpm --filter @openresus/tool-verify-runner typecheck` from the repository root.
- **Docs:** the row of this tool in [`tools/README.md`](../README.md) says what it reads and writes.
- **Before changing:** the checks of `pnpm verify` are the list in `src/checks.ts`. `tools/**` is a
  guard path: the pull request says that it changes the tool and why
  ([`AGENTS.md`](../../AGENTS.md)).
