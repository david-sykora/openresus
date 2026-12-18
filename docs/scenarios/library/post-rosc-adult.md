# Post-ROSC care (adult) (`post-rosc-adult`)

| File                             | Czech title            | Category   | Group   | Patient                | Phases | Mode   | Minutes |
| -------------------------------- | ---------------------- | ---------- | ------- | ---------------------- | ------ | ------ | ------- |
| `scenarios/post-rosc-adult.yaml` | Péče po ROSC (dospělý) | `postRosc` | `adult` | woman, 68 years, 70 kg | 6      | `auto` | 15      |

How to read this page: [`../library.md`](../library.md#reading-a-scenario-page). No clinician has reviewed this scenario;
check it against your local protocol before teaching (SC-OQ-02).

**Story.** Woman (68) after successful resuscitation, hypoventilating, with a low mean arterial pressure. The team must reach the post-ROSC targets. If MAP stays below 65 mmHg for four minutes, VF recurs.

**Briefing for the team.** The crew has just restored circulation in a woman after an arrest at home. She is unconscious, breathing inadequately, blood pressure low. Awaiting transfer to a hospital with coronary intervention.

**Clock.** "since ROSC". **Key tasks.** `oxygen-target`, `map-target`, `twelve-lead`.

## Sources

ERC 2025 guidelines, Post-resuscitation care (oxygen target 94 to 98 %, normocapnia, mean arterial pressure of at least 65 mmHg, 12-lead ECG, destination); own wording.

## Phases, tasks and transitions

### Post-ROSC targets (`goals`)

She has a pulse, but SpO2 is low and MAP is below 65 mmHg. The team titrates oxygen, stabilises the pressure and acquires a 12-lead ECG. Without a rise in pressure she worsens within four minutes.

Patient: sinus 98/min, spo2 89, etco2 46, rr 9, systolic 92, diastolic 46.

| Task            | Label                                               | Auto               | Deadline |
| --------------- | --------------------------------------------------- | ------------------ | -------- |
| `oxygen-target` | Titrate oxygen to SpO2 94 to 98 %                   |                    |          |
| `map-target`    | Keep the mean arterial pressure at 65 mmHg or above |                    |          |
| `normocapnia`   | Aim for a normal EtCO2 (35 to 45 mmHg)              |                    |          |
| `twelve-lead`   | Acquire a 12-lead ECG                               | twelveLeadAcquired | 600 s    |
| `glucose`       | Measure the blood glucose                           |                    |          |

- Note on `oxygen-target`: After adjusting the oxygen, raise the SpO2 by hand in the patient card.
- Note on `map-target`: After fluids or a vasopressor, raise the pressure by hand in the patient card.

| Source     | Condition                     | To                           | Label                                                 |
| ---------- | ----------------------------- | ---------------------------- | ----------------------------------------------------- |
| Task       | `oxygen-target`, `map-target` | `stabilised`                 | Oxygen and pressure on target                         |
| Patient    | `mean` below 65 for 240 s     | `vf-relapse` (deterioration) | Mean arterial pressure below 65 mmHg for four minutes |
| Instructor |                               | `stabilised`                 | Patient stabilised                                    |

### Stabilised patient (`stabilised`)

SpO2 and pressure are on target. The team looks for the cause of the arrest, controls the temperature and chooses the destination.

Patient: sinus 84/min, spo2 96, etco2 38, rr 14, systolic 118, diastolic 70, stable.

| Task           | Label                                                                          |
| -------------- | ------------------------------------------------------------------------------ |
| `cause-search` | Look for the cause of the arrest (ischaemia, pulmonary embolism, electrolytes) |
| `temperature`  | Avoid fever and control the temperature                                        |
| `destination`  | Choose a hospital with coronary intervention and intensive care                |

| Source     | Condition | To         | Label                   |
| ---------- | --------- | ---------- | ----------------------- |
| Task       | all tasks | `handover` | Tasks completed         |
| Instructor |           | `handover` | Handover of the patient |

### Handover (`handover`) (end)

The patient is stable and ready for handover to the hospital.

Patient: sinus 80/min, spo2 96, systolic 120, diastolic 72, rr 14, etco2 38.

| Task                  | Label                                      |
| --------------------- | ------------------------------------------ |
| `structured-handover` | Hand over the patient in a structured form |

### Recurrent ventricular fibrillation (`vf-relapse`) (deterioration)

The persistent low pressure led to myocardial hypoperfusion and the patient fell back into ventricular fibrillation.

Patient: vf-coarse.

| Task          | Label                                  |
| ------------- | -------------------------------------- |
| `restart-cpr` | Restart resuscitation and defibrillate |

| Source     | Condition     | To                         | Label                                                            |
| ---------- | ------------- | -------------------------- | ---------------------------------------------------------------- |
| Task       | `restart-cpr` | `rosc-again`               | Resuscitation restarted and the shock given, circulation returns |
| Time       | 300 s         | `asystole` (deterioration) | 5 minutes in this phase without ROSC                             |
| Instructor |               | `rosc-again`               | Return of circulation after defibrillation                       |

### Asystole (`asystole`) (end of a branch, deterioration)

Untreated ventricular fibrillation has deteriorated into asystole.

Patient: asystole.

| Task                 | Label                                            |
| -------------------- | ------------------------------------------------ |
| `asystole-algorithm` | Continue with the non-shockable rhythm algorithm |

### ROSC again (`rosc-again`) (end)

The team restarted resuscitation and defibrillation terminated the ventricular fibrillation. Circulation returned, but the pressure is low again and the patient is unstable.

Patient: sinus 100/min, spo2 92, systolic 90, diastolic 60, rr 20, etco2 35, unstable.

| Task             | Label                                                     |
| ---------------- | --------------------------------------------------------- |
| `post-rosc-care` | Reach the post-ROSC targets again (oxygen, pressure, ECG) |

## Extra tasks (not tied to a phase)

- Communication:
  - The team leader assigned roles
  - The family was informed about the condition and the next steps
- Scene orientation:
  - Check the safety of the scene
  - Obtain the history and the course of the arrest from the witness
