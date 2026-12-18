# Contributing to OpenResus

Thank you for helping. OpenResus is a training simulator for resuscitation teams; quality and
realism matter more than speed. This page is all you need to make a change.
[`AGENTS.md`](AGENTS.md) holds the same rules as one table; it applies to every contributor, whether
you write the code yourself or with an AI coding agent.

## Before you start

Your machine needs:

- **Node.js 24 or newer, pnpm 10 and git.** CI uses Node 24; the file `.nvmrc` says `24`, so
  `nvm use` or `fnm use` pick it. `corepack enable` gives you the exact pnpm of the `packageManager`
  field of `package.json`. Node 24 includes corepack; Node 25 and later need
  `npm install --global corepack` first. Or install pnpm 10 another way
  (`npm install --global pnpm@10`).
- **Linux.** CI runs on Ubuntu; macOS and Windows are not tested by the project (on Windows use
  WSL 2). Everything is Node.js except the parts that need a Unix shell: `pnpm e2e:visual` and its
  variants (a bash script and Docker), the git hooks, `docker/*.sh` and `rpi/*.sh`.
- **Memory.** The lint of the whole repository is the heaviest check: one thread peaks at about
  9 GB, and `pnpm lint` chooses its thread count from the free memory, so a machine with less
  memory gets one thread. A whole `pnpm gate` needs about 33 GB more beside the lint when the
  browser suites run on 8 workers; `E2E_WORKERS=2` and `VITEST_MAX_WORKERS=4` lower that for a
  small machine.
- **Time.** `pnpm verify` runs its checks side by side. On a machine with 4 cores a few
  timing-sensitive unit tests then overrun their 5 s limit and `pnpm verify` fails with
  `Test timed out in 5000ms`; run `VERIFY_JOBS=1 pnpm verify` there, which runs one check at a
  time (about 24 minutes on 4 cores and 16 GB of memory, with the lint at its one thread).
- **Chromium** for the journeys (`pnpm e2e`): `pnpm exec playwright install chromium` once, with
  `--with-deps` on Linux.
- **Docker** (a container runtime) for the screenshot suite (`pnpm e2e:visual`). The baselines are
  only reproducible inside the pinned Playwright image, so a screenshot taken on your host is not
  accepted. Without Docker you can still do everything else; CI runs the screenshot suite for your
  pull request.

Three rules apply from the first change:

- **No manufacturer or trademark names.** Never use manufacturer, product or trademarked feature
  names of real medical devices, in code, comments, file names, assets, commits or issues. Use the
  glossary in [`docs/standards/naming-and-legal.md`](docs/standards/naming-and-legal.md).
- **Device behaviour comes from the specification** in `docs/devices/<id>/`. If you know that a
  device of this class behaves differently, open an issue that describes the behaviour in your own
  words instead of changing it silently. Do not name the device or a document, and do not copy text
  or pictures into an issue or a pull request.
- **Licence.** OpenResus is GPL-3.0-only ([`LICENSE`](LICENSE)). By opening a pull request you
  agree that your contribution is licensed under the same licence. Do not copy code or assets from
  elsewhere; third-party material needs a compatible licence and a line in
  [`docs/assets.md`](docs/assets.md).

## Getting started

