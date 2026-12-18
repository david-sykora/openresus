# Acute dyspnoea: pulmonary oedema (`acute-dyspnoea`)

| File                            | Czech title                 | Category    | Group   | Patient              | Phases | Mode   | Minutes |
| ------------------------------- | --------------------------- | ----------- | ------- | -------------------- | ------ | ------ | ------- |
| `scenarios/acute-dyspnoea.yaml` | Akutní dušnost: plicní edém | `breathing` | `adult` | man, 68 years, 90 kg | 8      | `auto` | 20      |

How to read this page: [`../library.md`](../library.md#reading-a-scenario-page). No clinician has reviewed this scenario;
check it against your local protocol before teaching (SC-OQ-02).

**Story.** Man (68) with heart failure woke at night unable to breathe, pink frothy sputum, SpO2 84 %, pressure 190/105. Sitting
up, oxygen, CPAP, nitrates, a diuretic; untreated hypoxia ends in arrest.

**Briefing for the team.** A man with known heart failure woke at 3 a.m. unable to breathe. He sits on the edge of the bed,
gasping, coughing up pink frothy sputum, cold and sweaty. You arrive with the monitor.

**Clock.** "since arrival". **Key tasks.** `sit-up-oxygen`, `cpap`, `nitrate`, `twelve-lead`.

## Sources

The ERC 2025 guidelines cover little of this scenario: the Adult advanced life support chapter names heart failure
with pulmonary oedema only as a sign of a deteriorating patient and lists non-invasive ventilation among the oxygen-enriched
environments to mind during defibrillation; the executive summary and the Post-resuscitation care chapter give the oxygen target
of 94 to 98 % and the post-ROSC targets (normocapnia); the ALS algorithm (adrenaline 1 mg IV or IO every 3 to 5 minutes, 30:2,
hypoxia among the reversible causes) is from the Adult advanced life support chapter. Everything else (sitting position, early
CPAP or NIV, nitrates above a systolic pressure of 110 mmHg, the loop diuretic, no routine opioids, the triggers, the signs of
exhaustion) is general clinical practice at the level of the European cardiology society's heart failure guideline and listed
below for the review. Own wording.

## For the clinical review

- The oxygen target 94 to 98 % is from the ERC text; the target 88 to 92 % for known COPD is general clinical practice (the
  national oxygen guidance of several countries); the patient of the scenario has no COPD.
- Early CPAP or NIV in cardiogenic pulmonary oedema with respiratory distress is general clinical practice; the pressures are left
  to the local protocol on purpose (no value in the text).
- The nitrate threshold "while the systolic pressure is above 110 mmHg" and the order "sublingual first, then an IV infusion
  titrated to the pressure" are general clinical practice; the scenario names no dose.
- The loop diuretic "furosemide 40 mg as he takes it at home" is the common starting dose for a patient already on a loop
  diuretic (general clinical practice, the heart failure guidelines give the home dose or more as the start); a higher dose is
  left to the local protocol. The task names the generic drug, as the other scenarios do; it is not a trademark.
- "Avoid routine opioids" reflects the current heart failure guidance (opioids are not recommended routinely in acute pulmonary
  oedema); general clinical practice.
- "Keep the fluids to a minimum" with the IV access is a judgement call for a patient who is overloaded.
- The triggers listed (ACS, arrhythmia, hypertensive crisis, missed medication, infection) are the common precipitants named in
  the heart failure guidelines; the history gives "missed his tablets for 3 days" as the trigger of this patient.
- The strain pattern is a scenario choice: the catalogue has no strain morphology, so the 12-lead shows plain sinus tachycardia
  without ST elevation and the note of the 12-lead task tells the instructor to add the strain pattern by word.
- The deterioration by a patient vital (SpO2 below 80 % for 4 minutes) fires only when the instructor lowers the SpO2 by hand (the
  phases set 84 % and 91 %); it is the way to punish a team that gives neither oxygen nor CPAP. The exhaustion phase shows a
  hypoxic bradycardia (40/min, SpO2 70 %, EtCO2 68 mmHg) and tells the team to ventilate rather than pace; the choice of the
  numbers is a teaching aid.
- The times of the branch (exhaustion to the arrest in 3 minutes, the arrest to asystole in 8 minutes) compress the course for
  the training, as in the other scenarios.
- There are no ramps: the improvement on CPAP and nitrates is a phase change; the notes on `sit-up-oxygen`, `cpap` and `nitrate`
  ask the instructor to change SpO2, the breathing rate and the pressure by hand.
- The file order puts the red phases (`exhaustion`, `pea-arrest`) before `improving`, because a transition leads only to a later
  phase and the instructor's way back from the exhaustion is to the improving phase.
- The improving phase uses `sinus` at 98/min, as the catalogue's `sinus-tachycardia` starts at 101/min.
- No phase sets `hemodynamics`: the hypertension, the SpO2 of 84 % and the hypoxic exhaustion are in the numbers of each
  phase. The vitals a phase sets win over the preset of `hemodynamics`, so the state could be added without changing the numbers.

## Phases, tasks and transitions

### Respiratory distress (`respiratory-distress`)

Cardiogenic pulmonary oedema, crackles over both lungs, frothy sputum, hypertension, SpO2 84 %. Sit up, oxygen to 94 to 98 %,
12-lead ECG, IV access, early CPAP, a nitrate while the pressure is high.

Patient: sinus-tachycardia 118/min, spo2 84, rr 32, systolic 190, diastolic 105, etco2 32.

| Task            | Label                                                                                                                     | Auto               | Deadline |
| --------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------ | -------- |
| `sit-up-oxygen` | Sit him upright with the legs down and give high-flow oxygen, titrated to SpO2 94 to 98 % (88 to 92 % only in known COPD) |                    | 120 s    |
| `assess`        | Recognise the pulmonary oedema, crackles, frothy sputum, raised pressure; measure the pressure and attach the monitor     |                    |          |
| `twelve-lead`   | Acquire a 12-lead ECG to look for the cause                                                                               | twelveLeadAcquired | 600 s    |
| `iv-access`     | Secure IV access and keep the fluids to a minimum                                                                         |                    |          |
| `cpap`          | Start CPAP or NIV early when available, pressures by the local protocol; keep talking to the patient                      |                    | 600 s    |
| `nitrate`       | Nitrate while the systolic pressure is above 110 mmHg, sublingual first, then an IV infusion titrated to the pressure     |                    | 480 s    |

- Note on `sit-up-oxygen`: After the oxygen, raise the SpO2 by hand in the patient card.
- Note on `twelve-lead`: The trace shows sinus tachycardia without ST elevation but no strain pattern: tell the team the 12-lead also shows a strain pattern.
- Note on `cpap`: After CPAP, raise the SpO2 and lower the breathing rate by hand in the patient card.
- Note on `nitrate`: After the nitrate, lower the pressure by hand in the patient card.

| Source     | Condition                          | To                           | Label                                |
| ---------- | ---------------------------------- | ---------------------------- | ------------------------------------ |
| Task       | `sit-up-oxygen`, `cpap`, `nitrate` | `on-cpap`                    | Oxygen, CPAP and the nitrate started |
| Patient    | `spo2` below 80 for 240 s          | `exhaustion` (deterioration) | SpO2 below 80 % for 4 minutes        |
| Instructor |                                    | `on-cpap`                    | CPAP running                         |

### On CPAP and nitrates (`on-cpap`)

CPAP is on, the nitrate runs; SpO2 91 %, breathing 26/min, pressure 160/95. A loop diuretic IV, no routine opioids, the search for
the trigger, a watch for exhaustion; intubation ready if NIV fails.

Patient: sinus-tachycardia 108/min, spo2 91, rr 26, systolic 160, diastolic 95, etco2 36.

| Task               | Label                                                                                                                     |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| `diuretic`         | Loop diuretic IV, furosemide 40 mg as he takes it at home; a higher dose only by the local protocol                       |
| `avoid-opioids`    | Avoid routine opioids; the distress is treated with the position, CPAP and the nitrate                                    |
| `trigger-search`   | Look for the trigger, ACS, arrhythmia, hypertensive crisis, missed medication, infection                                  |
| `titrate-nitrate`  | Titrate the nitrate infusion to the pressure and reassess every few minutes; stop it if the systolic falls below 110 mmHg |
| `watch-exhaustion` | Watch for exhaustion, rising EtCO2, falling consciousness, slowing breathing; prepare for intubation if NIV fails         |

| Source     | Condition                                        | To                           | Label                                              |
| ---------- | ------------------------------------------------ | ---------------------------- | -------------------------------------------------- |
| Task       | `diuretic`, `trigger-search`, `watch-exhaustion` | `improving`                  | Diuretic given, trigger sought, exhaustion watched |
| Patient    | `spo2` below 80 for 240 s                        | `exhaustion` (deterioration) | SpO2 below 80 % for 4 minutes                      |
| Instructor |                                                  | `improving`                  | Patient improving                                  |

### Exhaustion, hypoxic bradycardia (`exhaustion`) (deterioration)

Without oxygen and pressure support he tired out, drowsy, breathing slowly, SpO2 70 %, the hypoxia slowed the heart to 40/min. The
bradycardia is hypoxic, ventilate first, pacing is not the answer.

Patient: sinus-bradycardia 40/min, spo2 70, rr 8, systolic 95, diastolic 60, etco2 68.

| Task                  | Label                                                                                                                       |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `bag-mask`            | Ventilate with a bag and mask with 100 % oxygen and PEEP, call for a second crew with a physician                           |
| `treat-hypoxia-first` | Treat the hypoxia, not the rhythm, no atropine or pacing before the oxygenation improves; prepare for intubation and arrest |

| Source     | Condition                         | To                           | Label                                                      |
| ---------- | --------------------------------- | ---------------------------- | ---------------------------------------------------------- |
| Task       | `bag-mask`, `treat-hypoxia-first` | `improving`                  | Ventilation with oxygen started, the hypoxia treated first |
| Time       | 180 s                             | `pea-arrest` (deterioration) | 3 minutes in this phase: hypoxic arrest                    |
| Instructor |                                   | `improving`                  | Ventilation works, the patient recovers                    |

### Hypoxic arrest (PEA) (`pea-arrest`) (deterioration)

The hypoxic bradycardia became an arrest with electrical activity but no pulse. CPR, adrenaline 1 mg IV or IO, a secured airway and
ventilation with oxygen; the cause is hypoxia.

Patient: pea 60/min.

| Task            | Label                                                                                                    |
| --------------- | -------------------------------------------------------------------------------------------------------- |
| `start-cpr`     | Start CPR 30:2 and follow the non-shockable rhythm algorithm                                             |
| `adrenaline-iv` | Adrenaline 1 mg IV or IO at once, repeated every 3 to 5 minutes                                          |
| `airway-arrest` | Secure the airway, ventilate with 100 % oxygen and check the chest rise; hypoxia is the reversible cause |

| Source     | Condition | To                         | Label                                    |
| ---------- | --------- | -------------------------- | ---------------------------------------- |
| Time       | 480 s     | `asystole` (deterioration) | 8 minutes in this phase without ROSC     |
| Instructor |           | `rosc`                     | Return of spontaneous circulation (ROSC) |

### Improving (`improving`)

SpO2 95 %, breathing 20/min, pressure 140/85, the sputum is clearing. CPAP stays on for the transport; the receiving unit is
pre-alerted and the response is documented.

Patient: sinus 98/min, spo2 95, rr 20, systolic 140, diastolic 85, etco2 38.

| Task                 | Label                                                                                                                  |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `pre-alert`          | Pre-alert the receiving unit, pulmonary oedema on CPAP, the need for NIV continues, a cardiology or intensive care bed |
| `continue-cpap`      | Keep CPAP on during the transport; check the oxygen supply and the mask seal before moving                             |
| `reassess-improving` | Confirm the improvement, breathing rate, SpO2, pressure, sputum, consciousness; record the response to the treatment   |

| Source     | Condition | To         | Label                   |
| ---------- | --------- | ---------- | ----------------------- |
| Task       | all tasks | `handover` | Ready for transport     |
| Instructor |           | `handover` | Handover of the patient |

### Handover (`handover`) (end)

The patient is sitting, on CPAP and stable. Handover to the cardiology or intensive care unit with a structured report (ATMIST).

Patient: sinus 92/min, spo2 96, rr 18, systolic 135, diastolic 80, etco2 38.

| Task                  | Label                                                                                                 |
| --------------------- | ----------------------------------------------------------------------------------------------------- |
| `structured-handover` | Hand over in a structured form, with the time of onset, the pressures, the treatment and the response |

### ROSC after hypoxic arrest (`rosc`) (end)

Circulation returned after ventilation and adrenaline. He is unconscious and ventilated; the lungs are still wet. Post-ROSC
targets, PEEP, and transport to intensive care.

Patient: sinus-tachycardia 110/min, spo2 92, etco2 40, rr 14, systolic 100, diastolic 60.

| Task             | Label                                                                                                    |
| ---------------- | -------------------------------------------------------------------------------------------------------- |
| `post-rosc-care` | Post-ROSC care, oxygen to SpO2 94 to 98 %, normocapnia, PEEP for the oedema, transport to intensive care |

### Asystole (`asystole`) (end of a branch, deterioration)

The arrest with PEA has deteriorated into asystole. The team continues the non-shockable rhythm algorithm and the ventilation.

Patient: asystole.

| Task                 | Label                                            |
| -------------------- | ------------------------------------------------ |
| `asystole-algorithm` | Continue with the non-shockable rhythm algorithm |

## Extra tasks (not tied to a phase)

- Communication:
  - The team leader assigned roles
  - Orders are repeated back and confirmed
  - The patient is reassured and told what the mask does; the wife is informed
- Scene orientation:
  - Check the scene and make room to sit the patient up and to work
  - Ask about the heart failure, the medication and missed tablets; look at the ankles and the neck veins

## Recorded runs and tests

- `packages/scenario-engine/src/fixtures/runs-acute-dyspnoea.test-support.ts` (checked by `runs-acute-dyspnoea.test.ts` and
  `fixtures.test.ts`): the good team passes `respiratory-distress`, `on-cpap`, `improving` and `handover`; the struggling team
  recognises the oedema but gives neither oxygen nor CPAP (SpO2 74 % in the ticks) and ends in `exhaustion`, `pea-arrest` and
  `asystole`.
- `apps/server/src/realtime/scenario/scenario-play-acute-dyspnoea.test.ts`: the real runtime plays the same path with the 12-lead
  from the device, the exhaustion after the instructor lowers the SpO2 with the way back to the improving phase, and the
  untreated exhaustion through the arrest with PEA to asystole.
