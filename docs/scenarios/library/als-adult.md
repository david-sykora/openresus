# ALS adult (`als-adult`)

| File                       | Czech title | Category | Group   | Patient              | Phases | Mode   | Minutes |
| -------------------------- | ----------- | -------- | ------- | -------------------- | ------ | ------ | ------- |
| `scenarios/als-adult.yaml` | ALS dospělý | `arrest` | `adult` | man, 62 years, 80 kg | 9      | `auto` | 25      |

How to read this page: [`../library.md`](../library.md#reading-a-scenario-page). No clinician has reviewed this scenario;
check it against your local protocol before teaching (SC-OQ-02).

**Story.** Man (62) collapsed during exertion. Ventricular fibrillation, four shocks, adrenaline and amiodarone after the third, then ROSC, 12-lead ECG and handover.

**Briefing for the team.** A man of about 60 collapsed while working in the garden; he is unresponsive and not breathing normally. Bystanders call the emergency number. You arrive with a defibrillator.

**Clock.** "since the collapse". **Key tasks.** `first-shock`, `adrenaline`, `twelve-lead`.

## Sources

ERC 2025 guidelines, Adult advanced life support (shockable rhythm algorithm, drugs after the third shock, post-resuscitation care); own wording.

## For the clinical review

- Adrenaline and amiodarone are tasks of the phase that the third shock opens, the order of the sources. The phase between the second and the third shock has no drug to give, only the task to prepare them.
- ROSC follows the fourth shock. The instructor can keep the fibrillation with "Fibrillation persists", which opens the refractory phase, or enter the phase ROSC by hand at any time.
- In the refractory phase the next shock leads to ROSC, so the second dose of amiodarone (150 mg after the fifth shock) is not a task. An instructor who prolongs the fibrillation can record it as an event.

## Phases, tasks and transitions

### VF – cycle 1 (`vf-first-cycle`)

The patient is unconscious and pulseless, the monitor shows ventricular fibrillation. The team starts resuscitation and prepares the first shock.

Patient: vf-coarse.

| Task              | Label                                         | Auto                 | Deadline |
| ----------------- | --------------------------------------------- | -------------------- | -------- |
| `start-cpr`       | Start chest compressions and ventilation 30:2 |                      |          |
| `analyse-rhythm`  | Apply the pads and start rhythm analysis      | analysisStarted      |          |
| `first-shock`     | First shock (at least 150 J)                  | defibrillate ≥ 150 J | 120 s    |
| `vascular-access` | Secure IV or IO access                        |                      |          |

| Source     | Condition            | To                         | Label                                    |
| ---------- | -------------------- | -------------------------- | ---------------------------------------- |
| Monitor    | defibrillate ≥ 150 J | `vf-second-cycle`          | First shock                              |
| Time       | 300 s                | `asystole` (deterioration) | 5 minutes in this phase without ROSC     |
| Instructor |                      | `rosc`                     | Return of spontaneous circulation (ROSC) |

### VF – cycle 2 (`vf-second-cycle`)

After the first shock compressions continue at once. After two minutes the rhythm is checked, the patient is still in ventricular fibrillation.

Patient: vf-coarse.

| Task           | Label                                                                    |
| -------------- | ------------------------------------------------------------------------ |
| `continue-cpr` | Continue compressions without interruption, rotate the person doing them |
| `second-shock` | Second shock after the rhythm check (at least 150 J)                     |
| `airway`       | Consider securing the airway                                             |

| Source     | Condition            | To                         | Label                                    |
| ---------- | -------------------- | -------------------------- | ---------------------------------------- |
| Monitor    | defibrillate ≥ 150 J | `vf-after-second-shock`    | Second shock                             |
| Time       | 300 s                | `asystole` (deterioration) | 5 minutes in this phase without ROSC     |
| Instructor |                      | `rosc`                     | Return of spontaneous circulation (ROSC) |

### VF after the 2nd shock (`vf-after-second-shock`)

VF persists after the second shock. Compressions continue and the team prepares the third shock. Adrenaline and amiodarone are prepared, but given only after the third shock.

Patient: vf-coarse.

| Task            | Label                                                                |
| --------------- | -------------------------------------------------------------------- |
| `resume-cpr`    | Resume compressions at once after the shock, keep the pauses short   |
| `prepare-drugs` | Prepare adrenaline and amiodarone, to be given after the third shock |
| `third-shock`   | Third shock after the rhythm check (at least 150 J)                  |

| Source     | Condition            | To                         | Label                                    |
| ---------- | -------------------- | -------------------------- | ---------------------------------------- |
| Monitor    | defibrillate ≥ 150 J | `vf-after-third-shock`     | Third shock                              |
| Time       | 300 s                | `asystole` (deterioration) | 5 minutes in this phase without ROSC     |
| Instructor |                      | `rosc`                     | Return of spontaneous circulation (ROSC) |

### VF after the 3rd shock (`vf-after-third-shock`)

VF persists after the third shock. The team gives adrenaline and amiodarone and prepares the fourth shock. ROSC follows; for persistent fibrillation the instructor moves on to the refractory phase.

Patient: vf-coarse.

| Task                | Label                                                | Deadline |
| ------------------- | ---------------------------------------------------- | -------- |
| `adrenaline`        | Adrenaline 1 mg IV or IO                             | 120 s    |
| `amiodarone`        | Amiodarone 300 mg IV or IO                           |          |
| `fourth-shock`      | Fourth shock after the rhythm check (at least 150 J) |          |
| `reversible-causes` | Review the reversible causes (4Hs and 4Ts)           |          |

| Source     | Condition            | To                         | Label                                |
| ---------- | -------------------- | -------------------------- | ------------------------------------ |
| Monitor    | defibrillate ≥ 150 J | `rosc`                     | Fourth shock                         |
| Time       | 300 s                | `asystole` (deterioration) | 5 minutes in this phase without ROSC |
| Instructor |                      | `refractory-vf`            | Fibrillation persists                |

### Refractory VF (`refractory-vf`)

VF persists after repeated shocks and the first doses of the drugs. The team looks for a cause, repeats adrenaline and considers changing the pad position before the next shock.

Patient: vf-coarse.

| Task                | Label                                                     |
| ------------------- | --------------------------------------------------------- |
| `pad-position`      | Consider a different pad position                         |
| `second-adrenaline` | Further dose of adrenaline 3 to 5 minutes after the first |
| `review-causes`     | Review the reversible causes again                        |

- Note on `pad-position`: The instructor decides when the rhythm changes.

| Source     | Condition            | To                         | Label                                    |
| ---------- | -------------------- | -------------------------- | ---------------------------------------- |
| Monitor    | defibrillate ≥ 150 J | `rosc`                     | Next shock                               |
| Time       | 480 s                | `asystole` (deterioration) | 8 minutes in this phase without ROSC     |
| Instructor |                      | `rosc`                     | Return of spontaneous circulation (ROSC) |

### ROSC (`rosc`)

The patient has a palpable pulse and is breathing. Blood pressure is low, the condition is unstable.

Patient: sinus 100/min, spo2 92, etco2 35, rr 20, systolic 90, diastolic 60, unstable.

| Task             | Label                                        |
| ---------------- | -------------------------------------------- |
| `confirm-rosc`   | Confirm pulse and signs of life              |
| `abcde`          | ABCDE approach, check airway and ventilation |
| `raise-pressure` | Stabilise the blood pressure                 |

- Note on `raise-pressure`: After fluids or drugs, raise the pressure by hand in the patient card.

| Source     | Condition | To          | Label                     |
| ---------- | --------- | ----------- | ------------------------- |
| Task       | all tasks | `post-rosc` | Post-ROSC tasks completed |
| Instructor |           | `post-rosc` | Post-ROSC care            |

### After ROSC (`post-rosc`)

The patient is stabilised. Target SpO2 94 to 98 %, a 12-lead ECG and a pre-alert to the receiving unit are needed.

Patient: sinus 90/min, spo2 96, etco2 38, rr 16, systolic 110, diastolic 70, stable.

| Task               | Label                        | Auto               |
| ------------------ | ---------------------------- | ------------------ |
| `spo2-target`      | Target SpO2 94 to 98 %       |                    |
| `twelve-lead`      | Acquire a 12-lead ECG        | twelveLeadAcquired |
| `notify-receiving` | Pre-alert the receiving unit |                    |

| Source     | Condition | To         | Label                   |
| ---------- | --------- | ---------- | ----------------------- |
| Task       | all tasks | `handover` | Tasks completed         |
| Instructor |           | `handover` | Handover of the patient |

### Handover (`handover`) (end)

The patient is ready for handover. The team gives a structured report.

Patient: sinus 85/min, spo2 97, systolic 114, diastolic 72, rr 14, etco2 40.

| Task                  | Label                                      |
| --------------------- | ------------------------------------------ |
| `structured-handover` | Hand over the patient in a structured form |

### Asystole (`asystole`) (end of a branch, deterioration)

Ventricular fibrillation has deteriorated into asystole. Untreated ventricular fibrillation leads to loss of electrical activity.

Patient: asystole.

| Task                           | Label                                            |
| ------------------------------ | ------------------------------------------------ |
| `switch-to-asystole-algorithm` | Continue with the non-shockable rhythm algorithm |

## Extra tasks (not tied to a phase)

- Communication:
  - The team leader assigned roles
  - Orders are repeated back and confirmed
  - The team was informed about the patient's condition
- Scene orientation:
  - Check the safety of the scene
  - Obtain the history from bystanders
