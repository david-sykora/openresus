# Timeline

`@openresus/timeline` turns the event log of a session into the timeline of a run, evaluates a
checklist against it and holds the built-in event catalogue. It is a pure package like `physiology`
and `waveforms`: its only dependency is `@openresus/protocol`, and it uses no Node APIs, no I/O, no
clock and no randomness. The server and the web app may import it (dependency-cruiser rule
`timeline-stays-pure`). The record itself is described in "Run record" in
[`protocol.md`](protocol.md), the decision in [ADR 0011](../adr/0011-append-only-run-record.md).

## Fold

`foldTimeline(entries, options?)` returns `TimelineItem[]`.

1. The entries are sorted by `seq` first, so the result does not depend on the order they arrive in
   (a property test checks this with a fixed seed). `seq` values are distinct.
2. Every entry that is not a correction becomes an item. The corrections (`amendEvent`,
   `retractEvent`, `annotateEvent`) and the category notes (`setCategoryNote`) are folded into items
   or into the notes and are not items. `selectChecklist` and `markCriterion` are items.
3. The effective time `timeMs` is `occurredAtMs` of a `recordEvent`, `atMs` of a `markCriterion`,
   else the session time the entry was written at (`recordedAtMs`). An amendment that gives
   `occurredAtMs` replaces it, so a corrected entry moves in the timeline.
4. An amendment applies to a `recordEvent` only. Its fields replace the dose, the text and the time
   of the item. The item is `edited`, and `history` keeps the values before each amendment, oldest
   first, with the `seq` of the amendment that replaced them. With several amendments the later one
   wins, field by field; a field an amendment does not give keeps its value.
5. A retraction of a `recordEvent` or a `markCriterion` sets `retracted`. The item stays in the
   result, with its edits.
6. An annotation is added to the item it names, in `seq` order, also to an automatic item.
7. A correction changes nothing when its target does not exist, is not earlier than the correction,
   or is of a type it cannot concern. The server refuses such commands, so a log has none; the fold
   is tolerant so that it never throws on a log it did not check.
8. The items are ordered by effective time, then by `seq`.

`options.entryTypes` returns only items of those entry types; the corrections are still applied.
The input entries are never changed: `item.entry` is the stored entry.

### Source tags

| `source.kind` | When                                                                                    |
| ------------- | --------------------------------------------------------------------------------------- |
| `device`      | the entry's source is `device`; carries `deviceInstanceId` (or `null`)                  |
| `entry`       | a `recordEvent` (what the instructor wrote by hand)                                     |
| `instructor`  | any other instructor command that is an item (for example `startRun`)                   |
| `server`      | the entry's source is `server` (`sessionStarted`, `sessionEnded`, the scenario entries) |

### Entry of the ECG pathology change (PX-07)

`setEcgPathology { preset, stMm, stage }` is the entry of an accepted `setEcgPathology` command. Its
source is `instructor`, so the fold gives an item with the source tag `instructor`, the session time
it was written at as effective time and no `record`. It cannot be amended or
retracted (the fold ignores such a correction) but it can be annotated. The fold needs no
code for it; the formatters of the control panel write the text.

### Scenario entries

The scenario engine has eight entries: `scenarioSelected`, `scenarioPhaseEntered`,
`scenarioTransitionProposed`, `scenarioTransitionDismissed`, `scenarioModeChanged`,
`scenarioPatientOverridden`, `scenarioPatientReapplied` and `scenarioEnded` (see "Scenario" in
`protocol.md`). The server writes them, so the fold gives each an item with the source tag `server`,
the session time it was written at as effective time and no `record`. They cannot be amended or
retracted (the fold ignores such a correction) but they can be annotated. The fold needs no code for
them. `scenarioPhaseEntered` also gives the start of a phase
to the evaluation (see "Checklist evaluation", lateness).

### Category notes and drug tally

- `foldCategoryNotes(entries)` returns the latest text of each category, ordered by category id. An
  empty text clears the note, so a cleared category is not in the result.
