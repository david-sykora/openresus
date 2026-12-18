# 0033 The public repository is a filtered export of the development repository

Status: accepted (2026-12-13), partly superseded by 0035 (the identifiers of internal records)

## Context

OpenResus is developed in a private repository. The work on it leaves records: plans, reviews,
measurements and notes. Further development needs the records, but they are not part of the product
and a reader of the public repository cannot use them.

Two ways to publish were considered:

- Developing in the public repository and keeping the records in a second, private one would split
  every change between two repositories.
- Keeping two versions of the same files would mean synchronising them by hand.

## Decision

1. Development stays in the private repository, which holds everything.
2. Private material lives in private folders, listed in one constant of the export tool, which is
   private itself. Nothing outside the private folders may link to them or depend on them.
3. The public tree is the tracked tree of a release commit minus the private paths. The export
   only deletes paths: no file is rewritten and no file exists in two versions.
4. The public tree is always complete on its own: it builds, its checks pass and its documents
   resolve. `pnpm links:check` (part of `pnpm verify`) proves the links in both repositories; the
   private repository also checks that no public file names a private path.
5. The public repository receives one commit per release. A pull request made there is taken into
   the private repository by the maintainer, with its author credited, and is published with the
   next release.

## Consequences

- The public history shows releases, not individual changes.
- A rule every contributor needs belongs in the public documents, [`AGENTS.md`](../../AGENTS.md) and
  [`docs/standards/`](../standards/).
