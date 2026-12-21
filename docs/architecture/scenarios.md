# Scenario engine

A scenario is the story of one patient split into phases. A phase sets the patient, describes the
situation to the instructor, lists the tasks of the team (the items of the evaluation) and names
what can follow. The decision behind the engine is [ADR 0014](../adr/0014-scenario-engine-reducer.md). The code is `@openresus/scenario-engine`
(`packages/scenario-engine`), a pure package: no DOM, no Node, no I/O, no clock, no randomness, and
it depends on `kernel`, `protocol` and `timeline` only. The built-in scenarios are YAML files in
[`scenarios/`](../../scenarios/), turned into TypeScript by the data codegen (`pnpm data:gen`) and
checked by `pnpm verify`.

## Model

| Part       | What it is                                                                                                                                                                                                                                                                                                                       |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scenario   | `id`, `version`, `title`, `summary` (the story for the instructor), `briefing` (for the team), `category`, `patientGroup`, `patient` (sex, age, weight, history), `clock` (name of the scenario clock, "since the collapse"), `transitionMode`, `estimatedMinutes`, `keyTasks`, `phases` (1 to 20), `extraTasks` (0 to 4 groups) |
| Phase      | `id`, `title`, `description`, `patient` (rhythm, rate, vitals, hemodynamics; applied at once on entry, no ramps), `tasks` (0 to 8), `transitions` (0 to 6), `deterioration?`, `findings?` (parsed and reserved, nothing reads it)                                                                                                |
| Task       | `id`, `label`, `auto?` (a matcher), `note?` (the yellow text under the label), `deadlineMs?` (from the entry of the phase, 1 s to 60 min)                                                                                                                                                                                        |
| Transition | `to` (a later phase), `label`, `source` and `condition` (they go together), `deterioration?`                                                                                                                                                                                                                                     |

All texts are `LocalizedText` `{ en (1 to 200 characters), cs?, uk? }`. English is required and is
the primary text; every other language is optional and falls back to English (ADR 0022, section
"Languages"). A scenario file is data: it holds no code and no timers, and it is never mutated (the
validator returns it deep-frozen).

- **Transition mode.** In `auto` a transition that holds becomes _pending_ for 5 s
  (`TRANSITION_HOLD_MS`) with "Now" and "Cancel". In `ask` it becomes a _proposal_ with "Confirm"
  and "Reject" and never fires by itself. A transition the instructor cancelled or rejected is
  suppressed until the phase is left.
- **End.** A phase without transitions is an end. With `deterioration: true` it is the end of a
  branch (red), otherwise the end of the scenario (green). The card still shows the phase;
  `endScenario` is what hides it. The run goes on manually.
- **Manual changes of the patient** never stop a scenario. The first one in a phase writes
  `scenarioPatientOverridden`. `setPatientFromPhase` applies the values of the phase again, and
  entering a phase applies them anyway.
- **Pause.** The run pause is the only pause. The scenario clock is the simulation time, which
  stands still while the run is paused.

## File format

One YAML map per file in `scenarios/`, validated by `ScenarioFileSchema` (strict; unknown keys are
errors). The file holds the story of one patient: `schemaVersion: 1`, texts in `en`, `cs` and
`uk`, the patient, 1 to 20 phases with their tasks and transitions, and the extra-task groups.
The field reference is on one page, [`docs/scenarios/format.md`](../scenarios/format.md): every
field with its type, its default and its limits, the five matchers, the five transition sources,
the rhythm ids, the validator codes and two example files. Its reference section is written from
the schema by `pnpm data:gen` (SI-17), so the schema stays the only place where a bound is
written. A real file to copy is [`scenarios/als-adult.yaml`](../../scenarios/als-adult.yaml).

Transitions are evaluated in file order and the first that holds wins. A transition may only lead to
a later phase in file order, so a scenario has no loops; the instructor can still jump back with
`goToPhase`.

## Validator

`validateScenario(input, references) → { ok, definition?, errors, warnings }`, with
`references = { rhythmIds, vitalNames, perfusingRhythmIds? }`: the data codegen and the import
pass the rhythm ids of the catalogue, the names of the numeric vitals and the ids of the rhythms
with a pulse. An issue is `{ code, path, params }` with the path joined by
dots (`phases.1.transitions.0.to`) and no text. Warnings never make `ok` false.

| Code                           | Kind    | Meaning                                                                                                                                         |
| ------------------------------ | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `schema`                       | error   | the file violates `ScenarioFileSchema`; `params.zodCode` is the Zod issue code                                                                  |
| `unknownRhythm`                | error   | a phase names a rhythm that is not in `references.rhythmIds`                                                                                    |
| `unknownVital`                 | error   | a `patient` condition names a vital that is not in `references.vitalNames`                                                                      |
| `duplicatePhaseId`             | error   | two phases share an id                                                                                                                          |
| `duplicateGroupId`             | error   | a group of extra tasks has the id of a phase or of another group (they are the categories of the checklist)                                     |
| `duplicateTaskId`              | error   | two tasks share an id anywhere in the scenario                                                                                                  |
| `unknownPhase`                 | error   | a transition leads to an id that is not a phase                                                                                                 |
| `backwardTransition`           | error   | a transition leads to its own phase or an earlier one in file order                                                                             |
| `unknownTask`                  | error   | `tasks` or `needs` of a `task` condition names a task the scenario does not have                                                                |
| `unknownKeyTask`               | error   | `keyTasks` names a task the scenario does not have                                                                                              |
| `perKgWithoutWeight`           | error   | a per-kilogram bound in a scenario whose patient has no weight (cannot happen today, the weight is required)                                    |
| `tooManyTasks`                 | error   | the tasks of the phases and the extra groups together exceed the 160 items of a checklist                                                       |
| `emptyShockMatcher`            | error   | a `defibrillate` matcher with no energy field and no `synchronized` would match every shock                                                     |
| `deteriorationWithoutRecovery` | warning | a deteriorating phase with transitions cannot lead to an end that is not a deterioration                                                        |
| `unreachablePhase`             | warning | no chain of transitions from the first phase leads to the phase                                                                                 |
| `shadowedTransition`           | warning | a transition is listed after an unconditional one (`time` after 0 ms, or `instructor`)                                                          |
| `perfusingPhaseWithoutVitals`  | warning | a phase whose rhythm has a pulse sets no `hemodynamics` and leaves out one of `spo2`, `systolic`, `diastolic`, `rr`, `etco2` (`params.missing`) |

