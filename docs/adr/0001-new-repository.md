# 0001 New repository with clean history

Status: accepted

## Context

The previous code base mixes responsibilities (dialogs and modes tangled in
device classes, several time bases, duplicated state between server and
client). Incremental refactoring would carry these problems along.

## Decision

Start a new repository with a clean history. No code is carried over from the
previous version.

## Consequences

- Known bugs of the previous version have tests, so they are not reintroduced.
- Assets have neutral names (see `docs/assets.md`).
