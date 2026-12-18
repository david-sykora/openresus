# Hyperkalaemia (`hyperkalaemia`)

| File                           | Czech title  | Category | Group   | Patient              | Phases | Mode   | Minutes |
| ------------------------------ | ------------ | -------- | ------- | -------------------- | ------ | ------ | ------- |
| `scenarios/hyperkalaemia.yaml` | Hyperkalémie | `arrest` | `adult` | man, 61 years, 75 kg | 7      | `auto` | 20      |

How to read this page: [`../library.md`](../library.md#reading-a-scenario-page). No clinician has reviewed this scenario;
check it against your local protocol before teaching (SC-OQ-02).

**Story.** Man (61) on haemodialysis, 2 sessions missed, bradycardia 38/min with a wide QRS and peaked T waves. Calcium first, then
insulin-glucose and salbutamol, then a dialysis centre; without calcium PEA.

**Briefing for the team.** You are called to a man on haemodialysis, weak and sick since the morning, who can hardly stand. His wife
says he skipped his last 2 sessions. He is pale, his pulse slow. You arrive with the monitor.

**Clock.** "since arrival". **Key tasks.** `twelve-lead`, `calcium`, `insulin-glucose`, `dialysis-alert`.

## Sources

ERC 2025 guidelines, Cardiac arrest in special circumstances, section "Hyper/hypokalaemia and other electrolyte
disorders" (hyperkalaemia: the at-risk patient, the ECG signs, the order protect the heart, shift potassium, remove potassium; calcium
chloride 10 ml of 10 % IV as a rapid bolus; soluble insulin 10 units with glucose 25 g IV and the glucose infusion when the glucose
before the insulin is below 7 mmol/l; nebulised salbutamol 10 to 20 mg as an adjunct; no routine sodium bicarbonate without cardiac
arrest; in hyperkalaemic cardiac arrest calcium chloride 10 ml of 10 % and sodium bicarbonate 50 mmol through separate lines or with a
flush between; dialysis as the definitive treatment and an option during CPR; ECPR according to local protocols), and the section
"Cardiac arrest in haemodialysis patients". ERC 2025 Adult advanced life support for adrenaline 1 mg as soon as possible and every 3
to 5 minutes in a non-shockable rhythm and for the bradycardia algorithm (atropine, pacing). Own wording.

## For the clinical review

- The catalogue has no hyperkalaemia morphology: the monitor and the 12-lead show `sinus-bradycardia` 38/min with a normal QRS.
  The note of the 12-lead task tells the instructor to say what the ECG would show (wide QRS, tall peaked T waves, flat P waves),
  and the note of the `calcium` task to say that the QRS is narrower; the trace shows only the higher rate of the next phase.
- The calcium label names the calcium chloride dose of the ERC text (10 ml of 10 %) and says "or the equivalent calcium gluconate"
  without a number: the ERC 2025 text names no gluconate dose (a case figure mentions 20 ml of 10 %, older guidance 30 ml
  of 10 %). Open question SC-OQ-20.
- "Give the calcium before any treatment of the bradycardia; atropine or pacing come second" and the reassessment task in the second
  phase follow the order of the hyperkalaemia algorithm (protect the heart first). The labels name no atropine dose; the ERC
  bradycardia algorithm names atropine 500 µg repeated to 3 mg. Judgement call: in a dialysis patient the bradycardia is treated as a
  symptom of the potassium.
- The time transition of 6 minutes in the first phase leading to PEA is a teaching device, not a guideline time; the ERC text says that in severe
  hyperkalaemia an arrhythmia or arrest occurs in 15 % of patients within 6 hours of the presenting ECG.
- The glucose infusion of the ERC algorithm (10 % glucose at 50 ml/h for 5 hours when the glucose before the insulin is below 7
  mmol/l) is shortened in the label to "plan a glucose infusion and repeated checks"; the threshold 7 mmol/l is kept.
- Sodium bicarbonate: the second phase tells the team not to give it routinely while the patient has a pulse (ERC 2025 recommends
  against routine use in non-arrest hyperkalaemia); the PEA phase gives it with the calcium, as the concise ERC text does for
  hyperkalaemic cardiac arrest.
- The oral potassium binder of the ERC algorithm (sodium zirconium cyclosilicate 10 g) is left out as a hospital measure; removal of
  potassium is taught as the dialysis pre-alert.
- The rebound of the potassium after the drugs wear off (ERC: 4 to 6 hours) is in the monitoring label without a number.
- PEA at 30/min is the slow wide rhythm that lost its output; the 10 minutes in the phase without ROSC that lead to asystole keeps the convention of
  `traumatic-arrest`. The ROSC phase after the arrest (`sinus-bradycardia` 55/min, unstable) is reached only by the instructor.
