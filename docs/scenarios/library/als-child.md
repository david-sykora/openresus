# ALS child (`als-child`)

| File                       | Czech title | Category | Group   | Patient              | Phases | Mode   | Minutes |
| -------------------------- | ----------- | -------- | ------- | -------------------- | ------ | ------ | ------- |
| `scenarios/als-child.yaml` | ALS dítě    | `child`  | `child` | girl, 5 years, 20 kg | 8      | `auto` | 25      |

How to read this page: [`../library.md`](../library.md#reading-a-scenario-page). No clinician has reviewed this scenario;
check it against your local protocol before teaching (SC-OQ-02).

**Story.** Girl (5 years, 20 kg) collapsed on a playground. Ventricular fibrillation, four shocks of 4 J/kg, weight-based adrenaline and amiodarone after the third, then ROSC, 12-lead ECG and handover.

**Briefing for the team.** A five-year-old girl collapsed while playing, is unresponsive and not breathing. A teacher calls the emergency number and starts compressions. You arrive with a defibrillator and paediatric equipment.

**Clock.** "since the collapse". **Key tasks.** `first-shock`, `adrenaline`, `twelve-lead`.

## Sources

ERC 2025 guidelines, Paediatric life support (initial rescue breaths, 15:2, 4 J/kg, adrenaline 10 micrograms/kg, amiodarone 5 mg/kg after the third shock); own wording.

## For the clinical review

- Adrenaline and amiodarone are tasks of the phase that the third shock opens, the order of the sources. The phase between the second and the third shock has no drug to give, only the task to prepare them by weight.
- ROSC follows the fourth shock, or the instructor gives it earlier. The scenario has no refractory phase, so the further doses (adrenaline every 3 to 5 minutes, the second amiodarone after the fifth shock) are not tasks.

## Phases, tasks and transitions

### VF – cycle 1 (`vf-first-cycle`)

The child is unconscious and pulseless, the monitor shows VF. In a child, resuscitation starts with initial rescue breaths and a ratio of 15:2. The team prepares the first weight-based shock.

Patient: vf-coarse.

| Task              | Label                                                   | Auto                  | Deadline |
| ----------------- | ------------------------------------------------------- | --------------------- | -------- |
| `start-cpr`       | Five initial rescue breaths and chest compressions 15:2 |                       |          |
| `analyse-rhythm`  | Apply pads of the right size and start rhythm analysis  | analysisStarted       |          |
| `first-shock`     | First shock 4 J/kg (80 J at 20 kg)                      | defibrillate ≥ 4 J/kg | 120 s    |
| `vascular-access` | Secure IO or IV access                                  |                       |          |

| Source     | Condition             | To                         | Label                                    |
| ---------- | --------------------- | -------------------------- | ---------------------------------------- |
| Monitor    | defibrillate ≥ 4 J/kg | `vf-second-cycle`          | First shock                              |
| Time       | 300 s                 | `asystole` (deterioration) | 5 minutes in this phase without ROSC     |
| Instructor |                       | `rosc`                     | Return of spontaneous circulation (ROSC) |

### VF – cycle 2 (`vf-second-cycle`)

After the shock, compressions 15:2 continue without interruption. After two minutes the rhythm is checked, the child is still in ventricular fibrillation.

Patient: vf-coarse.

| Task           | Label                                                    |
| -------------- | -------------------------------------------------------- |
| `continue-cpr` | Continue compressions 15:2, rotate the person doing them |
| `second-shock` | Second shock 4 J/kg after the rhythm check               |
| `airway`       | Secure the airway and ventilate with oxygen              |

| Source     | Condition             | To                         | Label                                    |
| ---------- | --------------------- | -------------------------- | ---------------------------------------- |
| Monitor    | defibrillate ≥ 4 J/kg | `vf-after-second-shock`    | Second shock                             |
| Time       | 300 s                 | `asystole` (deterioration) | 5 minutes in this phase without ROSC     |
| Instructor |                       | `rosc`                     | Return of spontaneous circulation (ROSC) |

### VF after the 2nd shock (`vf-after-second-shock`)

VF persists after the second shock. Compressions 15:2 continue and the team prepares the third shock. Adrenaline and amiodarone are prepared by weight, but given only after the third shock.

Patient: vf-coarse.

| Task            | Label                                                                          |
| --------------- | ------------------------------------------------------------------------------ |
| `resume-cpr`    | Resume compressions 15:2 at once after the shock, keep the pauses short        |
| `prepare-drugs` | Prepare adrenaline and amiodarone by weight, to be given after the third shock |
| `third-shock`   | Third shock 4 J/kg after the rhythm check                                      |

| Source     | Condition             | To                         | Label                                    |
| ---------- | --------------------- | -------------------------- | ---------------------------------------- |
| Monitor    | defibrillate ≥ 4 J/kg | `vf-after-third-shock`     | Third shock                              |
| Time       | 300 s                 | `asystole` (deterioration) | 5 minutes in this phase without ROSC     |
| Instructor |                       | `rosc`                     | Return of spontaneous circulation (ROSC) |

### VF after the 3rd shock (`vf-after-third-shock`)

VF persists after the third shock. The team gives adrenaline and amiodarone by the child's weight and prepares the fourth shock. Circulation returns after the fourth shock.

Patient: vf-coarse.

| Task                | Label                                          | Deadline |
| ------------------- | ---------------------------------------------- | -------- |
| `adrenaline`        | Adrenaline 10 µg/kg (200 µg at 20 kg) IO or IV | 120 s    |
| `amiodarone`        | Amiodarone 5 mg/kg (100 mg at 20 kg) IO or IV  |          |
| `fourth-shock`      | Fourth shock 4 J/kg after the rhythm check     |          |
| `reversible-causes` | Review the reversible causes (4Hs and 4Ts)     |          |

| Source     | Condition             | To                         | Label                                    |
| ---------- | --------------------- | -------------------------- | ---------------------------------------- |
| Monitor    | defibrillate ≥ 4 J/kg | `rosc`                     | Fourth shock                             |
| Time       | 300 s                 | `asystole` (deterioration) | 5 minutes in this phase without ROSC     |
| Instructor |                       | `rosc`                     | Return of spontaneous circulation (ROSC) |

### ROSC (`rosc`)

The child has a palpable pulse and is breathing. The child is tachycardic, SpO2 is low and the blood pressure is at the lower limit of normal for age.

Patient: sinus-tachycardia 140/min, spo2 90, etco2 38, rr 28, systolic 85, diastolic 50, unstable.

| Task            | Label                                        |
| --------------- | -------------------------------------------- |
| `confirm-rosc`  | Confirm pulse and signs of life              |
| `abcde`         | ABCDE approach, check airway and ventilation |
| `oxygen-target` | Titrate oxygen to SpO2 94 to 98 %            |

- Note on `oxygen-target`: After adjusting the oxygen, raise the SpO2 by hand in the patient card.

| Source     | Condition | To          | Label                     |
| ---------- | --------- | ----------- | ------------------------- |
| Task       | all tasks | `post-rosc` | Post-ROSC tasks completed |
| Instructor |           | `post-rosc` | Post-ROSC care            |

### After ROSC (`post-rosc`)

The child is stabilised. A 12-lead ECG, a blood glucose measurement and a pre-alert to the paediatric unit are needed.

Patient: sinus-tachycardia 120/min, spo2 97, etco2 40, rr 24, systolic 95, diastolic 55, stable.

| Task               | Label                                           | Auto               |
| ------------------ | ----------------------------------------------- | ------------------ |
| `twelve-lead`      | Acquire a 12-lead ECG                           | twelveLeadAcquired |
| `glucose`          | Measure the blood glucose and correct it if low |                    |
| `notify-receiving` | Pre-alert the paediatric unit                   |                    |

| Source     | Condition | To         | Label                   |
| ---------- | --------- | ---------- | ----------------------- |
| Task       | all tasks | `handover` | Tasks completed         |
| Instructor |           | `handover` | Handover of the patient |

### Handover (`handover`) (end)

The child is ready for handover. The team gives a structured report and informs the parents.

Patient: sinus-tachycardia 110/min, spo2 97, systolic 98, diastolic 58, rr 22, etco2 40.

| Task                  | Label                                    |
| --------------------- | ---------------------------------------- |
| `structured-handover` | Hand over the child in a structured form |

### Asystole (`asystole`) (end of a branch, deterioration)

Ventricular fibrillation has deteriorated into asystole. In a child, hypoxia is more common than a primary rhythm disorder, so ventilation needs attention.

Patient: asystole.

| Task                           | Label                                            |
| ------------------------------ | ------------------------------------------------ |
| `switch-to-asystole-algorithm` | Continue with the non-shockable rhythm algorithm |

## Extra tasks (not tied to a phase)

- Communication:
  - The team leader assigned roles
  - Orders are repeated back and confirmed
  - A parent or companion was informed and is supported
- Scene orientation:
  - Check the safety of the scene
  - Estimate the child's weight to calculate doses and energy