- `drugTally(items, catalogue)` returns one row per drug item of the catalogue, in catalogue order:
  the number of items that were not retracted and the effective time of the latest, `null` when
  there is none. Only `recordEvent` items with that `catalogueItemId` count. It takes the catalogue
  as an argument; it does not know the built-in one.

## Device-state rows

What the trainee does with Sync, the pacer, the analysis and NIBP appears in the run record. The
fold needs no change for it: every device action is already an item with the source `device`, and
`pacingCaptureChanged`, which the server writes, is one with the source `server`. Two pure functions
read the items (DS-01..DS-04). The caller translates the labels; the package holds no text.

`deviceStateRow(subject, context?)` returns `null` or a `DeviceStateRow`
`{ kind, labelKey, params, paramLabelKeys, source, sourceLabel, deviceInstanceId,
timeMs, seq, deviceId?, syncMode?, overdrive?, pauseKind? }`. The four optional fields are explained
under "MonitorC3 details" (CP-09). `labelKey` is a key of the group `controlPanel.debriefing.entry`
of the catalogue. `paramLabelKeys` names the parameters whose value is itself a key to translate
first (the NIBP failure kind, the pacing mode).

| Item or row                | `labelKey` (after `controlPanel.debriefing.entry.`)                                                                 | `params`                                                                                           | Source                                                               |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `syncChanged`              | `syncOn`, `syncOff`                                                                                                 | none                                                                                               | `device`                                                             |
| `analysisStarted`          | `analysisStarted`                                                                                                   | none                                                                                               | `device`                                                             |
| `nibpMeasured`             | `nibpMeasured`                                                                                                      | `systolic`, `diastolic`, `mean`                                                                    | `device`                                                             |
| `nibpFailed`               | `nibpFailed`                                                                                                        | `kind` is a key: `nibpFailure<Kind>`                                                               | `device`                                                             |
| `pacingCaptureChanged`     | `pacingCaptureMechanical` (captured and mechanical), `pacingCaptureElectrical` (captured only), `pacingCaptureLost` | none                                                                                               | `server`, `sourceLabel` `patient`, `deviceInstanceId` of the payload |
| pacing row of `pacingRows` | `pacingStarted`, `pacingSet`, `pacingChanged`, `pacingPaused`, `pacingStopped`                                      | `rate`, `current`; `mode` is a key (`pacingModeDemand`, `pacingModeNonDemand`); none for `stopped` | `device`                                                             |

### MonitorC3 details (CP-09)

The rows take the optional fields MonitorC3 adds. A row of a MonitorL15 entry is unchanged: the new
keys are absent, not `undefined`. The package still holds no text: the control panel writes "Auto
Sync", "OVERDRIVE" and "stopped".

| Field       | On which rows                                                                                                     | Value                                                                                     |
| ----------- | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `syncMode`  | the `syncChanged` row that switches Sync on, when the entry has `mode`                                            | `sync` or `autoSync`; absent for MonitorL15, for `syncOff` and when the entry states none |
| `overdrive` | a pacing row (`pacingStarted`, `pacingSet`, `pacingChanged`, `pacingPaused`) while OVERDRIVE is selected          | `true`                                                                                    |
| `pauseKind` | a pacing row while the pause delivers no pulse                                                                    | `stopped`                                                                                 |
| `deviceId`  | every row, when the context knows the model of the instance the row names (capture, analysis, NIBP, Sync, pacing) | the `DeviceId` of the reporting device                                                    |

`PacingRow` carries `overdrive?` and `pauseKind?` the same way. In `pacingRows` a change of
OVERDRIVE or of the pause kind counts as a change of the pacer (rule `changed`, or `paused` when the
pause starts), and a pause kind only counts while the pacer is paused. An entry without the new
fields compares equal to an entry with their defaults (`overdrive` false, `quarterRate`), so the
rows of a MonitorL15 run do not change.

The log holds the instance, not the model. The caller passes `context.deviceModels`, a map from
`DeviceInstanceId` to `DeviceId`, which the control panel builds from `session:state.devices`. A row
of an instance that is not in the map, or a row that names no instance, has no `deviceId`. Two
models in one run are told apart by it. `cprMetronome` has no device-state row (it is an
ordinary item), so a formatter reads the metronome pattern (`ratio`, `continuous`, `patient`) from
`item.entry.payload`.

