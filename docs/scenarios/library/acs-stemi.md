# Acute coronary syndrome with ST elevation (`acs-stemi`)

| File                       | Czech title                       | Category | Group   | Patient              | Phases | Mode   | Minutes |
| -------------------------- | --------------------------------- | -------- | ------- | -------------------- | ------ | ------ | ------- |
| `scenarios/acs-stemi.yaml` | Akutní koronární syndrom se STEMI | `rhythm` | `adult` | man, 58 years, 90 kg | 7      | `auto` | 20      |

How to read this page: [`../library.md`](../library.md#reading-a-scenario-page). No clinician has reviewed this scenario;
check it against your local protocol before teaching (SC-OQ-02).

**Story.** Man (58) with 40 minutes of crushing chest pain, sweating and nausea. The 12-lead ECG shows an inferior STEMI; aspirin,
nitrate, analgesia, pre-alert of the catheter laboratory and transfer for PCI.

**Briefing for the team.** A man of about 60 called for pressure behind the breastbone that began 40 minutes ago while climbing
stairs. He is pale, sweating and feels sick. You arrive with a monitor and a defibrillator.

**Clock.** "since the first contact". **Key tasks.** `twelve-lead`, `aspirin`, `pci-alert`, `pads-precaution`.

## Sources

The ERC 2025 guidelines have no chapter on acute coronary syndromes. What the ERC text does say was checked: the
executive summary (coronary thrombosis: STEMI networks, transfer to a centre with PCI, coronary angiography within 120 minutes of
the diagnosis, fibrinolysis where a greater delay is expected), the adult ALS chapter (early recognition of an acute coronary
syndrome by EMS teams with a 12-lead ECG shortens the time to reperfusion; VF with the pads on is treated by the ALS algorithm), the
first aid chapter (chewable aspirin early for cardiac chest pain, nitrate only for a patient who already has it prescribed) and
the post-resuscitation chapter (oxygen target 94 to 98 % after ROSC, angiography first when ST elevation persists). Everything
else (the 10-minute window for the 12-lead ECG, the aspirin loading dose, the nitrate conditions, the opioid with an antiemetic,
no routine oxygen, right-sided and posterior leads, the P2Y12 inhibitor and anticoagulant "according to the local protocol") is
general cardiology practice at the level of the ESC guideline on acute coronary syndromes; own wording.

## For the clinical review

- Instructor note: 1.0 has 15 acute coronary syndrome presets for the 12-lead ECG. The instructor sets the inferior STEMI pattern
  (STEMI inferior – RCA) by hand at the start, in the rhythm column on the screen of the run, Advanced › Myocardial ischemia; a scenario cannot set it yet
  (`docs/ideas.md`, a scenario field `ecgPathology`). The note of the task `twelve-lead` says so. The monitor shows `sinus`
  (92/min) and then `sinus-bradycardia` (58/min, the vagal tone of an inferior infarction); the phase descriptions say what the
  12-lead ECG shows (ST elevation in II, III and aVF with reciprocal depression in I and aVL, V4R without elevation, V7 to V9
  checked).
- The 12-lead ECG within 10 minutes of the first contact (`deadlineMs` 600 s) is the ESC target; the ERC text asks for early
  12-lead ECG recognition by EMS without a number.
- Aspirin 150 to 300 mg chewed is the loading dose of general cardiology practice; the ERC first aid chapter states 150 to 500 mg
  for lay providers. The ranges overlap; the scenario keeps the narrower one (open question SC-OQ-30).
- No routine oxygen: the ESC threshold (SpO2 below 90 %) and the ERC first aid and post-ROSC target (94 to 98 %) differ, so the
  acute task leaves the number out ("only for hypoxaemia, titrated to the target of the local protocol") and the post-ROSC task
  uses the ERC target of 94 to 98 % (open question).
- Nitrate "only with a systolic pressure above 90 mmHg, no right-ventricular involvement and no recent phosphodiesterase
  inhibitor" is general practice; the scenario makes V4R negative so that nitrate is allowed. The time limit after a
  phosphodiesterase inhibitor differs by drug, so no number is written.
- The opioid is named ("morphine") as the usual example of general cardiology practice; the P2Y12 inhibitor and the anticoagulant
  are not named, as the choice is a local protocol. Fibrinolysis is mentioned as the alternative when the catheter laboratory cannot
  be reached in time, as the ERC executive summary states for the post-ROSC patient.
- The ventricular fibrillation trap is an `instructor` transition of the `stemi-diagnosed` phase (a phase holds one unconditional
  transition, otherwise the validator warns), so that phase has no hand-fired forward exit; the instructor moves a stuck team by
  marking `read-ecg` and `pci-alert`. The red branch recovers through `rosc-hypotension` to the shared `handover`.
- The ROSC phase sets `sinus-bradycardia` 54/min with systolic 86: the hypotension of an inferior infarction after an arrest,
  treated with a cautious fluid bolus and no nitrate (general practice). The pressure rises only by hand or when the phase changes
  to `handover` (systolic 118).
- The asystole end after 5 minutes without a shock keeps the convention of the arrest scenarios.
- The handover phase sets `sinus-bradycardia` 58/min for both paths; a team that comes from ROSC sees the rate rise from 54.

## Phases, tasks and transitions

### Chest pain (`chest-pain`)

The patient is awake, pale and sweating, with crushing pain behind the breastbone for 40 minutes. The team examines him, applies the
pads, acquires the 12-lead ECG within 10 minutes and gives aspirin.

Patient: sinus 92/min, spo2 95, systolic 150, diastolic 90, rr 18, etco2 38.

| Task               | Label                                                              | Auto               | Deadline |
| ------------------ | ------------------------------------------------------------------ | ------------------ | -------- |
| `abcde-monitoring` | Assess ABCDE, attach the monitor and pulse oximetry, rate the pain |                    |          |
| `twelve-lead`      | Acquire the 12-lead ECG within 10 minutes of the first contact     | twelveLeadAcquired | 600 s    |
| `pads-precaution`  | Apply the pads as a precaution and keep the defibrillator at hand  |                    | 600 s    |
| `aspirin`          | Aspirin 150 to 300 mg chewed, unless the patient is allergic       |                    | 600 s    |
| `iv-access`        | Secure IV access and measure the blood glucose                     |                    |          |

- Note on `twelve-lead`: At the start, set the 12-lead pattern by hand: rhythm › Advanced › Myocardial ischemia, STEMI inferior – RCA. The scenario cannot set it yet.

| Source     | Condition          | To                | Label                             |
| ---------- | ------------------ | ----------------- | --------------------------------- |
| Monitor    | twelveLeadAcquired | `stemi-diagnosed` | 12-lead ECG acquired              |
| Instructor |                    | `stemi-diagnosed` | Diagnosis made on the 12-lead ECG |

### Inferior STEMI (`stemi-diagnosed`)

The 12-lead ECG shows ST elevation in II, III and aVF with reciprocal depression in I and aVL. V4R shows no elevation, V7 to V9
are checked. The team alerts the catheter laboratory, treats the pain.

Patient: sinus-bradycardia 58/min, spo2 95, systolic 140, diastolic 86, rr 18, etco2 38.

| Task                 | Label                                                                                                                                        | Deadline |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| `read-ecg`           | Identify the inferior ST elevation in II, III and aVF and record V4R and V7 to V9 to check the right ventricle and the posterior wall        |          |
| `pci-alert`          | Pre-alert the catheter laboratory, send the ECG and agree on direct transfer for primary PCI                                                 | 600 s    |
| `nitrate`            | Nitrate sublingually only with a systolic pressure above 90 mmHg, no right-ventricular involvement and no recent phosphodiesterase inhibitor |          |
| `analgesia`          | Titrate an IV opioid (morphine) against the pain and give an antiemetic                                                                      |          |
| `oxygen-only-if-low` | No routine oxygen; give it only for hypoxaemia and titrate it to the target of the local protocol                                            |          |

- Note on `nitrate`: After the nitrate, lower the pressure by hand in the patient card.

| Source     | Condition               | To                          | Label                                          |
| ---------- | ----------------------- | --------------------------- | ---------------------------------------------- |
| Task       | `read-ecg`, `pci-alert` | `treatment-transport`       | Diagnosis read and catheter laboratory alerted |
| Instructor |                         | `vf-arrest` (deterioration) | Ventricular fibrillation                       |

### Treatment and transport (`treatment-transport`)

The catheter laboratory expects the patient. The team gives the antithrombotic drugs of the local protocol, keeps the time to
reperfusion under 120 minutes and moves him on the monitor, pads on.

Patient: sinus-bradycardia 58/min, spo2 96, systolic 128, diastolic 80, rr 16, etco2 38.

| Task                   | Label                                                                                                                                              |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `antithrombotics`      | P2Y12 inhibitor and anticoagulant according to the local protocol, as agreed with the catheter laboratory                                          |
| `reperfusion-window`   | Keep the time from the diagnostic ECG to reperfusion under 120 minutes; if the catheter laboratory cannot be reached in time, discuss fibrinolysis |
| `transport-monitoring` | Move the patient on the monitor with the pads on, reassess the pain and the pressure and watch for arrhythmia                                      |

| Source     | Condition | To         | Label                     |
| ---------- | --------- | ---------- | ------------------------- |
| Task       | all tasks | `handover` | Transport tasks completed |
| Instructor |           | `handover` | Handover of the patient   |

### Ventricular fibrillation (`vf-arrest`) (deterioration)

The patient suddenly lost consciousness and the monitor shows coarse ventricular fibrillation. The pads are already on, so the first
shock comes at once; CPR continues between the shocks.

Patient: vf-coarse.

| Task          | Label                                                                 | Auto                 | Deadline |
| ------------- | --------------------------------------------------------------------- | -------------------- | -------- |
| `start-cpr`   | Confirm the arrest and start CPR 30:2 while the defibrillator charges |                      |          |
| `first-shock` | First shock at once (at least 150 J)                                  | defibrillate ≥ 150 J | 60 s     |

| Source     | Condition            | To                         | Label                                    |
| ---------- | -------------------- | -------------------------- | ---------------------------------------- |
| Monitor    | defibrillate ≥ 150 J | `rosc-hypotension`         | First shock                              |
| Time       | 300 s                | `asystole` (deterioration) | 5 minutes in this phase without ROSC     |
| Instructor |                      | `rosc-hypotension`         | Return of spontaneous circulation (ROSC) |

### ROSC with hypotension (`rosc-hypotension`)

The shock restored a slow sinus rhythm with a pulse. The patient is hypotensive and not yet awake. Post-ROSC care, cautious fluids
for the right ventricle, no nitrate; the catheter laboratory is told.

Patient: sinus-bradycardia 54/min, spo2 93, etco2 38, systolic 86, diastolic 52, rr 14.

| Task                 | Label                                                                                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `confirm-rosc`       | Confirm the pulse and signs of life                                                                                             |
| `post-rosc-care`     | ABCDE after ROSC, oxygen to SpO2 94 to 98 %, ventilation to normocapnia, a cautious fluid bolus for the hypotension, no nitrate |
| `repeat-twelve-lead` | Repeat the 12-lead ECG after ROSC                                                                                               |
| `pci-after-arrest`   | Tell the catheter laboratory about the arrest; primary PCI within 120 minutes of the diagnosis still stands                     |

- Note on `post-rosc-care`: After the fluids, raise the pressure by hand in the patient card.

| Source     | Condition | To         | Label                     |
| ---------- | --------- | ---------- | ------------------------- |
| Task       | all tasks | `handover` | Post-ROSC tasks completed |
| Instructor |           | `handover` | Handover of the patient   |

### Handover (`handover`) (end)

The patient reaches the catheter laboratory on the monitor with the pads on and is handed over with a structured report.

Patient: sinus-bradycardia 58/min, spo2 96, systolic 118, diastolic 76, rr 16, etco2 38.

| Task                  | Label                                                                                                       |
| --------------------- | ----------------------------------------------------------------------------------------------------------- |
| `structured-handover` | Hand over in a structured form (ATMIST), with the time of the diagnostic ECG, the drugs given and any shock |

### Asystole (`asystole`) (end of a branch, deterioration)

Untreated ventricular fibrillation has deteriorated into asystole.

Patient: asystole.

| Task                 | Label                                            |
| -------------------- | ------------------------------------------------ |
| `asystole-algorithm` | Continue with the non-shockable rhythm algorithm |

## Extra tasks (not tied to a phase)

- Communication:
  - The team leader assigned roles
  - Orders are repeated back and confirmed
  - The patient was told the diagnosis and the plan of direct transfer to the catheter laboratory
- Scene orientation:
  - Ask about allergy to aspirin, bleeding, anticoagulants and a recent phosphodiesterase inhibitor
  - Record the time of the onset of the pain and the time of the diagnostic ECG

## Recorded runs and tests

- `packages/scenario-engine/src/fixtures/runs-acs-stemi.test-support.ts` (checked by `runs-acs-stemi.test.ts` and `fixtures.test.ts`): the
  good team passes `chest-pain`, `stemi-diagnosed`, `treatment-transport` and `handover`; the struggling team acquires the 12-lead
  ECG late, the instructor fires the ventricular fibrillation trap, no shock is given and the run ends in `asystole`.
- `apps/server/src/realtime/scenario/scenario-play-acs-stemi.test.ts`: the real runtime plays the main path, the trap with a
  shock of 150 J, `rosc-hypotension` and the shared handover, and the asystole branch by time.
