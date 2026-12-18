# TypeScript standard (binding)

This standard adopts **all** rules of the Tweag TypeScript instructions
([source](https://tweag.github.io/agentic-coding-handbook/example-github-instructions/typescript.instructions/))
and Tweag's ESLint base (`eslint:recommended` + `plugin:security/recommended`), and tightens some of
them for this project. Code that violates a rule is not merged. An exception needs the maintainer's
written approval in the review of the pull request.

`Enforced by` says how the rule is checked: **lint** (ESLint/TypeScript fails
the build), **review** (checked by the reviewer),
**test** (CI test or coverage gate).

## Type system

| ID    | Rule                                                                                                                                                                                                                                                                           | Enforced by                                                                                             |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| TS-01 | Strict typing everywhere. **`any` is forbidden** (stricter than Tweag's "avoid unless necessary"). Use `unknown` + narrowing.                                                                                                                                                  | lint: `@typescript-eslint/no-explicit-any`, `no-unsafe-*`                                               |
| TS-02 | `strict: true` and the extra flags in `tsconfig.base.json` (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `useUnknownInCatchVariables`, `verbatimModuleSyntax`) are never relaxed in a package config. | lint: `tsc`, review                                                                                     |
| TS-03 | Prefer named interfaces/type aliases over inline object types. Inline object type literals are forbidden in parameter, return, property and generic argument positions.                                                                                                        | lint: `no-restricted-syntax` (TSTypeLiteral outside alias/interface)                                    |
| TS-04 | Explicit return types on all functions and methods, except inline callbacks whose type is fixed by the receiving API (for example array `map` callbacks, Solid component bodies typed by `Component<TProps>`).                                                                 | lint: `explicit-function-return-type` (allowTypedFunctionExpressions)                                   |
| TS-05 | `readonly` for every property not reassigned after construction; `readonly` arrays/`ReadonlyArray` for inputs that are not mutated.                                                                                                                                            | lint: `prefer-readonly`, review                                                                         |
| TS-06 | Strict null checks; no implicit `undefined` handling.                                                                                                                                                                                                                          | lint: `tsc --strict`                                                                                    |
| TS-07 | Prefer `interface` over `type` for object shapes. `type` is for unions, intersections, mapped and conditional types and `z.infer` results.                                                                                                                                     | lint: `consistent-type-definitions: interface`                                                          |
| TS-08 | Runtime type checking at boundaries with type guards or Zod schemas; never cast external data with `as`. Type assertions (`as`) only for `as const` and narrowing proven by a guard comment in tests.                                                                          | lint: `consistent-type-assertions` (`assertionStyle: as`, `objectLiteralTypeAssertions: never`), review |
| TS-09 | Let inference work for locals; annotate exported API surfaces.                                                                                                                                                                                                                 | review                                                                                                  |
| TS-10 | Use `??` instead of `\|\|` for defaults; `??=` instead of `\|\|=`.                                                                                                                                                                                                             | lint: `prefer-nullish-coalescing`                                                                       |
| TS-11 | No non-null assertions (`!`). Handle the `undefined` case.                                                                                                                                                                                                                     | lint: `no-non-null-assertion`                                                                           |
| TS-12 | Union types for alternatives; discriminated unions with a `type` (or `kind`) field for variants.                                                                                                                                                                               | review                                                                                                  |
| TS-13 | Intersection types only when combining is necessary.                                                                                                                                                                                                                           | review                                                                                                  |
| TS-14 | **No `enum`** (string literal unions or `as const` objects instead).                                                                                                                                                                                                           | lint: `no-restricted-syntax` (TSEnumDeclaration)                                                        |
| TS-15 | Generics for reusable collection/data-structure code; type parameters have meaningful names prefixed with `T` (`TItem`, `TSetup`), never single letters.                                                                                                                       | lint: `naming-convention` (typeParameter `^T[A-Z][A-Za-z]+$`)                                           |
| TS-16 | Exhaustive `switch` on unions (with a `never` check).                                                                                                                                                                                                                          | lint: `switch-exhaustiveness-check`                                                                     |

## Errors

| ID    | Rule                                                                                                                                                            | Enforced by                                              |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| TS-20 | Handle errors explicitly (`try/catch` or result types). No floating promises.                                                                                   | lint: `no-floating-promises`, `no-misused-promises`      |
| TS-21 | Only throw `Error` instances or subclasses (project errors extend `AppError` from `@openresus/kernel` with a typed `code`; the CLIs under `tools/` are exempt). | lint: `only-throw-error`, `prefer-promise-reject-errors` |
| TS-22 | Every `catch` has a comment explaining why the error is caught and what happens (rethrow, map, log).                                                            | review                                                   |
| TS-23 | Never swallow errors silently. Empty `catch` is forbidden.                                                                                                      | lint: `no-empty`                                         |

## Organisation

| ID    | Rule                                                                                                                                                                                                                  | Enforced by                                               |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| TS-30 | Modules with one responsibility; public API through the package `index.ts` only.                                                                                                                                      | review, dependency-cruiser                                |
| TS-31 | Related helpers grouped in named utility modules (`format-time.ts`), not a catch-all `utils.ts` with unrelated content.                                                                                               | review                                                    |
| TS-32 | Import order: Node built-ins, external packages, internal packages (`@openresus/*`), relative imports; blank line between groups; alphabetical within groups. `import type` for type-only imports.                    | lint: `import/order`, `consistent-type-imports`           |
| TS-33 | Files at most 300 lines (excluding generated files and tests' data tables); functions at most 60 lines; cyclomatic complexity at most 10.                                                                             | lint: `max-lines`, `max-lines-per-function`, `complexity` |
| TS-34 | Naming: `camelCase` values and functions, `PascalCase` types/components/classes, `UPPER_SNAKE_CASE` for module-level constants of primitive values, `kebab-case` file names (Solid component files `PascalCase.tsx`). | lint: `naming-convention`, `unicorn/filename-case`        |
| TS-35 | No default exports (except where a tool requires them: config files).                                                                                                                                                 | lint: `import/no-default-export`                          |
| TS-36 | ESM only. No `require`, no CommonJS.                                                                                                                                                                                  | lint                                                      |
| TS-37 | No `console.*` in application code; use the injected logger.                                                                                                                                                          | lint: `no-console`                                        |

## Determinism and purity

| ID    | Rule                                                                                                                                                                                                                    | Enforced by                                                                                                |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| TS-40 | No `Date.now()`, `new Date()` without argument, `performance.now()`, `Math.random()`, `setTimeout`/`setInterval` in domain code (`packages/*`, `devices/*/src/machine`, server domain). Use injected `Clock` and `Rng`. | lint: `no-restricted-globals` / `no-restricted-properties` / `no-restricted-syntax` (overrides per folder) |
| TS-41 | No module-level mutable state (singletons) in domain code.                                                                                                                                                              | review                                                                                                     |
| TS-42 | Pure functions for calculations (alarm limits, energy protocol, decisions); side effects only at the edges.                                                                                                             | review                                                                                                     |

## Testing

| ID    | Rule                                                                                                                                                            | Enforced by                      |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| TS-50 | Unit tests (Vitest) for all critical functions, machines and components.                                                                                        | review, test                     |
| TS-51 | Coverage at least 80 % lines, branches, functions and statements per package.                                                                                   | test: Vitest coverage thresholds |
| TS-52 | Mock external dependencies (network, audio, storage, time) to isolate the unit.                                                                                 | review                           |
| TS-53 | Tests include edge cases and failure scenarios (boundaries of every numeric range in the spec).                                                                 | review                           |
| TS-54 | Test names reference requirement IDs when they verify a spec requirement: `it("L15-AED-031 escalates energy only after shock advised following a shock", ...)`. | review, `pnpm conformance:check` |

## Security

| ID    | Rule                                                                                                                                      | Enforced by                                            |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| TS-60 | No secrets in source; configuration via validated environment variables.                                                                  | lint: secret scan (gitleaks)                           |
| TS-61 | Validate all external input (HTTP, socket, files, URL params, storage) with Zod at the boundary.                                          | review, tests                                          |
| TS-62 | Never inject HTML: no `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, Solid `innerHTML` prop. Text is rendered as text. | lint: `no-restricted-properties`, `solid/no-innerhtml` |
| TS-63 | `eslint-plugin-security` recommended rules are on (from the Tweag base).                                                                  | lint                                                   |

## Performance

| ID    | Rule                                                                                                          | Enforced by |
| ----- | ------------------------------------------------------------------------------------------------------------- | ----------- |
| TS-70 | No expensive work inside loops or per-frame callbacks (allocation in render loops is avoided; reuse buffers). | review      |
| TS-71 | Debounce/throttle handlers of high-frequency user events (resize, wheel, pointer move).                       | review      |
| TS-72 | Large lists (event logs, reports) are paginated or virtualised.                                               | review      |

## Lint and format

| ID    | Rule                                                                                                                                                                                                                                                                         | Enforced by                                                                      |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| TS-80 | Code passes `pnpm lint` (ESLint flat config in `eslint.config.js`) with zero warnings (`--max-warnings 0`).                                                                                                                                                                  | lint                                                                             |
| TS-81 | `eslint-disable` comments are forbidden, except `eslint-disable-next-line <rule> -- <reason>` approved in review; CI counts them, and the inline configuration and coverage pragmas listed below, and fails above the allowed list in `tools/eslint-disable-allowlist.json`. | lint: `eslint-comments/require-description`, `no-unlimited-disable`, tools check |
| TS-82 | Prettier formats all files (`pnpm format:check` in CI).                                                                                                                                                                                                                      | lint                                                                             |
| TS-83 | No `@ts-ignore`; `@ts-expect-error` only with a description, in tests.                                                                                                                                                                                                       | lint: `ban-ts-comment`                                                           |

The command `pnpm lint:disables` (part of `pnpm verify`) enforces TS-81. It reads every script and
CSS file and counts these comment kinds:

- `eslint-disable-next-line <rule> -- <reason>` (one rule and a reason) and the Stylelint form
  `/* stylelint-disable-next-line <rule> -- <reason> */`: allowed only with an entry in
  `tools/eslint-disable-allowlist.json`;
- every other `eslint-disable`, `eslint-enable`, `stylelint-disable` and `stylelint-enable` form
  (file-wide, `-line`, several rules, no reason): always rejected;
- inline ESLint configuration in a block comment (`/* eslint <rule>: ... */`, `eslint-env`,
  `global`, `globals`) and the coverage pragmas `v8 ignore`, `istanbul ignore` and `c8 ignore`:
  counted like a suppression, so each needs an allowlist entry for its file and kind.

It fails on any comment of these kinds that is not listed and on stale allowlist entries.

## Tweag base ESLint config (as published)

```json
{
  "extends": ["eslint:recommended", "plugin:security/recommended"],
  "plugins": ["security"]
}
```

Our `eslint.config.js` is the flat-config equivalent of this base plus the
project rules above. Removing any part of the base is not allowed.
