# @openresus/protocol

The Zod schemas and inferred types of every message, REST payload and persisted record that the
server, the web app and the devices exchange, and the protocol version.

- **Use:** import from `@openresus/protocol`. `@openresus/protocol/testing` holds shared test data
  and is imported in tests only.
- **Test:** `pnpm exec vitest run packages/protocol` and
  `pnpm --filter @openresus/protocol typecheck` from the repository root.
- **Docs:** [Protocol](../../docs/architecture/protocol.md); repository layout and dependency rules
  in the [architecture overview](../../docs/architecture/overview.md).
- **Before changing:** a breaking change of a schema bumps `PROTOCOL_VERSION`. `protocol` depends on
  nothing internal except `kernel` (`pnpm deps:check`).
