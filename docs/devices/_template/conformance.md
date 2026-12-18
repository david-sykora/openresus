# Device conformance matrix

Maps every requirement of the specification to its tests. A row changes in the same commit as its
tests. `pnpm conformance:check` verifies that every requirement ID defined in the specification
files appears here and that every listed test file exists.

Status values: `todo`, `partial`, `done`, `deferred` (with reason), `retired`.

A requirement that is not implemented for now gets a status such as `deferred (not planned yet)`,
and its feature is listed in [`docs/ideas.md`](../../ideas.md).

The template has no requirements, so the matrix has no rows. Add one row per
requirement in the format below.

| Requirement | Spec | Tests | Status |
| ----------- | ---- | ----- | ------ |
