# Testing standard (binding)

What is tested at which layer, the rules every test follows (TE-xx), and how the checks run: the
commands, the visual baselines and the verify gate.

## Test pyramid

| Layer       | Tool                                        | Where                            | What                                                                                                                                            |
| ----------- | ------------------------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit        | Vitest                                      | next to code: `src/**/*.test.ts` | pure functions, schemas, reducers, statecharts (fake clock)                                                                                     |
| Component   | Vitest + `@solidjs/testing-library` (jsdom) | `src/**/*.test.tsx`              | component rendering and events                                                                                                                  |
| Integration | Vitest                                      | `apps/server/test/**`            | Fastify inject, Socket.IO client against an in-process server, SQLite in a temp file                                                            |
| End-to-end  | Playwright                                  | `e2e/journeys/**`                | user journeys across landing, control panel and device host                                                                                     |
| Visual      | Playwright screenshots                      | `e2e/visual/**`                  | device pages captured at a 1920 x 1080 viewport (the stage at scale 1, centred); app pages at 1180x820 and 1920x1080; fake clock and fixed seed |

## Rules

| ID    | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TE-01 | Every change adds or updates tests for every requirement it implements. The name of a test starts with a requirement ID only when it checks a written requirement (TS-54); any other test is named after the behaviour it checks and carries no other id.                                                                                                                                                                                                                                           |
| TE-02 | Coverage >= 80 % per package (lines, branches, functions, statements); CI fails below. Generated files and test-only modules (TE-14) are excluded; nothing else is excluded without approval in review.                                                                                                                                                                                                                                                                                             |
| TE-03 | No real time in tests: use `FakeClock` (or Vitest fake timers for framework code). No `sleep`/`waitForTimeout` in Playwright; wait for states.                                                                                                                                                                                                                                                                                                                                                      |
| TE-04 | No randomness in tests: seed every `Rng`.                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| TE-05 | Tests are independent and order-agnostic. No shared mutable fixtures.                                                                                                                                                                                                                                                                                                                                                                                                                               |
| TE-06 | Mocks only at boundaries (network, audio, storage, clock). Do not mock the unit under test's own modules.                                                                                                                                                                                                                                                                                                                                                                                           |
| TE-07 | Each numeric range in the spec gets boundary tests (min, max, min-1, max+1 where meaningful).                                                                                                                                                                                                                                                                                                                                                                                                       |
| TE-08 | Failure paths are tested (invalid payloads rejected, disconnects, timeouts).                                                                                                                                                                                                                                                                                                                                                                                                                        |
| TE-09 | Snapshot tests only for data that is reviewed (waveform golden arrays, generated layouts); never for whole component HTML.                                                                                                                                                                                                                                                                                                                                                                          |
| TE-10 | Visual baselines are updated only in a dedicated commit `test(visual): update baselines for <reason>`; the body of the commit gives the reason and the pull request describes the visible difference (old and new images are the previous and new baseline in git history, so no copies are committed).                                                                                                                                                                                             |
| TE-11 | Playwright uses page objects in `e2e/pages/`; selectors by role and accessible name first.                                                                                                                                                                                                                                                                                                                                                                                                          |
| TE-12 | Flaky tests are bugs: a test that fails intermittently is fixed or quarantined with an issue the same day; never retried silently (`retries: 0` locally, 1 in CI with failure reporting). In plain words: a failed gate is run again only after a change that fixes the reproduced failure (code, tests or an environment setting named in the pull request); another run of the same tree and environment is never allowed; reproduce the failure and fix it, or report it as a blocking question. |
| TE-13 | No focused tests are committed: `.only` fails the run everywhere, not only in CI (Playwright `forbidOnly: true`; Vitest `allowOnly: false` in the root config and `--allowOnly=false` in the `test` scripts, which reaches every project).                                                                                                                                                                                                                                                          |
| TE-14 | Test-only modules (helpers, fixtures, render wrappers that only tests import) are named `*.test-support.ts` or `*.test-support.tsx` and sit next to the tests that use them. They are excluded from coverage (`vitest.config.ts`); production code never imports them.                                                                                                                                                                                                                              |

## Commands

