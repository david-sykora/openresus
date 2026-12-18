# 0011 Append-only run record, folded by a pure function

Status: accepted

## Context

A training run is debriefed from what happened in it. Part of that comes from the devices and the
instructor's commands; the rest the instructor writes by hand: drugs given, calls made, procedures,
notes, marks on an evaluation checklist and debrief notes. The instructor also makes mistakes: a
wrong dose, a wrong time, an entry that should not be there. The event log already records the
automatic part and is append-only (the server rebuilds the run from it). The control panel needs a
timeline of all of it, and a later export will need the same timeline.

## Decision

- Manual entries, corrections, marks and notes are entries of the event log, written by instructor
  commands (`recordEvent`, `amendEvent`, `retractEvent`, `annotateEvent`, `selectChecklist`,
  `markCriterion`, `setCategoryNote`). There is no second store.
- Nothing is edited or deleted. An amendment, a retraction and an annotation are new entries that
  name an earlier entry by its `seq`; the earlier row stays exactly as it was written. Automatic
  entries can be commented on but never amended or retracted.
- The timeline is a pure function of the log. `foldTimeline`, `foldCategoryNotes` and `drugTally`
  live in the pure package `@openresus/timeline`, which depends only on `kernel` and `protocol`, so
  the server, the control panel and the export share one implementation. The fold reads no clock
  and does not depend on the order entries arrive in: it sorts by `seq` first.
- The server checks a command against the session before it is logged (unknown item, wrong target,
  retracted target, time in the future or before the run, checklist in the wrong phase), so a log
  holds only commands that were valid when they were accepted. The fold still ignores a correction
  without a valid target, so a log written by another version cannot break it.
- No score is stored. The checklist schema has no points, weights, bands or roles; a mark is `met`,
  `notMet` or `clear`, and what the marks mean is read from the log when it is needed.
- `giveMedication` stays in the protocol for compatibility. Medication is recorded with
  `recordEvent`, and the control panel never sends `giveMedication`.

## Consequences

- The whole history of a correction is in the log, which is what a debrief or an audit needs. The
  cost: a reader must fold the log, never read single rows.
- The fold has to be deterministic and cheap: a run has hundreds of entries, and the control panel
  folds again when an entry arrives.
- The protocol version changes (`3`): `session:state` carries `checklistId`, and the command and
  entry types grew.
- A later task can add automatic ticking of checklist criteria (the `matcher` of an item) or custom
  catalogues without changing how the record is stored.
- See `docs/architecture/timeline.md` and "Run record" in `docs/architecture/protocol.md`.

## Notes

**Note (1.0).** Scenarios use this record (ADR 0014): a scenario task with an `auto` matcher
compiles to a `ChecklistMatcher` of the run record. That is the automatic ticking of checklist
criteria that the consequences above leave to a later task (see `docs/architecture/scenarios.md`).

**Note (1.0).** `giveMedication` is gone from the instructor commands and from
the event log too (protocol version 22); no data from before 1.0 is read. `selectChecklist` is no
longer an instructor command: the server writes the `selectChecklist` entry when a scenario is
selected (with the compiled checklist id) or taken back (`null`), so the run record stays the only
store and the checklist rule of the fold is unchanged.
