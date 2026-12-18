# Git workflow (binding)

How branches, commits and reviews are made.

## Branches

- `main` is always green (`pnpm verify` passes) and protected.
- One change = one branch, branched from the latest `main`; rebase before review if `main` moved.
- A branch is named `fix/<slug>` or `feat/<slug>`, for example `fix/monitor-l15-battery-icon`.
- The maintainer integrates an approved pull request (see "Hosting"). Delete the branch afterwards.

## Commits

- Conventional Commits, enforced by commitlint: `<type>(<scope>): <summary>`. The scope is optional
  and names the package or area (`server`, `monitor-l15`, `scenario-engine`, ...).
- [`commitlint.config.js`](../../commitlint.config.js) is the single source of the allowed types
  (`type-enum`) and scopes (`scope-enum`). A new package or area adds its scope there in the same
  change; this standard does not repeat the list.
- Summary in English, imperative, lower case, no trailing period, at most 72 characters.
- Body explains **why** when it is not obvious, and references the requirement IDs:
  `Refs: L15-PWR-001, L15-PWR-002`.
- Small, focused commits; each commit builds and passes lint and typecheck. Pre-commit runs
  lint-staged, pre-push runs `pnpm typecheck` and `pnpm lint`; `pnpm verify` and the browser suites
  run in CI and in `pnpm gate` (see "What runs where" in [`testing.md`](testing.md)).
- No manufacturer or trademark names (brand guard checks commit messages).
- Never commit generated build output, local working folders, `.brandguard`, `.env`, databases or
  logs.
- Never rewrite `main` history. Do not use `--no-verify`.

## Reviews

- Every change is reviewed before it is merged. A pull request needs a reviewer's approval; the
  reviewer writes findings and the decision (`approved` / `changes requested`).
- When the author and the reviewer do not agree, the maintainer decides.

## Hosting

- The maintainer develops in a private repository that holds the whole history. The public
  repository receives one commit per release, exported from it ([ADR
  0033](../adr/0033-public-repository-is-a-filtered-export.md)).
- Pull requests and CI (`.github/workflows/ci.yml`) run in the public repository. The maintainer
  takes an accepted pull request into the private repository, credits its author, and it is
  published with the next release.