Every code has a fixture that fails with exactly that code and path (`validate.test.ts`), and a test
checks that every exported code has one.

## Compilation to a checklist

`compileChecklist(definition) → Checklist` gives the checklist of the run record (`protocol.md`
"Run record"):

- `id` is `scenario:<id>:v<version>`; `title` is the title of the scenario.
- The categories are the phases in order (`id` = phase id, `label` = phase title) and then the
  groups of extra tasks.
- The items are the tasks of the phases in order and then the extra tasks; `id`, `category` and
  `label` come from the task.
- `auto` becomes a `ChecklistMatcher`:
  - `defibrillate` is `entryType: "defibrillate"` with `payloadEquals.synchronized` when set and
    `payloadAtLeast: { energyJ }`, computed as `minEnergyJ` or `round(minEnergyJPerKg × weightKg)`;
  - `syncChanged` is the entry type with `payloadEquals.on`;
  - `twelveLeadAcquired` and `analysisStarted` are their action entries;
  - `pacingCaptured` is `pacingCaptureChanged` with `payloadEquals.captured: true`.
- `deadlineMs` of a phase task becomes `{ kind: "withinMs", ms, from: "phaseEntry", phaseId }`. An
  extra task has no phase, so the schema allows no `deadlineMs` on it.

`evaluateChecklist` (`timeline.md`, "Checklist evaluation") honours `payloadAtLeast`: a 200 J shock
meets a 150 J task, a 120 J shock does not, and a 4 J/kg task of a 20 kg patient is met at 80 J. It
marks a task met after its deadline as `late`. `localizeScenario(definition, locale)` resolves every
`LocalizedText` to one language (English where a text has no version in it), and `summarizeScenario`
gives the counts and the phase titles for the picker.

## Engine

The engine is a pure reducer (ADR 0014):
`step(definition, checklist, state, input) → { state, effects, entries, refusal? }`.

**State.** `EngineState` is readonly and JSON-serialisable:

- the scenario id and version;
- `status` (`selected`, `running`, `ended`) and `mode`;
- the current phase and its index, `phaseEnteredAtMs`, `startedAtMs`;
- `pending` and `proposal`;
- `suppressed` (indexes of the current phase);
- `vitalBreaches` (since when a vital has been beyond the bound of a `patient` transition, by
  transition index);
- `overridden` and `endCause`.

`initialState(definition)` is the selected, not started scenario. The engine keeps no countdown:
every timer is a time stamp compared with the time of the input.

**Time base.** All times are on the base the caller feeds in `simulationMs`: the simulation time of
the run, which stands still while the run is paused. The caller chooses the base and must keep it
for every input:

- it may count from the start of the scenario (it passes 0 in `started`, and then the times in the
  state and the `scenarioMs` of the entries are the same numbers);
- or it may use the simulation time of the run itself, which is not 0 at the start.

`replay` must be told where the start lies on the base (`startSimulationMs`, the `simulationMs` the
caller gave to `started`): the record holds `scenarioMs` only, and `replay` moves the replayed times
by it.

**Inputs.**

| Input     | Fields                                                           | Effect                                                                                                                                                                                                                                               |
| --------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `started` | `simulationMs`                                                   | enters the first phase (cause `start`)                                                                                                                                                                                                               |
| `tick`    | `simulationMs`, `vitals` (name to number or null), `evaluations` | follows the stretches of the vitals and the time                                                                                                                                                                                                     |
| `entry`   | `item` (a timeline item), `evaluations`, `simulationMs`          | a new item of the run with the current evaluation of the compiled checklist; a manual change of the patient marks the phase; monitor and task conditions are looked at. An item that is an entry of the engine itself is applied as a fact (replay). |
| `command` | `command`, `evaluations`, `simulationMs`                         | `confirmTransition`, `rejectTransition`, `fireTransition`, `goToPhase`, `setTransitionMode`, `endScenario`, `setPatientFromPhase`                                                                                                                    |

`simulationMs` of `entry` is needed to date a pending transition; `evaluations` of `tick` and
`command` let a cancel, a rejection, a change of
mode, a jump and the first input after a phase was entered look at the `task` transitions. `started`
brings neither.

**Effects** are the patient commands the server applies and nothing else: `setRhythm` (with the
rate), `setHemodynamics` (`transitionMs` 0) and `setVitals` (`transitionMs` 0), in that order and
only the fields the phase sets. `setHemodynamics` moves every vital of its preset except the heart
rate, so the explicit vitals come last and win; the vitals the phase leaves out keep the values of
the preset (SC-OQ-39). The server logs the effects with the source `server`, so the engine
does not take them for a manual change. Only an item of the source `instructor` marks the patient as
changed by hand (`setRhythm`, `setVitals`, `applyPreset`, and `hemodynamicsChanged` for
`setHemodynamics`).

