# @openresus/scenario-engine

The scenario schema and validator, the compilation of a scenario into a checklist, the pure engine
(step, replay, progress) and the built-in scenarios.

- **Use:** import from `@openresus/scenario-engine`. `@openresus/scenario-engine/authoring` is the
  authoring entry, without the generated built-in scenarios.
- **Test:** `pnpm exec vitest run packages/scenario-engine` and
  `pnpm --filter @openresus/scenario-engine typecheck` from the repository root.
- **Docs:** [Scenarios](../../docs/architecture/scenarios.md); repository layout and dependency
  rules in the [architecture overview](../../docs/architecture/overview.md).
- **Before changing:** `scenario-engine` depends only on `kernel`, `protocol` and `timeline` and
  stays pure (`pnpm deps:check`, `pnpm lint`). `src/builtin/scenarios.generated.ts` is generated:
  edit the YAML files in `scenarios/`, run `pnpm data:gen` and commit both.
