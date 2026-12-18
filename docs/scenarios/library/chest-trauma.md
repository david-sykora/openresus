# Chest trauma with tension pneumothorax (`chest-trauma`)

| File                          | Czech title                           | Category | Group   | Patient              | Phases | Mode   | Minutes |
| ----------------------------- | ------------------------------------- | -------- | ------- | -------------------- | ------ | ------ | ------- |
| `scenarios/chest-trauma.yaml` | Hrudní trauma s tenzním pneumotoraxem | `trauma` | `adult` | man, 42 years, 85 kg | 7      | `auto` | 20      |

How to read this page: [`../library.md`](../library.md#reading-a-scenario-page). No clinician has reviewed this scenario;
check it against your local protocol before teaching (SC-OQ-02).

**Story.** Man (42) fell from a ladder onto his right side: severe dyspnoea, no breath sounds on the right, distended neck veins,
hypotension. Tension pneumothorax recognised clinically and decompressed at once.

**Briefing for the team.** A man fell from a ladder about 3 m onto his right side while cleaning a gutter. He sits against the wall,
fighting for breath, grey and sweating; he can speak only in single words.

**Clock.** "since arrival at the scene". **Key tasks.** `recognise-tension`, `decompress-chest`, `oxygen`, `trauma-centre-alert`.

## Sources

ERC 2025 guidelines, Cardiac arrest in special circumstances, section Traumatic cardiac arrest, subsection Tension
pneumothorax, checked against the guideline text (a clinical diagnosis in an unstable patient: respiratory distress, hypoxia, absent
breath sounds on one side, subcutaneous emphysema, distended neck veins; immediate decompression when suspected with severe
hypotension or arrest; bilateral thoracostomies in arrest, needle thoracocentesis where a thoracostomy is not possible; positive
pressure ventilation can turn a simple pneumothorax into a tension pneumothorax, low tidal volumes; the reversible causes before
compressions; early pre-alert of the trauma centre). The scene management itself (oxygen, analgesia, re-tension watch, chest wound
and flail chest, spine care, scene time, ATMIST) is general prehospital trauma practice; own wording.

## For the clinical review

- Site and technique of the decompression: the sources disagree (2nd intercostal space mid-clavicular versus 4th or 5th intercostal
  space anterior axillary line; needle versus finger thoracostomy; the ERC text names the 4th intercostal space at the mid-axillary
  line for the thoracostomies in arrest). The task therefore says "needle or finger thoracostomy at the site of the local protocol"
  and the site is an open question (SC-OQ, see `open-questions.md`).
- Open chest wound: the ERC first-aid text leaves an open chest wound uncovered, while EMS practice uses a vented chest seal; the task
  says "treat an open wound by the local protocol" and the point is an open question.
- Values not from the ERC text, kept mainstream: the 4 minutes until the undecompressed patient arrests (a teaching choice for the
  red branch, not a guideline value); the deadline of 120 s to recognise and 240 s to decompress; reassessment every 5 minutes on the
  way; the analgesics named only as "fentanyl or ketamine by the local protocol" without doses; the SpO2 below 85 for 2 minutes as the
  re-tension branch.
- The red branch has two entries: `time` from the first phase (not decompressed within 4 minutes) and a `patient` transition from the
  second phase (SpO2 below 85 for 2 minutes, the instructor lowers it by hand when the needle blocks). Both lead to the same
  `traumatic-arrest` phase, whose description covers both ways in.
- The patient of a phase is set at once: the improvement after the decompression (SpO2 95, rr 24, HR 108, systolic 110) is written
  into the `decompressed` phase, which the task transition on `decompress-chest` enters.
- The 12-lead ECG is not a task; the description of `packaged` says it is not needed and must not delay the departure.
- The traumatic arrest phase keeps the structure of `traumatic-arrest` (decompression on both sides first, airway, volume, bleeding;
  all tasks or the instructor lead to ROSC, 10 minutes untreated lead to asystole).

## Phases, tasks and transitions

### Tension pneumothorax (`tension-pneumothorax`)

Severe distress, breathing 34/min, SpO2 86 on oxygen, pulse 128, systolic 84 mmHg. No breath sounds on the right, distended neck
veins, emphysema. Clinical diagnosis: decompress at once, no imaging.

Patient: sinus-tachycardia 128/min, spo2 86, rr 34, systolic 84, diastolic 56, etco2 30.

| Task                | Label                                                                                                                                         | Deadline |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| `recognise-tension` | Recognise the tension pneumothorax clinically: distress, hypoxia, no breath sounds on the right, distended neck veins, emphysema, hypotension | 120 s    |
| `decompress-chest`  | Decompress the right chest at once (needle or finger thoracostomy at the site of the local protocol)                                          | 240 s    |
| `oxygen`            | High-flow oxygen by a mask with a reservoir                                                                                                   |          |

| Source     | Condition          | To                                 | Label                                     |
| ---------- | ------------------ | ---------------------------------- | ----------------------------------------- |
| Task       | `decompress-chest` | `decompressed`                     | Chest decompressed                        |
| Time       | 240 s              | `traumatic-arrest` (deterioration) | 4 minutes in this phase: traumatic arrest |
| Instructor |                    | `decompressed`                     | Decompression confirmed                   |

### Decompressed, improving (`decompressed`)

A hiss of air, then easier breathing: SpO2 95, breathing 24/min, pulse 108, systolic 110 mmHg. Reassess, watch for re-tension (a
needle can block), analgesia, access, look for other chest injuries.

Patient: sinus-tachycardia 108/min, spo2 95, rr 24, systolic 110, diastolic 70, etco2 35.

| Task                     | Label                                                                                                               |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `reassess-decompression` | Reassess breathing, breath sounds and pressure after the decompression                                              |
| `retension-watch`        | Watch for re-tension: a needle can block or kink; decompress again or convert to a thoracostomy if the signs return |
| `vascular-access`        | IV or IO access                                                                                                     |
| `analgesia`              | Analgesia titrated to effect (fentanyl or ketamine by the local protocol)                                           |
| `chest-wound-check`      | Look for an open chest wound, rib fractures and a flail segment; treat an open wound by the local protocol          |
| `ventilation-caution`    | If assisted ventilation is needed, use low tidal volumes and expect a new tension pneumothorax                      |

| Source     | Condition                                                      | To                                 | Label                                   |
| ---------- | -------------------------------------------------------------- | ---------------------------------- | --------------------------------------- |
| Task       | `reassess-decompression`, `retension-watch`, `vascular-access` | `packaged`                         | Reassessed, access secured              |
| Patient    | `spo2` below 85 for 120 s                                      | `traumatic-arrest` (deterioration) | Re-tension: SpO2 below 85 for 2 minutes |
| Instructor |                                                                | `packaged`                         | Packaged                                |

### Packaged and moving (`packaged`)

Stable on the stretcher: SpO2 96, pulse 102, systolic 115 mmHg. Spine care if indicated, pre-alert of the trauma centre,
reassessment on the way. No 12-lead ECG is needed; it must not delay leaving.

Patient: sinus-tachycardia 102/min, spo2 96, rr 22, systolic 115, diastolic 72, etco2 36.

| Task                  | Label                                                                                            | Deadline |
| --------------------- | ------------------------------------------------------------------------------------------------ | -------- |
| `spine-care`          | Spinal motion restriction if the mechanism or the examination calls for it                       |          |
| `trauma-centre-alert` | Pre-alert the trauma centre: fall from a height, tension pneumothorax decompressed               | 180 s    |
| `reassess-en-route`   | Reassess breath sounds, SpO2 and pressure every 5 minutes on the way; the decompression can fail |          |

| Source     | Condition             | To         | Label                   |
| ---------- | --------------------- | ---------- | ----------------------- |
| Task       | `trauma-centre-alert` | `handover` | Pre-alert given, moving |
| Instructor |                       | `handover` | Handover of the patient |

### Traumatic arrest (`traumatic-arrest`) (deterioration)

The tension was not relieved in time, or it returned: venous return failed, the patient is in PEA. Decompress both sides at once,
then airway, volume and bleeding; compressions must not delay it.

Patient: pea 80/min.

| Task                      | Label                                                                                     |
| ------------------------- | ----------------------------------------------------------------------------------------- |
| `bilateral-decompression` | Decompress both sides of the chest at once (thoracostomy or needle), the right side again |
| `arrest-airway`           | Secure the airway and ventilate with oxygen, low tidal volumes                            |
| `arrest-volume`           | Blood products or warmed fluids through IV or IO access                                   |
| `arrest-bleeding`         | Look for and control bleeding (chest, abdomen, pelvis, long bones)                        |

| Source     | Condition | To                         | Label                                    |
| ---------- | --------- | -------------------------- | ---------------------------------------- |
| Task       | all tasks | `rosc`                     | Causes treated                           |
| Time       | 600 s     | `asystole` (deterioration) | 10 minutes in this phase without ROSC    |
| Instructor |           | `rosc`                     | Return of spontaneous circulation (ROSC) |

### ROSC after decompression (`rosc`)

The thoracostomy released the air and the pulse returned: pulse 120, SpO2 90, systolic 90 mmHg. The patient is ventilated gently,
the thoracostomy stays open and the team leaves for the trauma centre.

Patient: sinus-tachycardia 120/min, spo2 90, etco2 32, rr 12, systolic 90, diastolic 58.

| Task              | Label                                                                                |
| ----------------- | ------------------------------------------------------------------------------------ |
| `confirm-rosc`    | Confirm the pulse, keep the thoracostomies open and ventilate with low tidal volumes |
| `rapid-transport` | Load and go; pre-alert the trauma centre with the arrest and the ROSC                |

| Source     | Condition | To         | Label                   |
| ---------- | --------- | ---------- | ----------------------- |
| Task       | all tasks | `handover` | Moving after ROSC       |
| Instructor |           | `handover` | Handover of the patient |

### Handover (`handover`) (end)

The patient arrives at the trauma centre breathing more easily and is handed over to the trauma team with a structured report.

Patient: sinus-tachycardia 104/min, spo2 96, rr 20, systolic 112, diastolic 70, etco2 36.

| Task                  | Label                                                                                                 |
| --------------------- | ----------------------------------------------------------------------------------------------------- |
| `structured-handover` | Hand over in a structured form with the time and the site of the decompression and the response to it |

### Asystole (`asystole`) (end of a branch, deterioration)

The chest was not decompressed in time; the electrical activity of the heart has ceased.

Patient: asystole.

| Task                 | Label                                                                                     |
| -------------------- | ----------------------------------------------------------------------------------------- |
| `asystole-algorithm` | Continue with the non-shockable rhythm algorithm while the causes are still being treated |

## Extra tasks (not tied to a phase)

- Communication:
  - The team leader assigned roles
  - Orders are repeated back and confirmed
  - The patient is told what is being done and why, including the decompression
- Scene orientation:
  - Safety of the scene: the ladder and the working height secured
  - Mechanism: height of the fall, landing side, head strike, anticoagulants
- Handover (`handover-report`):
  - The pre-alert and the handover follow ATMIST: age, time, mechanism, injuries, signs, treatment
  - The time and the site of the decompression are handed over out loud

## Recorded runs and tests

- `packages/scenario-engine/src/fixtures/runs-chest-trauma.test-support.ts` (checked by `runs-chest-trauma.test.ts` and `fixtures.test.ts`):
  the good team passes `tension-pneumothorax`, `decompressed`, `packaged` and `handover`; the struggling team gives oxygen only,
  the patient arrests after four minutes (`traumatic-arrest`) and ends in `asystole` after ten untreated minutes.
- `apps/server/src/realtime/scenario/scenario-play-chest-trauma.test.ts`: the real runtime plays the main path, the arrest by time
  with the instructor's ROSC and the handover, the re-tension branch after the instructor lowers the SpO2 by hand (`setVitals`),
  and the asystole branch.
