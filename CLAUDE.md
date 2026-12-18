# OpenResus binding standards

You MUST follow @AGENTS.md and all files in `docs/standards/` for every change.
Code may not be changed without reading them first.

Non-negotiable summary (full rules in `docs/standards/typescript.md`, IDs TS-xx):

- Strict TypeScript. `any` is forbidden; use `unknown` and narrowing.
- Interfaces over inline object types; `interface` over `type` for object shapes.
- Explicit return types; `readonly` where not reassigned; no `!` non-null assertions.
- `??` instead of `||`; string literal unions instead of `enum`.
- Generic type parameters named `TItem`, `TSetup`, never `T`.
- Throw only `Error` subclasses; every `catch` has a comment why; no floating promises.
- Import order: node built-ins, external, `@openresus/*`, relative.
- Vitest tests for all critical code, coverage >= 80 %, external dependencies mocked,
  edge cases tested; a test that checks a requirement starts with its ID.
- Validate all external input with Zod; never inject HTML.
- No `Date.now`, `Math.random`, timers in domain code: inject `Clock` and `Rng`.
- ESLint base from Tweag (`eslint:recommended` + `plugin:security/recommended`) plus
  project rules; zero warnings; Prettier formatting.
- Device CSS: `px` only, no media queries. Control panel: tokens + CSS Modules.
- No manufacturer or trademark names anywhere (glossary in
  `docs/standards/naming-and-legal.md`).
- Device behaviour only from `docs/devices/<id>/`. Unknown behaviour: the smallest reasonable,
  safe behaviour plus an entry with status `open` in `open-questions.md`.
- Public files hold no working notes and no internal ids (ADR 0035).
- Never access paths outside this repository.
- Conventional Commits; `pnpm verify` must pass; never `--no-verify`.
