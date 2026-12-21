# Scenario file format

A scenario is a YAML file that tells the story of one patient. This page is the one place that says
what the file may hold: the structure, every field with its type and limits, two complete examples,
how to check a file and a prompt that makes a language model write one. You can use it without the
repository; everything you need is on this page.

A scenario you write is uploaded in the setup of a training (**Custom scenario**, **Upload a .yaml
file**) and applies to that training only. OpenResus checks the format of the file, not its clinical
content: the author is responsible for the content, and OpenResus is a training tool, not a medical
device.

## What a scenario is

A scenario is a patient and a story that the instructor runs. The story is split into **phases**. A
phase sets the patient at once (the rhythm, the heart rate, the vitals), describes the situation to
the instructor, lists the **tasks** of the team and names the **transitions** to later phases. The
tasks of all phases become the items of the evaluation in the debriefing.

The simplest scenario has one phase and no transitions. A longer one has branches: a phase can lead
to a good phase when the team acts, and to a worse one when it does not.

## The structure of the file

The file is one YAML map, with one document, no custom tags and no aliases (`*name`). It has these
parts:

- **The top level** names the scenario and describes it for the instructor (`title`, `summary`,
  `briefing`), says who the patient is (`category`, `patientGroup`, `patient`), names the scenario
  clock (`clock`), says how a transition proceeds (`transitionMode`), estimates the duration
  (`estimatedMinutes`), picks the key tasks of the debriefing (`keyTasks`) and holds the `phases` and
  the `extraTasks`.
- **A phase** has an `id`, a `title` and a `description`, the `patient` it sets, its `tasks` and its
  `transitions`. A phase with `deterioration: true` is a phase of a branch in which the patient gets
  worse; it is shown red.
- **A task** has an `id` and a `label`. It is ticked by hand in the control panel, or by itself when
  it has an `auto` matcher and the device does that action. A task can have a `deadlineMs` (a task
  met later is late) and a `note`.
- **A transition** leads from a phase to a later phase. Its `source` says what starts it and its
  `condition` holds the details (see the table below).
- **Extra tasks** are groups of tasks that belong to no phase, for example communication or
  equipment. They have no deadline.

The rules that hold for the whole file:

- An **id** (of the scenario, a phase, a task or an extra-task group) is lower-case ASCII: it starts
  with a letter and holds letters, digits and hyphens, the hyphens only between words, at most 64
  characters (`vf-first-cycle`, `team-leader`). A phase, a task and an extra-task group each have a
  unique id; a phase and a group never share one.
- The **first phase** is where the scenario starts. A phase without transitions is an end: entering it
  ends the scenario.
- A transition leads only to a **later phase** in the file, so a scenario has no loops. The
  instructor can still jump to any phase by hand.
- The patient of a phase is set **at once** when the phase starts, with no ramps. Where the action of
  the team should change the patient (a drug raises the pressure), write a `note` on the task and let
  the instructor do it.
- A task with an `auto` matcher is met by **any earlier** matching action of the device, not only by
  one in its own phase. The shocks after the first one are better written as tasks ticked by hand,
  and the phase left by a `monitor` transition.
- The transitions of a phase are checked in the order of the file and the first that holds wins. Put a
  transition that needs nothing (an `instructor` transition, or a `time` transition after 0
  milliseconds) last.
- A phase with a pulse (a rhythm with a pulse in the table of rhythms) should set `spo2`,
  `systolic`, `diastolic`, `rr` and `etco2` itself, or set `hemodynamics`; otherwise the monitor
  shows the values of a healthy adult there.
- A scenario has at most 20 phases and, with the extra tasks, at most 160 tasks.

What starts a transition:

| `source`     | `condition`                          | The transition holds when                                                                       |
| ------------ | ------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `monitor`    | a matcher                            | the device does the action the matcher describes; it holds at that moment and is not remembered |
| `task`       | `tasks`, and optionally `needs`      | every named task (or every task of the phase) and every `needs` task is met                     |
| `patient`    | `vital`, `below` or `above`, `forMs` | the vital has been beyond the bound for `forMs` milliseconds                                    |
| `time`       | `afterMs`                            | the phase is `afterMs` milliseconds old                                                         |
| `instructor` | an empty map `{}`                    | never by itself: the instructor starts it                                                       |

With `transitionMode: auto` a transition that holds becomes pending for a few seconds, and the
instructor can start it at once or cancel it; with `ask` it is proposed and waits for the
instructor to confirm it. A transition the instructor cancelled stays off until the phase is left.

## Text in several languages

Every text is a map `{ en, cs, uk }`: the English text, the Czech text and the Ukrainian text, each
1 to 200 characters. English is the primary language and the fallback of the others. The built-in
scenarios have all three languages in every text. A file you upload needs only one: a text without
`en` gets the Czech text, else the Ukrainian text, as its English text, and a language that a text
does not have shows the English text. A text that has no language at all is a problem. No other
language key is allowed.

<!-- scenario-format:begin (generated by pnpm data:gen) -->

## Reference

The tables are written from the schema that the import checks, the rhythm catalogue and the limits of the import, so they always match them.

### Top level

The whole file: one map with the story of one patient.

