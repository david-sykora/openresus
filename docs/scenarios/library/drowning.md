# Drowning (`drowning`)

| File                      | Czech title | Category | Group   | Patient              | Phases | Mode   | Minutes |
| ------------------------- | ----------- | -------- | ------- | -------------------- | ------ | ------ | ------- |
| `scenarios/drowning.yaml` | Tonutí      | `arrest` | `adult` | man, 22 years, 75 kg | 7      | `auto` | 25      |

How to read this page: [`../library.md`](../library.md#reading-a-scenario-page). No clinician has reviewed this scenario;
check it against your local protocol before teaching (SC-OQ-02).

**Story.** Man (22) pulled from a lake by lifeguards after about 6 minutes under water, not breathing. 5 initial ventilations, CPR
with oxygen, PEA and adrenaline, ROSC with lung injury, intensive care.

**Briefing for the team.** Lifeguards pulled a young man from a lake onto the jetty; he was under water for about 6 minutes. He is
unresponsive, not breathing, cold and wet; the water is 18 °C. You arrive with the monitor.

**Clock.** "since the rescue from the water". **Key tasks.** `initial-ventilations`, `oxygen-airway`, `dry-chest-pads`, `adrenaline`.

## Sources

ERC 2025 guidelines, Cardiac arrest in special circumstances, section Drowning (water rescue and cardiac arrest caused by
drowning; the summary box and the algorithm for rescuers with a duty to respond), checked against the guideline text: the safety of
the rescuers first, spinal stabilisation must not delay the removal from the water or the resuscitation, CPR starts with 5
ventilations and continues with the standard protocol, 100 % oxygen as early as available, the inflation pressure raised gradually to
avoid inflating the stomach, airway equipment according to training, an initial shockable rhythm in fewer than 10 % of cases, the
submersion time as the strongest prognostic factor, most drowned patients hypothermic and the hypothermia recommendations applied
(adrenaline every 6 to 10 minutes at a core temperature of 30 to 35 °C). ERC 2025 Adult basic life support (30:2, rescue breaths of
about one second). ERC 2025 Post-resuscitation care (SpO2 94 to 98 %, no hyperoxaemia, normocapnia, temperature control). First aid
chapter: the chest is dried before the pads go on. Own wording.

## For the clinical review

- The arrest rhythm is `pea` at 40/min from the first phase, although the pads are not yet on in the story: a phase must set a rhythm
  and the monitor shows what the team will see once the pads are applied. The core temperature 34 °C is shown from the first phase
  for the same reason.
- The adrenaline interval is the one judgement the ERC text makes for this patient: the drowning section says to follow the
  hypothermia recommendations and the hypothermia section doubles the interval at 30 to 35 °C. The first dose is a key task on its
  own; the `core-temperature` task teaches the interval (every 3 to 5 minutes above 35 °C, every 6 to 10 minutes at 30 to 35 °C) and
  its note tells the instructor the monitor shows 34 °C (open question SC-OQ-16).
- "No abdominal thrusts, no attempt to drain water, suction the regurgitated content, turn the patient when the regurgitation blocks
  the airway" and "no routine spinal immobilisation without a mechanism of injury" follow the ERC 2025 text where it speaks (spinal
  stabilisation, ABC approach) and general clinical practice for the rest (the 2025 text no longer spells out the regurgitation
  advice).
- The ROSC vitals (sinus tachycardia 115/min, SpO2 86 %, respiratory rate 24, systolic 100 mmHg) and the stabilised values (SpO2 94 %
  on PEEP, systolic 112 mmHg) are a teaching picture of pulmonary oedema after aspiration, general clinical practice; PEEP with a
  protective tidal volume and normocapnia follow the post-resuscitation chapter without a number.
- "Consider a centre with ECLS for severe lung injury" is the ERC drowning advice to scale up to extracorporeal support in line with
  local protocols, kept as a consideration.
- ROSC in the PEA phase is reached by the three hand-ticked tasks (adrenaline, access, advanced airway), because the device sends
  nothing a non-shockable arrest uses; the instructor controls those ticks. The one instructor button of the phase lets a shockable
  rhythm appear (a second instructor transition would be shadowed, the validator warns), and from the VF phase a shock of at least
  150 J or the instructor leads to the same ROSC. The deterioration (asystole after 5 minutes in the first phase, 8 minutes in the
  PEA phase, 5 minutes without a shock in VF) keeps the convention of the other arrest scenarios.
- Temperature: the patient stays at 34 °C through ROSC and reaches 35 °C when stabilised; the ROSC task asks for the temperature
  control after ROSC without a target number, because the post-resuscitation chapter gives a range, not one value for this patient.