**Entries** are the records the server appends with the source `server` and the session time
(`protocol.md`, "Scenario"): `scenarioPhaseEntered`, `scenarioTransitionProposed`,
`scenarioTransitionDismissed`, `scenarioModeChanged`, `scenarioPatientOverridden`,
`scenarioPatientReapplied` and `scenarioEnded`. `scenarioSelected` is the server's.

**Evaluation order** (on every `tick`, `entry` and `command` while the scenario runs):

1. A pending transition whose time has come fires (cause `auto`).
2. Otherwise, when nothing is pending or proposed, the transitions of the current phase are checked
   in file order, skipping the suppressed ones. The first that holds becomes pending (mode `auto`,
   due after the hold) or a proposal (mode `ask`), with the entry `scenarioTransitionProposed` and a
   reason.
3. A transition that holds while another is pending or proposed does nothing; it stays listed and
   can be fired by hand.

The reason is built at that moment in every language of `TEXT_LOCALES`, each 1 to 200 characters, by
`reasonOf`. The words per language are `Record<TextLocale, …>`, so a new language is a compile error
until its words exist. The state holds the reason as it is in the entry (`LocalizedText`); the view
resolves it for the viewer.

| `source`     | Reason                                                                           |
| ------------ | -------------------------------------------------------------------------------- |
| `monitor`    | "Shock 200 J, condition ≥ 150 J"                                                 |
| `task`       | "phase tasks completed (2/2)" or "completed: …" with "· requires: …" for `needs` |
| `patient`    | "SpO2 below 80% for 0:10"                                                        |
| `time`       | "2:00 elapsed in the phase"                                                      |
| `instructor` | "started by the instructor"                                                      |

Every input except `started` brings the current evaluation of the compiled checklist (the server
passes the one it computed last with a `tick`). A `task` condition is therefore looked at on every
input, also on the first input after a phase was entered by a transition. Ticking a task in `ask`
mode proposes the transition and never moves the scenario.

Entering a phase clears `pending`, `proposal`, `suppressed`, `vitalBreaches` and `overridden`,
writes `scenarioPhaseEntered` and returns the effects of the phase. A phase without transitions then
also writes `scenarioEnded` with the cause `finished`.

**Commands.**

| Command                              | What it does                                                                                         |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `confirmTransition`                  | fires the proposal (`confirmed`)                                                                     |
| `rejectTransition`                   | drops the pending transition (`cancelled`) or the proposal (`rejected`) and suppresses it            |
| `fireTransition { transitionIndex }` | fires that transition at once (`forced`); another pending or proposed one is dismissed as `replaced` |
| `goToPhase`                          | enters any phase, also an earlier one (`jump`)                                                       |
| `setTransitionMode`                  | changes the mode (a pending transition becomes a proposal and the other way round, with a new hold)  |
| `endScenario`                        | ends the scenario (`stopped`), also one that finished                                                |
| `setPatientFromPhase`                | returns the effects of the phase again and writes `scenarioPatientReapplied`                         |

**Refusals.** A command that does not apply returns `refusal` and an unchanged state, with no
effects and no entries: `wrongPhase` (the scenario has not started), `scenarioEnded`, `notPending`,
`unknownTransition`, `unknownPhase`. `noScenario` is the server's: the engine always has a scenario.
The table by command is in `protocol.md`, "Scenario".

## Replay

`replay(definition, checklist, items, startSimulationMs = 0) → EngineState` folds the items of the
run in `seq` order through `step`.

- Only the entries of the engine count, and they are facts. A phase change is never decided again;
  the pending transition, the proposal, the suppressed transitions, the mode, the override and the
  end come from their entries. The effects are discarded.
- A `scenarioSelected` of this scenario starts the fold again; one of another scenario switches it
  off until this one is selected again.
- The state changes in one function (`applyEntry`) that both the live `step` and the replay use. A
  property test with a seeded `Rng` checks that for random valid input sequences the live state
  equals the replayed state of the entries it produced.
- `vitalBreaches` is the only part that is not in the record (it comes from ticks), so a replay
  gives `{}`; a patient condition starts counting again after a restart.

`progress(definition, checklist, state, evaluations, simulationMs, locale) → ScenarioProgress` is
the view model of the panel (`protocol.md`, "Scenario"): the phases with their counts, the current
phase with its tasks and transitions, the pending transition and the proposal, the extra tasks and
the totals. The texts are already in the language of the viewer: the stored reason of a pending
transition is resolved for it.

## Server runtime

`ScenarioRuntime` (`apps/server/src/realtime/scenario/`) is the scenario of one session. It holds
the frozen definition, the compiled checklist and the `EngineState`, feeds the engine and carries
out what the engine decides. The engine decides, the server appends.

- **Inputs.**
  - `started` when the run starts (`startRun` of a session with a selected scenario). The simulation
    time of the command is the place of the start on the time base of the engine.
  - `tick` with every snapshot the patient publishes and from a timer of the injected clock every
    second, with the numeric vitals of the latest snapshot and the evaluation computed last. The
    time is the simulation time of the session, which stands still while the run is paused, so a
    pause moves no countdown.
  - `entry` for every entry of the run record the engine did not produce itself (device actions,
    marks of the instructor, patient commands of the instructor, `pacingCaptureChanged`), with the
    fresh `evaluateChecklist` of the compiled checklist over the whole log.
  - `command` for the seven commands of the engine.

  A device action during a pause still reaches the engine; a hold that starts then counts from the
  resume.

- **Entries of the engine are never given back to it.** `step` has applied them to its state; only
  the replay reads them again. The runtime appends them with the source `server`, with the title of
  the phase they concern in the payload (`toTitle` of `scenarioPhaseEntered`,
  `scenarioTransitionProposed` and `scenarioTransitionDismissed`, `title` of `scenarioSelected`), so
  the run log needs no definition. The patient commands of a phase are applied through the patient
  runtime and logged with the source `server` (`setHemodynamics` as `hemodynamicsChanged`); only the
  same entries with the source `instructor` mark the patient as changed by hand.
