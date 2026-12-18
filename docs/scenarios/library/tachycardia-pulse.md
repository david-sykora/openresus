# Tachycardia with a pulse (`tachycardia-pulse`)

| File                               | Czech title          | Category | Group   | Patient              | Phases | Mode   | Minutes |
| ---------------------------------- | -------------------- | -------- | ------- | -------------------- | ------ | ------ | ------- |
| `scenarios/tachycardia-pulse.yaml` | Tachykardie s pulzem | `rhythm` | `adult` | man, 58 years, 85 kg | 7      | `auto` | 15      |

How to read this page: [`../library.md`](../library.md#reading-a-scenario-page). No clinician has reviewed this scenario;
check it against your local protocol before teaching (SC-OQ-02).

**Story.** Man (58) with chest pain, a fast regular tachycardia, hypotension and a worsening condition. The unstable patient needs synchronised cardioversion. An unsynchronised shock is a trap.

**Briefing for the team.** The crew is called to a man who has had palpitations since the morning and new pressure in the chest. He is pale, sweating and breathing fast. You arrive with a monitor and a defibrillator.

**Clock.** "since arrival". **Key tasks.** `sync-on`, `sync-shock`, `twelve-lead`.

## Sources

ERC 2025 guidelines, Adult advanced life support, peri-arrest tachycardia (instability signs, synchronised cardioversion, amiodarone); own wording.

## For the clinical review

- Amiodarone in the unstable patient with a pulse follows the order of the ERC 2025 tachycardia algorithm: up to 3 synchronised
  attempts, and after 3 failed shocks amiodarone 300 mg IV over 10 to 20 minutes and another shock. The task names the infusion time so that the
  fast bolus of the arrest is not carried over to a patient with a pulse.

## Phases, tasks and transitions

### Unstable tachycardia (`unstable-tachycardia`)

The patient is conscious, has a palpable fast pulse, hypotension and chest pain. This is unstable tachycardia with a pulse. The correct approach is synchronised cardioversion once sedation is secured.

Patient: svt 190/min, spo2 93, systolic 78, diastolic 46, rr 24, etco2 32.

| Task                 | Label                                                                       | Auto                             | Deadline |
| -------------------- | --------------------------------------------------------------------------- | -------------------------------- | -------- |
| `assess-instability` | Recognise the instability (hypotension, chest pain, impaired consciousness) |                                  |          |
| `oxygen-access`      | Oxygen and IV access                                                        |                                  |          |
| `sedation`           | Secure sedation or analgesia before cardioversion                           |                                  |          |
| `sync-on`            | Switch on synchronisation (SYNC)                                            | syncChanged                      |          |
| `sync-shock`         | Synchronised shock (at least 70 J)                                          | defibrillate ≥ 70 J synchronized | 300 s    |

- Note on `sedation`: After giving sedation, adjust the patient's consciousness and pressure by hand.

| Source     | Condition                        | To                                 | Label                  |
| ---------- | -------------------------------- | ---------------------------------- | ---------------------- |
| Monitor    | defibrillate ≥ 70 J synchronized | `persistent-tachycardia`           | Synchronised shock     |
| Monitor    | defibrillate not synchronized    | `vf-deterioration` (deterioration) | Unsynchronised shock   |
| Instructor |                                  | `sinus-rhythm`                     | Return of sinus rhythm |

### Tachycardia persists (`persistent-tachycardia`)

The first cardioversion did not terminate the rhythm; still unstable. Repeat with a higher energy; amiodarone only after 3 failed shocks. Sync may switch off after a shock; check it.

Patient: svt 175/min, spo2 93, systolic 80, diastolic 48, rr 24, etco2 32, unstable.

| Task                | Label                                                                                              |
| ------------------- | -------------------------------------------------------------------------------------------------- |
| `sync-shock-again`  | Repeat the synchronised shock with a higher energy (at least 120 J)                                |
| `amiodarone-option` | After 3 failed synchronised shocks, amiodarone 300 mg IV over 10 to 20 minutes, then another shock |
| `reassess`          | Reassess the patient after the shock                                                               |

| Source     | Condition                         | To                                 | Label                     |
| ---------- | --------------------------------- | ---------------------------------- | ------------------------- |
| Monitor    | defibrillate ≥ 120 J synchronized | `sinus-rhythm`                     | Second synchronised shock |
| Monitor    | defibrillate not synchronized     | `vf-deterioration` (deterioration) | Unsynchronised shock      |
| Instructor |                                   | `sinus-rhythm`                     | Return of sinus rhythm    |

### Sinus rhythm (`sinus-rhythm`)

The rhythm has changed to sinus, the pressure is rising and the pain is easing. The team acquires a 12-lead ECG and examines the patient again.

Patient: sinus 88/min, spo2 97, systolic 118, diastolic 72, rr 16, etco2 38, stable.

| Task              | Label                                               | Auto               |
| ----------------- | --------------------------------------------------- | ------------------ |
| `twelve-lead`     | Acquire a 12-lead ECG                               | twelveLeadAcquired |
| `reassess-stable` | Reassess the patient and monitor the rhythm         |                    |
| `cause-search`    | Look for the cause (electrolytes, ischaemia, drugs) |                    |

| Source     | Condition | To         | Label                   |
| ---------- | --------- | ---------- | ----------------------- |
| Task       | all tasks | `handover` | Tasks completed         |
| Instructor |           | `handover` | Handover of the patient |

### Handover (`handover`) (end)

The patient is stable and ready for handover to the hospital.

Patient: sinus 80/min, spo2 97, systolic 122, diastolic 76, rr 16, etco2 38.

| Task                  | Label                                      |
| --------------------- | ------------------------------------------ |
| `structured-handover` | Hand over the patient in a structured form |

### Ventricular fibrillation (`vf-deterioration`) (deterioration)

The unsynchronised shock fell outside the safe window of the cardiac cycle and caused ventricular fibrillation. The patient is in cardiac arrest; this is a different scenario.

Patient: vf-coarse.

| Task        | Label                                                    |
| ----------- | -------------------------------------------------------- |
| `start-cpr` | Start chest compressions and defibrillate unsynchronised |

| Source     | Condition            | To                         | Label                                      |
| ---------- | -------------------- | -------------------------- | ------------------------------------------ |
| Monitor    | defibrillate ≥ 150 J | `vf-recovered`             | Defibrillation (at least 150 J)            |
| Time       | 300 s                | `asystole` (deterioration) | 5 minutes in this phase without ROSC       |
| Instructor |                      | `vf-recovered`             | Return of circulation after defibrillation |

### Asystole (`asystole`) (end of a branch, deterioration)

Untreated ventricular fibrillation has deteriorated into asystole.

Patient: asystole.

| Task                 | Label                                            |
| -------------------- | ------------------------------------------------ |
| `asystole-algorithm` | Continue with the non-shockable rhythm algorithm |

### ROSC after defibrillation (`vf-recovered`) (end)

The team started resuscitation, defibrillation terminated the ventricular fibrillation and circulation returned. The patient is unstable and needs post-ROSC care.

Patient: sinus 100/min, spo2 92, systolic 90, diastolic 60, rr 20, etco2 35, unstable.

| Task             | Label                                             |
| ---------------- | ------------------------------------------------- |
| `post-rosc-care` | Continue with post-ROSC care (ABCDE, 12-lead ECG) |

## Extra tasks (not tied to a phase)

- Communication:
  - The team leader assigned roles
  - The patient was informed about the cardioversion and sedation
- Scene orientation:
  - Check the safety of the scene
  - Obtain the history and a list of medicines
