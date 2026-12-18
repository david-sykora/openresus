# Acute stroke (`stroke`)

| File                    | Czech title           | Category | Group   | Patient              | Phases | Mode   | Minutes |
| ----------------------- | --------------------- | -------- | ------- | -------------------- | ------ | ------ | ------- |
| `scenarios/stroke.yaml` | Cévní mozková příhoda | `neuro`  | `adult` | man, 71 years, 80 kg | 9      | `auto` | 20      |

How to read this page: [`../library.md`](../library.md#reading-a-scenario-page). No clinician has reviewed this scenario;
check it against your local protocol before teaching (SC-OQ-02).

**Story.** Man (71), sudden right-sided weakness and loss of speech at breakfast 50 minutes ago; atrial fibrillation, 178/96. FAST,
onset time, glucose, 12-lead ECG, short scene time, pre-alert, handover.

**Briefing for the team.** A woman calls because her husband suddenly could not lift his right arm and stopped speaking at
breakfast. He sits in a chair, awake, and cannot answer. You arrive at the flat with the monitor.

**Clock.** "since the onset of symptoms". **Key tasks.** `fast-recognition`, `onset-time`, `glucose`, `stroke-alert`.

## Sources

ERC 2025 guidelines, First aid, checked against the guideline text (stroke: a stroke assessment scale such as FAST
shortens the time to recognition and to the call for help, prenotification of the hospital, glucose measurement raises the
specificity of the recognition; hypoglycaemia: a glucose below 4 mmol/l is low; oxygen: titrated to a saturation of 94 to 98 %);
own wording. The stroke pathway itself (onset time and last seen well, no lowering of the blood pressure prehospital, the
large-vessel-occlusion screen and the destination, nothing by mouth, scene time, the content of the pre-alert) is general
clinical practice of the European stroke pathway and is listed below for the clinical review.

## For the clinical review

- Oxygen "only if SpO2 falls below 94 %" follows the ERC first-aid target of 94 to 98 %; the stroke pathway practice of avoiding
  routine oxygen in a non-hypoxic stroke patient is general clinical practice.
- "Do not lower the blood pressure prehospital; treat only above 220/120 and by protocol": the threshold is general clinical
  practice (the pressure above which a prehospital reduction is considered when the local protocol allows it), not an ERC value.
- The large-vessel-occlusion screen (gaze deviation, severe arm weakness, aphasia) and the choice "thrombectomy centre or the
  nearest stroke unit" are generic wording for a destination decision that every region makes by its own screen and protocol; no
  scale is named.
- "Scene time under 15 minutes" is a common target of stroke pathways, not an ERC value. The two `time` deteriorations (8 minutes
  in the recognition phase, 7 more minutes in the assessment phase) add up to 15 minutes on scene before the patient vomits.
- The glucose of 6.2 mmol/l, the GCS of 11 (E4 V1 M6: eyes open, no speech, obeys with the left side) and the vitals are the story; the glucose is told to the team through the note of the
  `glucose` task because the monitor has no glucose channel.
- The deterioration branch (vomiting, GCS 8, a hypoxic PEA arrest after 5 minutes without airway management, asystole after 5 more
  minutes) is a teaching construction; a stroke patient who vomits is at risk of aspiration, and the branch keeps the convention
  of the arrest scenarios (asystole after 5 minutes).
- The team leaves the red branch by its treatment: the side position with suction and the airway task lead back to
  `transport-prealert`, CPR, ventilation and adrenaline end the arrest in `rosc-after-arrest`; the instructor can fire the same
  transitions by hand. After the arrest the patient does not go back to the plain transport: a post-ROSC phase (airway,
  normocapnia, a mean pressure of 65 mmHg or above without lowering a high pressure, the 12-lead ECG and the glucose) leads to its
  own end phase, the handover to the intensive care team of a stroke centre (`handover-icu`), which keeps him ventilated; the end
  phase `handover` at the stroke unit belongs to the patient who breathes on his own. As a transition only leads to a later phase
  in file order, the red phases stand before the transport phase and the post-ROSC phases before the handover.
- The rhythm is atrial fibrillation in every phase with a pulse, the vomiting phase included (110/min), and the 12-lead ECG
  shows it (the likely cause of an embolic stroke); the catalogue has no ST change, the note says
  "without ST changes".
- Head position "as the protocol says" names no angle: the evidence for flat versus elevated is not settled.
- The phases set explicit vitals (the 178/96 and the SpO2 of the story) and no `hemodynamics` flag. The patient is
  haemodynamically stable in every phase except the airway branch; the instructor sets the flag by hand if the device needs it.
  The vitals a phase sets win over the preset of `hemodynamics`, so the state could be added without changing the numbers.
- A 12-lead ECG is acquired on scene in this scenario; some pathways defer it to the ambulance to shorten the scene time. Either is
  acceptable; the scenario puts it before the transport so the `twelveLeadAcquired` matcher can be met.

## Phases, tasks and transitions

### Recognition, FAST (`recognition`)

Awake, right facial droop, the right arm drifts down, no speech; GCS 11 (E4 V1 M6). The team recognises the stroke with FAST, fixes the onset (well 50 minutes ago), checks the glucose, runs ABCDE.

Patient: atrial-fibrillation 96/min, spo2 95, systolic 178, diastolic 96, rr 16, etco2 38.

| Task                       | Label                                                                                         | Deadline |
| -------------------------- | --------------------------------------------------------------------------------------------- | -------- |
| `fast-recognition`         | Recognise the stroke with FAST (face, arm, speech, time)                                      | 180 s    |
| `onset-time`               | Establish the exact time of onset or when the patient was last seen well                      | 300 s    |
| `glucose`                  | Measure the blood glucose to exclude hypoglycaemia                                            | 300 s    |
| `abcde-oxygen`             | ABCDE assessment; oxygen only if SpO2 falls below 94 %                                        |          |
| `consciousness-swallowing` | Assess consciousness (GCS), the pupils and the swallowing; note the deficits for the handover |          |

- Note on `onset-time`: Onset 50 minutes before your arrival, witnessed by his wife at breakfast.
- Note on `glucose`: Glucose 6.2 mmol/l: hypoglycaemia is excluded.

| Source     | Condition                                   | To                                | Label                                                    |
| ---------- | ------------------------------------------- | --------------------------------- | -------------------------------------------------------- |
| Task       | `fast-recognition`, `onset-time`, `glucose` | `assessment-destination`          | Stroke recognised, onset time and glucose known          |
| Time       | 480 s                                       | `vomiting-airway` (deterioration) | 8 minutes in this phase: vomiting, falling consciousness |
| Instructor |                                             | `assessment-destination`          | Move on to the assessment                                |

### Assessment and destination (`assessment-destination`)

Onset 50 minutes ago; the 12-lead ECG shows atrial fibrillation at 96/min. The team screens for a large-vessel occlusion, chooses
the destination, leaves the 178/96 alone and gives nothing by mouth.

Patient: atrial-fibrillation 96/min, spo2 95, systolic 178, diastolic 96, rr 16, etco2 38.

| Task               | Label                                                                                                                                                         | Auto               |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| `twelve-lead`      | Acquire a 12-lead ECG                                                                                                                                         | twelveLeadAcquired |
| `lvo-screen`       | Screen for a large-vessel occlusion (gaze deviation, severe arm weakness, aphasia) and choose the destination: thrombectomy centre or the nearest stroke unit |                    |
| `blood-pressure`   | Do not lower the blood pressure prehospital; treat only above 220/120 and by protocol                                                                         |                    |
| `nil-by-mouth`     | Nothing by mouth: swallowing is uncertain, no drink and no tablets                                                                                            |                    |
| `protect-position` | Protect the paralysed limb during moves and position the head as the protocol says                                                                            |                    |

- Note on `twelve-lead`: The 12-lead ECG shows atrial fibrillation without ST changes.

| Source     | Condition | To                                | Label                                                    |
| ---------- | --------- | --------------------------------- | -------------------------------------------------------- |
| Task       | all tasks | `transport-prealert`              | Assessment complete, destination chosen                  |
| Time       | 420 s     | `vomiting-airway` (deterioration) | 7 minutes in this phase: vomiting, falling consciousness |
| Instructor |           | `transport-prealert`              | Leave the scene                                          |

### Vomiting, airway at risk (`vomiting-airway`) (deterioration)

The patient vomits, consciousness falls to GCS 8; noisy breathing, SpO2 88 %, heart rate 110. The team turns him onto the side,
suctions, gives oxygen and manages the airway; the pre-alert changes.

Patient: atrial-fibrillation 110/min, spo2 88, systolic 186, diastolic 100, rr 22, etco2 36.

| Task                        | Label                                                                                    | Deadline |
| --------------------------- | ---------------------------------------------------------------------------------------- | -------- |
| `recovery-position-suction` | Turn the patient onto the side (recovery position) and suction the airway                |          |
| `oxygen-airway`             | High-flow oxygen and airway manoeuvres; with a falling GCS secure the airway by protocol | 180 s    |
| `reassess-deterioration`    | Reassess GCS and pupils, note the time of the deterioration and update the pre-alert     |          |

- Note on `oxygen-airway`: Ticking the side position and this task moves the scenario to the transport, which sets the SpO2 of 95 %.

| Source     | Condition                                    | To                           | Label                                             |
| ---------- | -------------------------------------------- | ---------------------------- | ------------------------------------------------- |
| Task       | `recovery-position-suction`, `oxygen-airway` | `transport-prealert`         | Airway cleared and protected, transport continues |
| Time       | 300 s                                        | `pea-arrest` (deterioration) | 5 minutes in this phase: hypoxic arrest           |
| Instructor |                                              | `transport-prealert`         | Airway secured, transport continues               |

### Hypoxic arrest, PEA (`pea-arrest`) (deterioration)

The patient stops breathing and has no pulse; the monitor shows slow electrical activity without a pulse. Hypoxia is the cause:
compressions, airway and ventilation with oxygen, adrenaline.

Patient: pea 40/min.

| Task               | Label                                                                        |
| ------------------ | ---------------------------------------------------------------------------- |
| `start-cpr`        | Start chest compressions and ventilation 30:2                                |
| `ventilate-oxygen` | Secure the airway and ventilate with oxygen; hypoxia is the reversible cause |
| `adrenaline`       | Adrenaline 1 mg IV or IO as soon as possible, then every 3 to 5 minutes      |

| Source     | Condition                                     | To                         | Label                                                |
| ---------- | --------------------------------------------- | -------------------------- | ---------------------------------------------------- |
| Task       | `start-cpr`, `ventilate-oxygen`, `adrenaline` | `rosc-after-arrest`        | CPR, ventilation and adrenaline, circulation returns |
| Time       | 300 s                                         | `asystole` (deterioration) | 5 minutes in this phase without ROSC                 |
| Instructor |                                               | `rosc-after-arrest`        | ROSC after ventilation                               |

### Transport with pre-alert (`transport-prealert`)

The team leaves the scene within 15 minutes and pre-alerts the stroke team: onset time, FAST findings, glucose, anticoagulant,
arrival time. After the airway branch the pre-alert names the airway.

Patient: atrial-fibrillation 92/min, spo2 95, systolic 172, diastolic 94, rr 16, etco2 38.

| Task                       | Label                                                                                           | Deadline |
| -------------------------- | ----------------------------------------------------------------------------------------------- | -------- |
| `scene-time`               | Leave the scene within 15 minutes of arrival; the examination continues in the ambulance        |          |
| `stroke-alert`             | Pre-alert the stroke team: onset time, FAST findings, glucose, anticoagulant, estimated arrival | 120 s    |
| `medication-anticoagulant` | Establish the medication, in particular an anticoagulant, and take the list or the packs along  |          |
| `monitoring-transport`     | Monitor ECG, SpO2 and blood pressure during the transport and repeat the neurological check     |          |

| Source     | Condition | To         | Label                     |
| ---------- | --------- | ---------- | ------------------------- |
| Task       | all tasks | `handover` | Transport tasks completed |
| Instructor |           | `handover` | Handover of the patient   |

### ROSC after the hypoxic arrest (`rosc-after-arrest`)

Ventilation and adrenaline restored a pulse in atrial fibrillation; he is unconscious and ventilated. Post-ROSC care, then a stroke centre with intensive care; the pre-alert names the arrest.

Patient: atrial-fibrillation 104/min, spo2 93, etco2 44, rr 12, systolic 168, diastolic 92.

| Task                    | Label                                                                                                                        |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `post-rosc-airway`      | Secure the airway, ventilate to normocapnia (EtCO2 35 to 45 mmHg) and titrate the oxygen to SpO2 94 to 98 %                  |
| `post-rosc-pressure`    | Keep the mean arterial pressure at 65 mmHg or above; do not lower a high pressure prehospital                                |
| `post-rosc-ecg-glucose` | Acquire a 12-lead ECG and recheck the blood glucose                                                                          |
| `destination-icu`       | Pre-alert a stroke centre with intensive care: onset time, FAST findings, the arrest and the times of the arrest and of ROSC |

| Source     | Condition | To             | Label                      |
| ---------- | --------- | -------------- | -------------------------- |
| Task       | all tasks | `handover-icu` | Post-ROSC tasks completed  |
| Instructor |           | `handover-icu` | Handover to intensive care |

### Handover to intensive care (`handover-icu`) (end)

He stays unconscious and ventilated in atrial fibrillation; the high pressure is not lowered. The intensive care team of the
stroke centre takes him over.

Patient: atrial-fibrillation 96/min, spo2 96, systolic 162, diastolic 90, rr 12, etco2 40.

| Task           | Label                                                                                                                                           |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `icu-handover` | Hand over in a structured form: onset time, FAST findings, the times of the arrest and of ROSC, the glucose, the medication and the ventilation |

### Handover (`handover`) (end)

The patient reaches the stroke unit; the handover is structured: onset time, FAST findings, glucose, pressures, rhythm, medication
and the course during the transport.

Patient: atrial-fibrillation 90/min, spo2 95, systolic 170, diastolic 92, rr 16, etco2 38.

| Task                  | Label                                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------------------ |
| `structured-handover` | Hand over in a structured form, with the onset time, the FAST findings, the glucose and the medication |

### Asystole (`asystole`) (end of a branch, deterioration)

The hypoxic arrest has become asystole. The team continues with the non-shockable algorithm, ventilates with oxygen and looks for
the reversible causes.

Patient: asystole.

| Task                 | Label                                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------- |
| `asystole-algorithm` | Continue with the non-shockable rhythm algorithm, ventilation with oxygen and adrenaline every 3 to 5 minutes |

## Extra tasks (not tied to a phase)

- Communication:
  - The team leader assigned roles
  - Orders are repeated back and confirmed
  - The patient is spoken to and told what is happening even though he cannot answer
  - The wife is informed about the destination and asked to come with the medication list
- Scene orientation:
  - Take the contact of the witness who knows the time of onset
  - Plan the carry from the flat: carry chair or stretcher, the weak side supported

## Recorded runs and tests

- `packages/scenario-engine/src/fixtures/runs-stroke.test-support.ts` (checked by `runs-stroke.test.ts` and `fixtures.test.ts`): the good team
  passes `recognition`, `assessment-destination`, `transport-prealert` and `handover`; the struggling team recognises the stroke
  but fixes neither the onset time nor the glucose, and after 8 minutes passes `vomiting-airway`, `pea-arrest` and `asystole`.
- `apps/server/src/realtime/scenario/scenario-play-stroke.test.ts`: the real runtime plays the same path (with the 12-lead ECG
  acquired by the device), the way back from the airway branch to the transport by the airway tasks, the ROSC after the
  arrest with the post-ROSC phase and the handover to intensive care, and the time deteriorations to asystole.
