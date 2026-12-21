# Scenarios

The built-in scenarios of OpenResus, in English, Czech and Ukrainian: one scenario per `*.yaml` file in this folder, one YAML
map per file. A scenario is the story of one patient split into phases: a phase sets the patient, describes the situation, lists
the tasks of the team (which are the items of the evaluation) and names what can follow.

- The format of a file, field by field, with two examples, the validator codes and a prompt for a
  language model: [`docs/scenarios/format.md`](../docs/scenarios/format.md).
- The compilation to a checklist and the engine:
  [`docs/architecture/scenarios.md`](../docs/architecture/scenarios.md).
- The content of the 26 files (phases, tasks, transitions, sources): [`docs/scenarios/library.md`](../docs/scenarios/library.md)
  and the pages it lists.

## Checks

- `pnpm data:gen` validates every file with `validateScenario` against the rhythm ids and vital names of the patient model and
  writes `packages/scenario-engine/src/builtin/scenarios.generated.ts`.
- `pnpm data:check` (part of `pnpm verify`) fails when a file is invalid or the generated module is stale.

## Texts

- Every text is `{ en, cs?, uk? }`: write `en` first. It is required and it is the text every other language falls back to.
- Every built-in scenario also has `cs` and `uk` for every text; a test fails when a translation is missing and names the
  scenario and the path of the text. A file an author writes needs only `en`.
- The languages are the list `TEXT_LOCALES` (`en`, `cs`, `uk`, `packages/protocol`); adding one is one new optional key and one
  entry in that list. Adding or fixing a translation does not change `version`; adding, removing or
  moving a phase, a task or a transition raises it.
- Write English in the terms of the ERC guidelines (CPR, ROSC, 12-lead ECG, IV / IO, adrenaline, amiodarone), with the same
  doses, energies, times and targets as the translation, and keep every text within 200 characters. The number of the national
  emergency call is not part of the English text.
- The clinical values are a teaching aid written in our own words after the sources named on each scenario's page, mostly
  the ERC 2025 guidelines; they are not a protocol for patient care. No clinician has reviewed the scenarios; check them
  against your local protocol before teaching (SC-OQ-02 in
  [`docs/scenarios/open-questions.md`](../docs/scenarios/open-questions.md)).
