## What changed and why

<!-- What does the change do, and why is it needed? Link the issue if there is one. -->

## Requirement ids

<!-- The ids of the requirements the change implements or changes (for example L15-AED-031),
     or "none" for a change that no specification describes. Every one has a test whose name
     starts with its id. -->

## Checklist

- [ ] `pnpm verify` passes on my machine, or I say below what I could not run.
- [ ] **Guard files:** this change does not touch a guard file (the list is in `AGENTS.md`), or
      it does and I say which one and why: <!-- write it here -->
- [ ] **Visual baselines:** this change does not change a screenshot baseline, or I opened every
      changed baseline and checked it against the layout description; nothing overlaps or is cut off.
- [ ] Device behaviour is described in `docs/devices/<id>/`. Where nobody knows the behaviour, the
      change does the smallest reasonable, safe thing and adds an `open` entry to the device's
      `open-questions.md`.
- [ ] No manufacturer or trademark names anywhere (code, text, file names, commit messages).
- [ ] No text or picture is copied from elsewhere, except material with a compatible licence that
      `docs/assets.md` lists.

## Written with an AI agent

<!-- Name the agent; the rules in AGENTS.md apply. -->

- [ ] An AI agent wrote or changed part of this change.
