# 0022 English is the primary language of scenarios and the language follows the viewer

Status: accepted (2026-11-02)

Supersedes: the rule "Czech only in v1, English falls back to Czech" of
`docs/architecture/scenarios.md`; the rest of ADR 0014 stays

## Context

The first scenarios were written in Czech. `LocalizedText` requires `cs`; `en` is optional and falls
back to Czech. The server resolves every text with one constant (`SCENARIO_TEXT_LOCALE = "cs"`),
writes Czech titles and reasons into the run record, and the web app reads `.cs` directly in several
places. The app itself is English by default and offers English and Czech. English has to be the
primary language of every scenario, with translations next to it.

## Decision

1. `LocalizedText` is `{ en, cs? }`: `en` is required, every other language is optional and falls
   back to English. A new language is one new optional key and one entry in the list of languages.
2. Every built-in scenario has every language; a test fails when a text lacks a translation.
3. There is no scenario language control. Each instructor sees the scenario in the language of the
   app, and changing the language of the app changes the scenario at once, without a reload.
4. The server sends `scenario:progress` once per language in use to the instructors of that
   language. A language nobody in the session uses costs nothing.
5. The run record stays readable in every language: new entries store their scenario texts
   (titles, reasons) as `LocalizedText`.
6. Adding translations does not change the `version` of a scenario, so the compiled checklist id
   of an existing session stays valid.

## Consequences

- `PROTOCOL_VERSION` goes up by one: the join of an instructor and the entries change.
- Two instructors of one session can work in different languages.
- Authors write `en` first. The Czech scenario text is a translation like any other.
- The texts in a running session change with the language of the viewer, so screenshots and
  journeys choose their language explicitly.

## Notes

**Note (1.0).** This ADR changes no part of ADR 0014, which says nothing about
languages. It replaces the Czech-only language rule of
`docs/architecture/scenarios.md`; "the rest of ADR 0014 stays" means that 0014 stays in force
unchanged. The index therefore lists 0014 as accepted and this ADR as accepted, superseding no ADR.