| Field              | Type         | Required                 | Values and limits                                                                                                                                              |
| ------------------ | ------------ | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schemaVersion`    | number       | required                 | exactly `1`                                                                                                                                                    |
| `id`               | text         | required                 | pattern `^[a-z][a-z0-9-]*$`, at most 64 characters; the import ignores it and gives the scenario its own id, so an uploaded file may leave it out              |
| `version`          | whole number | required                 | 1 to 999999; raise it when a phase, a task or a transition is added, removed or moved                                                                          |
| `title`            | text         | required                 | see [Text](#text)                                                                                                                                              |
| `summary`          | text         | required                 | see [Text](#text)                                                                                                                                              |
| `briefing`         | text         | required                 | see [Text](#text)                                                                                                                                              |
| `category`         | text         | required                 | one of `arrest`, `rhythm`, `postRosc`, `trauma`, `child`, `newborn`, `breathing`, `neuro`; the filter of the list of scenarios                                 |
| `patientGroup`     | text         | required                 | one of `adult`, `child`, `newborn`                                                                                                                             |
| `patient`          | map          | required                 | see [Patient](#patient)                                                                                                                                        |
| `clock`            | text         | required                 | see [Text](#text); the name of the scenario clock, for example `since the collapse`                                                                            |
| `transitionMode`   | text         | optional, default `auto` | one of `auto`, `ask`; `auto` starts a transition that holds after a few seconds unless the instructor cancels it, `ask` waits for the instructor to confirm it |
| `estimatedMinutes` | whole number | required                 | 1 to 120; shown in the list of scenarios                                                                                                                       |
| `keyTasks`         | list         | required                 | 0 to 4 items; each: pattern `^[a-z][a-z0-9-]*$`, at most 64 characters; ids of tasks of the scenario; the debriefing shows them as tiles                       |
| `phases`           | list         | required                 | 1 to 20 items; each: see [Phase](#phase); the first phase is where the scenario starts; a phase without transitions ends it                                    |
| `extraTasks`       | list         | required                 | 0 to 4 items; each: see [Extra-task group](#extra-task-group)                                                                                                  |

### Patient

The patient of the whole scenario.

| Field      | Type   | Required | Values and limits                                                         |
| ---------- | ------ | -------- | ------------------------------------------------------------------------- |
| `sex`      | text   | required | one of `male`, `female`                                                   |
| `ageYears` | number | required | 0 to 120; decimals are allowed for infants                                |
| `weightKg` | number | required | 0.5 to 250; the energy of a `minEnergyJPerKg` matcher is multiplied by it |
| `history`  | text   | optional | see [Text](#text)                                                         |

### Phase

One phase of the story: the state of the patient, the tasks of the team and the ways on.

| Field           | Type          | Required | Values and limits                                                                                     |
| --------------- | ------------- | -------- | ----------------------------------------------------------------------------------------------------- |
| `id`            | text          | required | pattern `^[a-z][a-z0-9-]*$`, at most 64 characters; unique among the phases and the extra-task groups |
| `title`         | text          | required | see [Text](#text)                                                                                     |
| `description`   | text          | required | see [Text](#text)                                                                                     |
| `patient`       | map           | required | see [Phase patient](#phase-patient)                                                                   |
| `tasks`         | list          | required | 0 to 8 items; each: see [Task](#task)                                                                 |
| `transitions`   | list          | required | 0 to 6 items; each: see [Transition](#transition)                                                     |
| `deterioration` | true or false | optional | true or false; marks a phase of a branch in which the patient gets worse (shown red)                  |
| `findings`      | list          | optional | 0 to 12 items; each: see [Finding](#finding); checked, but not shown anywhere yet                     |

### Phase patient

What the patient is like when the phase starts; the values apply at once.

| Field          | Type   | Required | Values and limits                                                                                                                        |
| -------------- | ------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `rhythmId`     | text   | required | pattern `^[a-z][a-z0-9-]*$`, at most 64 characters; one of the rhythm ids below                                                          |
| `rateBpm`      | number | optional | 0 to 300; beats per minute; the default rate of the rhythm when left out                                                                 |
| `vitals`       | map    | optional | see [Vitals](#vitals); the vitals the phase sets; the vitals it leaves out come from the rhythm, or from `hemodynamics` when that is set |
| `hemodynamics` | text   | optional | one of `stable`, `unstable`; also sets the vitals of a stable or an unstable patient                                                     |
| `pacedVitals`  | map    | optional | see [Paced vitals](#paced-vitals); the vitals the patient has while pacing captures the heart                                            |

### Task

A task of the team in a phase; it becomes an item of the evaluation.

| Field        | Type         | Required | Values and limits                                                                                          |
| ------------ | ------------ | -------- | ---------------------------------------------------------------------------------------------------------- |
| `id`         | text         | required | pattern `^[a-z][a-z0-9-]*$`, at most 64 characters; unique among all tasks of the scenario                 |
| `label`      | text         | required | see [Text](#text)                                                                                          |
| `auto`       | map          | optional | see [Matcher](#matcher); ticks the task by itself when the action happens                                  |
| `note`       | text         | optional | see [Text](#text); a second line under the label, for example what the action should change in the patient |
| `deadlineMs` | whole number | optional | 1000 to 3600000; milliseconds from the entry of the phase; a task met later is late                        |

### Extra-task group

A group of tasks that belong to no phase, for example communication.

| Field   | Type | Required | Values and limits                                                                                     |
| ------- | ---- | -------- | ----------------------------------------------------------------------------------------------------- |
| `id`    | text | required | pattern `^[a-z][a-z0-9-]*$`, at most 64 characters; unique among the phases and the extra-task groups |
| `title` | text | required | see [Text](#text)                                                                                     |
| `tasks` | list | required | 1 to 8 items; each: see [Extra task](#extra-task)                                                     |

### Extra task

A task of an extra-task group; like a task of a phase, but with no deadline.

| Field   | Type | Required | Values and limits                                                                          |
| ------- | ---- | -------- | ------------------------------------------------------------------------------------------ |
| `id`    | text | required | pattern `^[a-z][a-z0-9-]*$`, at most 64 characters; unique among all tasks of the scenario |
| `label` | text | required | see [Text](#text)                                                                          |
| `auto`  | map  | optional | see [Matcher](#matcher); ticks the task by itself when the action happens                  |
| `note`  | text | optional | see [Text](#text)                                                                          |

### Transition

A way from a phase to a later phase; `source` says what starts it and `condition` holds the details. The field `source` decides which of these maps it is:

- [Transition with source monitor](#transition-with-source-monitor)
- [Transition with source task](#transition-with-source-task)
- [Transition with source patient](#transition-with-source-patient)
- [Transition with source time](#transition-with-source-time)
- [Transition with source instructor](#transition-with-source-instructor)

#### Transition with source monitor

| Field           | Type          | Required | Values and limits                                                                                                                 |
| --------------- | ------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `to`            | text          | required | pattern `^[a-z][a-z0-9-]*$`, at most 64 characters; the id of a later phase of the file, never the phase itself or an earlier one |
| `label`         | text          | required | see [Text](#text)                                                                                                                 |
| `deterioration` | true or false | optional | true or false; marks a transition after which the patient gets worse (shown red)                                                  |
| `source`        | text          | required | exactly `monitor`                                                                                                                 |
| `condition`     | map           | required | see [Matcher](#matcher)                                                                                                           |

#### Transition with source task

| Field           | Type          | Required | Values and limits                                                                                                                 |
| --------------- | ------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `to`            | text          | required | pattern `^[a-z][a-z0-9-]*$`, at most 64 characters; the id of a later phase of the file, never the phase itself or an earlier one |
| `label`         | text          | required | see [Text](#text)                                                                                                                 |
| `deterioration` | true or false | optional | true or false; marks a transition after which the patient gets worse (shown red)                                                  |
| `source`        | text          | required | exactly `task`                                                                                                                    |
| `condition`     | map           | required | see [Task condition](#task-condition)                                                                                             |

#### Transition with source patient

| Field           | Type          | Required | Values and limits                                                                                                                 |
| --------------- | ------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `to`            | text          | required | pattern `^[a-z][a-z0-9-]*$`, at most 64 characters; the id of a later phase of the file, never the phase itself or an earlier one |
| `label`         | text          | required | see [Text](#text)                                                                                                                 |
| `deterioration` | true or false | optional | true or false; marks a transition after which the patient gets worse (shown red)                                                  |
| `source`        | text          | required | exactly `patient`                                                                                                                 |
| `condition`     | map           | required | see [Patient condition](#patient-condition)                                                                                       |

#### Transition with source time

| Field           | Type          | Required | Values and limits                                                                                                                 |
| --------------- | ------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `to`            | text          | required | pattern `^[a-z][a-z0-9-]*$`, at most 64 characters; the id of a later phase of the file, never the phase itself or an earlier one |
| `label`         | text          | required | see [Text](#text)                                                                                                                 |
| `deterioration` | true or false | optional | true or false; marks a transition after which the patient gets worse (shown red)                                                  |
| `source`        | text          | required | exactly `time`                                                                                                                    |
| `condition`     | map           | required | see [Time condition](#time-condition)                                                                                             |

#### Transition with source instructor

| Field           | Type          | Required               | Values and limits                                                                                                                 |
| --------------- | ------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `to`            | text          | required               | pattern `^[a-z][a-z0-9-]*$`, at most 64 characters; the id of a later phase of the file, never the phase itself or an earlier one |
| `label`         | text          | required               | see [Text](#text)                                                                                                                 |
| `deterioration` | true or false | optional               | true or false; marks a transition after which the patient gets worse (shown red)                                                  |
| `source`        | text          | required               | exactly `instructor`                                                                                                              |
| `condition`     | map           | optional, default `{}` | an empty map `{}`                                                                                                                 |

### Matcher

An action of the device that a task or a transition with source `monitor` waits for; `type` says which. The field `type` decides which of these maps it is:

- [Matcher with type defibrillate](#matcher-with-type-defibrillate)
- [Matcher with type syncChanged](#matcher-with-type-syncchanged)
- [Matcher with type pacingCaptured](#matcher-with-type-pacingcaptured)
- [Matcher with type twelveLeadAcquired](#matcher-with-type-twelveleadacquired)
- [Matcher with type analysisStarted](#matcher-with-type-analysisstarted)

#### Matcher with type defibrillate

| Field             | Type          | Required | Values and limits                                                                                        |
| ----------------- | ------------- | -------- | -------------------------------------------------------------------------------------------------------- |
| `type`            | text          | required | exactly `defibrillate`                                                                                   |
| `minEnergyJ`      | number        | optional | 1 to 360; joules; the shock must have at least this energy                                               |
| `minEnergyJPerKg` | number        | optional | above 0, at most 10; joules per kilogram of `patient.weightKg`; the shock must have at least this energy |
| `synchronized`    | true or false | optional | true or false; `true` for a synchronised shock, `false` for an unsynchronised one                        |

Rules:

- A shock matcher has one energy field at most.

#### Matcher with type syncChanged

| Field  | Type          | Required | Values and limits                                                               |
| ------ | ------------- | -------- | ------------------------------------------------------------------------------- |
| `type` | text          | required | exactly `syncChanged`                                                           |
| `on`   | true or false | required | true or false; `true` when Sync is switched on, `false` when it is switched off |

#### Matcher with type pacingCaptured

| Field  | Type | Required | Values and limits        |
| ------ | ---- | -------- | ------------------------ |
| `type` | text | required | exactly `pacingCaptured` |

#### Matcher with type twelveLeadAcquired

| Field  | Type | Required | Values and limits            |
| ------ | ---- | -------- | ---------------------------- |
| `type` | text | required | exactly `twelveLeadAcquired` |

#### Matcher with type analysisStarted

| Field  | Type | Required | Values and limits         |
| ------ | ---- | -------- | ------------------------- |
| `type` | text | required | exactly `analysisStarted` |

### Task condition

The `condition` of a transition with source `task`.

| Field   | Type         | Required | Values and limits                                                                                                                                                  |
| ------- | ------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `tasks` | text or list | required | exactly `all`; or 1 to 8 items; each: pattern `^[a-z][a-z0-9-]*$`, at most 64 characters; `all` is every task of the phase; otherwise ids of tasks of the scenario |
| `needs` | list         | optional | 1 to 8 items; each: pattern `^[a-z][a-z0-9-]*$`, at most 64 characters; ids of tasks of the scenario that must also be met, in any phase                           |

### Patient condition

The `condition` of a transition with source `patient`.

| Field   | Type         | Required | Values and limits                                           |
| ------- | ------------ | -------- | ----------------------------------------------------------- |
| `vital` | text         | required | 1 to 32 characters; one of the vitals below                 |
| `below` | number       | optional | the vital is below this value (use this or `above`)         |
| `above` | number       | optional | the vital is above this value (use this or `below`)         |
| `forMs` | whole number | required | 0 to 3600000; milliseconds the vital stays beyond the bound |

Rules:

- A patient condition has exactly one of below and above.

### Time condition

The `condition` of a transition with source `time`.

| Field     | Type         | Required | Values and limits                                      |
| --------- | ------------ | -------- | ------------------------------------------------------ |
| `afterMs` | whole number | required | 0 to 3600000; milliseconds from the entry of the phase |

### Finding

Something the team could examine in a phase.

| Field   | Type | Required | Values and limits |
| ------- | ---- | -------- | ----------------- |
| `label` | text | required | see [Text](#text) |
| `value` | text | required | see [Text](#text) |

### Text

A short text in one or more languages; every text of the file has this form.

| Field | Type | Required | Values and limits                                                                                                   |
| ----- | ---- | -------- | ------------------------------------------------------------------------------------------------------------------- |
| `en`  | text | required | 1 to 200 characters; an uploaded file may leave it out when it has `cs` or `uk`; the import then copies one of them |
| `cs`  | text | optional | 1 to 200 characters                                                                                                 |
| `uk`  | text | optional | 1 to 200 characters                                                                                                 |

### Vitals

The numeric vitals of the patient; every one is optional.

| Field            | Type   | Required | Values and limits                                       |
| ---------------- | ------ | -------- | ------------------------------------------------------- |
| `hr`             | number | optional | 0 to 300; heart rate, beats per minute                  |
| `spo2`           | number | optional | 0 to 100; peripheral oxygen saturation, percent         |
| `systolic`       | number | optional | 0 to 250; systolic blood pressure, mmHg                 |
| `diastolic`      | number | optional | 0 to 150; diastolic blood pressure, mmHg                |
| `mean`           | number | optional | 0 to 250; mean arterial pressure, mmHg                  |
| `etco2`          | number | optional | 0 to 100; end-tidal CO2, mmHg                           |
| `rr`             | number | optional | 0 to 60; respiratory rate, breaths per minute           |
| `temperatureC`   | number | optional | 20 to 45; body temperature, degrees Celsius             |
| `perfusionIndex` | number | optional | 0 to 20; perfusion index of the pulse oximeter, percent |
| `cohb`           | number | optional | 0 to 100; carboxyhaemoglobin, percent                   |
| `methb`          | number | optional | 0 to 100; methaemoglobin, percent                       |

### Paced vitals

The vitals of a patient whose paced beats give a pulse; all three are required.

| Field       | Type   | Required | Values and limits                               |
| ----------- | ------ | -------- | ----------------------------------------------- |
| `systolic`  | number | required | 0 to 250; systolic blood pressure, mmHg         |
| `diastolic` | number | required | 0 to 150; diastolic blood pressure, mmHg        |
| `spo2`      | number | required | 0 to 100; peripheral oxygen saturation, percent |

### Rhythm ids

The `rhythmId` of a phase is one of these ids. Pulse says whether the rhythm gives a pulse; the default rate is the rate of the rhythm when `rateBpm` is left out.

| Id                          | Name                                                      | Pulse | Default rate (beats per minute) |
| --------------------------- | --------------------------------------------------------- | ----- | ------------------------------- |
| `sinus`                     | Sinus rhythm                                              | yes   | 80                              |
| `sinus-bradycardia`         | Sinus bradycardia                                         | yes   | 50                              |
| `sinus-tachycardia`         | Sinus tachycardia                                         | yes   | 120                             |
| `atrial-fibrillation`       | Atrial fibrillation                                       | yes   | 110                             |
| `atrial-flutter`            | Atrial flutter                                            | yes   | 150                             |
| `svt`                       | Supraventricular tachycardia                              | yes   | 180                             |
| `junctional`                | Junctional rhythm                                         | yes   | 50                              |
| `vt-pulse`                  | Ventricular tachycardia (with pulse)                      | yes   | 150                             |
| `vt-pulseless`              | Ventricular tachycardia (pulseless)                       | no    | 180                             |
| `polymorphic-vt`            | Polymorphic ventricular tachycardia (torsades de pointes) | no    | 220                             |
| `vf`                        | Ventricular fibrillation                                  | no    | 300                             |
| `vf-coarse`                 | Ventricular fibrillation (coarse)                         | no    | 300                             |
| `vf-fine`                   | Ventricular fibrillation (fine)                           | no    | 300                             |
| `idioventricular`           | Idioventricular rhythm                                    | yes   | 30                              |
| `bundle-branch-block`       | Left bundle branch block                                  | yes   | 80                              |
| `right-bundle-branch-block` | Right bundle branch block                                 | yes   | 80                              |
| `av-block-1`                | First-degree AV block                                     | yes   | 80                              |
| `av-block-2-mobitz-1`       | Second-degree AV block, Mobitz I (Wenckebach)             | yes   | 60                              |
| `av-block-2-mobitz-2`       | Second-degree AV block, Mobitz II                         | yes   | 60                              |
| `av-block-3`                | Third-degree AV block                                     | yes   | 40                              |
| `asystole`                  | Asystole                                                  | no    | none                            |
| `pea`                       | Pulseless electrical activity                             | no    | 80                              |
| `paced`                     | Paced rhythm                                              | yes   | 60                              |

### Limits outside the tables

These limits belong to the whole file or to the upload, so the tables above cannot show them.

| Limit                   | Value   | Applies to                                                                       |
| ----------------------- | ------- | -------------------------------------------------------------------------------- |
| Tasks in the file       | 160     | the tasks of all phases and all extra-task groups together                       |
| Size of the file        | 256 KiB | the text of an uploaded file in UTF-8                                            |
| Tokens of the YAML text | 30000   | words, indentations, line ends and indicators of an uploaded file                |
| Nesting                 | 32      | open collections and values at one place of an uploaded file                     |
| Items in a list         | 50      | every list of an uploaded file, before the limits of the tables apply            |
| Problems listed         | 20      | the answer to an upload and the output of the check command; the rest is counted |

## Minimal example

The smallest file the upload accepts: one language, one phase and no transitions. The id is ignored by the upload.

```yaml
# The smallest scenario that can be imported into a training: Czech only, one phase, no tasks of
# the patient's own. Import it in the setup of a training (see "Import into a training" in
# docs/architecture/scenarios.md). The `id` is ignored; the server gives the import its own id.
schemaVersion: 1
id: minimal-example
version: 1
title: { cs: "Ukázkový scénář" }
summary: { cs: "Jedna fáze, jeden pacient a dva úkoly. Slouží jako vzor souboru pro import." }
briefing:
  { cs: "Muž kolem 60 let sedí na lavičce a stěžuje si na tlak na hrudi. Tým je u něj první." }
