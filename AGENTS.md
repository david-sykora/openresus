# Instructions for AI agents and contributors

This is the single entry point for every agent and every contributor. The rules below are
mandatory; where a rule says "CI" a failing check stops the change, where it says "review" a
reviewer stops it. When a file `internal/AGENTS.md` exists in your checkout, read it first.

## The project

OpenResus is an open-source resuscitation training simulator: an instructor runs a session, trainees
use simulated monitors and defibrillators on their own screens. A Fastify and Socket.IO server owns
the simulated patient, a SolidJS app holds the landing page, the control panel and the device
pages, and each simulated device is a plugin under `devices/`. It is a training tool, not a medical
device ([`docs/standards/naming-and-legal.md`](docs/standards/naming-and-legal.md)). Start with
[`docs/architecture/overview.md`](docs/architecture/overview.md).

## Hard rules

| Rule                                                                                                                                                                                                                                                                                                                             | Enforced by                                 |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| No `any`, no `enum`, no non-null assertion (`!`), no inline object types, no `@ts-ignore`, no `eslint-disable` without an approved reason                                                                                                                                                                                        | CI (`pnpm lint`, `pnpm lint:disables`)      |
| Explicit return types, `readonly` where nothing is reassigned, `??` instead of `\|\|`, Zod at every external boundary, no HTML injection                                                                                                                                                                                         | CI (`pnpm lint`), review                    |
| Public files state what the simulator does: no working notes, no task, decision or review ids, no history of how a change was made (ADR 0035). Only the id families in the glossary of `docs/README.md` stay                                                                                                                     | review                                      |
| No manufacturer or trademark names anywhere: code, comments, identifiers, file names, assets, commit messages. Use the glossary of the naming standard                                                                                                                                                                           | CI (`pnpm brand-guard`), review             |
| Device behaviour comes from `docs/devices/<id>/`. If something is missing, implement the smallest reasonable, safe behaviour and add an entry with status `open` to that device's `open-questions.md` that names it as the working default                                                                                       | review                                      |
| Every requirement you implement has a test whose name starts with its requirement ID, and its row in `conformance.md` changes in the same commit                                                                                                                                                                                 | CI (`pnpm conformance:check`), review       |
| No `Date.now`, `Math.random` or timers in domain code: inject `Clock` and `Rng`                                                                                                                                                                                                                                                  | CI (`pnpm lint`)                            |
| Stay inside the paths the change needs; do not reformat or move unrelated files                                                                                                                                                                                                                                                  | review                                      |
| Do not read or write paths outside this repository; your own scratch files go to a git-ignored folder inside it, such as `test-results/`. A test may create a temporary folder with `mkdtempSync(join(tmpdir(), "<prefix>-"))` (from `node:fs`, `node:path` and `node:os`) and removes it when it ends, as the existing tests do | review                                      |
| Do not copy code or assets from elsewhere; third-party material needs a compatible licence and a line in `docs/assets.md`                                                                                                                                                                                                        | review (`pnpm licenses:check` for packages) |
| Do not edit a guard file (below) unless the pull request says so and why                                                                                                                                                                                                                                                         | review                                      |

The guard files, which a change must announce in its pull request and which
[`.github/CODEOWNERS`](.github/CODEOWNERS) assigns to the maintainer, are:

- the lint, format, style, type and commit message configuration (`eslint.config.js`,
  `stylelint.config.js`, `.prettierrc.json`, `.prettierignore`, `commitlint.config.js`,
  `tsconfig*.json`);
- the test and dependency configuration (every `vitest.config.ts`, the root one with the coverage
  thresholds and the package ones with the tests that run, `playwright.config.ts` with
  `maxDiffPixelRatio`, `.dependency-cruiser.cjs`);
- the checks and the hooks that run them (`tools/**`, which holds
  `tools/eslint-disable-allowlist.json`, `.husky/**`, `.github/**`);
- the rules and decisions (`docs/standards/**`, `docs/adr/**`, `AGENTS.md`, `CLAUDE.md`);
- the visual baselines (`e2e/visual/*-snapshots/`).

A change that weakens a check, a threshold or a test is a change of the bar, not of the code.

## Two paths

**A small change** (a bug, a text, a small feature that no specification describes differently):

1. Branch from `main` as `fix/<slug>` or `feat/<slug>`.
2. Change the code and its tests. While you work, run only what you touched ("Fast loop" in
   [`docs/standards/testing.md`](docs/standards/testing.md)).
