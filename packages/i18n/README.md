# @openresus/i18n

Typed message catalogues for English, Czech and Ukrainian and the translation function.

- **Use:** import from `@openresus/i18n`. `@openresus/i18n/entry` holds the catalogues of the first
  page without the complete ones, `@openresus/i18n/syntax` the placeholder and plural syntax.
- **Test:** `pnpm exec vitest run packages/i18n` and `pnpm --filter @openresus/i18n typecheck` from
  the repository root.
- **Docs:** [Translations and adding a language](../../docs/architecture/i18n.md); repository layout
  and dependency rules in the [architecture overview](../../docs/architecture/overview.md).
- **Before changing:** English defines the keys; `pnpm i18n:check` fails when another locale differs
  in keys, placeholders or plural forms, or when no source file reads a key. The key and catalogue
  modules `src/*.generated.ts` are generated: edit `locales/<locale>/*.json`, run `pnpm i18n:gen`
  and commit both.