- **Selection.** `selectScenario { scenarioId }` in the preparation takes the id of a built-in
  scenario or of one the session imported (section "Import"). It compiles the scenario, writes
  `scenarioSelected` and `selectChecklist` (the compiled id) in one transaction, writes
  `sessions.scenario_id` (a column for listing only), applies the patient of the first phase at once
  and sends `scenario:progress` (status `selected`, no clock yet). `selectScenario { null }` drops
  it: `selectChecklist null`, no `scenarioEnded`, the patient keeps its values. While a scenario is
  selected `selectChecklist` is refused with `conflict`, and `markCriterion` and `setCategoryNote`
  are checked against the compiled checklist.
- **End.** `endScenario` and `endRun` write `scenarioEnded` with the cause `stopped` (`endRun` only
  if the scenario has not ended).
- **Restart and late join.** When a session is activated the runtime is rebuilt. The newest
  `scenarioSelected` counts while the newest `selectChecklist` still names its checklist. The state
  is `replay` of the stored items with the start of the run as `startSimulationMs`, so a pending
  transition keeps its remaining hold and no time transition fires at once. The patient of a
  restarted session starts from the initial patient, so the patient of the current phase is applied
  again without an entry. A record of a scenario version this server does not build, or of an import
  whose stored definition is not a valid scenario file, is not played (logged). An instructor that
  joins receives `scenario:progress` right after `session:state`.
- **Sending.** `scenario:progress` goes to the instructors only, when the view changes in a way the
  panel cannot work out itself; the scenario time, the time in the phase and the countdowns move
  with the clock and do not count. `session:state.scenario` goes to everyone when the small summary
  changes. The language is that of the instructor: one emission per language in use (section
  "Languages"), with the change detection (`progress-key.ts`) kept per language.
