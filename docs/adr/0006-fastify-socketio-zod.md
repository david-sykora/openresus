# 0006 Fastify, Socket.IO and shared Zod schemas

Status: accepted

## Context

Messages between server and clients were loosely typed and unvalidated.

## Decision

- Fastify for HTTP (schema-aware, fast, good plugin model).
- Socket.IO for realtime (rooms, reconnection, acknowledgements).
- All payloads are defined once as Zod schemas in `@openresus/protocol` and
  validated at every process boundary, both directions.

## Consequences

- Type errors appear at compile time on both sides when the protocol changes.
- Invalid messages are rejected with a typed error code and logged.
