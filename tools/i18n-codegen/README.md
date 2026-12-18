# tools/i18n-codegen

Writes the generated key and catalogue modules from the locale files and checks that every locale
has the keys, placeholders and plural forms of English.

- **Use:** `pnpm i18n:gen` and `pnpm i18n:check`.
- **Test:** `pnpm exec vitest run tools/i18n-codegen` and
  `pnpm --filter @openresus/tool-i18n-codegen typecheck` from the repository root.
- **Docs:** the row of this tool in [`tools/README.md`](../README.md) says what it reads and writes.
- **Before changing:** the generated modules are committed: after a change of the generator run
  `pnpm i18n:gen` and commit its output. The exceptions of its unused-key check are listed in
  `src/key-usage-plan.ts`. `tools/**` is a guard path: the pull request says that it changes the
  tool and why ([`AGENTS.md`](../../AGENTS.md)).
