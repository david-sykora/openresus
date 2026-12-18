# tools/brand-guard

Scans files, staged changes and commit messages, including the metadata of images, sounds and fonts,
for the manufacturer and trademark names of a private denylist.

- **Use:** `pnpm brand-guard files`, `pnpm brand-guard staged` (the pre-commit hook) and
  `pnpm brand-guard commit-msg <file>` (the commit-msg hook).
- **Test:** `pnpm exec vitest run tools/brand-guard` and
  `pnpm --filter @openresus/tool-brand-guard typecheck` from the repository root.
- **Docs:** the row of this tool in [`tools/README.md`](../README.md) says what it reads and writes.
- **Before changing:** the denylist is private and stays with the maintainer: it comes from
  `BRANDGUARD_DENYLIST` or the untracked `.brandguard`, which is never committed, and a match prints
  the file and the line only. `tools/**` is a guard path: the pull request says that it changes the
  tool and why ([`AGENTS.md`](../../AGENTS.md)).
