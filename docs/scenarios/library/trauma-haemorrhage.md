# Trauma with massive bleeding (`trauma-haemorrhage`)

| File                                | Czech title                 | Category | Group   | Patient              | Phases | Mode   | Minutes |
| ----------------------------------- | --------------------------- | -------- | ------- | -------------------- | ------ | ------ | ------- |
| `scenarios/trauma-haemorrhage.yaml` | Trauma s masivním krvácením | `trauma` | `adult` | man, 29 years, 80 kg | 7      | `auto` | 20      |

How to read this page: [`../library.md`](../library.md#reading-a-scenario-page). No clinician has reviewed this scenario;
check it against your local protocol before teaching (SC-OQ-02).

**Story.** Man (29) after a motorcycle crash: open femur fracture with arterial bleeding, suspected pelvic fracture, in shock.
Bleeding first, pelvic binder, tranexamic acid, short scene time, pre-alert.

**Briefing for the team.** A motorcyclist crashed into a crash barrier at speed. He lies beside the road, awake but confused, pale
and sweating; his right thigh is deformed with a wound that spurts blood. The lane is closed.

**Clock.** "since arrival at the scene". **Key tasks.** `tourniquet`, `pelvic-binder`, `tranexamic-acid`, `trauma-centre-alert`.

## Sources

ERC 2025 guidelines, Cardiac arrest in special circumstances, section Traumatic cardiac arrest, checked against the
guideline text (the reversible causes treated at the same time and before compressions; compressible bleeding by pressure,
dressings, tourniquets and haemostatic agents, non-compressible bleeding by a pelvic splint, blood products, fluids and tranexamic
acid; blood products in hypovolaemic arrest; low tidal volumes in a hypovolaemic patient; early pre-alert of the trauma centre with
a "code red"; damage control resuscitation with a pressure no higher than needed for a radial pulse, caution with head injury; active
warming against the lethal triad). ERC 2025 guidelines, First aid, section Control of life-threatening bleeding (direct pressure,
haemostatic dressing, pressure dressing, tourniquet for bleeding not controlled by pressure, time written on it). The primary
survey itself (XABCDE order, pelvic binder, tranexamic acid dose and time window, permissive hypotension, small warmed boluses,
analgesia, splinting, scene time, ATMIST) is general prehospital trauma practice; own wording.

## For the clinical review

- Values not from the ERC text, kept mainstream: tranexamic acid 1 g IV or IO within 3 hours of the injury with the second gram
  "according to the local protocol"; fluid or blood boluses of 250 ml with reassessment after each; a scene time under 10 minutes;
  reassessment every 5 minutes on the way; the analgesics named only as "ketamine or fentanyl by the local protocol" without doses;
  the pelvic binder at the level of the greater trochanters with no repeated examination of the pelvis; 2 lines of access.
- Permissive hypotension: the sources give different windows, so the task says what the team aims for ("a palpable radial pulse,
  systolic around 80 to 90 mmHg", no head injury) and the exact target is an open question (SC-OQ, see `open-questions.md`).
- Tourniquet placement: the ERC first-aid text puts a manufactured tourniquet 5 to 7 cm above the wound and not over a joint, the
  tactical teaching says "high and tight"; the task says "on the thigh above the wound, tightened until the bleeding stops, time of
  application written on it" and the placement is an open question.
- The red branch is a `patient` transition: the systolic pressure below 70 mmHg for 3 minutes in the first two phases. The phases
  set 85 and 88 mmHg, so the branch fires only when the instructor lowers the pressure by hand (the team does not control the
  bleeding or over-infuses); the threshold and the 3 minutes are a teaching choice, not a guideline value.
- The patient of a phase is set at once: the pressure does not react to a bolus, so `permissive-hypotension` carries a note that the
  instructor adjusts it by hand. The improvement after bleeding control (HR 118, systolic 88; then 105 and 95) is written into the
  next phases.
- The traumatic arrest phase keeps the structure of `traumatic-arrest` (bleeding, airway, decompression on both sides, volume; all
  tasks or the instructor lead to ROSC, 10 minutes untreated lead to asystole). The ERC algorithm treats the cause before
  compressions; the description says so, there is no "start compressions" task.
- `temperatureC` 35.5 in the survey phases tells the story of the lethal triad; the handover sets 35.8 after the warming.
- GCS 14 is in the description only; the schema has no neurological vital.

## Phases, tasks and transitions

### Primary survey, shock (`primary-survey`)

The patient is pale, sweaty and cold, GCS 14, weak radial pulse. The right thigh spurts blood from an open fracture, the pelvis is
painful and unstable. Catastrophic bleeding comes first.

Patient: sinus-tachycardia 130/min, spo2 95, rr 26, systolic 85, diastolic 55, temperature 35.5 °C, etco2 30.

| Task                   | Label                                                                                                          | Deadline |
| ---------------------- | -------------------------------------------------------------------------------------------------------------- | -------- |
| `tourniquet`           | Tourniquet on the thigh above the wound, tightened until the bleeding stops, time of application written on it | 120 s    |
| `haemostatic-dressing` | Haemostatic dressing into the wound and firm direct pressure, then a pressure dressing                         |          |
| `pelvic-binder`        | Pelvic binder at the level of the greater trochanters, no repeated examination of the pelvis                   | 300 s    |
| `airway-oxygen`        | Check the airway and give high-flow oxygen                                                                     |          |
| `chest-check`          | Examine the chest: breath sounds on both sides, wounds, instability                                            |          |
| `vascular-access`      | IV or IO access, 2 lines if possible                                                                           |          |

| Source     | Condition                                        | To                                 | Label                                         |
| ---------- | ------------------------------------------------ | ---------------------------------- | --------------------------------------------- |
| Task       | `tourniquet`, `pelvic-binder`, `vascular-access` | `bleeding-controlled`              | Bleeding controlled, access secured           |
| Patient    | `systolic` below 70 for 180 s                    | `traumatic-arrest` (deterioration) | Systolic pressure below 70 mmHg for 3 minutes |
| Instructor |                                                  | `bleeding-controlled`              | Bleeding controlled                           |

### Bleeding controlled, access (`bleeding-controlled`)

Tourniquet and binder hold, pulse 118, systolic pressure 88 mmHg. Tranexamic acid, small warmed boluses to a palpable radial
pulse, warmth, analgesia and splinting; no time is lost on scene.

Patient: sinus-tachycardia 118/min, spo2 96, rr 24, systolic 88, diastolic 58, temperature 35.5 °C, etco2 32.

| Task                     | Label                                                                                                      | Deadline |
| ------------------------ | ---------------------------------------------------------------------------------------------------------- | -------- |
| `tranexamic-acid`        | Tranexamic acid 1 g IV or IO within 3 hours of the injury; the second gram according to the local protocol | 600 s    |
| `permissive-hypotension` | Permissive hypotension without head injury: aim for a palpable radial pulse, systolic around 80 to 90 mmHg |          |
| `warmed-fluids`          | Warmed fluids or blood products in small boluses (250 ml), reassess after each                             |          |
| `prevent-hypothermia`    | Prevent hypothermia: remove wet clothing, cover the patient, heat the ambulance                            |          |
| `analgesia`              | Analgesia titrated to effect (ketamine or fentanyl by the local protocol)                                  |          |
| `splinting`              | Splint the femur in line and check the pulse below the fracture                                            |          |

- Note on `permissive-hypotension`: After a bolus, adjust the pressure by hand in the patient card.
- Note on `prevent-hypothermia`: The temperature on the monitor is 35.5 °C.

| Source     | Condition                                                                           | To                                 | Label                                         |
| ---------- | ----------------------------------------------------------------------------------- | ---------------------------------- | --------------------------------------------- |
| Task       | `tranexamic-acid`, `permissive-hypotension`, `warmed-fluids`, `prevent-hypothermia` | `packaged`                         | Treatment under way, ready to move            |
| Patient    | `systolic` below 70 for 180 s                                                       | `traumatic-arrest` (deterioration) | Systolic pressure below 70 mmHg for 3 minutes |
| Instructor |                                                                                     | `packaged`                         | Packaged                                      |

### Packaged and moving (`packaged`)

On the stretcher, pulse 105, systolic pressure 95 mmHg. The scene time stays under 10 minutes, the trauma centre gets a pre-alert
and the team keeps reassessing on the way.

Patient: sinus-tachycardia 105/min, spo2 97, rr 20, systolic 95, diastolic 62, temperature 35.8 °C, etco2 35.

| Task                  | Label                                                                                       | Deadline |
| --------------------- | ------------------------------------------------------------------------------------------- | -------- |
| `scene-time`          | Leave the scene within 10 minutes of arrival; whatever can wait is done on the way          |          |
| `trauma-centre-alert` | Pre-alert the trauma centre and declare massive bleeding (code red or the local equivalent) | 180 s    |
| `reassess`            | Reassess the tourniquet, the binder, the pulse and the pressure every 5 minutes on the way  |          |

| Source     | Condition                           | To         | Label                   |
| ---------- | ----------------------------------- | ---------- | ----------------------- |
| Task       | `trauma-centre-alert`, `scene-time` | `handover` | Pre-alert given, moving |
| Instructor |                                     | `handover` | Handover of the patient |

### Traumatic arrest (`traumatic-arrest`) (deterioration)

The pressure fell below 70 mmHg and the patient lost his pulse: PEA from blood loss. Bleeding control, airway, chest decompression
and volume at the same time; compressions must not delay them.

Patient: pea 90/min.

| Task                   | Label                                                                       |
| ---------------------- | --------------------------------------------------------------------------- |
| `arrest-bleeding`      | Check the tourniquet and the binder, pack and press any other bleeding      |
| `arrest-airway`        | Secure the airway and ventilate with oxygen, low tidal volumes              |
| `arrest-decompression` | Decompress the chest on both sides                                          |
| `arrest-volume`        | Blood products or warmed fluids as fast as possible through IV or IO access |

| Source     | Condition | To                         | Label                                    |
| ---------- | --------- | -------------------------- | ---------------------------------------- |
| Task       | all tasks | `rosc-after-arrest`        | Causes treated                           |
| Time       | 600 s     | `asystole` (deterioration) | 10 minutes in this phase without ROSC    |
| Instructor |           | `rosc-after-arrest`        | Return of spontaneous circulation (ROSC) |

### ROSC after traumatic arrest (`rosc-after-arrest`)

Volume and bleeding control brought the pulse back. The patient is tachycardic and hypotensive and bleeding threatens again: volume
to a radial pulse, load and go, code red to the trauma centre.

Patient: sinus-tachycardia 125/min, spo2 93, etco2 30, rr 12, systolic 78, diastolic 48, temperature 35.2 °C.

| Task              | Label                                                                          |
| ----------------- | ------------------------------------------------------------------------------ |
| `confirm-rosc`    | Confirm the pulse and keep the tourniquet and the binder in place              |
| `continue-volume` | Continue blood products or warmed fluids in boluses to a palpable radial pulse |
| `rapid-transport` | Load and go; pre-alert the trauma centre with the arrest and the ROSC          |

| Source     | Condition | To         | Label                   |
| ---------- | --------- | ---------- | ----------------------- |
| Task       | all tasks | `handover` | Moving after ROSC       |
| Instructor |           | `handover` | Handover of the patient |

### Handover (`handover`) (end)

The patient arrives at the trauma centre with a pulse and is handed over to the trauma team with a structured report.

Patient: sinus-tachycardia 104/min, spo2 97, rr 20, systolic 96, diastolic 62, temperature 35.8 °C, etco2 35.

| Task                  | Label                                                                                                      |
| --------------------- | ---------------------------------------------------------------------------------------------------------- |
| `structured-handover` | Hand over in a structured form with the tourniquet time, the tranexamic acid and the fluids or blood given |

### Asystole (`asystole`) (end of a branch, deterioration)

The bleeding was not controlled and the volume not replaced in time; the electrical activity of the heart has ceased.

Patient: asystole.

| Task                 | Label                                                                                     |
| -------------------- | ----------------------------------------------------------------------------------------- |
| `asystole-algorithm` | Continue with the non-shockable rhythm algorithm while the causes are still being treated |

## Extra tasks (not tied to a phase)

- Communication:
  - The team leader assigned roles and the tasks run in parallel
  - Orders are repeated back and confirmed
  - The patient is told what is being done and why
- Scene orientation:
  - Safety of the scene and the traffic, protective equipment
  - Mechanism of injury: speed, helmet, how the patient landed
- Handover (`handover-report`):
  - The pre-alert and the handover follow ATMIST: age, time, mechanism, injuries, signs, treatment
  - The time of the tourniquet is handed over out loud

## Recorded runs and tests

- `packages/scenario-engine/src/fixtures/runs-trauma-haemorrhage.test-support.ts` (checked by `runs-trauma-haemorrhage.test.ts` and
  `fixtures.test.ts`): the good team passes `primary-survey`, `bleeding-controlled`, `packaged` and `handover`; the struggling team
  gives oxygen only, the ticks carry a systolic pressure of 60 mmHg for three minutes, the patient arrests (`traumatic-arrest`) and
  ends in `asystole` after ten untreated minutes.
- `apps/server/src/realtime/scenario/scenario-play-trauma-haemorrhage.test.ts`: the real runtime plays the main path, the arrest
  after the instructor lowers the pressure by hand (`setVitals`) with the instructor's ROSC and the handover, and the asystole
  branch.
