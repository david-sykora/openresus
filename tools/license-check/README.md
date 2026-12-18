# tools/license-check

Checks the licences of the installed dependencies against an allow list and a list of reviewed
exceptions.

- **Use:** `pnpm licenses:check`.
- **Notices:** `src/notices/main.ts` writes `LICENSE`, `THIRD-PARTY-NOTICES.txt` and `OFL.txt` for the
  server build. `pnpm build:server` runs it with the source files of the bundle, so it lists only the
  packages whose code is shipped. The build fails when one has no licence file and no entry in
  `src/notices/licence-fallbacks.ts`. The web build writes its own notices with a Vite plugin
  (`apps/web/src/notices/`).
- **Test:** `pnpm exec vitest run tools/license-check` and
  `pnpm --filter @openresus/tool-license-check typecheck` from the repository root.
- **Docs:** the row of this tool in [`tools/README.md`](../README.md) says what it reads and writes.
- **Before changing:** the lists are `allowed-licenses.json` and `exceptions.json` in this folder;
  the licence policy is in [`security.md`](../../docs/standards/security.md) (SE-07). `tools/**` is
  a guard path: the pull request says that it changes the tool and why
  ([`AGENTS.md`](../../AGENTS.md)).
