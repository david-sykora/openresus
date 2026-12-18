# tools/e2e-config

A library for the Playwright setup: parses the server and preview options, the worker count and the
ready lines of the processes the end-to-end run starts.

- **Use:** it has no command; `playwright.config.ts` and `e2e/` import it.
- **Test:** `pnpm exec vitest run tools/e2e-config` and
  `pnpm --filter @openresus/tool-e2e-config typecheck` from the repository root.
- **Docs:** the row of this tool in [`tools/README.md`](../README.md) says what it reads and writes.
- **Before changing:** `tools/**` is a guard path: the pull request says that it changes the tool
  and why ([`AGENTS.md`](../../AGENTS.md)).