- The phases set their vitals directly (the systolic 88, 100 and 112 of the story) and no `hemodynamics` state. The description says whether the patient is unstable. The vitals a phase sets win over the preset of `hemodynamics`, so the state could be added without changing the numbers.
- Protecting the dialysis access (no cuff or cannula on the shunt arm) is general clinical practice.

## Phases, tasks and transitions

### Bradycardia with ECG changes (`bradycardia-ecg-changes`)

Dialysis patient, 2 sessions missed, weak and nauseated, slow pulse, systolic 88. The 12-lead shows a wide QRS, tall peaked T waves
and flat P waves. Treat as hyperkalaemia, calcium first.

Patient: sinus-bradycardia 38/min, spo2 95, systolic 88, diastolic 52, rr 18, etco2 32.

| Task                               | Label                                                                                                                    | Auto               | Deadline |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------ | -------- |
| `recognise-hyperkalaemia`          | Suspect hyperkalaemia from the history (dialysis, missed sessions, weakness) and the slow wide-complex rhythm            |                    |          |
| `twelve-lead`                      | Acquire a 12-lead ECG                                                                                                    | twelveLeadAcquired | 180 s    |
| `oxygen-access`                    | Oxygen, IV access and a point-of-care potassium if available; monitor the ECG continuously                               |                    |          |
| `calcium`                          | Protect the heart with IV calcium (calcium chloride 10 ml of 10 % as a rapid bolus, or the equivalent calcium gluconate) |                    | 300 s    |
| `calcium-before-bradycardia-drugs` | Give the calcium before any treatment of the bradycardia; atropine or pacing come second                                 |                    |          |

- Note on `twelve-lead`: The trace shows a plain slow rhythm, not the hyperkalaemic changes: tell the team the 12-lead shows a wide QRS, tall peaked T waves and flattened P waves.
- Note on `calcium`: Ticking the task raises the rate; the trace does not show the QRS narrowing, so tell the team the QRS is narrower after the calcium.

| Source     | Condition | To                           | Label                                    |
| ---------- | --------- | ---------------------------- | ---------------------------------------- |
| Task       | `calcium` | `calcium-given`              | Calcium given                            |
| Time       | 360 s     | `pea-arrest` (deterioration) | 6 minutes in this phase: arrest with PEA |
| Instructor |           | `calcium-given`              | QRS narrowed after calcium               |

### Calcium given, QRS narrowing (`calcium-given`)

Calcium narrowed the QRS, rate 52, systolic 100; the protection lasts only a short time. Shift potassium into the cells with
insulin-glucose and nebulised salbutamol; bicarbonate is not routine.

Patient: sinus-bradycardia 52/min, spo2 96, systolic 100, diastolic 60, rr 16, etco2 34.

| Task                        | Label                                                                                                                           | Deadline |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | -------- |
| `glucose-check`             | Measure the blood glucose before the insulin; below 7 mmol/l plan a glucose infusion and repeated checks for late hypoglycaemia |          |
| `insulin-glucose`           | Soluble insulin 10 units with glucose 25 g IV                                                                                   | 300 s    |
| `salbutamol`                | Nebulised salbutamol 10 to 20 mg as an adjunct to the insulin-glucose                                                           |          |
| `bicarbonate-restraint`     | No routine sodium bicarbonate while the patient has a pulse; consider it only with a confirmed severe acidosis                  |          |
| `bradycardia-after-calcium` | Reassess the rhythm after the calcium; atropine or pacing only if the bradycardia with adverse signs persists                   |          |

- Note on `insulin-glucose`: Insulin lowers the potassium for hours and can cause late hypoglycaemia; the glucose is checked again on the way.

| Source     | Condition                       | To           | Label                              |
| ---------- | ------------------------------- | ------------ | ---------------------------------- |
| Task       | `insulin-glucose`, `salbutamol` | `stabilised` | Potassium-lowering treatment given |
| Instructor |                                 | `stabilised` | Patient stabilised                 |

### Stabilised, way to dialysis (`stabilised`)

Rate 72, pressure 112/70, QRS normal. The drugs only shifted the potassium; it must still be removed. Dialysis is definitive;
pre-alert a hospital with dialysis, monitor, watch the glucose.

Patient: sinus 72/min, spo2 97, systolic 112, diastolic 70, rr 16, etco2 36.

| Task                    | Label                                                                                                   | Deadline |
| ----------------------- | ------------------------------------------------------------------------------------------------------- | -------- |
| `dialysis-alert`        | Pre-alert a hospital with dialysis and agree on the destination; dialysis removes the potassium         | 600 s    |
| `continuous-monitoring` | Monitor the ECG continuously during the transport; the potassium can rise again when the drugs wear off |          |
| `repeat-glucose`        | Repeat the blood glucose on the way and treat a hypoglycaemia                                           |          |