| Command                     | Runs                                                                                                                                      |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test`                 | all unit/component/integration tests                                                                                                      |
| `pnpm test:coverage`        | same with coverage gates                                                                                                                  |
| `pnpm e2e`                  | Playwright journeys (`e2e/journeys`) on up to 8 workers (`E2E_WORKERS`), deterministic on any machine                                     |
| `pnpm e2e:visual`           | visual tests (`e2e/visual`) in the pinned Playwright container, compared with the committed baselines                                     |
| `pnpm e2e:visual:update`    | the same, but regenerates the baselines                                                                                                   |
| `pnpm e2e:visual:stability` | compares the baselines in several test orders in the same image (see "Order independence"); never writes baselines                        |
| `pnpm verify`               | all checks of the list in "e2e and verify speed", run at the same time (`VERIFY_JOBS`)                                                    |
| `pnpm gate`                 | `pnpm verify`, `pnpm e2e` and `pnpm e2e:visual` at the same time, stopped at the first failure; writes a verify stamp (see "Verify gate") |
| `pnpm gate:check`           | checks the stamp of the current tree without running any test (see "Verify gate")                                                         |

### What runs where

The checks run in several places, from light to complete. The hook is a convenience, never the
guard: CI runs the whole set on every push to `main` and every pull request, and decides.

| Where         | What runs                                                                                                                                                               | Why it is not more                                                                                                                            |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `pre-commit`  | lint-staged (Prettier, ESLint, Stylelint on the staged files) and `pnpm brand-guard staged`                                                                             | only what the commit touches                                                                                                                  |
| `commit-msg`  | commitlint and `pnpm brand-guard commit-msg`                                                                                                                            | the message only                                                                                                                              |
| `pre-push`    | `pnpm typecheck` and `pnpm lint`                                                                                                                                        | a push is not held up by the whole verify run; it is not skipped with `--no-verify`                                                           |
| `pnpm verify` | every check of "e2e and verify speed": tests with coverage, lint, types, format, styles, generated files, brand guard, conformance, links, dependency and licence rules | no browser; you run it on its own before a pull request                                                                                       |
| `pnpm gate`   | `pnpm verify`, `pnpm e2e` and `pnpm e2e:visual` with a stamp; optional, because CI runs the same set                                                                    | needs a container runtime for the screenshots                                                                                                 |
| CI            | `pnpm verify`, `pnpm e2e` and `pnpm e2e:visual` on every push to `main` and every pull request                                                                          | nothing is skipped, except the brand guard on a fork pull request, which the maintainer runs before merging; a failing check stops the change |

## Fast loop

While you work, run what you touched. A targeted run proves your change, not the repository. At the
end, the cheap checks come first so a failure costs minutes, not a whole gate:

1. Run `pnpm verify` on its own and the journey and visual specs the change touches, and fix what
   they find.
2. Then run the full set once (`pnpm gate`).

| What                  | Command                                                                                                                          |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Unit tests of a file  | `pnpm exec vitest run path/to/file.test.ts` (several paths or a folder work too)                                                 |
| Tests next to changes | `pnpm exec vitest related --run path/to/changed.ts`                                                                              |
| One journey file      | `pnpm exec playwright test e2e/journeys/landing.spec.ts`                                                                         |
| Journeys by name      | `pnpm exec playwright test e2e/journeys --grep "landing"`                                                                        |
| One visual spec       | `pnpm e2e:visual e2e/visual/landing.spec.ts` (or `pnpm e2e:visual -- e2e/visual/landing.spec.ts`; add `--grep=<text>` to narrow) |
| Lint the touched file | `pnpm exec eslint --max-warnings 0 path/to/file.ts` (never cached, see "Caches that cannot change the result")                   |
| Format and CSS        | `pnpm exec prettier --check path` and `pnpm exec stylelint path/to/file.css`                                                     |

- For `pnpm e2e:visual`, arguments that do not start with `-` are spec files and replace the default
  folder `e2e/visual`; the others go to Playwright.
- `pnpm e2e` itself always runs the whole folder, so use `pnpm exec playwright test <file>` for one
  journey.
- Long commands (`pnpm verify`, `pnpm e2e`, `pnpm e2e:visual`, `pnpm gate`) write their output to a
  file that you read with `tail` or `grep`. Never pipe a running one into `head`, `grep` or another
  command that may close early: it ends the run (see "Servers end with their run").

## Visual baselines

Screenshots depend on fonts and the rendering stack, so baselines are only reproducible in one fixed
environment: the Playwright image `mcr.microsoft.com/playwright:v<version>-noble`, where `<version>`
is the exact version of `@playwright/test` (pinned without a range in `package.json`).

- `pnpm e2e` never takes screenshots. `pnpm e2e:visual` and `pnpm e2e:visual:update` run
  `e2e/visual` inside the image through Docker (`e2e/docker/visual.sh`); CI runs the same image in
  the `visual` job. The visual specs refuse to run outside the image. CI runs the journeys (`e2e`
  job) in the same image too, because the layout journeys measure text in its fonts.
- The host `node_modules` is never mounted. The script streams the working tree (tracked and
  untracked files that git does not ignore) into the container, installs with
  `pnpm install --frozen-lockfile` into a throw-away folder there and hands the results back in
  `test-results/visual-docker/`. The named Docker volume `openresus-e2e-cache` keeps the pnpm store
  and the corepack download between runs (`docker volume rm openresus-e2e-cache` clears it).
- To update baselines: run `pnpm e2e:visual:update`, inspect the images, and commit them alone as
  `test(visual): update baselines for <reason>` (TE-10). Git history holds the old and the new
  baseline; the review describes the change in words.
- When Playwright is upgraded, change the image tag in `.github/workflows/ci.yml` in the same
  commit. `pnpm playwright:check` (part of `pnpm verify`, so also of CI) fails when the image tag
  and the pinned version differ.
- Baselines rendered on a host (outside the image) are not accepted, even if they look identical.
- App pages are captured at the viewport (1180 x 820 and 1920 x 1080). A full-page capture is only
  for the gallery: its fixed bar and toast sit in a frame in the flow, so the long image does not
  paint them over other controls. `expectAppScreenshot` captures the viewport unless the caller asks
  for the full page.

### Baseline size

The baselines are full device pages captured at a 1920 x 1080 viewport (the stage at scale 1,
centred) and full viewport captures of the app pages: 709 PNG files, about 108 MB at 1.3.1, none
larger than 0.7 MB. This size is accepted: a smaller capture would hide the parts of the stage that
the tests are meant to check.

- Baselines stay in plain git. Git LFS is not used (the same rule as for the assets,
  `docs/assets.md`), so a clone needs no extra tool and CI and the visual container read them like
  any other file.
- Baseline churn is reviewed when baselines are updated:
  - A baseline commit (TE-10) contains only the baselines whose
    test or picture the change touches.
  - The pull request says how many files changed and the total size before and after
    (`git diff --stat` of the commit).
  - A baseline rewritten without a visible difference (a new encoder, a different render of the same
    picture) is not committed.
  - A change that would rewrite many baselines at once (a font, the device art, the Playwright
    image) is announced in the pull request and reviewed as one batch.
- Never commit baselines that a test no longer uses; removing a visual test removes its baselines in
  the same commit.

### Order independence

A baseline is a pure function of the steps of its own test: it must not depend on which tests ran
before it, on how many there were, or on how long the run took. A screenshot has three inputs:

- the session seed: every session of the end-to-end server gets the same one
  (`e2e/support/first-draw-rng.ts`); it is not the n-th draw of a stream shared by the tests;
- the session time: it starts at 0 at the first join and moves only by the explicit steps of the
  test through the clock control;
- the paused clock of the page.

A test that needs another input (a rhythm, a setup profile) sets it in its own steps, never through
the position in the suite. App pages are captured in the same image and under the same rule.

Session codes, ids and instructor tokens are fixed (`e2e/support/fixed-secure-random.ts`). Before a
session is created the previous one is ended and its row deleted, so the active code does not
collide and the new session does not continue the old runtime.

**One environment per worker, one origin for every page.** Every session has the same identity, and
creating one ends the previous one, so two tests can never share a session server. The setup
follows from that:

- Playwright runs the tests on several workers (the default and `E2E_WORKERS`: see "e2e and verify
  speed").
- A worker-scoped fixture (`e2e/fixtures/test.ts`, `worker-environment.ts`) gives each worker its
  own session server (temporary SQLite file, fake clock, fixed seed, clock control) and its own
  preview server of the shared build, which forwards `/api` and `/socket.io` to that session server.
- Every listener uses a port the operating system assigns (port 0) and reports it on its standard
  output. No fixed port exists, so a leftover process or a second run can never block a run, and
  the visual container and a host run do not collide.
- The web app is built once per run (`e2e/support/global-setup.config.ts`), not per worker.
- The browser of each worker is launched with a host mapping (`--host-resolver-rules`) from
  `PREVIEW_ORIGIN` (`http://127.0.0.1:4173`) to its preview server. Every page in every worker has
  the same origin, and join links, QR codes and the loopback hint are byte-identical in every
  worker. Nothing listens on port 4173.