category: rhythm
patientGroup: adult
patient:
  sex: male
  ageYears: 60
  weightKg: 80
clock: { cs: "od příjezdu" }
estimatedMinutes: 10
keyTasks: []
phases:
  - id: assessment
    title: { cs: "Vyšetření pacienta" }
    description:
      {
        cs: "Pacient je při vědomí, dýchá a má hmatný pulz. Instruktor nechá tým pacienta vyšetřit postupem ABCDE.",
      }
    patient:
      rhythmId: sinus
      rateBpm: 80
      vitals: { spo2: 97, systolic: 125, diastolic: 80, rr: 14, etco2: 38 }
    tasks:
      - id: abcde
        label: { cs: "Vyšetřit pacienta postupem ABCDE" }
      - id: ecg
        label: { cs: "Připojit monitor a zhodnotit rytmus" }
    transitions: []
extraTasks: []
```

## Full example

A file that uses every field, every kind of transition and every matcher, in three languages.

```yaml
# A scenario that uses every field of the format, in English, Czech and Ukrainian: a slow heart that
# is paced, or gets worse into a fast heart with a pulse and then into cardiac arrest. Every kind of
# transition and every matcher occurs. The teaching content is invented for the example.
schemaVersion: 1
id: full-example
version: 1
title:
  en: Bradycardia that gets worse
  cs: Bradykardie, která se zhoršuje
  uk: "Брадикардія, що погіршується"