A `pacingChanged` item itself, `eventMarked` and every other item give `null`. No row is a
`recordEvent`, so none counts in the drug tally or matches a catalogue matcher, and the checklists
evaluate unchanged. An `eventMarked` entry is an item without a row kind. Device
event marking (`eventMarked`, `Cancel Last`) and a `deviceEvent` matcher do not exist; the
EVENT key is a feature idea (`docs/ideas.md`).

### Pacing rows

`pacingRows(items, { untilMs })` derives the pacing events of L15-PAC-025 from the `pacingChanged`
items, per device (`deviceInstanceId`, or `null` when an entry names none). It returns `PacingRow`
`{ kind, deviceInstanceId, timeMs, sourceSeq, rateBpm, currentMa, mode, overdrive?, pauseKind? }`
ordered by `timeMs`, then `sourceSeq`. The times are the effective times of the items, not the `at`
of the payload. The result does not depend on the order of `items`. Before its first entry a device
counts as off with a current of 0, and while it is off its current counts as 0.

| Row       | When (state before, state of the entry)                                                                                                                           |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `started` | the current goes from 0 to above 0 while on, or the pacer is turned on with a current above 0. A pacer turned on at 0 mA gives no row (OQ-335).                   |
| `paused`  | `paused` becomes true while on.                                                                                                                                   |
| `stopped` | `on` becomes false.                                                                                                                                               |
| `changed` | rate, current, mode, OVERDRIVE or the pause kind changed while on; the current went back to 0 while on; PAUSE was released (when none of the rows above applies). |
| `set`     | follows only `started` and `changed`, at the time of that row plus 10 000 ms, when no further row of the device comes sooner.                                     |

- An entry that changes none of on, rate, current, mode, paused, OVERDRIVE and the pause kind gives
  no row and does not restart the window of `set`.
- A further row of the same device less than 10 000 ms after a `started` or `changed` suppresses its
  `set`. At exactly 10 000 ms the `set` row comes first: the order is by time, then `sourceSeq`, and
  `set` keeps the `sourceSeq` of the change it follows.
- A `set` after the last row is given only when `untilMs` (the current session time, or the end of
  the run) is at least 10 000 ms after that row; without `untilMs` there is none.
- The rows carry the rate, current and mode of the entry that caused them (`set`: of the change it
  follows).
- The texts of the rows are the catalogue's own wording; the `Pacing X ...` text of the device log
  and its `X` are OQ-333.

## Event catalogue

`BUILTIN_EVENT_CATALOGUE` (id `builtin`, version 1) lists what the instructor can record by tapping.
An item has:

- a `category` (`drug`, `call`, `procedure`, `state`);
- the key of its label, `controlPanel.events.item.<camelCaseId>`;
- up to four dose texts (the first is the default);
- the routes (`iv`, `io`, drugs only);
- an optional `freeText` flag (the entry needs a name);
- an optional `pairWith` (a call is completed by an arrival).

| Category    | Items                                                                                                                                                       |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `drug`      | `adrenaline`, `amiodarone`, `magnesium-sulfate`, `crystalloid`, `lidocaine`, `atropine`, `calcium-chloride`, `sodium-bicarbonate`, `other-drug` (free text) |
| `call`      | `ems-called` (pairs with `ems-arrived`), `ems-arrived`, `hems-called` (pairs with `hems-arrived`), `hems-arrived`, `resus-team-called`                      |
| `procedure` | `supraglottic-airway`, `intubation`, `bag-mask-ventilation`, `iv-access`, `io-access`                                                                       |
| `state`     | `rosc`, `rhythm-check`, `pulse-check`, `cpr-ended`                                                                                                          |

Items are only added, never removed or renamed: a stored entry names its item by id, and a test
holds the id list. The labels are in
`packages/i18n/locales/{en,cs,uk}/control-panel.json`. The supraglottic airway is named by its
function, with no manufacturer or trademark name. An item has no medication id: recording a drug
only notes it in the run record and changes nothing on the patient.

