# Severe head injury (`head-injury`)

| File                         | Czech title  | Category | Group   | Patient              | Phases | Mode   | Minutes |
| ---------------------------- | ------------ | -------- | ------- | -------------------- | ------ | ------ | ------- |
| `scenarios/head-injury.yaml` | Kraniotrauma | `trauma` | `adult` | man, 25 years, 78 kg | 8      | `auto` | 20      |

How to read this page: [`../library.md`](../library.md#reading-a-scenario-page). No clinician has reviewed this scenario;
check it against your local protocol before teaching (SC-OQ-02).

**Story.** Man (25), cyclist without a helmet hit by a car. GCS 9 falling to 7, larger left pupil, vomiting, bradycardia with
hypertension. Airway, oxygen, pressure, normocapnia, neurosurgical centre.

**Briefing for the team.** A cyclist without a helmet was hit by a car at about 50 km/h. Witnesses say he was unconscious for a
while and vomited twice. He groans, does not speak and does not open his eyes to voice.

**Clock.** "since the collision". **Key tasks.** `airway-ventilation`, `gcs-pupils`, `avoid-hypotension`, `neurosurgical-alert`.

## Sources

ERC 2025 guidelines, Cardiac arrest in special circumstances, section Traumatic cardiac arrest, checked against the
guideline text for the parts it covers: hypoxia from airway obstruction and brain-injury apnoea as a cause of traumatic arrest that
effective airway management and ventilation with oxygen prevent, normocapnia as the ventilation target, the caution that a brain
injury needs a higher pressure than permissive hypotension allows, the warning about hypothermia, and the traumatic arrest algorithm
(reversible causes first) for the red branch. The guideline does not cover the prehospital management of a severe traumatic brain
injury itself; the targets, the checks and the order of steps follow general clinical practice (prehospital trauma life support and
the Brain Trauma Foundation prehospital guidance). Own wording throughout.

## For the clinical review

Every value below that is not from the ERC text comes from general clinical practice and is a teaching
aid.

- SpO2 target "94 % or more" and the airway threshold "GCS of 8 or less": general practice; the ERC text says only to avoid hypoxia
  and to ventilate with oxygen.
- EtCO2 target 35 to 40 mmHg (normocapnia) at about 10 breaths per minute, no hyperventilation without signs of herniation: general
  practice; the ERC text names normocapnia without a number for trauma. The post-resuscitation chapter gives 35 to 45 mmHg for a
  different patient; the narrower band is the usual one for a head injury.
- Systolic pressure "110 mmHg or above" for this age: the sources disagree (older texts say 90 mmHg, newer prehospital guidance says
  110 mmHg for 15 to 49 years). The scenario uses 110 (open question SC-OQ-22).
- GCS and pupil check "every 5 minutes": general practice; the interval is a teaching choice (frequent enough to catch the fall from 9
  to 7 within the scenario).
- Head of the stretcher 30 degrees with the spine aligned, collar not tight: general practice.
- Hypertonic agent only with signs of herniation, agent and dose "by the local protocol": the scenario names no agent and no dose
  (the protocols differ between hypertonic saline and mannitol).
- Brief hyperventilation to an EtCO2 of 30 to 35 mmHg as a bridge during herniation signs: general practice; a bridge only, named
  as such in the label.
- Drug-assisted intubation "only by a qualified team and by the local protocol": the scenario does not say whether the team
  intubates; without a qualified team the airway is an adjunct and a bag-valve mask.
- Tranexamic acid within 3 hours for an isolated head injury: not in the scenario (the evidence is contested and the protocols
  differ; open question SC-OQ-23).
- Analgesia "in small titrated doses" and an antiemetic: no drug and no dose named.
- The Cushing response (bradycardia 52 then 36 with a systolic of 150 then 190) is the story's key sign of deterioration; the
  `patient` transition of `airway-secured` (systolic above 180 mmHg for 2 minutes) is a lever for the instructor, who raises the
  pressure by hand to send the team into the red branch.
- The herniation phase sets a systolic of 190 at once and tells the instructor, in a task note, to lower it by hand as the
  herniation proceeds (the schema has no ramps).
- The red branch follows the family convention: 5 minutes without controlled ventilation (or SpO2 below 85 % for 3 minutes) lead to
  herniation, 5 more minutes to a traumatic arrest in PEA, 5 more to asystole; the instructor can bring the patient back to the moving
  phase from herniation and fire ROSC in PEA (a non-red end, so the validator does not warn).
- No phase sets `hemodynamics`: the Cushing values are in the numbers of the phase. The instructor sets the hemodynamic state by
  hand where the card needs it. The vitals a phase sets win over the preset of `hemodynamics`, so the state could be added without changing the numbers.
- The glucose is said to be normal (description and task note), so the team only has to think of it.
- The extra group `handover-report` (title "Handover") is separate from the `handover` phase because a group may not share the id of a
  phase.

## Phases, tasks and transitions

### Primary survey, GCS 9 (`primary-survey`)

GCS 9 (E2 V2 M5), left pupil larger and sluggish, scalp wound. Pulse 52, pressure 150/80, SpO2 90 %, breathing 10 irregular, EtCO2
50, glucose normal. Spine, airway, oxygen, GCS and pupils.

Patient: sinus-bradycardia 52/min, spo2 90, etco2 50, rr 10, systolic 150, diastolic 80.

| Task                 | Label                                                                                                                                                                  | Deadline |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| `cervical-spine`     | Protect the cervical spine with manual in-line stabilisation, then a collar or head blocks by the local protocol                                                       |          |
| `airway-ventilation` | Open the airway (jaw thrust, suction, oropharyngeal adjunct) and assist the breathing with a bag-valve mask and oxygen; irregular breathing at SpO2 90 % is not enough | 300 s    |
| `gcs-pupils`         | Record the GCS by component (E2 V2 M5 = 9) and the pupils (size, reaction) with the time; repeat every 5 minutes                                                       | 300 s    |
| `glucose`            | Measure the blood glucose (a low glucose mimics a head injury)                                                                                                         |          |
| `scalp-wound`        | Cover the scalp wound with a pressure dressing and look for other injuries (chest, abdomen, pelvis, limbs)                                                             |          |

- Note on `airway-ventilation`: After the ventilation is controlled, raise the SpO2 and lower the EtCO2 by hand in the patient card.
- Note on `glucose`: The glucose is normal.

| Source     | Condition                          | To                           | Label                                                      |
| ---------- | ---------------------------------- | ---------------------------- | ---------------------------------------------------------- |
| Task       | `airway-ventilation`, `gcs-pupils` | `airway-secured`             | Airway and ventilation controlled, GCS and pupils recorded |
| Time       | 300 s                              | `herniation` (deterioration) | 5 minutes in this phase: signs of herniation               |
| Patient    | `spo2` below 85 for 180 s          | `herniation` (deterioration) | SpO2 below 85 % for 3 minutes                              |
| Instructor |                                    | `airway-secured`             | Airway secured                                             |

### Ventilated, GCS 7 (`airway-secured`)

Ventilation is controlled: SpO2 97 %, EtCO2 38. The GCS fell to 7 (E1 V2 M4), the left pupil stays larger. Pulse 56, pressure
145/82. Targets: SpO2 94 % or more, EtCO2 35 to 40, systolic 110 or more.

Patient: sinus-bradycardia 56/min, spo2 97, etco2 38, rr 12, systolic 145, diastolic 82.

| Task                   | Label                                                                                                                                                |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `normocapnia`          | Ventilate to an EtCO2 of 35 to 40 mmHg at about 10 breaths per minute; no hyperventilation without signs of herniation                               |
| `avoid-hypotension`    | Keep the systolic pressure at 110 mmHg or above; if it falls, give a fluid bolus and look for bleeding elsewhere                                     |
| `repeat-gcs-pupils`    | Repeat the GCS and the pupils every 5 minutes; GCS 9 to 7 with a larger pupil, a slow pulse and a high pressure means a rising pressure in the skull |
| `head-elevation`       | Raise the head of the stretcher 30 degrees with the spine aligned; collar not too tight, no pressure on the neck veins                               |
| `drug-assisted-airway` | Drug-assisted intubation only by a qualified team and by the local protocol; otherwise keep ventilating with the adjunct and the bag-valve mask      |
| `analgesia-antiemetic` | Analgesia in small titrated doses and an antiemetic; watch the pressure and the breathing after every dose                                           |

- Note on `avoid-hypotension`: After a fluid bolus, raise the pressure by hand in the patient card.

| Source     | Condition                                               | To                           | Label                                                    |
| ---------- | ------------------------------------------------------- | ---------------------------- | -------------------------------------------------------- |
| Task       | `normocapnia`, `avoid-hypotension`, `repeat-gcs-pupils` | `packaged`                   | Targets kept, GCS and pupils re-checked                  |
| Patient    | `systolic` above 180 for 120 s                          | `herniation` (deterioration) | Systolic above 180 mmHg for 2 minutes (Cushing response) |
| Instructor |                                                         | `packaged`                   | Packaged and moving                                      |

### Signs of herniation (`herniation`) (deterioration)

Left pupil wide and fixed, right sluggish, GCS 4. Pulse 36, pressure 190/100 and about to fall, breathing irregular. Brief
hyperventilation to EtCO2 30 to 35, hypertonic agent by protocol, leave now.

Patient: sinus-bradycardia 36/min, spo2 92, etco2 44, rr 8, systolic 190, diastolic 100.

| Task                     | Label                                                                                                                        |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `brief-hyperventilation` | Hyperventilate briefly to an EtCO2 of 30 to 35 mmHg as a bridge, only while the signs of herniation last                     |
| `hypertonic-agent`       | Give a hypertonic agent against the raised pressure in the skull by the local protocol (agent and dose as the protocol says) |
| `immediate-transport`    | Leave at once for the neurosurgical centre with a pre-alert; support the pressure as it falls                                |

- Note on `brief-hyperventilation`: Correct the EtCO2 by hand in the patient card.
- Note on `immediate-transport`: As the herniation proceeds, lower the pressure by hand in the patient card.

| Source     | Condition                                                           | To                           | Label                                                    |
| ---------- | ------------------------------------------------------------------- | ---------------------------- | -------------------------------------------------------- |
| Task       | `brief-hyperventilation`, `hypertonic-agent`, `immediate-transport` | `packaged`                   | Herniation treated, leaving for the neurosurgical centre |
| Time       | 300 s                                                               | `pea-arrest` (deterioration) | 5 minutes in this phase: arrest with PEA                 |
| Instructor |                                                                     | `packaged`                   | Signs eased, packaged and moving                         |

### Packaged and moving (`packaged`)

The patient is packaged with the spine aligned and the head up, ventilated to the targets, and the ambulance moves. Pulse 64,
pressure 130/78, SpO2 97 %, EtCO2 37. Pre-alert, checks every 5 minutes.

Patient: sinus 64/min, spo2 97, etco2 37, rr 12, systolic 130, diastolic 78.

| Task                       | Label                                                                                                                          | Deadline |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | -------- |
| `destination-neurosurgery` | Choose a centre with neurosurgery and CT around the clock and bypass a nearer hospital without them; keep the scene time short |          |
| `neurosurgical-alert`      | Pre-alert the neurosurgical centre in ATMIST form (age, time, mechanism, injuries, signs with GCS and pupils, treatment)       | 300 s    |
| `hypothermia-prevention`   | Prevent hypothermia (dry, cover, warm the ambulance, warmed fluids)                                                            |          |
| `en-route-checks`          | On the way repeat the GCS, the pupils, SpO2, EtCO2 and the pressure every 5 minutes and record them                            |          |

| Source     | Condition | To         | Label                     |
| ---------- | --------- | ---------- | ------------------------- |
| Task       | all tasks | `handover` | Transport tasks completed |
| Instructor |           | `handover` | Handover of the patient   |

### Handover (`handover`) (end)

The patient reaches the neurosurgical centre ventilated, with the pressure kept and the GCS trend known, and is handed over to the
trauma team with a structured report.

Patient: sinus 68/min, spo2 97, etco2 37, rr 12, systolic 128, diastolic 76.

| Task                  | Label                                                                                                                         |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `structured-handover` | Hand over in a structured form (ATMIST) with the times of every GCS and pupil reading, the drugs and the ventilation settings |

### Traumatic arrest, PEA (`pea-arrest`) (deterioration)

The brainstem failed: the pulse is gone while electrical activity stays on the monitor. Resuscitation by the traumatic arrest
algorithm: oxygenate, ventilate, volume, compressions; poor outlook.

Patient: pea 40/min.

| Task                         | Label                                                                                                        |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `traumatic-arrest-algorithm` | Treat the reversible causes (oxygenation, ventilation, volume) and compress; adrenaline by the ALS algorithm |

| Source     | Condition | To                         | Label                                    |
| ---------- | --------- | -------------------------- | ---------------------------------------- |
| Time       | 300 s     | `asystole` (deterioration) | 5 minutes in this phase without ROSC     |
| Instructor |           | `rosc-after-arrest`        | Return of spontaneous circulation (ROSC) |

### ROSC after the arrest (`rosc-after-arrest`) (end)

Circulation returned after the oxygenation and the volume. The patient is unstable; the pressure, oxygen and EtCO2 targets of the
head injury apply again and the transport continues.

Patient: sinus-tachycardia 112/min, spo2 95, etco2 36, rr 12, systolic 96, diastolic 60.

| Task               | Label                                                                                                                                    |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `post-arrest-care` | Reach the targets again (systolic 110 or more, SpO2 94 % or more, EtCO2 35 to 40) and hand over with the times of the arrest and of ROSC |

### Asystole (`asystole`) (end of a branch, deterioration)

The untreated herniation and the arrest ended in asystole. The team continues by the non-shockable rhythm algorithm and weighs, with
the mechanism and the time in arrest, when to stop.

Patient: asystole.

| Task                 | Label                                            |
| -------------------- | ------------------------------------------------ |
| `asystole-algorithm` | Continue with the non-shockable rhythm algorithm |

## Extra tasks (not tied to a phase)

- Communication:
  - The team leader assigned roles
  - Orders are repeated back and confirmed
  - The leader announced the fall of the GCS and the pupil change to the whole team
- Scene orientation:
  - Secure the safety of the scene and the traffic
  - Find out the mechanism, the speed, the helmet, the loss of consciousness and the vomiting from witnesses
- Handover (`handover-report`):
  - The ATMIST report named the mechanism, the GCS trend, the pupils and the treatment
  - The times of the collision and of every GCS reading were handed over

## Recorded runs and tests

- `packages/scenario-engine/src/fixtures/runs-head-injury.test-support.ts` (checked by `runs-head-injury.test.ts` and `fixtures.test.ts`): the
  good team passes `primary-survey`, `airway-secured`, `packaged` and `handover`; the struggling team protects the spine and measures
  the glucose but never controls the ventilation and passes `herniation`, `pea-arrest` and `asystole` by time.
- `apps/server/src/realtime/scenario/scenario-play-head-injury.test.ts`: the real runtime plays the same path with the vitals of
  each phase checked, the time branch to herniation, PEA and asystole, the SpO2 branch (the instructor sets SpO2 80 by hand, 3 minutes
  later the patient herniates), the instructor's way back from herniation to `packaged` and the handover, and ROSC fired by the
  instructor in PEA.