summary:
  en: A man with a slow heart rate is paced. If the team is slow, he gets a fast rhythm with a pulse, then arrests; a shock restores a rhythm with a pulse.
  cs: Muž s pomalou srdeční frekvencí dostane stimulaci. Když tým váhá, přejde do rychlého rytmu s pulzem a pak do zástavy; výboj obnoví rytmus s pulzem.
  uk: "Чоловіка з повільним серцевим ритмом стимулюють. Якщо команда забарилася, виникає швидкий ритм із пульсом, потім зупинка; розряд відновлює ритм із пульсом."
briefing:
  en: A man of about 70 is dizzy and pale at home. You arrive with a monitor and a defibrillator.
  cs: Muž kolem 70 let je doma bledý a točí se mu hlava. Přijíždíte s monitorem a defibrilátorem.
  uk: "Чоловік близько 70 років удома блідий, у нього паморочиться голова. Ви прибуваєте з монітором і дефібрилятором."
category: rhythm
patientGroup: adult
patient:
  sex: male
  ageYears: 68
  weightKg: 82
  history:
    en: Hypertension, a beta-blocker for years, tiredness for a week.
    cs: Hypertenze, betablokátor řadu let, týden únava.
    uk: "Гіпертензія, бета-блокатор багато років, тиждень утоми."
