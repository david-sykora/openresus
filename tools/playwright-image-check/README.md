# tools/playwright-image-check

Fails when the Playwright container image tag of the continuous integration workflow and the pinned
`@playwright/test` version differ.

- **Use:** `pnpm playwright:check`.
- **Test:** `pnpm exec vitest run tools/playwright-image-check` and
  `pnpm --filter @openresus/tool-playwright-image-check typecheck` from the repository root.
- **Docs:** the row of this tool in [`tools/README.md`](../README.md) says what it reads and writes.
- **Before changing:** `tools/**` is a guard path: the pull request says that it changes the tool
  and why ([`AGENTS.md`](../../AGENTS.md)).