- **Refusals.** A refused command answers with the error code of the reason and the reason as the
  message: `conflict` for `noScenario`, `wrongPhase`, `notPending`, `scenarioEnded` and
  `unsupportedMonitor`; `notFound` for `unknownTransition` and `unknownPhase`. An unknown scenario
  id of `selectScenario` is `notFound`; the message is "Unknown scenario". `selectScenario` checks
  the phase, then the id, then the connected monitors of the session (section "Device actions a
  scenario needs").
- **REST.** `GET /api/scenarios` and `GET /api/scenarios/:id` read the built-in scenarios
  (`protocol.md`, "Scenario routes"); the import routes are described in the section "Import".

## Import

An instructor can import a scenario from a YAML file into one training ([ADR 0032](../adr/0032-scenario-import-per-training.md), SI-01 to SI-15). There is no library and no
table: the definition lives in the run record of the training as the entry `scenarioImported`, so
the record stays the only source of truth.

- **Route.** `POST /api/sessions/:id/scenario-import { fileName, source }` with the instructor token
  of the session (`protocol.md`, "Scenario import"). It has its own body limit of 384 KiB and allows
  10 requests per minute and IP address. The web app sends the text and gets no YAML library and no
  rhythm catalogue. The answer is either `invalid` with the problems or `imported` with
  the id.
- **Parse (SI-02).** `apps/server/src/domain/scenarios/yaml-source.ts` reads the text with the
  `yaml` package: a dependency of `apps/server` under the ISC licence, a permissive runtime licence,
  already used by the data codegen (SE-07, SE-12). The parser uses the core schema without any other
  tag (an unknown tag is a problem), text keys that are unique in their map, no aliases, and exactly
  one document whose root is a map. The text is at most 256 KiB in UTF-8.
- **Limits of the parse (SI-02, SI-04).** The server reads the file on its main thread, where every
  running training waits for it, so the work is bounded before the validator runs: at most 30 000
  lexical tokens (`MAX_YAML_TOKENS`; the largest built-in file has about 6 500, a file with all
  lists of phases, tasks and transitions full and every text in three languages about 26 000,
  without findings; a file that also fills the findings of every phase can go over the limit and is
  refused), at most 32 levels of nesting (`MAX_YAML_DEPTH`) and at most 50 items in one list
  (`MAX_LIST_ITEMS`; a longer list is one `schema` problem, `too_big`, at the list). Repeated keys
  are found with one set per map (`yaml-structure.ts`), not with the check of the library, which
  compares every two keys. Aliases are refused because a small file can stand for a huge one with
  them. The time of the parse is linear in the length of the text; keep it so when you change the
  parser or its options.
- **Language rule (SI-03).** In an imported file every text needs at least one of `en`,
  `cs`, `uk` (each 1 to 200 characters, strict). `normalizeImportedTexts` gives every text without
  `en` the Czech text, else the Ukrainian one, and lists the languages that occur in the file. A
  text with no language at all is a `schema` problem at the path of the text. The walk knows every
  text position of `ScenarioFileSchema`; a test over the built-in scenarios keeps it complete.
  Built-in scenarios keep ADR 0022 (English first, all languages, the completeness test), and
  `pnpm data:gen` is unchanged. The reasons of transitions are built by the engine in the language
  of the app.
- **Validation (SI-04).** The normalised file is checked with `validateScenario` against the
  references the data codegen uses: the rhythm ids of the catalogue and the numeric vital names,
  built once at start-up from `@openresus/physiology`. The errors are returned as problems
  `{ code, path, params }` exactly as the validator returns them, at most 20 and `more` for the
  rest. Warnings never block an import or a run; `deteriorationWithoutRecovery` is not
  shown to the instructor. The content is not checked clinically.
- **Id (SI-06).** The `id` written in the file is ignored: the file is validated with a
  placeholder and may omit it. The stored definition carries `import-` and the first 8 hex digits of
  the SHA-256 of the normalised definition as canonical JSON (keys sorted, the placeholder id
  inside). The same file, or the same story with the keys in another order, therefore has the same
  id. The checklist id is `scenario:import-xxxxxxxx:v<version>`. No built-in id starts with
  `import-` (a data test in `tools/data-codegen`).
- **Selecting (SI-07, SI-08).** After a valid parse the server checks the run phase
  (`wrongPhase`, only `preparation`) and the connected monitors (`unsupportedMonitor`, the rule of
  `selectScenario`), in this order, and stores nothing for a refusal. An accepted import
  writes, in one transaction, `scenarioImported` and then `scenarioSelected` and `selectChecklist`
  exactly as `selectScenario` writes them, sets `sessions.scenario_id`, applies the patient of the
  first phase and sends `scenario:progress`, `session:state` and `event:logged`. `scenarioImported`
  has the source `instructor` and carries `scenarioId`, `fileName`, `sha256`, `languages`,
  `warnings` and `definition`; the definition is validated with `ScenarioFileSchema` on write and on
  read. The gateway exposes the selection to the REST route as `Gateway.scenarioImport`; the runtime
  of a session nobody joined yet is created first.
- **The resolver (SI-09).** `resolveScenario(eventLog, sessionId, scenarioId)`
  (`domain/scenarios/scenario-resolver.ts`) finds a scenario of a session by id: a built-in
  scenario, else the definition of the newest `scenarioImported` of that session with that id
  (`EventLogRepository.latestScenarioImport`). `selectScenario`, the restore after a restart
  (`scenario-restore.ts`), the locked devices of the public info (`lockedDevices`) and the device
  join rule (MP-06, `joinLockRefusal`) use it, so an imported scenario behaves in each exactly like
  a built-in one. `selectScenario` of an id the session never imported is `notFound`. A restarted
  server replays the stored entries (SI-10).
- **The list (SI-11).** `GET /api/sessions/:id/imported-scenarios` gives each
  imported id of the session once, from its newest entry, newest first, with the definition. The web
  app derives the list item, the localised detail and the checklist from it with the pure functions
  of this package.
- **The file name.** It is stored as the browser gives it, without a path, cut to 120
  characters, and shown as text only; the extension is not checked. The chronology of the debriefing
  shows "Scenario imported from file <file name>" (SI-13).
- **Out of scope.** A library, deleting or renaming imports, an editor and export from the app do
  not exist. The setup links to the format page, to the built-in files and to the prompt for a
  language model (SI-71).

## Scenario authoring

The page [`docs/scenarios/format.md`](../scenarios/format.md) is what an author reads to write a
file: by hand or with a chat assistant. It holds the structure of the file, the generated reference,
the examples, the validator codes and a prompt for a language model. Requirements of the family SI
(the tests carry the IDs; there is no `conformance.md` for them):

| ID    | Requirement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SI-16 | `docs/scenarios/format.md` covers, in this order: what a scenario is; the structure of the file; the text rule; the generated reference; the minimal and the full example; "Check a file"; the validator codes; "Generate a scenario with a language model". `docs/README.md` lists it under "Using it".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| SI-17 | The reference between the markers `<!-- scenario-format:begin (generated by pnpm data:gen) -->` and `<!-- scenario-format:end -->` is written by `pnpm data:gen`. It has one table per map and one row per field: name, type, required or optional with the default, values or range, and the rule of a refinement in words.                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| SI-18 | The generated section lists the rhythm ids of the catalogue with their English names, the numeric vitals with their ranges and the limits outside the schema (tasks per file, size, YAML tokens, nesting, items per list, problems listed). Each value comes from the module that holds it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| SI-19 | `pnpm data:check` fails, naming the page, when the generated section is stale or when the codes in the hand-written validator table differ from `SCENARIO_ISSUE_CODES`. The generated text is stable under Prettier.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| SI-20 | `docs/scenarios/examples/full.yaml` uses every field path of `ScenarioFileSchema` at least once, with every text in three languages. A test walks the schema and names a path the file leaves out.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| SI-21 | The minimal and the full example pass the import with no error, the full one with no warning (server test beside SI-14). The page embeds both files verbatim.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| SI-22 | `pnpm scenario:check <file>...` (`apps/server/src/cli/scenario-check/`) applies the rules of the import (SI-02 to SI-04: the YAML source and its limits, the language rule, `validateScenario` with the references of the server, at most 20 problems and the count of the rest) and prints them as `<file>:<line>:<column>: <code> at <path> (<values>)`, the warnings with the word `warning`, and a last line per file (`valid`, `valid with <n> warnings`, `invalid`). It never writes a file and opens no database.                                                                                                                                                                                                                                                                  |
| SI-23 | The exit code of `pnpm scenario:check` is 0 when every file is valid (warnings are allowed), 1 when a file is invalid, and 2 for no argument, a missing or unreadable file, or a file over 256 KiB, with the reason on the error output.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| SI-24 | The section "Check a file" of the format page says how to check a file without the repository (upload it in "Custom scenario" in the setup of a training) and with it (`pnpm scenario:check <file>`), points to the table of validator codes and says that the content is not checked clinically.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| SI-25 | The "File format" of this page is a summary that links to the format page; `scenarios/README.md`, `docs/user-guide.md` and the "Authoring guide" link to it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| SI-26 | The section "Generate a scenario with a language model" of the format page gives the prompt in one fenced `text` block between `<!-- scenario-prompt:begin -->` and `<!-- scenario-prompt:end -->`. The prompt links the page by its absolute address and asks the model for the text of the page when it cannot open the link; asks for exactly one YAML document with nothing before or after it, no code fence, anchors, aliases or tags; requires `schemaVersion: 1`, rhythm ids from the page, texts of at most 200 characters, the limits of the page, transitions to later phases only and the languages the author names; and ends with a placeholder for the description. The section explains how to use it, to check the answer with "Check a file" and to review the content. |
| SI-27 | `docs/scenarios/examples/prompt/` holds three answers to the prompt, saved as given (`adult-vf-arrest.yaml`, `child-trauma.yaml`, `bradycardia-pacing.yaml`), and `recording.json` with the SHA-256 of the prompt and the request of each answer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| SI-28 | A server test imports each saved answer as it is: no error, the languages of its request (English; Czech; English, Czech and Ukrainian) and at least the matchers the request asks for (shocks; an energy per kilogram; `pacingCaptured` and `pacedVitals`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| SI-29 | The same test computes the SHA-256 of the prompt text (UTF-8, line ends `\n`, no white space at the end of the block) and fails with "the prompt changed: record the outputs again" when it is not the recorded one.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| SI-30 | No file names a product of a language model or of a chat assistant. The page says that the answers were written with the prompt as it stands and that every answer of a model must be checked.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

## Device actions a scenario needs

A scenario waits for device actions only through its matchers: `auto` of a task of a phase, `auto`
of an extra task and the condition of a `source: monitor` transition.

- `requiredDeviceActions(definition)` of `@openresus/scenario-engine` derives them, never from a
  hand-written list (ADR 0023 decision 4, NT-10). `matcherAction` maps `pacingCaptured` to
  `pacingChanged` and every other matcher to the device action of the same name (`defibrillate`,
  `syncChanged`, `twelveLeadAcquired`, `analysisStarted`). The result is sorted and has no
  duplicates.
- `unsupportedActions(definition, deviceIds)` is the required actions that no model of the set can
  send, that is, that none of the `ALLOWED_DEVICE_ACTIONS[deviceId]` contains. Empty means that one
  of the models can run the scenario, and an empty set restricts nothing (MP-04).

The session has no monitor model of its own (ADR 0028): the participant chooses it on the device.
The list item of `GET /api/scenarios` carries `deviceActions`, so the picker needs no second read.

- **Selecting.** After the phase check and the unknown-id check, `selectScenario` is refused with
  the reason `unsupportedMonitor` (code `conflict`) when the connected monitors of the session
  (joined, not removed, a connected socket) have unsupported actions for the scenario, that is, none
  of them can run it. With no connected monitor every scenario is accepted; a disconnected or
  removed monitor neither restricts nor enables. Nothing is stored or logged for a refusal.
- **Joining.** While the session has a scenario (the stored `scenarioId` is not `null`, whatever its
  status), `session:join` of a device whose model has unsupported actions for it is refused with the
  error code `scenarioNeedsMonitor` and joins nothing (MP-06; a known instance that rejoins is
  admitted). The picker shows such a model disabled (`lockedDevices` of the public info, MP-07). The
  scenario stays chosen.
- **Availability is the connected monitors'.** The setup's picker reads the same rule from
  `session:state.devices` (MP-05).
- **Built-in scenarios.**
  - MonitorB8 (no therapy) can run 17 of the 26. The nine that wait for therapy (`acs-stemi`,
    `als-adult`, `als-child`, `arrest-pregnancy`, `bradycardia-pacing`, `drowning`,
    `hypothermic-arrest`, `pulmonary-embolism`, `tachycardia-pulse`) are refused; the seven that
    wait only for `twelveLeadAcquired` and the ten without matchers stay available.
  - MonitorL15 and MonitorC3 can run all of them (`builtin.test.ts`, NT-11).
  - MonitorD3 (no 12-lead, MD-24) can run 10 of the 26: the 16 that wait for `twelveLeadAcquired`
    (`als-adult` and `post-rosc-adult` among them) are refused with `unsupportedMonitor`.
  - MonitorG1 (no 12-lead and no AED analysis, G1-PLT-070) can run the same 10: the 16 that wait for
    `twelveLeadAcquired` are refused, and six of them also need `analysisStarted`.

## Languages

English is the primary language of every text (ADR 0022); the translations sit next to it.

- **Format.** `LocalizedText` is `{ en, cs?, uk? }`, each text 1 to 200 characters, strict: an
  unknown language is an error, and a text without `en` is rejected. `TEXT_LOCALES`
  (`["en", "cs", "uk"]`, `packages/protocol`) is the one list of languages, and the order everywhere
  is `en`, `cs`, `uk`; `TextLocale` and `ScenarioLocaleSchema` derive from it.
  `resolveLocalizedText(text, locale)` gives the text of `locale`, else the English one (never the
  Czech one for `uk`). A scenario an author writes needs only `en`, with no marker where a
  translation is missing. The 26 built-in scenarios have all three languages for every text
  (`missingTranslations` in `scenario-texts.test-support.ts`, tested over `BUILTIN_SCENARIOS`). A
  translation does not change `version`, so `checklistIdOf` of a scenario is the same as before.
  `version` rises when a phase, a task or a transition is added, removed or moved, because a stored
  run refers to them by position and id and is not replayed against another version; a changed
  text or patient value keeps it.
- **Writing the English.** Clinical English in the terms of the ERC guidelines (CPR, ROSC, 12-lead
  ECG, IV / IO, adrenaline, amiodarone), with the same doses, energies, times and targets as the
  Czech and the Ukrainian text. The Czech national emergency number is "the emergency number" in
  English and `номер екстреної допомоги` in Ukrainian. A data
  test compares the numbers of the two texts of every pair; only the two briefings that name the
  number differ.
- **Adding the next language:**
  1. add the code to `TEXT_LOCALES` and one optional key to `LocalizedTextSchema`;
  2. write the words of the engine in `reasons.ts` (`WORDS` and `wordsOf` are exhaustive over
     `TextLocale`, so a missing language is a compile error);
  3. add the texts after the Czech line in every file of `scenarios/` (the completeness test fails
     until each text has the language) and run `pnpm data:gen`;
  4. add the number words of the language to `builtin-languages.test.ts`;
  5. raise `PROTOCOL_VERSION` once for the step.

  Nothing else in the engine or the server changes: the server sends one `scenario:progress` per
  language in use.

- **No language control for scenarios.** Each instructor sees the scenario in the language of the
  app. The web app sends it with `session:join` (`locale`, default `en`) and with the acknowledged
  `instructor:locale { locale }` when the language of the app changes. Only an instructor socket may
  send it (SE-04), the language is validated against `TEXT_LOCALES`, and it is not written to the
  run record. A reconnect joins again with the language.
- **Sending.** `ScenarioRuntime.publish` takes the languages in use from the presence of the session
  and emits one `scenario:progress` per language to the room of the instructors of that language; a
  language nobody uses costs nothing. `instructor:locale` is answered at once with the whole view in
  the new language (`viewFor`), as a join is.
- **The run record.** The entries store their scenario texts as `LocalizedText`:
  the `title` of `scenarioSelected`, the `toTitle` of the phase entries and transitions, and the
  `reason` of a transition (built in every language when it is written). The web app resolves every text for the
  viewer: no code reads `.cs` of a localized text directly.
- **REST.** `GET /api/scenarios` and `GET /api/scenarios/:id` default to `en`; `?locale=cs` gives
  Czech and `?locale=uk` Ukrainian. The web app reads and keeps the list and each scenario per
  language and reads them again when the language changes.

## Built-in scenarios

26 scenarios in [`scenarios/`](../../scenarios/), one file each, are described in
[`docs/scenarios/library.md`](../scenarios/library.md): cardiac arrest, rhythm disorders, breathing
and circulation, trauma, neurology and poisoning, children and newborns, post-ROSC care.

A task with an `auto` matcher is met by any earlier entry that matches, not by one in its own phase.
A repeated action (the shocks after the first one) is therefore a task ticked by hand, and the phase is
left by a `monitor` transition, which holds on the edge of the item.

Every scenario has two fixture runs, a good and a struggling team
(`packages/scenario-engine/src/fixtures/`), that are played through `step`, and an integration test
that drives the real runtime (`apps/server/src/realtime/scenario/scenario-play*.test.ts`).

## Evaluation checklist

A selected scenario compiles to the checklist of the run (`scenario:<id>:v<n>`, section "Compilation
to a checklist"); the tasks are its items. The marks (`markCriterion`), the category notes and the
debriefing read it like any stored checklist of the same schema. A scenario's compiled checklist is
the only checklist. There are no points, weights, bands or roles in the schema, and the server stores no
score.

## Authoring guide

How to add or change a built-in scenario. A scenario is data. Nothing in the code changes unless the
file needs a matcher the engine does not have; that is a change of the schema and the engine, not of
a file.

**1. Write the file.** Read the [format page](../scenarios/format.md) first. Copy the closest file in [`scenarios/`](../../scenarios/) to
`scenarios/<id>.yaml`. The id is kebab-case and unique. Write every text in English (`en`, first)
and, for a built-in scenario, in Czech (`cs`) and Ukrainian (`uk`) next to it, in this order: a test
over the built-in set fails when any text lacks a language of `TEXT_LOCALES` and names the scenario
and the path. Then follow these rules, which the validator checks (the table in "Validator" lists
the codes):

- Think in phases of one patient. Each phase sets the rhythm (and, where the story needs it, rate,
  vitals and `hemodynamics`) at once and has a `description` for the instructor, 0 to 8 `tasks` and
  0 to 6 `transitions`. There are no ramps and no effects of a task on the patient. Where the team's
  action should change the patient (a drug raises the pressure) the scenario does not do it: write a
  `note` on the task ("raise the pressure by hand after the drug") and let the instructor do it.
- A phase may set `pacedVitals` (`spo2`, `systolic`, `diastolic`, as in `setPacingResponse`): the
  vitals the monitor shows while the pacer captures the heart mechanically. The server sends them
  as a pacing response when the phase starts; without them the pacing response stays as it was.
- A phase may set `vitals` and `hemodynamics` together. The server applies the preset of
  `hemodynamics` (`normal` or `rosc`, without the heart rate) first and the explicit vitals after
  it, so the authored vitals win and only the vitals the phase leaves out come from the preset
  (SC-OQ-39). The server test `scenario-phase-vitals.test.ts` checks every built-in phase
  that sets both.
- A phase whose rhythm has a pulse writes `spo2`, `systolic`, `diastolic`, `rr` and `etco2`
  itself. `setRhythm` brings the defaults of the rhythm catalogue, which are the values of a healthy
  adult (120/80, SpO2 98 %, EtCO2 38, RR 16), so a phase that leaves one out shows that value for a
  child, a newborn or a patient in shock. The validator warns about such a phase unless it sets
  `hemodynamics` (`perfusingPhaseWithoutVitals`), and the server test
  `scenario-phase-content.test.ts` checks every built-in phase. The server takes a systolic
  pressure below 50 mmHg for no pulse and hides the SpO2, so a newborn phase with a pulse keeps at
  least 50 mmHg (SC-OQ-50).
- A transition leads only to a later phase in file order. A phase without transitions is an end;
  `deterioration: true` makes it the red end of a branch. A red phase that has transitions should
  have one that leads to an end that is not a deterioration (the instructor fires it); the validator
  warns otherwise (`deteriorationWithoutRecovery`).
- A task with `auto` is met by any earlier matching action of the monitor, not only by one in its
  own phase. Use `auto` for the first shock, Sync on, the 12-lead and the analysis. The shocks
  after the first one are tasks ticked by hand, and the phase is left by a `monitor` transition (which holds
  on the edge of the item). A shock transition cannot wait for the drugs; make them tasks.
- Per-kilogram energies (`minEnergyJPerKg`) are multiplied by `patient.weightKg`; use them for a
  child.
- Choose the transition `source` for what really decides: `monitor` (an action of the device),
  `task`, `patient` (a vital beyond a bound for a time), `time` (in the phase; the deterioration
  branches), `instructor`. Give the instructor a transition out of every phase the team can get
  stuck in.
- `keyTasks` are 0 to 4 task ids that the debriefing shows as tiles ("time from the start to the
  task"); give a task a `deadlineMs` to make the tile say "on time" or "late".
- The clinical values are in your own words after the sources you name on the scenario's page in
  `docs/scenarios/library/`; they are a teaching aid.

**2. Run the codegen.** `pnpm data:gen` reads every `scenarios/*.yaml` with the safe YAML loader,
validates it with `validateScenario` against the rhythm ids and the vital names of the patient
model, and writes `packages/scenario-engine/src/builtin/scenarios.generated.ts`. A problem is
printed as `<file>: <code> at <path> (<params>)` and nothing is written; warnings are printed and do
not stop it. `pnpm data:check` (part of `pnpm verify`) fails on an invalid file or a stale generated
module. Commit the generated file with the YAML.

**3. Test a fixture run.** Every built-in scenario has two recorded runs, a good and a struggling
team, in `packages/scenario-engine/src/fixtures/`: a module `runs-<id>.test-support.ts` per scenario
with its test `runs-<id>.test.ts` (`describeFixtureRuns` of `fixture-expectations.test-support.ts`), the step
types in `fixture-types.test-support.ts`; the first five scenarios share
`runs-arrest.test-support.ts` and `runs-other.test-support.ts`.

- Add a module with a `FixtureRun` for each team and list it in `fixtures.test.ts`. The steps are
  device actions (`shock`, `sync`, `twelveLead`), marks (`mark`), commands and `tick`s with the
  simulation time they happen at, plus the `phasePath` the scenario must pass and where it `end`s.
- `pnpm exec vitest run packages/scenario-engine/src/fixtures/fixtures.test.ts` plays them through
  the pure `step`; the good run must meet more tasks than the struggling one.
- The real runtime is tested in `apps/server/src/realtime/scenario/scenario-play-<id>.test.ts` (the
  first five scenarios in `scenario-play.test.ts`). It plays the scenario on the server and enters
  every phase through the patient runtime, so a rhythm or rate outside the catalogue fails there.
- The tests that count the scenarios (`builtin.test.ts`, `scenarios-routes.test.ts`,
  `tools/data-codegen/src/repository.test.ts`) change with a new file.

**4. Describe it.** Add a page `docs/scenarios/library/<id>.md` (story, briefing, phases, tasks and
transitions as the file has them, and the sources) and its row in the table of
[`docs/scenarios/library.md`](../scenarios/library.md). To see it play
end to end, take a journey as the model: `e2e/journeys/scenario-als-full.spec.ts` runs a scenario
from the setup to the debriefing with the real server and a monitor page.

### Import into a training

A file written like a built-in one can be imported in the setup of a training instead of being added
to the repository (section "Import"). Differences from the steps above:

- The id in the file is ignored.
- Every text needs only one of `en`, `cs` or `uk`. A missing `en` is filled from `cs`, else `uk`,
  and the other languages show the English text.
- The file has at most 256 KiB, one YAML document, no custom tags and no aliases (`*name`), and it is
  not larger than the limits in the section "Import" (about four times the largest built-in file).
- The import belongs to the training it was made in and is selected at once, only in the preparation
  and only when a connected monitor can run it.
- A file with problems is answered with the list of them (at most 20, with the line and column of a
  YAML error) and nothing changes.
- The content is not checked clinically: the author is responsible for it.

The sample files [`import-minimal.yaml`](../scenarios/examples/import-minimal.yaml) (Czech only, one
phase), [`full.yaml`](../scenarios/examples/full.yaml) (every field of the format, three languages)
and [`import-presets.yaml`](../scenarios/examples/import-presets.yaml) (the pattern below) are
imported by a server test (SI-14, SI-21). The page [`format.md`](../scenarios/format.md) describes
the format of the file.

### A scenario as a set of presets

When the instructor wants to drive the patient by hand through prepared states, a scenario can be a
set of presets; the engine does not change.

- Give every phase only `source: instructor` transitions.
- Let each phase lead to the next one, so every phase is reachable (the validator warns
  `unreachablePhase` otherwise).
- Make the last phase an end called "End" without transitions, which the instructor enters when
  the exercise is over, because entering a phase without transitions ends the scenario.

A scenario has at most 20 phases, so at most 19 presets plus "End". Tasks are optional: a phase
may have none.

## Out of scope and why

- Export of scenarios from the app, a custom library of scenarios, an in-app editor: only the import
  of one file into one training exists (section "Import"); the others are ideas (`docs/ideas.md`).
- Findings on request (`findings` is parsed and ignored), medication or task effects on the patient,
  points, critical items and verdicts: the instructor drives the patient by hand where the team's
  action should change it, and `note` says so.
- Loops in the file, several runs per session, trend hold, ramps: the phase sets the patient at
  once, and the scenario is bound to the single run of the session.
- XState for scenarios: the graph is author data, not code, and it must be replayed from the record
  (ADR 0014); XState stays for device logic (ADR 0008).
- Random or probabilistic transitions: a scenario is deterministic from the record and the time; the
  engine reads no random source.
