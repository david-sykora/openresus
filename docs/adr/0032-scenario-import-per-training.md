# 0032 A scenario imported from a YAML file belongs to one training and lives in its run record

Status: accepted (2026-12-13)

Supersedes: the bullet "Import and
export of scenario files, …" of "Out of scope and why" in `docs/architecture/scenarios.md`. It
adds to ADR 0014 (the engine is unchanged) and ADR 0022 (English stays the primary language of
built-in scenarios; an imported file may be written in any one language).

## Context

The 26 scenarios are YAML files in `scenarios/` turned into TypeScript at build time. The server
(`scenario-service.ts`, `scenario-select.ts`, `scenario-restore.ts`, `session-service.ts`,
`monitor-model.ts`) and the web app (`checklist/scenario-checklist.ts`, the phase strip, the
debriefing) find a scenario only among the built-in ones, by id; a record of a scenario this build
does not have is not replayed. An instructor who writes a scenario of their own has to change the
repository and rebuild.

A very simple import solves this: pick a YAML file in the setup, see a preview, run it. The
validator (`validateScenario`), the localisation, the summary, `requiredDeviceActions` and
`compileChecklist` are pure and accept any definition. Security rule SE-12 already expects imported
files to be parsed with a safe loader and validated.

## Decision

1. **One file, one training.** An import belongs to the training it was made in. There is no
   library, no storage outside the session, no editor and no export.
2. **The run record holds the scenario.** The server writes a new entry `scenarioImported` (source
   `instructor`) with the validated, normalised definition, the file name, the SHA-256 of the
   definition, the languages of the file and the validator's warnings. The record stays the only
   source of truth: selection, restart, late join, replay, the debriefing and the event
   history read the definition from it. No table and no migration are added.
3. **One resolver.** Every place that finds a scenario by id asks one resolver: a built-in
   scenario, else the newest `scenarioImported` of the session with that id. Imported ids live in
   their own namespace `import-<first 8 hex digits of the SHA-256>`, which no built-in id may use.
4. **The server parses.** The web app sends the text of the file to
   `POST /api/sessions/:id/scenario-import`. The server parses it with the safe YAML loader (SE-12,
   core schema, no custom tags, no aliases, limits of size, nesting and list length), validates it
   with `validateScenario` against the rhythm catalogue and the vital names, and answers either the
   imported scenario or the list of problems (line and column for YAML errors, code and path for the
   validator). The web app gets no YAML library and no rhythm catalogue.
5. **Import selects.** A valid file is selected at once, like a tap on a row of the list:
   `scenarioImported`, `scenarioSelected` and `selectChecklist` are written in one transaction. The
   same rules as `selectScenario` apply (preparation only, connected monitors).
6. **Any one language.** In an imported file every text needs at least one of `en`, `cs`, `uk`. The
   server fills a missing `en` from `cs`, else `uk`, before it stores the definition, so the stored
   definition is a valid `LocalizedText` everywhere and the engine, the record and
   `resolveLocalizedText` are unchanged. Built-in scenarios keep the rule of ADR 0022 (English
   first, all languages, the completeness test).
7. **Warnings never block**. `deteriorationWithoutRecovery` is not shown to the
   instructor; the other warnings are.

## Consequences

- `PROTOCOL_VERSION` goes up by one: a new entry type and a new route.
- An entry can hold tens of kilobytes (the largest built-in file has 61 kB of YAML). The route has
  its own body limit; the socket and the default REST limit (64 kB) stay.
- A Czech-only imported scenario shows Czech texts in English and Ukrainian too. The reasons of
  transitions are built by the engine and stay in the language of the app.
- An ended training can be replayed and debriefed without the original file.
- A later library (a table of custom scenarios) can reuse the resolver and the import route; it is
  a new decision.
- The content of an imported scenario is not checked clinically; the preview says so.