- Test-process helpers (`ServerControl`, `InstructorConnection`) take the worker's origins from the
  `workerServers` fixture.
- A test must not rely on the order, on the worker or on another test's session (TE-05).
- A step that reads something the server publishes after a tick must not assume the command it just
  sent has already arrived; poll instead (see `tickedSpo2` in `patient-tab.spec.ts`).

**Servers end with their run.** The session server and the preview server are started with an IPC
channel and stop (closing their listeners and deleting the temporary database) when the Playwright
worker that started them ends, however it ends: normal teardown, Ctrl+C, SIGKILL or a lost output
pipe.

**The stability run.** `pnpm e2e:visual:stability` proves order independence in the pinned image.
It compares the committed baselines:

- in parallel with the default workers;
- in two shuffled orders of single tests (`--workers=1 --fully-parallel --shuffle=<seed>`, seeds 7
  and 13);
- with each spec file alone;
- with `--repeat-each=2` in parallel.

All runs must pass without a baseline change. Run it when a visual test is added, moved or removed,
and when anything changes that feeds the traces (the waveform engine, the sweep, the server's
patient runtime, the sources of seed and time of the end-to-end setup). It is not part of
`pnpm verify`; it takes several hours on a full suite.

If a baseline differs only by a 1 to 2 px shift of a trace between two runs, a seed or time source
reaches the test from outside its steps: find it and remove it, never raise `maxDiffPixelRatio` or
mask the trace.