| Source     | Condition | To         | Label                     |
| ---------- | --------- | ---------- | ------------------------- |
| Task       | all tasks | `handover` | Transport tasks completed |
| Instructor |           | `handover` | Handover of the patient   |

### PEA (`pea-arrest`) (deterioration)

Without calcium the wide complexes lost their output, PEA at 30/min. CPR, no shock, adrenaline at once, calcium with bicarbonate and
insulin-glucose during CPR; consider dialysis during CPR or ECPR.

Patient: pea 30/min.

| Task                        | Label                                                                                                           |
| --------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `start-cpr-pea`             | Start CPR 30:2, no shock for PEA, adrenaline 1 mg IV or IO at once and every 3 to 5 minutes                     |
| `calcium-in-arrest`         | Calcium chloride 10 ml of 10 % IV and sodium bicarbonate 50 mmol through separate lines or with a flush between |
| `insulin-glucose-in-arrest` | Soluble insulin 10 units with glucose 25 g IV during CPR                                                        |
| `arrest-destination`        | Consider dialysis during CPR or ECPR at a capable centre according to the local protocol                        |

| Source     | Condition | To                         | Label                                    |
| ---------- | --------- | -------------------------- | ---------------------------------------- |
| Time       | 600 s     | `asystole` (deterioration) | 10 minutes in this phase without ROSC    |
| Instructor |           | `rosc-after-arrest`        | Return of spontaneous circulation (ROSC) |

### ROSC, potassium still high (`rosc-after-arrest`)

Calcium and the drugs during CPR restored a slow rhythm with a pulse. The patient is unstable and the potassium is still high.
Continue the treatment and pre-alert intensive care with dialysis.

Patient: sinus-bradycardia 55/min, spo2 94, etco2 36, rr 12, systolic 92, diastolic 56.

| Task                           | Label                                                                                                    |
| ------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `confirm-rosc`                 | Confirm pulse and signs of life, repeat the ECG and watch the QRS width                                  |
| `continue-potassium-treatment` | Continue the potassium-lowering treatment, repeat the calcium if the QRS widens again, check the glucose |
| `icu-dialysis-alert`           | Pre-alert an intensive care unit with dialysis                                                           |

| Source     | Condition | To         | Label                     |
| ---------- | --------- | ---------- | ------------------------- |
| Task       | all tasks | `handover` | Post-ROSC tasks completed |
| Instructor |           | `handover` | Handover of the patient   |

### Handover (`handover`) (end)

The patient has a rhythm with a pulse and is handed over to a hospital with dialysis with a structured report.

Patient: sinus 76/min, spo2 97, systolic 118, diastolic 72, rr 16, etco2 36.

| Task                  | Label                                                                                                                                                          |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `structured-handover` | Hand over in a structured form, with the missed sessions, the ECG changes, the calcium, insulin-glucose and salbutamol with their times and the glucose values |

### Asystole (`asystole`) (end of a branch, deterioration)

PEA has become asystole. Continue the non-shockable algorithm with calcium, bicarbonate and insulin-glucose; the potassium can only
be removed by dialysis at a capable centre.

Patient: asystole.

| Task                 | Label                                                                                   |
| -------------------- | --------------------------------------------------------------------------------------- |
| `asystole-algorithm` | Continue with the non-shockable rhythm algorithm and the treatment of the hyperkalaemia |

## Extra tasks (not tied to a phase)

- Communication:
  - The team leader assigned roles
  - Orders are repeated back and confirmed
  - The leader announced the suspected hyperkalaemia and the order of the drugs to the team
  - The patient and his wife were informed about the condition and the destination
- Scene orientation:
  - Check the safety of the scene
  - Find out the dialysis schedule, the last session, the medicines and the diet of the last days
  - Protect the dialysis access (no cuff or cannula on the shunt arm)

## Recorded runs and tests

- `packages/scenario-engine/src/fixtures/runs-hyperkalaemia.test-support.ts` (checked by `runs-hyperkalaemia.test.ts` and `fixtures.test.ts`):
  the good team passes `bradycardia-ecg-changes`, `calcium-given`, `stabilised` and `handover`; the struggling team never gives
  calcium, falls into `pea-arrest` after six minutes and ends in `asystole`.
- `apps/server/src/realtime/scenario/scenario-play-hyperkalaemia.test.ts`: the real runtime plays the same path, the PEA branch with
  the instructor's ROSC to the handover, and the asystole end after ten minutes of PEA.
