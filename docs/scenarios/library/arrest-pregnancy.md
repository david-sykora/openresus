# Cardiac arrest in pregnancy (`arrest-pregnancy`)

| File                              | Czech title           | Category | Group   | Patient                                   | Phases | Mode   | Minutes |
| --------------------------------- | --------------------- | -------- | ------- | ----------------------------------------- | ------ | ------ | ------- |
| `scenarios/arrest-pregnancy.yaml` | Zástava v těhotenství | `arrest` | `adult` | woman, 31 years, 85 kg, 34 weeks pregnant | 7      | `auto` | 25      |

How to read this page: [`../library.md`](../library.md#reading-a-scenario-page). No clinician has reviewed this scenario;
check it against your local protocol before teaching (SC-OQ-02).

**Story.** Woman (31), 34 weeks pregnant, collapsed after sudden dyspnoea and chest pain. PEA, left uterine displacement, early
obstetric and neonatal help, the hysterotomy as soon as possible, ROSC.

**Briefing for the team.** A partner calls: his pregnant wife suddenly could not breathe, held her chest and collapsed. She is
unresponsive and not breathing normally; he compresses on the floor. You arrive with the monitor.

**Clock.** "since the collapse". **Key tasks.** `uterine-displacement`, `call-obstetric-neonatal`, `adrenaline`, `hysterotomy-decision`.

## Sources

ERC 2025 guidelines, Cardiac arrest in special circumstances, section Cardiac arrest in pregnancy (the summary box, the
table of modifications to ALS in obstetric patients, the table of the 4 Hs, 4 Ts and 4 Ps, the paragraphs on aortocaval compression
and resuscitative hysterotomy), checked against the guideline text: consider pregnancy in any collapsed woman of childbearing age;
call a maternal arrest team with an obstetrician and a neonatologist; relieve the aortocaval compression as early as possible and
keep it throughout, manual left uterine displacement suggested over the lateral tilt; compression quality, ratio, hand position,
shock energies and the doses and timing of adrenaline and amiodarone unchanged; pads below the breast tissue, fetal monitors removed
before a shock; a stepwise airway by the most experienced provider because aspiration and failed intubation are more likely; IV or IO
access above the diaphragm; the 4 Hs and 4 Ts plus pre-eclampsia and eclampsia, puerperal sepsis, placental and uterine complications
and peripartum cardiomyopathy; calcium chloride 10 % 10 ml IV for magnesium overdose; resuscitative hysterotomy when the gestation is
over 20 weeks or the fundus is above the umbilicus, prepared early and done as soon as possible at the site of the arrest by a skilled
team, with the earlier guidance of starting at 4 minutes and delivering by 5 minutes named as the historical timing; in the
prehospital setting, without access and a trained clinician, time-critical transport to hospital; post-resuscitation care
multidisciplinary, prepared for major obstetric haemorrhage. ERC 2025 Adult advanced life support (adrenaline 1 mg every 3 to 5
minutes, amiodarone 300 mg after the 3rd shock) and Post-resuscitation care (SpO2 94 to 98 %, normocapnia). Own wording.

## For the clinical review

- The timing of the hysterotomy follows ERC 2025: the preparation starts in the first phase (`prepare-hysterotomy`), the decision
  is a task of the ALS phase "as soon as possible", and the former marks of 4 minutes to start and 5 minutes to deliver appear only
  in the note of that task as the earlier guidance (SC-OQ-18). The decision moves the scenario to the phase "Hysterotomy as
  soon as possible"; without a decision a `time` transition brings it 4 minutes after the ALS phase was entered.
- The hysterotomy is written as two alternatives the instructor ticks (option A at the scene by a qualified team, option B rapid
  transport with continuous CPR to a pre-alerted unit). Each alternative has its own `task` transition to ROSC: option A by itself,
  option B together with the pre-alert. The story (sudden dyspnoea, chest pain, a swollen leg) points to a pulmonary embolism; the scenario names
  it only as "the story points to an embolism" and leaves fibrinolysis out, because the ERC text treats thrombolysis in pregnancy as a
  consideration without a prehospital rule.
- The magnesium and calcium task is a question to the partner plus the rule (stop the infusion, calcium chloride 10 % 10 ml IV): this
  patient had no magnesium, so the task teaches the check, not the drug.
- The arrest rhythm is `pea` at 100/min; `vf-coarse` appears only when the instructor fires it from the hysterotomy phase. A second
  instructor transition in a phase would be shadowed (the validator warns), so the PEA phases have one instructor exit each (to the
  next phase, or to VF) and ROSC in PEA comes through hand-ticked tasks, which the instructor controls.
- The ROSC vitals (sinus tachycardia 120/min, SpO2 90 %, systolic 90 mmHg, unstable) and the handover values are a teaching picture
  from general clinical practice; the ERC text gives no numbers for the mother after ROSC.
- "Left lateral tilt only where displacement is impossible" follows the ERC preference for manual displacement during CPR; the tilt
  angle (about 30 degrees in the text) is left out of the label to keep it short.
- The deterioration (asystole after 5 minutes in the first phase, after 8 minutes in the hysterotomy phase and after 5 minutes in
  VF) keeps the convention of the other arrest scenarios. The ALS phase has no deterioration: it ends by the decision, by time at 4
  minutes or by the instructor.

## Phases, tasks and transitions

### Collapse, PEA (`collapse-pea`)

Woman 34 weeks pregnant, collapsed after sudden dyspnoea and chest pain; the partner compresses. Standard CPR, left uterine
displacement from the start, early call for obstetric and neonatal help.

Patient: pea 100/min.

| Task                      | Label                                                                                                                               | Auto            | Deadline |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------- | -------- |
| `start-cpr`               | Take over CPR 30:2 with the standard hand position and compression depth                                                            |                 |          |
| `uterine-displacement`    | Manual left uterine displacement from the start by a second team member; left lateral tilt only where displacement is impossible    |                 | 120 s    |
| `call-obstetric-neonatal` | Call early for obstetric and neonatal help and for a team that can perform a resuscitative hysterotomy                              |                 | 180 s    |
| `prepare-hysterotomy`     | Start preparing a resuscitative hysterotomy at once: the kit, the qualified team or the unit that can perform it, and the way there |                 |          |
| `analyse-rhythm`          | Apply the pads below the breast tissue and start rhythm analysis                                                                    | analysisStarted |          |
| `oxygen-ventilation`      | Ventilate with high-concentration oxygen by bag and mask, ready for aspiration and a difficult airway                               |                 |          |

| Source     | Condition                                                      | To                         | Label                                      |
| ---------- | -------------------------------------------------------------- | -------------------------- | ------------------------------------------ |
| Task       | `start-cpr`, `uterine-displacement`, `call-obstetric-neonatal` | `als-causes`               | CPR with displacement running, help called |
| Time       | 300 s                                                          | `asystole` (deterioration) | 5 minutes in this phase without ROSC       |
| Instructor |                                                                | `als-causes`               | PEA confirmed on the monitor               |

### ALS and the causes (`als-causes`)

PEA persists. Adrenaline, early tracheal intubation by an experienced provider, access above the diaphragm; the 4 Hs and 4 Ts and
the pregnancy-specific causes. The story points to an embolism.

Patient: pea 100/min.

| Task                     | Label                                                                                                                                             | Deadline |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| `adrenaline`             | Adrenaline 1 mg IV or IO as soon as access is secured, then every 3 to 5 minutes                                                                  | 180 s    |
| `access-above-diaphragm` | Secure IV or IO access above the diaphragm (arm, humerus)                                                                                         |          |
| `early-intubation`       | Early tracheal intubation by the most experienced provider, aspiration and a difficult airway expected; a supraglottic airway if it fails         |          |
| `reversible-causes`      | Review the 4 Hs and 4 Ts and the pregnancy-specific causes: haemorrhage, embolism, eclampsia, cardiac disease, sepsis                             |          |
| `magnesium-calcium`      | Ask about pre-eclampsia and a magnesium infusion; with magnesium toxicity stop it and give calcium chloride 10 %, 10 ml IV                        |          |
| `continue-displacement`  | Keep the manual left uterine displacement throughout and the compressions uninterrupted                                                           |          |
| `hysterotomy-decision`   | Decide as soon as possible: resuscitative hysterotomy at the scene by a qualified team, or rapid transport with CPR to a unit that can perform it |          |

- Note on `hysterotomy-decision`: Earlier guidelines named 4 minutes for the decision and 5 for the delivery; ERC 2025 asks for the hysterotomy as soon as possible.

| Source     | Condition              | To            | Label                                                |
| ---------- | ---------------------- | ------------- | ---------------------------------------------------- |
| Task       | `hysterotomy-decision` | `hysterotomy` | Hysterotomy decided                                  |
| Time       | 240 s                  | `hysterotomy` | 4 minutes in this phase: the hysterotomy cannot wait |
| Instructor |                        | `hysterotomy` | Hysterotomy or transport                             |

### Hysterotomy as soon as possible (`hysterotomy`)

No ROSC, the uterus above the umbilicus. Delivery as soon as possible relieves the aortocaval compression: at the scene by a qualified team, otherwise transport with CPR to a unit that can.

Patient: pea 100/min.

| Task                 | Label                                                                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hysterotomy-scene`  | Option A, qualified team at the scene: the kit ready (scalpel, cord clamps), deliver as soon as possible; the uterus stays displaced until the delivery |
| `transport-cpr`      | Option B, no qualified team: load within minutes and transport with continuous CPR, a mechanical device if available, to the pre-alerted unit           |
| `pre-alert-maternal` | Pre-alert the receiving unit so that the obstetric, anaesthetic and neonatal teams wait with a hysterotomy kit on arrival                               |

| Source     | Condition                             | To                         | Label                                                                    |
| ---------- | ------------------------------------- | -------------------------- | ------------------------------------------------------------------------ |
| Task       | `hysterotomy-scene`                   | `rosc`                     | Delivered at the scene, circulation returns                              |
| Task       | `transport-cpr`, `pre-alert-maternal` | `rosc`                     | Transported to the alerted unit and delivered there, circulation returns |
| Time       | 480 s                                 | `asystole` (deterioration) | 8 minutes in this phase without ROSC                                     |
| Instructor |                                       | `vf`                       | A shockable rhythm appears (VF)                                          |

### VF (`vf`)

The rhythm changed to coarse VF. Shock energies are unchanged in pregnancy, the pads sit below the breast tissue, fetal monitors are
removed; compressions and the uterine displacement continue.

Patient: vf-coarse.

| Task                        | Label                                                                                                         | Auto                 | Deadline |
| --------------------------- | ------------------------------------------------------------------------------------------------------------- | -------------------- | -------- |
| `first-shock`               | First shock (at least 150 J, unchanged in pregnancy)                                                          | defibrillate ≥ 150 J | 120 s    |
| `continue-cpr-displacement` | Compressions at once after the shock with the uterine displacement kept; amiodarone 300 mg IV or IO as in ALS |                      |          |

| Source     | Condition            | To                         | Label                                    |
| ---------- | -------------------- | -------------------------- | ---------------------------------------- |
| Monitor    | defibrillate ≥ 150 J | `rosc`                     | Shock                                    |
| Time       | 300 s                | `asystole` (deterioration) | 5 minutes in this phase without ROSC     |
| Instructor |                      | `rosc`                     | Return of spontaneous circulation (ROSC) |

### ROSC, unstable (`rosc`)

A pulse returned. The mother is tachycardic and hypotensive, the uterus still gravid unless emptied. Displacement continues, oxygen is
titrated, the pressure supported, the obstetric team takes over.

Patient: sinus-tachycardia 120/min, spo2 90, etco2 36, rr 18, systolic 90, diastolic 55.

| Task                | Label                                                                                         | Auto               |
| ------------------- | --------------------------------------------------------------------------------------------- | ------------------ |
| `confirm-rosc`      | Confirm pulse and signs of life, measure the blood pressure                                   |                    |
| `keep-displacement` | Keep the left uterine displacement after ROSC as long as the uterus is gravid                 |                    |
| `oxygen-titration`  | Titrate oxygen to SpO2 94 to 98 % and ventilate to normocapnia                                |                    |
| `pressure-support`  | Support the pressure with fluids or a vasopressor and prepare for major obstetric haemorrhage |                    |
| `twelve-lead`       | Acquire a 12-lead ECG                                                                         | twelveLeadAcquired |

- Note on `oxygen-titration`: After adjusting the oxygen, raise the SpO2 by hand in the patient card.
- Note on `pressure-support`: After fluids or a vasopressor, raise the pressure by hand in the patient card.

| Source     | Condition | To         | Label                     |
| ---------- | --------- | ---------- | ------------------------- |
| Task       | all tasks | `handover` | Post-ROSC tasks completed |
| Instructor |           | `handover` | Handover of the patient   |

### Handover (`handover`) (end)

The mother has a pulse and is handed over to the obstetric, anaesthetic and neonatal teams with a structured report; the fetus or the
newborn is cared for by the neonatal team.

Patient: sinus-tachycardia 110/min, spo2 95, systolic 100, diastolic 60, rr 16, etco2 34.

| Task                  | Label                                                                                                                          |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `structured-handover` | Hand over in a structured form: gestation, time of the collapse, rhythms, drugs, the displacement and the hysterotomy decision |

### Asystole (`asystole`) (end of a branch, deterioration)

Without effective CPR and relief of the aortocaval compression the heart lost its electrical activity. The non-shockable algorithm
continues; the hysterotomy decision stands even now.

Patient: asystole.

| Task                 | Label                                                                           |
| -------------------- | ------------------------------------------------------------------------------- |
| `asystole-algorithm` | Continue with the non-shockable rhythm algorithm, the uterine displacement kept |

## Extra tasks (not tied to a phase)

- Communication:
  - The team leader assigned roles
  - Orders are repeated back and confirmed
  - The leader announced the pregnancy and the modified ALS to the team
  - The partner was informed about the condition and the next steps
- Scene orientation:
  - Check the safety of the scene and make room around the patient on the floor
  - Obtain the history from the partner: gestation, complications, pre-eclampsia, medication and the symptoms before the collapse

## Recorded runs and tests

- `packages/scenario-engine/src/fixtures/runs-arrest-pregnancy.test-support.ts` (checked by `runs-arrest-pregnancy.test.ts` and
  `fixtures.test.ts`): the good team passes `collapse-pea`, `als-causes`, `hysterotomy` (by its decision), `rosc` (by the transport
  with the pre-alert) and `handover`; the struggling team compresses without displacing the uterus or calling for help and ends in
  `asystole`.
- `apps/server/src/realtime/scenario/scenario-play-arrest-pregnancy.test.ts`: the real runtime plays the same path (with the analysis
  and the 12-lead sent by the device), the delivery at the scene, the hysterotomy phase that comes after 4 minutes without a decision
  with the branch in which the instructor lets VF appear and a shock of 150 J leads to the same ROSC, and the asystole branch after
  five minutes.
