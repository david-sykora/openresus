# 0007 SQLite storage, session codes and instructor tokens

Status: accepted

## Context

Sessions, logs and reports must survive restarts; the project must be easy to
self-host (one process, no external database). Control of a session must not
be possible for anyone who only sees a device screen or QR code.

## Decision

- SQLite through Node's built-in `node:sqlite` (`DatabaseSync`, no native
  dependency; requires Node.js 24 or newer) with SQL migrations, accessed only
  through repository modules.
- Devices join with a short session code; instructors need a secret token
  (stored hashed). See `docs/architecture/persistence-and-auth.md`.

## Consequences

- Single-file deployment, simple backups.
- Horizontal scaling is out of scope for v1.