## Phases, tasks and transitions

### Rescued, not breathing (`rescued`)

The patient lies on the jetty, unresponsive and not breathing, the chest is wet. The arrest is hypoxic, so 5 ventilations come first,
then CPR 30:2 with oxygen; the chest is dried before the pads.

Patient: pea 40/min, temperature 34 °C.

| Task                   | Label                                                                                                                                      | Auto            | Deadline |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | --------------- | -------- |
| `initial-ventilations` | Open the airway and give 5 initial ventilations before the compressions                                                                    |                 | 60 s     |
| `start-cpr`            | Continue with CPR 30:2, compressions on a firm surface                                                                                     |                 |          |
| `oxygen-airway`        | Ventilate with high-concentration oxygen as soon as it is available; raise the inflation pressure gradually so the stomach is not inflated |                 | 120 s    |
| `dry-chest-pads`       | Dry the chest and apply the pads                                                                                                           |                 | 180 s    |
| `analyse-rhythm`       | Start rhythm analysis as soon as the pads are on; compressions are not delayed for it                                                      | analysisStarted |          |

| Source     | Condition                                             | To                         | Label                                |
| ---------- | ----------------------------------------------------- | -------------------------- | ------------------------------------ |
| Task       | `initial-ventilations`, `start-cpr`, `dry-chest-pads` | `pea-als`                  | Ventilated, pads on, PEA confirmed   |
| Time       | 300 s                                                 | `asystole` (deterioration) | 5 minutes in this phase without ROSC |
| Instructor |                                                       | `pea-als`                  | PEA confirmed on the monitor         |

### PEA, ALS (`pea-als`)

PEA at 40/min, typical after drowning. Adrenaline as soon as access is in, an advanced airway with suction for the regurgitation, no
abdominal thrusts, no draining of water. Core temperature 34 °C.

Patient: pea 40/min, temperature 34 °C.

| Task                | Label                                                                                                                                         | Deadline |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| `adrenaline`        | Adrenaline 1 mg IV or IO as soon as access is secured                                                                                         | 180 s    |
| `vascular-access`   | Secure IV or IO access                                                                                                                        |          |
| `advanced-airway`   | Secure an advanced airway according to training (tracheal tube or supraglottic airway); suction the regurgitated content and expect more      |          |
| `no-drainage`       | No abdominal thrusts and no attempt to drain water from the lungs; when regurgitation blocks the airway, turn the patient and suction         |          |
| `core-temperature`  | Measure the core temperature and set the adrenaline interval by it, every 3 to 5 minutes above 35 °C and every 6 to 10 minutes at 30 to 35 °C |          |
| `reversible-causes` | Review the reversible causes, hypoxia above all, then the submersion time, hypothermia and a preceding cause (arrhythmia, seizure, injury)    |          |
| `spinal-motion`     | No routine spinal immobilisation; restrict spinal motion only with a mechanism of injury (dive, surf, fall)                                   |          |

- Note on `core-temperature`: The monitor shows 34 °C; the water was cold, so the interval is doubled.

| Source     | Condition                                          | To                         | Label                                             |
| ---------- | -------------------------------------------------- | -------------------------- | ------------------------------------------------- |
| Task       | `adrenaline`, `vascular-access`, `advanced-airway` | `rosc`                     | Oxygenated, adrenaline given, circulation returns |
| Time       | 480 s                                              | `asystole` (deterioration) | 8 minutes in this phase without ROSC              |
| Instructor |                                                    | `vf-shockable`             | A shockable rhythm appears (VF)                   |

### VF appears (`vf-shockable`)

After the oxygenation the rhythm changed to coarse VF. Standard ALS: a shock of at least 150 J after the rhythm check, compressions at
once afterwards; dry chest, pads well attached.

Patient: vf-coarse, temperature 34 °C.

| Task           | Label                                                                                               | Auto                 | Deadline |
| -------------- | --------------------------------------------------------------------------------------------------- | -------------------- | -------- |
| `first-shock`  | First shock (at least 150 J)                                                                        | defibrillate ≥ 150 J | 120 s    |
| `continue-cpr` | Continue compressions and ventilation with oxygen between the shocks, rotate the person compressing |                      |          |

| Source     | Condition            | To                         | Label                                    |
| ---------- | -------------------- | -------------------------- | ---------------------------------------- |
| Monitor    | defibrillate ≥ 150 J | `rosc`                     | Shock                                    |
| Time       | 300 s                | `asystole` (deterioration) | 5 minutes in this phase without ROSC     |
| Instructor |                      | `rosc`                     | Return of spontaneous circulation (ROSC) |

