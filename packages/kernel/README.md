# @openresus/kernel

Zero-dependency primitives of the whole system: the `Clock` and `Rng` interfaces, the system clock,
a fake clock for tests and a seeded random number generator. Domain code never reads the time or
randomness itself; it receives these.

- **Use:** import from `@openresus/kernel`.
- **Test:** `pnpm exec vitest run packages/kernel` and `pnpm --filter @openresus/kernel typecheck`
  from the repository root.
- **Docs:** [Architecture overview](../../docs/architecture/overview.md).
- **Before changing:** `kernel` depends on nothing, internal or external; every other package may
  depend on it. `pnpm deps:check` enforces the rule.