## e2e and verify speed

**`pnpm verify`** runs these checks at the same time (`tools/verify-runner`): `test:coverage`,
`lint`, `typecheck`, `format:check`, `lint:css`, `lint:disables`, `playwright:check`, `i18n:check`,
`layout:check`, `data:check`, `waveforms:check`, `brand-guard files`, `conformance:check`,
`links:check`, `deps:check`, `licenses:check`. Nothing is skipped or loosened, and all of them run
to the end when one fails. Each check's output is printed as one block when it finishes, every line
prefixed with the check name. A summary follows with pass or fail and the duration of every check.
The exit code is non-zero if any check failed. CI calls `pnpm verify` too.

- **Job budget.** The budget is `max(1, os.availableParallelism())` units. `VERIFY_JOBS` overrides
  it (a whole number of at least 1, otherwise the command stops with a message). Checks start
  slowest first, and a check starts when it fits into the free budget; a check that costs more than
  the whole budget runs alone. The costs:
  - A check with one busy thread (`tsc`, the codegen checks) costs 1 unit.
  - `lint` costs its thread count (below, 1 to 4).
  - Vitest, which starts its own worker processes, costs half the budget (rounded up, at least 1),
    so it does not come on top of every other check on a small machine. It is started with at most
    16 workers (`--maxWorkers`, one fewer than the cores on a small machine; `VITEST_MAX_WORKERS` of
    the caller wins), so that timing-sensitive tests do not run over their limits under overload.