### ROSC, lung injury (`rosc`)

A pulse returned. Sinus tachycardia, SpO2 86 %, crackles over both lungs and frothy fluid in the airway: pulmonary oedema after
aspiration. Oxygen titration, PEEP, temperature control.

Patient: sinus-tachycardia 115/min, spo2 86, etco2 42, rr 24, systolic 100, diastolic 60, temperature 34 °C.

| Task                  | Label                                                                                                      | Auto               |
| --------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------ |
| `confirm-rosc`        | Confirm pulse and signs of life, measure the blood pressure                                                |                    |
| `oxygen-titration`    | Titrate oxygen to SpO2 94 to 98 % once the saturation reads reliably; no hyperoxia                         |                    |
| `peep-ventilation`    | Ventilate the intubated patient with PEEP and a protective tidal volume, aim for normocapnia               |                    |
| `temperature-control` | Remove the wet clothing, prevent further heat loss and follow the temperature control after ROSC; no fever |                    |
| `twelve-lead`         | Acquire a 12-lead ECG                                                                                      | twelveLeadAcquired |

- Note on `oxygen-titration`: After adjusting the oxygen, raise the SpO2 by hand in the patient card.

| Source     | Condition | To           | Label                     |
| ---------- | --------- | ------------ | ------------------------- |
| Task       | all tasks | `stabilised` | Post-ROSC tasks completed |
| Instructor |           | `stabilised` | Patient stabilised        |

### Stabilised, transport (`stabilised`)

Oxygenation improves on PEEP and the pressure holds. The destination is a hospital with intensive care and ventilation; the pre-alert
names the submersion time, the water temperature and the rhythm.

Patient: sinus-tachycardia 108/min, spo2 94, etco2 38, rr 20, systolic 112, diastolic 70, temperature 35 °C.

| Task          | Label                                                                                                                     |
| ------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `destination` | Choose a hospital with intensive care and ventilation; with severe lung injury consider a centre with ECLS                |
| `pre-alert`   | Pre-alert the receiving unit with the submersion time, the water temperature, the rhythm, the time of ROSC and the airway |
| `reassess`    | Reassess ABCDE before the move, the lungs, SpO2, pressure, temperature and blood glucose                                  |

| Source     | Condition | To         | Label                     |
| ---------- | --------- | ---------- | ------------------------- |
| Task       | all tasks | `handover` | Transport tasks completed |
| Instructor |           | `handover` | Handover of the patient   |

### Handover (`handover`) (end)

The patient has a pulse, is ventilated with PEEP and insulated, and is handed over to the intensive care unit with a structured
report.

Patient: sinus-tachycardia 104/min, temperature 35 °C, spo2 95, systolic 115, diastolic 72, rr 18, etco2 38.

| Task                  | Label                                                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `structured-handover` | Hand over in a structured form, with the submersion time, the first rhythm, the time of ROSC and the ventilation settings |

### Asystole (`asystole`) (end of a branch, deterioration)

Without ventilation and oxygen the hypoxic heart lost its electrical activity. The non-shockable algorithm continues with ventilation
and oxygen; a cold patient is not given up for the rhythm alone.

Patient: asystole.

| Task                 | Label                                                                          |
| -------------------- | ------------------------------------------------------------------------------ |
| `asystole-algorithm` | Continue with the non-shockable rhythm algorithm, ventilation and oxygen first |

## Extra tasks (not tied to a phase)

- Communication:
  - The team leader assigned roles
  - Orders are repeated back and confirmed
  - The leader announced a hypoxic arrest, ventilation first and then compressions
- Scene orientation:
  - Safety of the rescuers, nobody enters the water untrained and the patient is treated on firm, dry ground
  - Ask the lifeguards about the submersion time, the water temperature and what came before (dive, alcohol, seizure)

## Recorded runs and tests

- `packages/scenario-engine/src/fixtures/runs-drowning.test-support.ts` (checked by `runs-drowning.test.ts` and `fixtures.test.ts`): the good
  team passes `rescued`, `pea-als`, `rosc`, `stabilised` and `handover`; the struggling team compresses without the initial
  ventilations and without pads and ends in `asystole`.
- `apps/server/src/realtime/scenario/scenario-play-drowning.test.ts`: the real runtime plays the same path (with the analysis and the
  12-lead sent by the device), the branch in which the instructor lets VF appear and a shock of 150 J leads to the same ROSC, and the
  asystole branch after five minutes.