To only use OpenResus, open [openresus.com](https://openresus.com) or run your own copy
([Quick start](README.md#quick-start)). To change the code, run it from source:

```sh
pnpm install
cp .env.example .env
mkdir -p data
pnpm dev:server   # session server on http://127.0.0.1:3000
pnpm dev          # web app on http://localhost:5173 (second terminal)
```

`pnpm dev` starts only the web app; the session server is `pnpm dev:server`. Open
`http://localhost:5173` and create a training. The server settings are in
[`apps/server/README.md`](apps/server/README.md) and [`.env.example`](.env.example). How the parts
fit together is in [`docs/architecture/overview.md`](docs/architecture/overview.md).

## Two ways to make a change

**A small change** (a bug, a text, a small feature that no specification describes differently):

1. Branch from `main` as `fix/<slug>` or `feat/<slug>`.
2. Change the code and its tests. While you work, run only what you touched ("Fast loop" in
   [`docs/standards/testing.md`](docs/standards/testing.md)), for example
   `pnpm exec vitest run path/to/file.test.ts`.
3. Commit with [Conventional Commits](https://www.conventionalcommits.org) (`fix(monitor-l15): ...`;
   the body says why).
4. Run `pnpm verify` and fix what it finds.
5. Open a pull request.

**A specification comes first** when you change device behaviour, add a device or add a feature:

1. Write or change the requirement in the device's `docs/devices/<id>/` files, with its requirement
   ID, and its row in `conformance.md`. Behaviour that nobody knows goes to the device's
   `open-questions.md` with status `open`: specify and implement the smallest reasonable, safe
   behaviour, and the entry names it as the working default.
2. If an architectural decision changes, add an ADR in [`docs/adr/`](docs/adr/) and a row in its
   index.
3. Then write the tests (their names start with the requirement ID), then the code, as in a small
   change.

The larger tasks have their own guides: "Adding a device (checklist)" in
[`docs/architecture/device-sdk.md`](docs/architecture/device-sdk.md), "Adding a language" in
[`docs/architecture/i18n.md`](docs/architecture/i18n.md#adding-a-language), and writing a scenario
in [`docs/architecture/scenarios.md`](docs/architecture/scenarios.md).

## The standards in a few lines

The full rules are binding and have ids, so a review can name them. Each file below is short.

| For                  | The main rules                                                                                                                                                                     | Full text                                                   |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| TypeScript           | strict types, no `any`, no `enum`, no `!`, explicit return types, `readonly`, `??`, interfaces for object shapes, only `Error` subclasses thrown, a comment in every `catch`       | [`typescript.md`](docs/standards/typescript.md)             |
| Tests                | Vitest, coverage of at least 80 %, a test for every requirement whose name starts with its id, no real time and no randomness (inject `Clock` and `Rng`), mocks only at boundaries | [`testing.md`](docs/standards/testing.md)                   |
| CSS and UI           | device screens use `px` only and no media queries; the control panel uses design tokens and CSS Modules; no literal user text (`t()`); WCAG 2.2 AA                                 | [`css-ui.md`](docs/standards/css-ui.md)                     |
| Input and server     | validate every external input with Zod, never inject HTML, no secrets in the repository                                                                                            | [`security.md`](docs/standards/security.md)                 |
| Names and licences   | no trademark names, English in code and docs, user text in the language catalogues                                                                                                 | [`naming-and-legal.md`](docs/standards/naming-and-legal.md) |
| Branches and commits | Conventional Commits, small commits, never rewrite `main`                                                                                                                          | [`git-workflow.md`](docs/standards/git-workflow.md)         |

Three guards cannot be switched off from inside a change: an `eslint-disable` comment, an inline
lint configuration comment and a coverage pragma each need an entry in
`tools/eslint-disable-allowlist.json`. A test that is skipped or marked todo does not count as the
test of its requirement. Changing a coverage threshold, a lint rule or a visual baseline to make a
check pass is a change of the bar, not of the code; it needs a reason in the pull request.

## How the checks run

| Where                         | What runs                                                                                                                                                                                                                                                                                                   |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `git commit`                  | lint-staged (Prettier, ESLint, Stylelint on the staged files), commitlint and the brand guard on the staged files and the message                                                                                                                                                                           |
| `git push`                    | `pnpm typecheck` and `pnpm lint`; a light check, so that a push is not held up by the whole verify run                                                                                                                                                                                                      |
| `pnpm verify`                 | everything CI checks except the browser suites: formatting, lint, types, tests with coverage, generated files, brand guard, conformance, links and dependency rules; run it before you open a pull request                                                                                                  |
| `pnpm e2e`, `pnpm e2e:visual` | the browser journeys and the screenshot tests (the second needs Docker); targeted runs are described in "Fast loop" of [`testing.md`](docs/standards/testing.md)                                                                                                                                            |
| `pnpm gate`                   | `pnpm verify`, `pnpm e2e` and `pnpm e2e:visual` at once on a clean, committed tree, with a stamp; optional on your machine                                                                                                                                                                                  |
| CI                            | the same set on every push to `main` and every pull request ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)); **CI decides**: a failing check is fixed, never skipped, retried or loosened (on a fork pull request the brand guard passes with a notice, and the maintainer runs it before merging) |

Never use `--no-verify`: the hooks are a convenience, and CI runs everything anyway. The repository
tools behind these commands are listed in [`tools/README.md`](tools/README.md).

## The brand guard

The brand guard checks file names, file contents, commit messages and the metadata of PNG, WebP,
MP3, font and SVG files against a list of names that must not appear. The list is private: it is not
in the repository, is never published and stays with the maintainer. The guard reads it from the
environment variable `BRANDGUARD_DENYLIST` or, when that is empty or not set, from an untracked file
`.brandguard` in the repository root (one term per line, case-insensitive).

Without the list the guard behaves differently in three places:

- **On your machine** it prints a warning that nothing was checked and passes, so the hooks,
  `pnpm verify` and `pnpm gate` work without it. You can still avoid the names by following the
  glossary.
- **In CI, for a pull request from a fork,** it cannot read the secret that holds the list, prints
  a notice and passes. The maintainer runs the full check with the list before merging your pull
  request, and asks you to rename a match; CI also checks every push to `main`.
- **In every other CI run** it fails.

A binary file of another format, or a broken file, cannot be checked and fails the guard; add a
reader to `tools/brand-guard/src/metadata/` before you add a new binary format.

On a match the guard prints the file and the line, not the name. Rename what stands there; never
bypass it.

## Opening a pull request

The pull request template asks what changed and why, the requirement ids, whether a guard file or a
visual baseline changed (and that you looked at a changed baseline), and whether an AI agent wrote
the change.

Guard files are the configuration of the lint, types, tests, dependencies and commits, `.github/`,
`.husky/`, `tools/`, `docs/standards/`, `docs/adr/`, `AGENTS.md`, `CLAUDE.md` and the visual
baselines. [`.github/CODEOWNERS`](.github/CODEOWNERS) asks the maintainer to review a change of
them, so say in the description why you changed one. A change that weakens a check, a threshold or
a test is a change of the bar, not of the code, and needs that reason.

## How a pull request reaches a release

The maintainer develops in a private repository. The public repository is a filtered export of it
that receives one commit per release ([ADR
0033](docs/adr/0033-public-repository-is-a-filtered-export.md)). A pull request made in the public
repository is reviewed there, then taken into the private repository by the maintainer with you
credited as the author, and published with the next release. Your change appears in the public
history with that release, not with a merge button.

## Developed with AI coding agents

OpenResus is developed with AI coding agents under the maintainer's review. Their rules are public
and bind every contributor, human or not: [`AGENTS.md`](AGENTS.md) and
[`docs/standards/`](docs/standards/). The test suites, the conformance matrix, the lint and
dependency rules and the screenshot tests run on every change.

## Translations

Adding a language takes more than a catalogue folder: follow "Adding a language" in
[`docs/architecture/i18n.md`](docs/architecture/i18n.md#adding-a-language). `pnpm verify` checks
that the keys and placeholders of every locale match English.

## Where to ask

Open an issue in the repository: there are forms for a bug, for device behaviour that differs from
the specification and for a scenario, and a blank issue for a question. A security problem is not
an issue: follow [`SECURITY.md`](SECURITY.md). Everyone taking part follows the
[`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md).