clock:
  en: since arrival
  cs: od příjezdu
  uk: "від моменту прибуття"
transitionMode: ask
estimatedMinutes: 20
keyTasks: [start-pacing, synchronised-shock, first-shock]
phases:
  - id: bradycardia
    title:
      en: Slow heart rate
      cs: Pomalá srdeční frekvence
      uk: "Повільний серцевий ритм"
    description:
      en: Awake, pale and clammy, a complete heart block at 35 per minute. The team examines him and starts pacing.
      cs: Při vědomí, bledý a opocený, úplná blokáda 35 za minutu. Tým ho vyšetří a zahájí stimulaci.
      uk: "При свідомості, блідий і спітнілий, повна АВ-блокада 35 за хвилину. Команда обстежує його й починає стимуляцію."
    patient:
      rhythmId: av-block-3
      rateBpm: 35
      vitals:
        hr: 35
        spo2: 90
        systolic: 78
        diastolic: 44
        mean: 55
        etco2: 34
        rr: 22
        temperatureC: 36.2
        perfusionIndex: 1.2
        cohb: 1.5
        methb: 0.6
      hemodynamics: unstable
      pacedVitals:
        systolic: 104
        diastolic: 62
        spo2: 95
    tasks:
      - id: assess-abcde
        label:
          en: Assess the patient with ABCDE
          cs: Vyšetřit pacienta postupem ABCDE
          uk: "Обстежити пацієнта за схемою ABCDE"
        note:
          en: Skin, pulse and blood pressure are in the findings.
          cs: Kůže, pulz a tlak jsou v nálezech.
          uk: "Шкіра, пульс і тиск наведені в знахідках."
        deadlineMs: 60000
      - id: acquire-12-lead
        label:
          en: Record a 12-lead ECG
          cs: Zaznamenat 12svodové EKG
          uk: "Записати 12-канальну ЕКГ"
        auto:
          type: twelveLeadAcquired
        deadlineMs: 180000
      - id: start-pacing
        label:
          en: Start pacing and reach capture
          cs: Zahájit stimulaci a dosáhnout záchytu
          uk: "Почати стимуляцію й досягти захоплення"
        auto:
          type: pacingCaptured
        deadlineMs: 300000
    transitions:
      - source: monitor
        to: paced
        label:
          en: Pacing captures the heart
          cs: Stimulace zachytí srdce
          uk: "Стимуляція захоплює серце"
        condition:
          type: pacingCaptured
      - source: task
        to: paced
        label:
          en: All tasks done and the team leader named
          cs: Všechny úkoly splněny a vedoucí týmu určen
          uk: "Усі завдання виконано, лідера команди визначено"
        condition:
          tasks: all
          needs: [team-leader]
      - source: patient
        to: vt-with-pulse
        deterioration: true
        label:
          en: SpO2 below 85 % for 2 minutes
          cs: SpO2 pod 85 % po dobu 2 minut
          uk: "SpO2 нижче 85 % протягом 2 хвилин"
        condition:
          vital: spo2
          below: 85
          forMs: 120000
      - source: time
        to: vt-with-pulse
        deterioration: true
        label:
          en: 10 minutes in this phase
          cs: 10 minut v této fázi
          uk: "10 хвилин у цій фазі"
        condition:
          afterMs: 600000
      - source: instructor
        to: paced
        label:
          en: The instructor lets pacing capture
          cs: Instruktor nechá stimulaci zachytit
          uk: "Інструктор дозволяє стимуляції захопити серце"
        condition: {}
    findings:
      - label:
          en: Skin
          cs: Kůže
          uk: "Шкіра"
        value:
          en: Pale and clammy
          cs: Bledá a opocená
          uk: "Бліда й волога"
  - id: paced
    title:
      en: Paced and stable
      cs: Stimulovaný a stabilní
      uk: "Стимульований і стабільний"
    description:
      en: Pacing captures the heart and the pressure rises. The team checks capture and records an ECG.
      cs: Stimulace zachytává srdce a tlak stoupá. Tým ověří záchyt a zaznamená EKG.
      uk: "Стимуляція захоплює серце, тиск зростає. Команда перевіряє захоплення й записує ЕКГ."
    patient:
      rhythmId: paced
      rateBpm: 70
      vitals:
        spo2: 96
        systolic: 110
        diastolic: 68
        rr: 16
        etco2: 36
      hemodynamics: stable
    tasks:
      - id: check-capture
        label:
          en: Check the pulse for every paced beat
          cs: Ověřit pulz při každém stimulovaném stahu
          uk: "Перевірити пульс на кожне стимульоване скорочення"
    transitions:
      - source: monitor
        to: handover
        label:
          en: A 12-lead ECG is recorded
          cs: 12svodové EKG je zaznamenáno
          uk: "12-канальну ЕКГ записано"
        condition:
          type: twelveLeadAcquired
      - source: instructor
        to: handover
        label:
          en: The instructor hands the patient over
          cs: Instruktor předá pacienta
          uk: "Інструктор передає пацієнта"
        condition: {}
  - id: vt-with-pulse
    title:
      en: Fast rhythm with a pulse
      cs: Rychlý rytmus s pulzem
      uk: "Швидкий ритм із пульсом"
    description:
      en: The rhythm becomes a ventricular tachycardia with a pulse and low pressure. The team prepares a synchronised shock.
      cs: Rytmus přejde do komorové tachykardie s pulzem a nízkým tlakem. Tým připraví synchronizovaný výboj.
      uk: "Ритм переходить у шлуночкову тахікардію з пульсом і низьким тиском. Команда готує синхронізований розряд."
    patient:
      rhythmId: vt-pulse
      rateBpm: 170
      vitals:
        spo2: 91
        systolic: 80
        diastolic: 50
        rr: 24
        etco2: 30
      hemodynamics: unstable
    tasks:
      - id: sync-on
        label:
          en: Switch Sync on
          cs: Zapnout Sync
          uk: "Увімкнути Sync"
        auto:
          type: syncChanged
          on: true
        deadlineMs: 60000
      - id: synchronised-shock
        label:
          en: Give a synchronised shock of at least 100 J
          cs: Podat synchronizovaný výboj nejméně 100 J
          uk: "Подати синхронізований розряд не менше 100 Дж"
        auto:
          type: defibrillate
          minEnergyJ: 100
          synchronized: true
      - id: check-pulse
        label:
          en: Check the pulse before the shock
          cs: Zkontrolovat pulz před výbojem
          uk: "Перевірити пульс перед розрядом"
    transitions:
      - source: monitor
        to: vt-ready
        label:
          en: Sync is on
          cs: Sync je zapnutý
          uk: "Sync увімкнено"
        condition:
          type: syncChanged
          on: true
      - source: task
        to: cardiac-arrest
        deterioration: true
        label:
          en: The pulse check finds no pulse
          cs: Kontrola pulzu pulz nenajde
          uk: "Перевірка пульсу не знаходить пульсу"
        condition:
          tasks: [check-pulse]
      - source: instructor
        to: cardiac-arrest
        deterioration: true
        label:
          en: The instructor lets the rhythm degenerate
          cs: Instruktor nechá rytmus přejít do fibrilace
          uk: "Інструктор дозволяє ритму перейти у фібриляцію"
        condition: {}
    deterioration: true
  - id: vt-ready
    title:
      en: Ready for the shock
      cs: Připraven na výboj
      uk: "Готовий до розряду"
    description:
      en: Sync is on. A synchronised shock restores a rhythm with a pulse; a shock without Sync starts fibrillation.
      cs: Sync je zapnutý. Synchronizovaný výboj obnoví rytmus s pulzem; výboj bez Sync vyvolá fibrilaci.
      uk: "Sync увімкнено. Синхронізований розряд відновлює ритм із пульсом; розряд без Sync викликає фібриляцію."
    patient:
      rhythmId: vt-pulse
      rateBpm: 170
      hemodynamics: unstable
    tasks: []
    transitions:
      - source: monitor
        to: rosc
        label:
          en: Synchronised shock of at least 100 J
          cs: Synchronizovaný výboj nejméně 100 J
          uk: "Синхронізований розряд не менше 100 Дж"
        condition:
          type: defibrillate
          minEnergyJ: 100
          synchronized: true
      - source: monitor
        to: cardiac-arrest
        deterioration: true
        label:
          en: Shock without Sync
          cs: Výboj bez Sync
          uk: "Розряд без Sync"
        condition:
          type: defibrillate
          minEnergyJPerKg: 2
          synchronized: false
      - source: instructor
        to: rosc
        label:
          en: The instructor restores the rhythm
          cs: Instruktor obnoví rytmus
          uk: "Інструктор відновлює ритм"
        condition: {}
    deterioration: true
  - id: cardiac-arrest
    title:
      en: Cardiac arrest
      cs: Zástava oběhu
      uk: "Зупинка кровообігу"
    description:
      en: The patient is unconscious and has no pulse; the monitor shows ventricular fibrillation. The team starts CPR and an analysis.
      cs: Pacient je v bezvědomí bez pulzu; na monitoru je fibrilace komor. Tým zahájí resuscitaci a analýzu.
      uk: "Пацієнт без свідомості й без пульсу; на моніторі фібриляція шлуночків. Команда починає СЛР й аналіз."
    patient:
      rhythmId: vf-coarse
    tasks:
      - id: start-analysis
        label:
          en: Start a rhythm analysis
          cs: Zahájit analýzu rytmu
          uk: "Розпочати аналіз ритму"
        auto:
          type: analysisStarted
        deadlineMs: 120000
    transitions:
      - source: monitor
        to: shock-advised
        label:
          en: The analysis starts
          cs: Analýza začne
          uk: "Аналіз починається"
        condition:
          type: analysisStarted
      - source: instructor
        to: shock-advised
        label:
          en: The instructor moves on
          cs: Instruktor pokračuje
          uk: "Інструктор переходить далі"
        condition: {}
    deterioration: true
  - id: shock-advised
    title:
      en: Shock advised
      cs: Výboj doporučen
      uk: "Розряд рекомендовано"
    description:
      en: The analysis advises a shock. The team gives it and goes on with CPR.
      cs: Analýza doporučuje výboj. Tým ho podá a pokračuje v resuscitaci.
      uk: "Аналіз рекомендує розряд. Команда подає його й продовжує СЛР."
    patient:
      rhythmId: vf-coarse
    tasks:
      - id: first-shock
        label:
          en: Give a shock of at least 2 J per kilogram
          cs: Podat výboj nejméně 2 J na kilogram
          uk: "Подати розряд не менше 2 Дж на кілограм"
        auto:
          type: defibrillate
          minEnergyJPerKg: 2
        deadlineMs: 120000
    transitions:
      - source: monitor
        to: rosc
        label:
          en: A shock of at least 150 J
          cs: Výboj nejméně 150 J
          uk: "Розряд не менше 150 Дж"
        condition:
          type: defibrillate
          minEnergyJ: 150
      - source: patient
        to: rosc
        label:
          en: EtCO2 above 35 for 10 seconds
          cs: EtCO2 nad 35 po dobu 10 sekund
          uk: "EtCO2 вище 35 протягом 10 секунд"
        condition:
          vital: etco2
          above: 35
          forMs: 10000
      - source: instructor
        to: rosc
        label:
          en: The instructor restores the pulse
          cs: Instruktor obnoví pulz
          uk: "Інструктор відновлює пульс"
        condition: {}
    deterioration: true
  - id: rosc
    title:
      en: Pulse restored
      cs: Obnovený pulz
      uk: "Пульс відновлено"
    description:
      en: The patient has a rhythm with a pulse. The team checks the ECG and prepares the handover.
      cs: Pacient má rytmus s pulzem. Tým zkontroluje EKG a připraví předání.
      uk: "У пацієнта ритм із пульсом. Команда перевіряє ЕКГ і готує передачу."
    patient:
      rhythmId: sinus
      rateBpm: 90
      vitals:
        spo2: 94
        systolic: 100
        diastolic: 60
        rr: 18
        etco2: 38
    tasks:
      - id: check-rhythm
        label:
          en: Check the rhythm and the pressure
          cs: Zkontrolovat rytmus a tlak
          uk: "Перевірити ритм і тиск"
    transitions:
      - source: task
        to: handover
        label:
          en: The rhythm is checked
          cs: Rytmus je zkontrolován
          uk: "Ритм перевірено"
        condition:
          tasks: [check-rhythm]
      - source: instructor
        to: handover
        label:
          en: The instructor hands the patient over
          cs: Instruktor předá pacienta
          uk: "Інструктор передає пацієнта"
        condition: {}
  - id: handover
    title:
      en: Handover
      cs: Předání
      uk: "Передача"
    description:
      en: The patient is stable and goes to hospital. The scenario ends.
      cs: Pacient je stabilní a míří do nemocnice. Scénář končí.
      uk: "Пацієнт стабільний і прямує до лікарні. Сценарій завершено."
    patient:
      rhythmId: sinus
      hemodynamics: stable
    tasks: []
    transitions: []
