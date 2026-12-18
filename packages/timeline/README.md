# @openresus/timeline

The run record: the event catalogue, the evaluation checklist and the pure fold of the event log
that the debriefing reads.

- **Use:** import from `@openresus/timeline`.
- **Test:** `pnpm exec vitest run packages/timeline` and
  `pnpm --filter @openresus/timeline typecheck` from the repository root.
- **Docs:** [Run record and checklist](../../docs/architecture/timeline.md); repository layout and
  dependency rules in the [architecture overview](../../docs/architecture/overview.md).
- **Before changing:** `timeline` depends only on `kernel` and `protocol` and stays pure
  (`pnpm deps:check`, `pnpm lint`).
