# tools/conformance-check

Checks that the requirements of every device specification, the rows of its conformance matrix and
the tests whose names start with the requirement IDs agree.

- **Use:** `pnpm conformance:check`.
- **Test:** `pnpm exec vitest run tools/conformance-check` and
  `pnpm --filter @openresus/tool-conformance-check typecheck` from the repository root.
- **Docs:** the row of this tool in [`tools/README.md`](../README.md) says what it reads and writes.
- **Before changing:** it reads every file of `docs/devices/<id>/` for requirement IDs except
  `README.md`, `conformance.md` and `open-questions.md`. `tools/**` is a guard path: the pull
  request says that it changes the tool and why ([`AGENTS.md`](../../AGENTS.md)).