extraTasks:
  - id: team-work
    title:
      en: Teamwork
      cs: Týmová práce
      uk: "Робота в команді"
    tasks:
      - id: team-leader
        label:
          en: The team leader is named
          cs: Vedoucí týmu je určen
          uk: "Лідера команди визначено"
        note:
          en: Tick it when the leader says who leads.
          cs: Zaškrtněte, když vedoucí řekne, kdo vede.
          uk: "Позначте, коли лідер скаже, хто керує."
  - id: equipment
    title:
      en: Equipment
      cs: Vybavení
      uk: "Обладнання"
    tasks:
      - id: any-12-lead
        label:
          en: A 12-lead ECG was recorded
          cs: 12svodové EKG bylo zaznamenáno
          uk: "12-канальну ЕКГ записано"
        auto:
          type: twelveLeadAcquired
      - id: any-pacing
        label:
          en: Pacing captured the heart
          cs: Stimulace zachytila srdce
          uk: "Стимуляція захопила серце"
        auto:
          type: pacingCaptured
      - id: any-sync
        label:
          en: Sync was switched on
          cs: Sync byl zapnut
          uk: "Sync було ввімкнено"
        auto:
          type: syncChanged
          on: true
      - id: any-analysis
        label:
          en: A rhythm analysis was started
          cs: Analýza rytmu byla zahájena
          uk: "Аналіз ритму було розпочато"
        auto:
          type: analysisStarted
      - id: any-synchronised-shock
        label:
          en: A synchronised shock of at least 100 J was given
          cs: Byl podán synchronizovaný výboj nejméně 100 J
          uk: "Подано синхронізований розряд не менше 100 Дж"
        auto:
          type: defibrillate
          minEnergyJ: 100
          synchronized: true
      - id: any-weight-shock
        label:
          en: A shock of at least 2 J per kilogram was given
          cs: Byl podán výboj nejméně 2 J na kilogram
          uk: "Подано розряд не менше 2 Дж на кілограм"
        auto:
          type: defibrillate
          minEnergyJPerKg: 2