3. Commit with Conventional Commits (`fix(monitor-l15): ...`; the body says why and may list
   `Refs:` requirement IDs).
4. Run `pnpm verify` and fix what it finds.
5. Open a pull request. CI runs `pnpm verify` and the browser suites (`pnpm e2e` and
   `pnpm e2e:visual`).

**A specification change** (device behaviour, a new device, a new feature):

1. Write or change the specification first: the requirement in the device's `docs/devices/<id>/`
   files with its requirement ID, and its row in `conformance.md`. For behaviour that nobody knows,
   specify the smallest reasonable, safe behaviour and add an entry with status `open` to
   `open-questions.md`.
2. If an architectural decision changes, add an ADR in `docs/adr/` and a row in its index.
3. Then tests, then code, as in a small change.

## Which standard to read

| You change                                                  | Read                                                                 |
| ----------------------------------------------------------- | -------------------------------------------------------------------- |
| any TypeScript                                              | [`typescript.md`](docs/standards/typescript.md) (rules `TS-xx`)      |
| CSS, Solid components, a device screen or the control panel | [`css-ui.md`](docs/standards/css-ui.md) (rules `UI-xx`)              |
| tests, baselines, the way checks run                        | [`testing.md`](docs/standards/testing.md) (rules `TE-xx`)            |
| branches, commits, reviews                                  | [`git-workflow.md`](docs/standards/git-workflow.md)                  |
| server code, input handling, dependencies                   | [`security.md`](docs/standards/security.md) (rules `SE-xx`)          |
| a name, a text, an asset, a licence                         | [`naming-and-legal.md`](docs/standards/naming-and-legal.md)          |
| how the parts fit together                                  | [`docs/architecture/`](docs/architecture/), start with `overview.md` |

## Common tasks

| Task                       | Where it is described                                                                                                                                      |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Add a device               | "Adding a device (checklist)" in [`docs/architecture/device-sdk.md`](docs/architecture/device-sdk.md), specification template in `docs/devices/_template/` |
| Add a language             | "Adding a language" in [`docs/architecture/i18n.md`](docs/architecture/i18n.md)                                                                            |
| Write or change a scenario | [`docs/architecture/scenarios.md`](docs/architecture/scenarios.md) ("Authoring guide") and [`scenarios/README.md`](scenarios/README.md)                    |
| Change a generated file    | "Generated files" in [`docs/architecture/overview.md`](docs/architecture/overview.md): change the source and run the generator, never the output           |
| Add a dependency           | [`docs/standards/security.md`](docs/standards/security.md) (`SE-07`, licence policy); give the reason in the pull request                                  |

## Commands

| Command                                    | Purpose                                                                                                                                                                                                                                        |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install`                             | install                                                                                                                                                                                                                                        |
| `pnpm dev`, `pnpm dev:server`              | run the web app and, in a second terminal, the session server locally                                                                                                                                                                          |
| `git push` (the `pre-push` hook)           | `pnpm typecheck` and `pnpm lint` only, so that a push is not held up; `pnpm verify`, `pnpm e2e` and `pnpm e2e:visual` run in CI, which decides ("What runs where" in [`docs/standards/testing.md`](docs/standards/testing.md#what-runs-where)) |
| `pnpm verify`                              | everything CI checks except the browser suites: format, lint, types, tests with coverage, generated files, brand guard, conformance, links, dependency and licence rules                                                                       |
| `pnpm lint`, `pnpm typecheck`, `pnpm test` | individual checks                                                                                                                                                                                                                              |
| `pnpm e2e`                                 | the browser journeys (Playwright)                                                                                                                                                                                                              |
| `pnpm e2e:visual`                          | the screenshot tests; they run in a pinned Playwright container, so they need a container runtime (Docker). CI runs them on every pull request                                                                                                 |
| `pnpm gate`, `pnpm gate:check`             | `pnpm verify`, `pnpm e2e` and `pnpm e2e:visual` at once with a stamp for the tested tree; optional on your machine, CI runs the same set                                                                                                       |
| `pnpm links:check`                         | part of `pnpm verify`: every relative link, heading anchor and file named by a root script exists                                                                                                                                              |

Never use `--no-verify`. A failing check is fixed, not skipped, retried or loosened.