- **Lint threads and memory.** `pnpm lint` is a small launcher
  (`tools/verify-runner/src/lint-main.ts`) that runs
  `node --max-old-space-size=<mb> node_modules/eslint/bin/eslint.js . --max-warnings 0 --concurrency <n>`.
  Every ESLint thread builds its own type-aware program of the repository, so threads buy time with
  memory and extra CPU.
  - The launcher picks `n` from the machine: the largest count from 1 to 4 whose measured peak plus
    a margin of 25 % fits into the usable memory, at most half the cores, at least 1. The usable
    memory is the memory the process may use (the smaller of the machine's memory and its cgroup
    limit) minus a reserve of 33 GB for the rest of a gate (`GATE_MEMORY_RESERVE_GB`). A machine
    with too little memory gets one thread.
  - `LINT_THREADS` overrides the choice (a whole number of at least 1, otherwise the command stops
    with a message, like `VERIFY_JOBS`).
  - `pnpm verify` calls the same function with the same inputs and counts the same number of units
    for `lint`; it prints the number in its first line.
  - The heap limit of every thread is 16384 MB, or the larger `--max-old-space-size` of the caller's
    `NODE_OPTIONS` (the dash and the underscore spelling both count). The lint therefore never
    depends on the caller's environment, and a larger heap of the caller is never lowered. A lint
    without enough heap fails with "lint failed" and no error.
  - The rules, their severities and the files that are linted do not depend on the thread count.
- **Caches that cannot change the result.** A cold and a warm run give the same result.
  - Prettier and Stylelint run with `--cache --cache-strategy content`: the cache is keyed on file
    content and the configuration, in `node_modules/.cache/`.
  - `format:check` keeps its Prettier cache in its own file
    (`--cache-location node_modules/.cache/prettier/format-check.cache`). Prettier deletes the cache
    file of the default location whenever it runs without `--cache`, which the commit hook
    (`prettier --write`) and a targeted `pnpm exec prettier --check <path>` do.
  - `tsc` runs incrementally: `incremental` in `tsconfig.base.json`, with the
    `tsconfig.tsbuildinfo` files next to each `tsconfig.json`, ignored by git through
    `*.tsbuildinfo`. Compiler options and strictness are unchanged.
  - ESLint is **not** cached in `pnpm verify`, and no cached lint command is offered. Its type-aware
    rules (`strictTypeChecked`) depend on the types of imported files, but the ESLint cache is keyed
    on the content of the linted file only, so a type change in an imported file would leave a stale
    result in the files that import it.
- **Local agent files.** The local state of agent tools under `.claude/` (settings, worktrees,
  checkpoints, scheduler files) and `.worktrees/` are listed in `.gitignore`, which Prettier also
  reads. Git does not track them and `pnpm verify` does not check them; tracked files under
  `.claude/` are still checked.

**`pnpm e2e` and `pnpm e2e:visual`** run on a number of workers that follows the machine
(`tools/e2e-config/src/worker-count.ts`).

- **Default.** At most 8, the count that passed repeated full gates and the stability run on the
  largest machine measured. A machine with less gets the same number of workers per core and per
  GiB, rounded down (8 workers x the smaller of its share of 32 cores and of 62 GiB), never fewer
  than 2 and never more than 8. A machine that was not measured therefore never gets more workers
  than were proven.
- **CI.** With `CI` set the default is 2. `visual.sh` forwards `CI` to the container, so the
  container gives 2 there too. `CI` also turns on the CI retry and the HTML reporter of
  `playwright.config.ts` in the container, as in the CI job; `pnpm gate` never sets it. CI sets
  `E2E_WORKERS: "2"` for both jobs.
- **Override.** `E2E_WORKERS` (a whole number of at least 1, also read by `visual.sh`) overrides
  all of it; an invalid value fails at start, in CI too. When it is not set, the visual container
  is started without it and works the count out from the same cores and memory.
- **No loosening.** A higher count is never made to pass by a longer timeout or a retry (TE-12).
- **Both suites at once.** The host journeys write to `test-results/e2e/` and the container run is
  handed back to `test-results/visual-docker/`, so the two commands can run at the same time, as
  separate background commands, without port or file collisions.
- **Two gates at once.** Two whole gates can run at the same time in two worktrees with the
  parallel setting of "Worktrees and two gates at once" (4 workers, 8 Vitest workers, 1 lint
  thread).

## Verify gate

`pnpm gate` (`tools/verify-gate`) runs the full set once and records that it did, so that nobody
runs it again for the same tree. Run it once on the final tree of a change; anyone
who needs to know whether a tree was tested runs `pnpm gate:check`.

