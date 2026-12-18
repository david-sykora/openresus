# Scenario library

The 26 built-in scenarios and how to read their pages. Each scenario has a page in [`library/`](library/) with its story, its
sources, the points for a clinical reviewer and every phase with its tasks and transitions.

**Status of the clinical content: a teaching aid that has had no clinical review.** No clinician has reviewed the scenarios;
check them against your local protocol before teaching (SC-OQ-02). The values (energies, doses, targets, times) are written in
our own words after the sources named on each page; they are not a protocol for patient care. Points that the sources did not
settle are in [`open-questions.md`](open-questions.md), and a review by a clinician is welcome.

- The scenarios are the files `scenarios/*.yaml`, turned into `packages/scenario-engine/src/builtin/scenarios.generated.ts` by
  `pnpm data:gen`. The folder has its own [`README`](../../scenarios/README.md).
- The model, the file format, the engine and the authoring guide are in
  [`../architecture/scenarios.md`](../architecture/scenarios.md).

## Scenarios

"Group" is the patient group and "Mode" the transition mode of the scenario.

| Scenario                                                                                 | Czech title                           | File                                   | Group   | Patient            | Phases | Mode | Minutes |
| ---------------------------------------------------------------------------------------- | ------------------------------------- | -------------------------------------- | ------- | ------------------ | ------ | ---- | ------- |
| [ALS adult](library/als-adult.md)                                                        | ALS dospělý                           | `scenarios/als-adult.yaml`             | adult   | M, 62 y, 80 kg     | 9      | auto | 25      |
| [ALS child](library/als-child.md)                                                        | ALS dítě                              | `scenarios/als-child.yaml`             | child   | F, 5 y, 20 kg      | 8      | auto | 25      |
| [Tachycardia with a pulse](library/tachycardia-pulse.md)                                 | Tachykardie s pulzem                  | `scenarios/tachycardia-pulse.yaml`     | adult   | M, 58 y, 85 kg     | 7      | auto | 15      |
| [Traumatic arrest](library/traumatic-arrest.md)                                          | Traumatická zástava                   | `scenarios/traumatic-arrest.yaml`      | adult   | M, 35 y, 75 kg     | 4      | ask  | 20      |
| [Post-ROSC care (adult)](library/post-rosc-adult.md)                                     | Péče po ROSC (dospělý)                | `scenarios/post-rosc-adult.yaml`       | adult   | F, 68 y, 70 kg     | 6      | auto | 15      |
| [Acute coronary syndrome with ST elevation](library/acs-stemi.md)                        | Akutní koronární syndrom se STEMI     | `scenarios/acs-stemi.yaml`             | adult   | M, 58 y, 90 kg     | 7      | auto | 20      |
| [Acute dyspnoea: pulmonary oedema](library/acute-dyspnoea.md)                            | Akutní dušnost: plicní edém           | `scenarios/acute-dyspnoea.yaml`        | adult   | M, 68 y, 90 kg     | 8      | auto | 20      |
| [Anaphylaxis](library/anaphylaxis.md)                                                    | Anafylaxe                             | `scenarios/anaphylaxis.yaml`           | adult   | F, 34 y, 70 kg     | 8      | auto | 20      |
| [Cardiac arrest in pregnancy](library/arrest-pregnancy.md)                               | Zástava v těhotenství                 | `scenarios/arrest-pregnancy.yaml`      | adult   | F, 31 y, 85 kg     | 7      | auto | 25      |
| [Bradycardia and pacing](library/bradycardia-pacing.md)                                  | Bradykardie a stimulace               | `scenarios/bradycardia-pacing.yaml`    | adult   | M, 74 y, 82 kg     | 6      | auto | 20      |
| [Chest trauma with tension pneumothorax](library/chest-trauma.md)                        | Hrudní trauma s tenzním pneumotoraxem | `scenarios/chest-trauma.yaml`          | adult   | M, 42 y, 85 kg     | 7      | auto | 20      |
| [Paediatric trauma](library/child-trauma.md)                                             | Dětské trauma                         | `scenarios/child-trauma.yaml`          | child   | M, 8 y, 26 kg      | 7      | auto | 20      |
| [Drowning](library/drowning.md)                                                          | Tonutí                                | `scenarios/drowning.yaml`              | adult   | M, 22 y, 75 kg     | 7      | auto | 25      |
| [Severe head injury](library/head-injury.md)                                             | Kraniotrauma                          | `scenarios/head-injury.yaml`           | adult   | M, 25 y, 78 kg     | 8      | auto | 20      |
| [Hyperkalaemia](library/hyperkalaemia.md)                                                | Hyperkalémie                          | `scenarios/hyperkalaemia.yaml`         | adult   | M, 61 y, 75 kg     | 7      | auto | 20      |
| [Hypothermic cardiac arrest](library/hypothermic-arrest.md)                              | Zástava při hypotermii                | `scenarios/hypothermic-arrest.yaml`    | adult   | M, 45 y, 78 kg     | 8      | auto | 25      |
| [Newborn life support](library/newborn-life-support.md)                                  | Resuscitace novorozence               | `scenarios/newborn-life-support.yaml`  | newborn | F, newborn, 3.4 kg | 7      | auto | 20      |
| [Opioid poisoning](library/poisoning.md)                                                 | Intoxikace opioidy                    | `scenarios/poisoning.yaml`             | adult   | F, 24 y, 60 kg     | 8      | auto | 20      |
| [Post-ROSC care (child)](library/post-rosc-child.md)                                     | Péče po ROSC (dítě)                   | `scenarios/post-rosc-child.yaml`       | child   | F, 6 y, 22 kg      | 6      | auto | 15      |
| [Cardiac arrest from pulmonary embolism](library/pulmonary-embolism.md)                  | Zástava při plicní embolii            | `scenarios/pulmonary-embolism.yaml`    | adult   | F, 48 y, 72 kg     | 7      | auto | 30      |
| [Seizure with hypoglycaemia](library/seizure-hypoglycaemia.md)                           | Křeče při hypoglykemii                | `scenarios/seizure-hypoglycaemia.yaml` | adult   | M, 45 y, 85 kg     | 9      | auto | 20      |
| [Sepsis with septic shock](library/sepsis.md)                                            | Sepse se septickým šokem              | `scenarios/sepsis.yaml`                | adult   | F, 76 y, 68 kg     | 7      | auto | 20      |
| [Seriously ill child](library/sick-child-abcde.md)                                       | Závažně nemocné dítě                  | `scenarios/sick-child-abcde.yaml`      | child   | M, 1.5 y, 11 kg    | 8      | auto | 20      |
| [Acute stroke](library/stroke.md)                                                        | Cévní mozková příhoda                 | `scenarios/stroke.yaml`                | adult   | M, 71 y, 80 kg     | 9      | auto | 20      |
| [Trauma with massive bleeding](library/trauma-haemorrhage.md)                            | Trauma s masivním krvácením           | `scenarios/trauma-haemorrhage.yaml`    | adult   | M, 29 y, 80 kg     | 7      | auto | 20      |
| [Motorcyclist: multiple trauma with an impaled object](library/motorcycle-impalement.md) | Motocyklista: polytrauma s nabodnutím | `scenarios/motorcycle-impalement.yaml` | adult   | M, 21 y, 50 kg     | 10     | auto | 30      |