```

<!-- scenario-format:end -->

## Check a file

A file is checked with the rules of the import: the YAML text and its limits, the language rule, and
the validator with the rhythm ids and vital names of the patient model. There are two ways.

**In the app.** Open the setup of a training, choose "Custom scenario" and upload the file (or drop
it on the area). If the file has problems, the app lists them (at most 20, with the line and the
column of a YAML error) and nothing changes. A file without problems is imported into that training
only and selected; the scenario can be changed until the run starts.

**In the repository.** Run `pnpm scenario:check <file>...`. It applies the same rules, reads the
files and writes nothing. Every problem is one line, `<file>:<line>:<column>: <code> at <path>
(<values>)`; the line and the column are there for a YAML error only. A warning has the word
`warning` after the file, and the last line of every file is `valid`, `valid with <n> warnings` or
`invalid`.

```text
my-scenario.yaml:3:1: yaml (yamlCode=BAD_INDENT)
my-scenario.yaml: invalid

other.yaml: unknownRhythm at phases.2.patient.rhythmId (rhythmId=vt-pulses)
other.yaml: invalid
```

The exit code is 0 when every file is valid (warnings are allowed), 1 when a file has problems, and
2 when no file is named or a file is missing, cannot be read or is larger than 256 KiB.

Every code the check can print is explained in the table below. The check looks at the form of the
file, not at its content: whether a rhythm, a dose or an energy suits the patient is not checked, and
the author is responsible for it.

## Validator codes

Every problem and every warning of a file has a code, the dotted path of the place
(`phases.1.transitions.0.to`) and a few values. An error stops the upload; a warning does not. The
upload and `pnpm scenario:check` do not list `deteriorationWithoutRecovery`.

| Code                           | Kind    | What it means                                                                                                                               |
| ------------------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `schema`                       | error   | the file breaks a rule of the tables above (a missing field, a wrong type, a value out of range, an unknown key); `zodCode` says which kind |
| `unknownRhythm`                | error   | a phase names a rhythm id that is not in the table of rhythms                                                                               |
| `unknownVital`                 | error   | a `patient` condition names a vital that is not in the table of vitals                                                                      |
| `duplicatePhaseId`             | error   | two phases share an id                                                                                                                      |
| `duplicateGroupId`             | error   | a group of extra tasks has the id of a phase or of another group                                                                            |
| `duplicateTaskId`              | error   | two tasks share an id anywhere in the file                                                                                                  |
| `unknownPhase`                 | error   | a transition leads to an id that is not a phase                                                                                             |
| `backwardTransition`           | error   | a transition leads to its own phase or to an earlier one                                                                                    |
| `unknownTask`                  | error   | `tasks` or `needs` of a `task` condition names a task the file does not have                                                                |
| `unknownKeyTask`               | error   | `keyTasks` names a task the file does not have                                                                                              |
| `perKgWithoutWeight`           | error   | a per-kilogram energy in a file whose patient has no weight                                                                                 |
| `tooManyTasks`                 | error   | the tasks of the phases and of the extra-task groups together are more than 160                                                             |
| `emptyShockMatcher`            | error   | a `defibrillate` matcher names no energy and no `synchronized`, so it would match every shock                                               |
| `deteriorationWithoutRecovery` | warning | a deteriorating phase with transitions cannot lead to an end that is not a deterioration                                                    |
| `unreachablePhase`             | warning | no chain of transitions from the first phase leads to the phase                                                                             |
| `shadowedTransition`           | warning | a transition is listed after one that needs nothing, so it can never be reached first                                                       |
| `perfusingPhaseWithoutVitals`  | warning | a phase with a pulse sets no `hemodynamics` and leaves out one of `spo2`, `systolic`, `diastolic`, `rr`, `etco2` (`missing` names them)     |

A file that is not valid YAML is refused before any of these with the code `yaml`, the line and the
column of the error; the same happens for a file with more than one document, a custom tag, an
alias, a repeated key in one map, a file that is not a map, an empty file, or a file over a limit of
the table "Limits outside the tables". The values of `zodCode` of a `schema` problem are:

- `invalid_type`: the value has the wrong type, or a required field is missing;
- `unrecognized_keys`: a key that the table of the map does not have;
- `invalid_union`: a value that fits none of the forms it may have (an unknown `source` or `type`, or `tasks` that is neither `all` nor a list);
- `invalid_value`: a value that is not one of the allowed values;
- `too_small` and `too_big`: a number outside its range, or a text or a list that is too short or too long;
- `invalid_format`: an id that does not have the form of an id;
- `custom`: a rule written in words under a table, or a text that has no language at all.

## Generate a scenario with a language model

A chat assistant can write a first version of a scenario file for you. The prompt below tells it
where this page is and what the answer must look like; you add a description of the scenario.

1. Copy the prompt and replace its last line with your description: the patient, the story, the
   phases and what the team should do. Name the language or languages of the texts there.
2. Paste it into a chat assistant that can open web pages. If it cannot open the link, it asks for
   the text of this page: paste it.
3. Save the answer as a `.yaml` file. If the assistant put the file in a Markdown code fence anyway,
   delete the first and the last line of the fence.
4. Check the file as described in "Check a file". If it has problems, give the list to the assistant
   and ask for a corrected file.
5. Read the scenario yourself, with your own protocol at hand. A language model can write a
   plausible scenario that is clinically wrong; OpenResus checks the form of the file, not the
   content, and you are responsible for it.

<!-- scenario-prompt:begin -->

```text
You are helping an instructor write a scenario file for OpenResus, a resuscitation training simulator. A scenario is a YAML file. Its format is described on this page:

https://github.com/david-sykora/openresus/blob/main/docs/scenarios/format.md

Open the page and follow it exactly. If you cannot open the link, do not guess the format: ask me to paste the text of the page, and wait for it.

Answer with exactly one YAML document and nothing else. Write nothing before it and nothing after it: no greeting, no explanation, no Markdown code fence. Use no anchors, no aliases and no tags.

The file must follow these rules:
- Start with `schemaVersion: 1` and give every field that the page marks as required.
- Use a rhythm id only from the section "Rhythm ids" of the page, and a vital name only from the section "Vitals".
- Every text is a map with one key per language. Write the texts in the language or languages named in the description below, and in English only when it names none. Keep every text to at most 200 characters.
- Keep to the limits of the page: at most 20 phases, 8 tasks and 6 transitions in a phase, 4 key tasks, 160 tasks in the file.
- Give every phase, task and group of extra tasks an id of lower-case letters, digits and hyphens that starts with a letter. Ids are unique.
- A transition leads only to a phase that comes later in the file. Make every phase reachable, and give the instructor a transition out of every phase that is not an end.
- A phase whose rhythm has a pulse sets `hemodynamics`, or sets `spo2`, `systolic`, `diastolic`, `rr` and `etco2`.
- Use `auto` and transitions with source `monitor` only for the actions of the device that the page lists.
- Before you answer, check the file against the page once more: every required field, every id you refer to, every limit.

The scenario to write:

<describe the scenario: patient, story, phases, what the team should do>
```

<!-- scenario-prompt:end -->

The folder [`examples/prompt/`](examples/prompt/) holds three answers to this prompt, saved as they
were given: [an adult in ventricular fibrillation](examples/prompt/adult-vf-arrest.yaml)
(English), [a child after a trauma](examples/prompt/child-trauma.yaml) (Czech, energies per
kilogram) and [a bradycardia with pacing](examples/prompt/bradycardia-pacing.yaml) (English, Czech
and Ukrainian). They were written with the prompt exactly as it stands here and pass the check
without a change. A test in the repository fails when the prompt changes, so a changed prompt comes
with new answers. Another assistant, or a later version of the same one, can answer differently, so
check every answer. The content of these answers has not been reviewed clinically.