## Checklist

The checklist is a free list of categories (`ChecklistSchema`, see "Run record" in
`protocol.md`). A scenario compiles into one with `compileChecklist` of
`@openresus/scenario-engine`:

- the categories are the phases in order and then the groups of extra tasks;
- the items are the tasks;
- the id is `scenario:<scenario id>:v<version>`;
- the labels are `LocalizedText`.

`evaluateChecklist`, the marks, the category notes and the debriefing use the compiled checklist. It
is the only checklist. No client sends `selectChecklist`: the server writes that entry with the
compiled id when a scenario is selected and with `null` when it is taken back.

The schema and the rules are in [`scenarios.md`](scenarios.md) ("Evaluation checklist").

`findCatalogueItem` and `findBuiltinCatalogueItem` look an item up by id; the server uses them to
check commands.

## Checklist evaluation

`evaluateChecklist(checklist, items)` evaluates the criteria of a checklist against the timeline
(`items` from `foldTimeline`, in any order). It returns one `CriterionEvaluation` per criterion, in
the order of the checklist:
`{ criterionId, state, atMs, source, evidenceSeq,
autoPending, late, lateByMs }`, with `state` one of `notDone`, `met` and `notMet` and `source` one
of `auto`, `manual` or `null`. It is a pure function of its arguments (no clock, no randomness, no
state), and the result does not depend on the order of `items`. There are no points, weights or pass
rules; what the states mean for a debrief is read from them when it is needed.

1. **Automatic tick.** A criterion with a `matcher` is met by the `nth` (default first) entry that
   matches, counted in the order of the timeline (effective time, then `seq`). An entry matches when
   all of these hold:
   - it was not retracted;
   - its type is the matcher's `entryType`;
   - a `recordEvent` has one of the `catalogueItemIds`;
   - every `payloadEquals` path (a dotted path such as `flags.cprInProgress`) has the stated value
     in the payload;
   - every `payloadAtLeast` path holds a number that is at least the bound (a shock of 200 J
     meets `{ energyJ: 150 }`, one of 120 J does not).

   The fields of a `recordEvent` are read after the amendments, so an amended dose counts. The
   effective time of the entry is `atMs`, `source` is `auto`, `evidenceSeq` is the `seq` of the
   entry, and `autoPending` is `true`. An automatic tick counts at once, before anybody confirms it.

2. **Marks by hand.** The latest mark of the criterion by `seq` that was not retracted wins,
   whatever time it states.
   - `met`: `state` `met`, `source` `manual`, `atMs` the time of the mark. `evidenceSeq` keeps the
     automatic evidence when there is one (the control panel shows "AUTO · potvrzeno"), and
     `autoPending` is `false`.
   - `notMet`: `state` `notMet`, `source` `manual`, `evidenceSeq` `null`.
   - `clear`: takes the mark back. The latest `clear` that was not retracted is a barrier: matches
     from entries with a `seq` below it are ignored (also by `nth`, which counts only the entries
     after it), and a later matching entry ticks the criterion again. A retracted mark is ignored
     (the one before it counts), and so is a mark on a criterion the checklist does not have.
3. **Preparation.** Entries from before the run started (before `run.startedAtMs`, or while it is
   `null`) count like any other entry, for automatic ticks and for marks (the key times of the debriefing follow the same rule). The function takes no run: the
   control panel shows "preparation" instead of a run time for them.
4. **Category notes** are not part of the evaluation; `foldCategoryNotes` gives the latest note of
   each category.
5. **Lateness (SC-05).** A criterion with the deadline
   `{ kind: "withinMs", ms, from: "phaseEntry", phaseId }` is measured from the latest entry
   `scenarioPhaseEntered` of that phase at or before the time the criterion was met. When the
   criterion is met (by an entry or by a mark) and more than `ms` of run time has passed since then,
   the paused time (`runPaused` to `runResumed`) not counted, it stays `met` and gets `late: true`
   and `lateByMs` (the milliseconds past the deadline). Otherwise `late` is `false` and `lateByMs`
   is `null`. That covers a criterion that is not met, one without such a deadline (a deadline from
   `runStart` or a note is only shown), a phase that has no entry (the deadline is unresolved) and a
   criterion met before the phase was entered.
