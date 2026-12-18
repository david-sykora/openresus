# Sepsis with septic shock (`sepsis`)

| File                    | Czech title              | Category    | Group   | Patient                | Phases | Mode   | Minutes |
| ----------------------- | ------------------------ | ----------- | ------- | ---------------------- | ------ | ------ | ------- |
| `scenarios/sepsis.yaml` | Sepse se septickým šokem | `breathing` | `adult` | woman, 76 years, 68 kg | 7      | `auto` | 20      |

How to read this page: [`../library.md`](../library.md#reading-a-scenario-page). No clinician has reviewed this scenario;
check it against your local protocol before teaching (SC-OQ-02).

**Story.** Woman (76) from a nursing home, 2 days of a urinary infection, now confused, feverish and hypotensive. Screening,
oxygen, fluids, early antibiotics and a vasopressor; untreated, the shock ends in PEA.

**Briefing for the team.** Nursing-home staff call for a woman treated for a urinary infection for 2 days. This morning she is
confused, hot, breathing fast and cannot stand. You arrive with the monitor and the drug bag.

**Clock.** "since arrival at the patient". **Key tasks.** `recognise-sepsis`, `fluid-bolus`, `oxygen`, `antibiotics-alert`.

## Sources

ERC 2025 guidelines, Cardiac arrest in special circumstances, checked against the guideline text: sepsis appears only
as a cause (hypovolaemia among the reversible causes, puerperal sepsis, vasodilation after cardiac surgery); the executive summary
names sepsis in the paediatric fluid guidance only. The arrest branch follows the ALS algorithm for a non-shockable rhythm
(adrenaline 1 mg as soon as possible, then every 3 to 5 minutes; hypovolaemia and hypoxia as reversible causes) and the post-ROSC
targets (SpO2 94 to 98 %, normocapnia, a mean arterial pressure of at least 65 mmHg). The sepsis management itself (screening,
fluids, antibiotics, vasopressor) is general clinical practice at the level of the Surviving Sepsis Campaign recommendations; own
wording.

## For the clinical review

- Values not in the ERC text, from general practice: the screening criteria (altered mentation, respiratory rate 22 or more,
  systolic pressure 100 or less, a generic "sepsis screening tool"), crystalloid boluses of 500 ml reassessed and repeated up to
  30 ml/kg (about 2 l for 68 kg), oxygen to SpO2 94 to 98 %, noradrenaline by peripheral infusion "according to the protocol", the
  mean arterial pressure target "at least 65 mmHg", lactate "if available", antibiotics "according to the local protocol" or a
  pre-alert so the hospital gives them on arrival.
- The mean arterial pressure target: the sources disagree (60 to 65 mmHg versus at least 65 mmHg).
  The texts say "at least 65 mmHg" and the deterioration bound is 60 mmHg (clearly below either target). Open question
  SC-OQ-11.
- The deterioration branch starts from a mean pressure below 60 mmHg for 5 minutes (a `patient` transition in the first two
  phases); the first phase sets `mean: 59` explicitly (82/48 derives to 59 as well), so the branch fires by itself when the team
  does not raise the pressure. The instructor raises the pressure by hand after the fluids and the vasopressor, as the notes say.
- The vasopressor is a separate item ("when the mean pressure stays below 65 mmHg despite fluids"); the automatic step to the
  stabilised phase needs `map-target` ("reached, with fluids or noradrenaline") instead, so a team that restores the pressure with
  fluids alone is not forced to start noradrenaline.
- `hemodynamics` is not set in any phase; the pressures the story depends on are written in every phase (the same applies to
  `poisoning`). The vitals a phase sets win over the preset of `hemodynamics`, so the state could be added without changing the numbers.
- The temperature is set in every phase with a pulse (39.2 → 39 → 38.8 → 38.6 °C), so a monitor with a temperature channel shows
  the fever; the ROSC phase sets EtCO2 36 mmHg for a ventilated patient.
- The arrest is PEA at 70/min (the rate range of `pea` is 20 to 120), then asystole after 5 minutes without effective treatment,
  the convention of the arrest scenarios.
- "Antibiotics" is a second item after ROSC (`antibiotics-after-rosc`), because a team that arrests from the first phase never
  reaches `antibiotics-alert`.

## Phases, tasks and transitions

### Septic shock (`septic-shock`)

Confused, hot and flushed, a fast weak pulse and low pressure: a sepsis screening tool is positive. ABCDE, oxygen, access, a fluid
bolus. A mean pressure below 60 mmHg for 5 minutes ends in arrest.

Patient: sinus-tachycardia 118/min, spo2 91, rr 28, systolic 82, diastolic 48, mean 59, temperature 39.2 °C, etco2 28.

| Task               | Label                                                                                                                  | Deadline |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------- | -------- |
| `recognise-sepsis` | Recognise sepsis with a screening tool (altered mentation, respiratory rate 22 or more, systolic pressure 100 or less) | 180 s    |
| `oxygen`           | Oxygen to a SpO2 of 94 to 98 %                                                                                         | 120 s    |
| `iv-access`        | IV access; blood glucose, and lactate if available                                                                     |          |
| `fluid-bolus`      | Crystalloid bolus 500 ml IV, reassess and repeat, up to 30 ml/kg (about 2 l)                                           | 300 s    |
| `temperature`      | Measure the temperature                                                                                                |          |
| `source-urinary`   | Think of the source: the urinary infection, a urinary catheter, the skin and the lungs                                 |          |

- Note on `oxygen`: After the oxygen, raise the SpO2 by hand in the patient card.
- Note on `fluid-bolus`: After each bolus, raise the pressure by hand in the patient card.
- Note on `temperature`: The monitor shows 39.2 °C.

| Source     | Condition                                                | To                           | Label                                     |
| ---------- | -------------------------------------------------------- | ---------------------------- | ----------------------------------------- |
| Task       | `recognise-sepsis`, `oxygen`, `iv-access`, `fluid-bolus` | `after-fluids`               | Oxygen, access and the first bolus        |
| Patient    | `mean` below 60 for 300 s                                | `pea-arrest` (deterioration) | Mean pressure below 60 mmHg for 5 minutes |
| Instructor |                                                          | `after-fluids`               | Response to the fluids                    |

### After the first fluids (`after-fluids`)

The first boluses raised the pressure, the mean is just 65 mmHg and the legs are mottled. Fluids go on up to 30 ml/kg,
antibiotics by the local protocol; if the pressure falls again, noradrenaline.

Patient: sinus-tachycardia 108/min, spo2 95, rr 24, systolic 92, diastolic 52, mean 65, temperature 39 °C, etco2 32.

| Task                | Label                                                                                                                      | Deadline |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------- | -------- |
| `reassess-fluids`   | Reassess after each bolus (pressure, mentation, breathing) and continue the fluids up to 30 ml/kg                          |          |
| `antibiotics-alert` | Early antibiotics according to the local protocol, or a pre-alert so the hospital gives them on arrival; record the time   | 600 s    |
| `vasopressor`       | Noradrenaline by a peripheral infusion according to the protocol when the mean pressure stays below 65 mmHg despite fluids |          |
| `map-target`        | Mean arterial pressure of at least 65 mmHg reached, with fluids or noradrenaline                                           |          |
| `destination`       | Choose a hospital with intensive care and keep the time on scene short                                                     |          |

- Note on `vasopressor`: After the vasopressor, raise the pressure by hand in the patient card.

| Source     | Condition                                            | To                           | Label                                     |
| ---------- | ---------------------------------------------------- | ---------------------------- | ----------------------------------------- |
| Task       | `reassess-fluids`, `antibiotics-alert`, `map-target` | `stabilised`                 | Pressure on target, antibiotics arranged  |
| Patient    | `mean` below 60 for 300 s                            | `pea-arrest` (deterioration) | Mean pressure below 60 mmHg for 5 minutes |
| Instructor |                                                      | `stabilised`                 | Patient stabilised                        |

### Stabilised (`stabilised`)

The mean pressure is above 65 mmHg and she answers simple questions. Monitoring goes on during the transport, ABCDE and the
temperature are repeated, a 12-lead ECG is taken, the hospital pre-alerted.

Patient: sinus 96/min, spo2 96, rr 20, systolic 108, diastolic 64, temperature 38.8 °C, etco2 34.

| Task               | Label                                                                                                        | Auto               |
| ------------------ | ------------------------------------------------------------------------------------------------------------ | ------------------ |
| `monitor-en-route` | Monitor pressure, SpO2 and mentation during the transport; watch for fluid overload (crackles, falling SpO2) |                    |
| `reassess-abcde`   | Reassess ABCDE and measure the temperature again                                                             |                    |
| `twelve-lead`      | Acquire a 12-lead ECG                                                                                        | twelveLeadAcquired |
| `pre-alert`        | Pre-alert the hospital: septic shock, the fluids given, the vasopressor and the time of the antibiotics      |                    |

| Source     | Condition | To         | Label                   |
| ---------- | --------- | ---------- | ----------------------- |
| Task       | all tasks | `handover` | Ready for the handover  |
| Instructor |           | `handover` | Handover of the patient |

### PEA arrest (`pea-arrest`) (deterioration)

Untreated hypotension and hypoxia ended in PEA. CPR and the non-shockable algorithm; treat the causes: hypovolaemia (fluids wide
open) and hypoxia (airway, oxygen).

Patient: pea 70/min.

| Task           | Label                                                                       |
| -------------- | --------------------------------------------------------------------------- |
| `start-cpr`    | Start CPR 30:2 and follow the non-shockable rhythm algorithm                |
| `adrenaline`   | Adrenaline 1 mg IV or IO as soon as possible, repeated every 3 to 5 minutes |
| `treat-causes` | Treat the causes: hypovolaemia (rapid fluids) and hypoxia (airway, oxygen)  |

| Source     | Condition                                 | To                         | Label                                                       |
| ---------- | ----------------------------------------- | -------------------------- | ----------------------------------------------------------- |
| Task       | `start-cpr`, `adrenaline`, `treat-causes` | `rosc-after-arrest`        | CPR, adrenaline and the causes treated, circulation returns |
| Time       | 300 s                                     | `asystole` (deterioration) | 5 minutes in this phase without ROSC                        |
| Instructor |                                           | `rosc-after-arrest`        | Return of spontaneous circulation (ROSC)                    |

### Asystole (`asystole`) (end of a branch, deterioration)

The untreated PEA has deteriorated into asystole.

Patient: asystole.

| Task                 | Label                                            |
| -------------------- | ------------------------------------------------ |
| `asystole-algorithm` | Continue with the non-shockable rhythm algorithm |

### ROSC, still in shock (`rosc-after-arrest`)

Fluids, oxygen and adrenaline restored a pulse. She remains in septic shock: post-ROSC care, noradrenaline to a mean pressure of
at least 65 mmHg, the antibiotics and a fast transport.

Patient: sinus-tachycardia 112/min, spo2 93, etco2 36, rr 12, systolic 88, diastolic 50.

| Task                     | Label                                                                                                                            |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `post-rosc-care`         | Post-ROSC care: oxygen to a SpO2 of 94 to 98 %, ventilation to normocapnia, noradrenaline to a mean pressure of at least 65 mmHg |
| `antibiotics-after-rosc` | Antibiotics according to the local protocol or a pre-alert, with the time recorded                                               |

- Note on `post-rosc-care`: After the vasopressor, raise the pressure by hand in the patient card.

| Source     | Condition | To         | Label                     |
| ---------- | --------- | ---------- | ------------------------- |
| Task       | all tasks | `handover` | Post-ROSC tasks completed |
| Instructor |           | `handover` | Handover of the patient   |

### Handover (`handover`) (end)

The patient has a mean pressure above 65 mmHg and is handed over to the emergency department with an ATMIST report.

Patient: sinus 98/min, spo2 96, rr 18, systolic 110, diastolic 66, temperature 38.6 °C, etco2 35.

| Task                  | Label                                                                                                             |
| --------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `structured-handover` | Hand over in ATMIST form: the screening result, the fluids in ml, the vasopressor and the time of the antibiotics |

## Extra tasks (not tied to a phase)

- Communication:
  - The team leader assigned roles
  - Orders are repeated back and confirmed
  - The confused patient is spoken to calmly and told what is being done
- Scene orientation:
  - Check the safety of the scene and use standard precautions (gloves, hand hygiene)
  - Obtain the history, the medication list, allergies and the care wishes from the nursing-home staff
  - Take the medical records and the current antibiotic along

## Recorded runs and tests

- `packages/scenario-engine/src/fixtures/runs-sepsis.test-support.ts` (checked by `runs-sepsis.test.ts` and `fixtures.test.ts`): the good team
  passes `septic-shock`, `after-fluids`, `stabilised` and `handover`; the struggling team gives oxygen only, the mean pressure
  stays at 59 mmHg and the run ends in `pea-arrest` and `asystole`.
- `apps/server/src/realtime/scenario/scenario-play-sepsis.test.ts`: the real runtime plays the same path (with the derived mean
  pressure of the snapshots), the PEA and asystole branch by time, and the instructor's ROSC after the PEA that joins the
  handover.