## Languages

Every text of every scenario exists in English (`en`, the primary text, written first), in Czech (`cs`) and in Ukrainian (`uk`); see
[ADR 0022](../adr/0022-english-primary-scenario-languages.md). The Ukrainian wording is a provisional translation that no native
clinician has read (SC-OQ-41). Each instructor sees the scenario in the language of the app, and
a change of the language changes the scenario at once. A text of a scenario an author writes outside the built-in set needs only
`en`.

The pages show the English text of the YAML files; the table above also lists the Czech titles.
The Czech and the Ukrainian texts hold the same doses, energies, times and targets: tests compare the numbers of the English text
with the Czech and the Ukrainian one, and another test fails when a text lacks a language.

## Reading a scenario page

**Head.** The table gives the YAML file, the Czech title, the category, the patient group, the patient, the number of phases,
the transition mode and the estimated minutes. In `auto` mode a transition that holds becomes pending for 5 s; in `ask` mode it
waits for a confirmation. "Clock" is the name of the scenario clock, and the key tasks are the tiles of the debriefing.

**Phase.** The heading gives the title and the id of the phase. "(end)" marks a phase without transitions, "(deterioration)" a
red phase, and both together the red end of a branch. The line "Patient:" lists what the phase sets on entry: the rhythm with its
rate, the vitals and, where the phase sets it, the hemodynamic state (`stable` or `unstable`). Where a phase sets both vitals and
a hemodynamic state, its vitals win and only the vitals it leaves out come from the preset of the state (SC-OQ-39).

**Tasks.** A task is an item of the evaluation: its id, its label and, where a task of the phase has one, "Auto" and
"Deadline". "Auto" is the monitor matcher of `auto`: an action of the monitor ticks the task, and the tasks without it are ticked
by hand. A task with `auto` is met by any earlier matching action, not only by one in its own phase, so a repeated action (the
second shock) is a task ticked by hand. A deadline counts from the entry of the phase. A line "Note on" under the table is the
note the instructor sees under the label of that task.

**Transitions.** A transition names its source, the condition that fires it, the phase it leads to and its label. "(deterioration)"
after the target marks a red branch. A time transition counts only the minutes in its phase, and its label says so ("5 minutes in
this phase without ROSC"): it does not know what the team did. The phase is left earlier when its tasks are met, when the device
action of a monitor transition happens or when the instructor fires a transition, which the instructor does as soon as the team has
treated the patient but the tasks that move the phase are not all ticked.

| Source     | Condition                                             |
| ---------- | ----------------------------------------------------- |
| Monitor    | An action of the device                               |
| Task       | The named tasks of the phase, or all of them, are met |
| Patient    | A vital beyond a bound for a time                     |
| Time       | Seconds in the phase                                  |
| Instructor | None: the instructor fires it by hand                 |

**Extra tasks** are not tied to a phase; they are listed in their groups. **Recorded runs and tests**, on the pages that have
the section, names the fixture runs of a good and a struggling team and the test that plays the scenario in the real runtime.