- **What runs.** `pnpm gate` refuses to start when the working tree is not clean (modified, staged
  or untracked files that git does not ignore) and lists the paths. It starts `pnpm verify`,
  `pnpm e2e` and `pnpm e2e:visual` at the same time.
  - When one of them exits non-zero, the gate stops the other two at once, each with its whole
    process tree: SIGTERM to the process group of the command, SIGKILL after 5 s. The visual run has
    a container name of its own, which `visual.sh` and the gate remove by name. The gate waits until
    they ended and prints the summary.
  - An interrupt (SIGINT or SIGTERM) of the gate stops all three the same way.
  - The gate prints one block per command (header, last lines, log path; the log of a stopped
    command holds its output up to the stop) and a summary with `PASS`, `FAIL` or `STOP` and the
    duration until the command ended. A stopped command is never shown as passed or failed.
  - The gate exits non-zero unless all three passed. Fix the failure and run the gate again; the
    commands that were stopped have not been judged.
- **What is stamped.** Only if all three passed and `HEAD^{tree}` is unchanged and the tree is still
  clean at the end, the gate writes `<git common dir>/verify-gate/stamps/<tree hash>.json`.
  - The directory is that of `git rev-parse --git-common-dir`, so every worktree of the repository
    sees the same stamps.
  - The stamp holds the tree hash, the commit SHA, the three commands with exit code, duration and
    log path, the start and end time and the format version. It is validated with Zod.
  - The file is written to a temporary name and renamed, so two gate runs in the same checkout never
    leave a half-written stamp.
  - A failed, interrupted or changed-tree run writes none.
  - The full output of every command is in `.verify-gate/logs/` of the checkout (git-ignored).
- **When a stamp is valid.** `pnpm gate:check` exits 0 only if the working tree is clean and a stamp
  for the current `HEAD^{tree}` exists, parses, has the current format version and records three
  passed commands. It prints the commit, the time and the durations; otherwise it names the reason
  (dirty tree, no stamp for this tree, unreadable stamp, failed command, old format).
  - A new commit with the same tree (a `--no-ff` merge when `main` did not move) is covered by the
    same stamp.
  - `pnpm gate:check --allow-docs <paths>` also accepts the stamp of the nearest stamped ancestor
    whose tree differs only in those paths (a file, or a folder written with a trailing `/`). Use it
    only for files that no check reads; anything else, documents included (they are checked by
    `pnpm verify`), needs a new gate run.
- **Limits.** Stamps live in the git directory of the repository, not in the tree, and are not
  copied by git or between clones; a branch tested in another clone has to be run again. A stamp
  guards against mistakes and misreports, not against someone who writes the JSON by hand, which is
  forbidden. CI does not use stamps and runs the full set on every push.

## Worktrees and two gates at once

A change can run in a git worktree under `.worktrees/<name>`, a second checkout of the repository
inside it that shares its git directory. Create it with
`git worktree add .worktrees/<name> -b <branch> <start>`, then run
`pnpm install --frozen-lockfile --offline` there, which runs `husky` so the hooks run in the
worktree too.

- Every check and every walker of the main checkout ignores `.worktrees/`: the ones that list files
  through git skip it because `.gitignore` names it, ESLint and Stylelint have an ignore entry, and
  the others read named folders.
- `pnpm gate:check` and `pnpm gate` work in a worktree. The stamps are shared (see "Verify gate");
  the logs, the test results and the web build are per worktree.

**Two gates at once.** Two full `pnpm gate` runs, each in its own worktree, need the parallel
setting, which every gate of such a run uses, also one that happens to run alone:

```sh
E2E_WORKERS=4 VITEST_MAX_WORKERS=8 LINT_THREADS=1 pnpm gate
```

`E2E_WORKERS=4` gives both browser suites 4 workers (the visual container reads the same variable),
`VITEST_MAX_WORKERS=8` halves the Vitest workers of `pnpm verify`, `LINT_THREADS=1` gives the lint
one thread. It changes how many processes run, not which tests, which thresholds or which
baselines. Memory is the one real shared resource: one gate with the defaults leaves little of a
62 GiB machine free, so two default gates do not fit. The setting was proven for two gates, with
every shared resource (ports, container names, the Docker volume, the stamp store, build output)
checked; it is not meant for three.
