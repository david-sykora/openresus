# @openresus/physiology

The patient model: the rhythm and preset catalogue, vitals and trends, hemodynamics and the effects
of actions on the patient, as pure functions.

- **Use:** import from `@openresus/physiology`. `@openresus/physiology/catalogue` is the authoring
  entry of the catalogue, without the generated data.
- **Test:** `pnpm exec vitest run packages/physiology` and
  `pnpm --filter @openresus/physiology typecheck` from the repository root.
- **Docs:** [Patient model](../../docs/architecture/physiology.md); repository layout and dependency
  rules in the [architecture overview](../../docs/architecture/overview.md).
- **Before changing:** the package stays pure: no DOM, no Node APIs, no I/O, no `Date.now`, no
  `Math.random` (`pnpm deps:check`, `pnpm lint`). The catalogue modules
  `src/catalogue/{rhythms,presets}.generated.ts` are generated: edit the YAML files in
  `data/rhythms/` and `data/presets/`, run `pnpm data:gen` and commit both.
