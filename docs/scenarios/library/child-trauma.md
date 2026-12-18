# Paediatric trauma (`child-trauma`)

| File                          | Czech title   | Category | Group   | Patient             | Phases | Mode   | Minutes |
| ----------------------------- | ------------- | -------- | ------- | ------------------- | ------ | ------ | ------- |
| `scenarios/child-trauma.yaml` | Dětské trauma | `trauma` | `child` | boy, 8 years, 26 kg | 7      | `auto` | 20      |

How to read this page: [`../library.md`](../library.md#reading-a-scenario-page). No clinician has reviewed this scenario;
check it against your local protocol before teaching (SC-OQ-02).

**Story.** Boy (8 years, 26 kg), pedestrian hit by a car, GCS 12, haemorrhagic shock, open fracture of the left thigh, bruised
abdomen. XABCDE, tranexamic acid, boluses of 10 ml/kg, splinting, warmth, pre-alert.

**Briefing for the team.** A boy of about 8 was hit by a car at a crossing and lies on the road. He is pale, moans, holds his
belly and his left thigh is bent and bleeding. Police stop the traffic; you arrive with the monitor.

**Clock.** "since the accident". **Key tasks.** `catastrophic-bleeding`, `tranexamic-acid`, `fluid-bolus`, `trauma-centre-alert`.

## Sources

ERC 2025 guidelines, Paediatric life support, checked against the guideline text: the circulation part of the
management of the critically ill child (no more than two attempts or 5 minutes at IV access in shock, then IO), the paragraph on
haemorrhagic shock (bleeding control with pressure and tourniquets, crystalloid boluses kept to a minimum with 20 ml/kg as the
most, blood products as soon as available, tranexamic acid within 3 hours with a loading dose of 15 to 20 mg/kg up to 1 g over
10 minutes) and the paragraph on traumatic cardiac arrest (airway with minimal spinal movement, external bleeding stopped at once,
volume with early blood products, bilateral chest decompression). ERC 2025 guidelines, Cardiac arrest in special circumstances,
section on traumatic cardiac arrest (the reversible causes treated at once and ahead of compressions, haemorrhage control,
airway, chest decompression, volume; a short prehospital time and an early pre-alert of the trauma centre with activation of the
massive transfusion protocol). The paediatric XABCDE itself, the cervical spine care, the pelvic binder, the splinting, the
analgesia, the scene time and the ATMIST handover are general prehospital trauma practice (prehospital trauma life support
level), not ERC text. Own wording.

## For the clinical review

Every value that is not in the ERC text is listed here.

- The case (8 years, 26 kg, pedestrian hit at about 50 km/h and thrown about 5 m, GCS 12, heart rate 150/min, respiratory rate
  30/min, SpO2 93 %, systolic 85 mmHg, capillary refill 4 s, temperature 35.6 °C, open fracture of the left thigh, bruised
  abdomen, painful pelvis) and the vitals of every phase are invented; the per-kilogram doses in the labels are worked out for
  26 kg (tranexamic acid 390 mg, bolus 260 ml, arrest volume 520 ml).
- Tranexamic acid is given as 15 mg/kg (the lower end of the ERC range of 15 to 20 mg/kg, max 1 g, over 10 minutes); the
  maintenance infusion of the ERC text is left to the hospital and not mentioned.
- The bolus target "a palpable central pulse and improving consciousness" with no pressure number is a deliberate choice: the
  child has a possible head injury (GCS 12), where permissive hypotension is not used, and the paediatric pressure targets differ
  between sources (open question). The 10 ml/kg bolus size and the 20 ml/kg crystalloid ceiling are ERC values.
- IV access limited to 2 attempts before IO follows the ERC rule for shock (two attempts or 5 minutes); the IO sites named
  (proximal tibia of the uninjured leg, humerus) are general practice.
- The needle decompression of a tension pneumothorax is taught as a conditional step with the signs to look for; the note tells
  the team the chest is clear in the main story. The site of the needle is not given (sources differ for children, open question).
  In the arrest phase the decompression is bilateral, as the ERC text asks.
- The pelvic binder is taught as "only when indicated" and the indication is spelled out (high-energy mechanism, pelvic pain,
  shock not explained by the thigh); that indication is general practice.
- The femur is splinted with a vacuum splint and no traction splint while a pelvic injury is not excluded, as in
  `motorcycle-impalement`; a suspected pelvic injury is a usual contraindication of a traction splint (SC-OQ-48).
- The analgesia names intranasal fentanyl or ketamine "by weight according to the local protocol" without a dose (not in the ERC
  text; protocols differ, open question).
- A scene time under 10 minutes is the usual prehospital trauma target, not an ERC value. The task has no deadline because a
  deadline counts from the entry of its phase, not from the arrival; the debriefing shows the time of `trauma-centre-alert`
  instead.
- The hypothermia value of 35.6 °C and the warming measures (blankets, heated ambulance, warmed fluids) are general practice;
  the ERC text asks to avoid hypothermia.
- The red branch starts when the systolic pressure stays below 70 mmHg for 3 minutes (a deep hypotension for an 8-year-old by
  the usual rule of thumb; the bound and the time are teaching choices). The instructor lowers the pressure by hand when the team
  does not control the bleeding or gives no volume. The traumatic arrest is PEA at 70/min; 10 minutes without the causes treated
  lead to asystole, as in `traumatic-arrest`.
- The arrest volume of 20 ml/kg of warmed crystalloid when no blood is available is the ERC ceiling for crystalloid in
  haemorrhagic shock, applied as a single push in arrest (a judgement call).
- `rosc` is the non-red end of the branch; its single task sums up the post-ROSC priorities of the ERC trauma text (volume,
  causes kept treated, immediate transport with a pre-alert that activates the massive transfusion protocol).
- The phases set no `hemodynamics`: the pressure, SpO2, respiratory rate and temperature are written explicitly in every phase. The vitals a phase sets win over the preset of `hemodynamics`, so the state could be added without changing the numbers.
- The improvement after the bleeding control and the bolus (heart rate 150, 135, 125/min) is set by the phases on entry; the note
  on `fluid-bolus` says so.

## Phases, tasks and transitions

### Primary survey, shock (`primary-survey`)

Pale boy, GCS 12, heart rate 150/min, capillary refill 4 s; the thigh wound bleeds heavily. XABCDE: bleeding first, cervical
spine, oxygen, chest, access, tranexamic acid, bolus 10 ml/kg.

Patient: sinus-tachycardia 150/min, spo2 93, rr 30, systolic 85, diastolic 50, temperature 35.6 °C, etco2 30.

| Task                    | Label                                                                                                                                                                       | Deadline |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| `catastrophic-bleeding` | Stop the catastrophic bleeding first (direct pressure, haemostatic dressing, tourniquet high on the thigh if pressure fails)                                                | 120 s    |
| `cervical-spine`        | Manual in-line stabilisation of the cervical spine, airway opened with a jaw thrust                                                                                         |          |
| `airway-oxygen`         | Airway clear, high-flow oxygen through a mask with reservoir; bag-mask ventilation if the breathing is inadequate                                                           |          |
| `chest-check`           | Examine the chest; with signs of a tension pneumothorax (absent breath sounds, distended neck veins, worsening shock) decompress with a needle                              |          |
| `shock-recognition`     | Recognise the haemorrhagic shock (heart rate 150/min, capillary refill 4 s, cold limbs, GCS 12); sources thigh, abdomen, pelvis                                             |          |
| `access`                | Vascular access, IV with at most 2 attempts, then IO (proximal tibia of the uninjured leg or humerus)                                                                       | 300 s    |
| `tranexamic-acid`       | Tranexamic acid 15 mg/kg (390 mg at 26 kg, max 1 g) IV or IO over 10 minutes, within 3 hours of the injury                                                                  | 600 s    |
| `fluid-bolus`           | Warmed crystalloid 10 ml/kg (260 ml at 26 kg), blood as soon as available; reassess the central pulse and consciousness after each bolus, no more than 20 ml/kg crystalloid | 600 s    |

- Note on `airway-oxygen`: After the oxygen, raise the SpO2 by hand in the patient card.
- Note on `chest-check`: Breath sounds are equal on both sides, no tension pneumothorax.
- Note on `fluid-bolus`: The transition after the bolus sets the vitals of the next phase.

| Source     | Condition                                                           | To                                 | Label                                                  |
| ---------- | ------------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------ |
| Task       | `catastrophic-bleeding`, `access`, `tranexamic-acid`, `fluid-bolus` | `bleeding-controlled`              | Bleeding controlled, access, tranexamic acid and bolus |
| Patient    | `systolic` below 70 for 180 s                                       | `traumatic-arrest` (deterioration) | Systolic pressure below 70 mmHg for 3 minutes          |
| Instructor |                                                                     | `bleeding-controlled`              | Bleeding controlled                                    |

### Bleeding and access controlled (`bleeding-controlled`)

The dressing holds, the bolus runs, heart rate 135/min, systolic 90 mmHg. Now the pelvis, the femur, analgesia, disability and
exposure; keep the child warm and the scene time short.

Patient: sinus-tachycardia 135/min, spo2 96, rr 26, systolic 90, diastolic 55, temperature 35.6 °C, etco2 33.

| Task              | Label                                                                                                                                                      |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pelvic-binder`   | Pelvic binder only when a pelvic injury is suspected; here the high-energy mechanism and the shock beyond the thigh justify it                             |
| `femur-splint`    | Vacuum splint for the deformed left thigh, no traction splint while a pelvic injury is not excluded; check the distal pulse and sensation before and after |
| `analgesia`       | Analgesia, intranasal fentanyl or ketamine by weight according to the local protocol; reassess the pain and the breathing                                  |
| `disability`      | Disability, GCS (now 12), pupils, movement of the limbs and blood glucose                                                                                  |
| `exposure-warmth` | Expose briefly with a log roll to check the back, then cover; warm blankets, heated ambulance and warmed fluids, temperature 35.6 °C                       |

- Note on `pelvic-binder`: The pelvis is painful on gentle palpation; do not rock it.

| Source     | Condition                     | To                                 | Label                                         |
| ---------- | ----------------------------- | ---------------------------------- | --------------------------------------------- |
| Task       | all tasks                     | `packaged`                         | Secondary tasks completed                     |
| Patient    | `systolic` below 70 for 180 s | `traumatic-arrest` (deterioration) | Systolic pressure below 70 mmHg for 3 minutes |
| Instructor |                               | `packaged`                         | Packaged for the transport                    |

### Packaged and moving (`packaged`)

The child is packaged and warm, heart rate 125/min, systolic 95 mmHg. Leave the scene within 10 minutes, pre-alert the paediatric
trauma centre with ATMIST, reassess en route.

Patient: sinus-tachycardia 125/min, spo2 97, rr 24, systolic 95, diastolic 58, temperature 36 °C, etco2 35.

| Task                        | Label                                                                                                                          | Deadline |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | -------- |
| `spinal-motion-restriction` | Spinal motion restriction on a vacuum mattress or scoop stretcher with the head secured, the child wrapped warm                |          |
| `scene-time`                | Leave the scene within 10 minutes of arrival; what is not life-saving is done en route                                         |          |
| `trauma-centre-alert`       | Pre-alert the paediatric trauma centre with ATMIST (age, time, mechanism, injuries, signs, treatment)                          | 300 s    |
| `reassess-en-route`         | Reassess ABCDE en route every 5 minutes, airway, chest (a tension pneumothorax can develop), pulse, pressure, GCS, temperature |          |

| Source     | Condition | To         | Label                         |
| ---------- | --------- | ---------- | ----------------------------- |
| Task       | all tasks | `handover` | Tasks completed               |
| Instructor |           | `handover` | Handover at the trauma centre |

### Handover (`handover`) (end)

The child arrives at the paediatric trauma centre warm, splinted and with a stable pressure; the trauma team takes over after an
ATMIST handover.

Patient: sinus-tachycardia 120/min, spo2 97, rr 22, systolic 98, diastolic 60, temperature 36.2 °C, etco2 36.

| Task                  | Label                                                                                                      |
| --------------------- | ---------------------------------------------------------------------------------------------------------- |
| `structured-handover` | Hand over with ATMIST, with the times of the tranexamic acid and the boluses and the amount of fluid given |

### Traumatic arrest (`traumatic-arrest`) (deterioration)

The pressure stayed below 70 mmHg and the child arrested, electrical activity without a pulse. Treat the 4 reversible causes at
once, bleeding, airway, chest, volume; compressions come second.

Patient: pea 70/min.

| Task                | Label                                                                                             |
| ------------------- | ------------------------------------------------------------------------------------------------- |
| `arrest-bleeding`   | Control all external bleeding (tourniquet high on the thigh) and apply the pelvic binder          |
| `arrest-airway`     | Open the airway and ventilate with 100 % oxygen, airway secured by a competent provider           |
| `arrest-decompress` | Decompress the chest on both sides (needle thoracocentesis, thoracostomy by a competent provider) |
| `arrest-volume`     | Rapid volume by IO, blood if available, otherwise warmed crystalloid 20 ml/kg (520 ml at 26 kg)   |

| Source     | Condition | To                         | Label                                    |
| ---------- | --------- | -------------------------- | ---------------------------------------- |
| Task       | all tasks | `rosc`                     | Causes treated, circulation returns      |
| Time       | 600 s     | `asystole` (deterioration) | 10 minutes in this phase without ROSC    |
| Instructor |           | `rosc`                     | Return of spontaneous circulation (ROSC) |

### Asystole (`asystole`) (end of a branch, deterioration)

Without treatment of the reversible causes the heart stopped showing electrical activity; in exsanguination the chance of survival
is now very small.

Patient: asystole.

| Task                 | Label                                                                         |
| -------------------- | ----------------------------------------------------------------------------- |
| `asystole-algorithm` | Continue with the non-shockable rhythm algorithm while the causes are treated |

### ROSC after traumatic arrest (`rosc`) (end)

A central pulse returned after the causes were treated; the child is tachycardic and hypotensive. Keep the causes treated, give
volume and leave at once with a pre-alert for massive transfusion.

Patient: sinus-tachycardia 140/min, spo2 92, rr 24, systolic 75, diastolic 45, temperature 35.4 °C, etco2 30.

| Task               | Label                                                                                                                                                         |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `post-rosc-trauma` | Volume to a palpable central pulse, bleeding control and warmth kept up; immediate transport with a pre-alert that activates the massive transfusion protocol |

## Extra tasks (not tied to a phase)

- Communication:
  - The team leader assigned roles and the tasks run in parallel
  - Orders are repeated back and confirmed
  - The child is spoken to calmly and the parent is informed and kept close
- Scene orientation:
  - Secure the safety of the scene and the traffic
  - Find out the mechanism from witnesses, speed of the car, distance thrown, impact of the head
- Handover (`handover-report`):
  - The handover follows ATMIST, age, time, mechanism, injuries, signs, treatment, in under a minute
  - The times of the injury, the tranexamic acid and the boluses are handed over in writing

## Recorded runs and tests

- `packages/scenario-engine/src/fixtures/runs-child-trauma.test-support.ts` (checked by `runs-child-trauma.test.ts` and `fixtures.test.ts`):
  the good team passes `primary-survey`, `bleeding-controlled`, `packaged` and `handover`; the struggling team cares for the
  spine and the airway but not for the bleeding, the pressure stays at 65 mmHg, the run passes `traumatic-arrest` and ends in
  `asystole`.
- `apps/server/src/realtime/scenario/scenario-play-child-trauma.test.ts`: the real runtime plays the same path (with the heart
  rate and the systolic pressure of the phases in the snapshots), the traumatic arrest after the instructor lowers the systolic
  pressure by hand (`setVitals`) with the ROSC after the four causes are treated, and the asystole by time.