6. **Change of list during the run (FD-05).** The selected list changes when a scenario is
   selected or taken back in preparation; the server writes a `selectChecklist` entry each time.
   Only the marks (`markCriterion`) and notes (`setCategoryNote`) logged after the latest
   `selectChecklist` entry that selected the list count. `evaluateChecklist` ignores the marks with
   a `seq` below that entry (`selectChecklist` entries are items of the timeline), and
   `foldCategoryNotes` ignores the notes below the latest `selectChecklist` entry. The marks and
   notes of a list selected before stay in the log, which is append-only (ADR 0011), and are
   ignored. Automatic ticks come from the entries of the whole run and are not affected. A list that
   no `selectChecklist` entry of the log selected keeps all its marks.

## Pause, analysis and hemodynamic entries

`runPaused`, `runResumed`, `rhythmAnalysed` and `hemodynamicsChanged` are folded as ordinary items
(source `instructor`, or `device` for a `rhythmAnalysed` a monitor caused); a log without
them folds the same way. The pauses are the pairs of `runPaused` and the next `runResumed`. A pause
still open when the run ended ends with it.

## Key times

`keyTimes(items, run, nowMs)` returns the key times the debriefing shows. It is a pure function of
the timeline (`items` from `foldTimeline`, in any order), the `run` of the session state and the
current session time `nowMs`. The caller reads `nowMs`; it only gives the length of a run that is
still going on. The paused time (RP-03) counts in no duration:

- the time of an event is measured from `run.startedAtMs` minus the pauses before it, which are read
  from the `runPaused`/`runResumed` items, so `items` must hold them;
- `runLength` subtracts `run.pausedTotalMs` (a pause that goes on stands at `run.pauseStartedAtMs`).

| Key time     | Rule                                                                                                                          |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `cpr`        | the first `setFlags` entry whose flags put `cprInProgress` on                                                                 |
| `firstShock` | the first `defibrillate` entry (a device action) in the order of the timeline, with `energyJ` from its payload                |
| `adrenaline` | the first `recordEvent` `adrenaline` that was not retracted, with `doses`, the number of such entries that were not retracted |
| `shocks`     | the count of `defibrillate` entries and their energies in the order of the timeline                                           |
| `rosc`       | the first `recordEvent` `rosc` that was not retracted                                                                         |
| `runLength`  | `none` before the run started, `running` up to `nowMs`, `ended` up to `run.endedAtMs`                                         |

`keyTimes` also carries the course of a scenario (DB-01). `scenarioTimes(items)` reads it
from the server-written entries; the fields are empty or `null` for a log without them.

| Field             | Rule                                                                                                                                                                                                                                                                              |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scenarioStartMs` | the effective time of the first `scenarioPhaseEntered` with the cause `start`                                                                                                                                                                                                     |
| `phases`          | one `PhaseInstance` per `scenarioPhaseEntered` in the order of the timeline: `phaseId`, `title` (the `toTitle` of the entry, else `null`), `enteredAtMs`, `leftAtMs` (the next entry, else the end of the scenario, else `null`), `cause`; a phase entered twice is two instances |
| `scenarioEnd`     | the last `scenarioEnded`: `atMs` and `cause` (`finished` or `stopped`); `null` while the scenario goes on                                                                                                                                                                         |
| `overrides`       | the effective times of the `scenarioPatientOverridden` entries (a change of the patient by hand)                                                                                                                                                                                  |

The panel measures the time of a key task from `scenarioStartMs` to the `atMs` of its evaluation,
minus the pauses between them.

Each time has `atMs` (the effective time, so an amended time counts), `durationMs` from
`run.startedAtMs` and `preparation`. An entry from before the run started, or while it has not
started, counts with `durationMs` 0 and `preparation` `true`; the control panel shows "preparation" for
it (the same rule as the evaluation). A retracted entry does not
count. There is no time since a call (OQ-328).
