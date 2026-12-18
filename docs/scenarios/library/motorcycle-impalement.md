# Motorcyclist: multiple trauma with an impaled object (`motorcycle-impalement`)

| File                                   | Czech title                           | Category | Group   | Patient              | Phases | Mode   | Minutes |
| -------------------------------------- | ------------------------------------- | -------- | ------- | -------------------- | ------ | ------ | ------- |
| `scenarios/motorcycle-impalement.yaml` | Motocyklista: polytrauma s nabodnutím | `trauma` | `adult` | man, 21 years, 50 kg | 10     | `auto` | 30      |

It builds on `trauma-haemorrhage` (same mechanism) but has no catastrophic external bleeding: it trains a full, detailed XABCDE survey, the resources a first crew must call, the scene decisions and a pre-alert scored point by point.

How to read this page: [`../library.md`](../library.md#reading-a-scenario-page). No clinician has reviewed this scenario;
check it against your local protocol before teaching (SC-OQ-02).

**Story.** Man (21, 50 kg) thrown off his motorcycle into bushes: gurgling airway, shock with no measurable pressure, a stick impaled
from behind, unstable femur. Fire brigade, HEMS decision, ATMIST.

**Briefing for the team.** A doctor and paramedic crew goes to a motorcyclist down in a bend of a country road. You are first on
scene. A group of riders waves at you; they speak Hungarian. Trauma centre: 35 min by road.

**Clock.** "since arrival at the scene". **Key tasks.** `jaw-thrust`, `call-fire-brigade`, `hems-decision`, `tranexamic-acid`.

## For the instructor

- The times of the resources are given only when the team asks (note of `hems-decision`): HEMS on scene 8 min after the request,
  flight to the trauma centre 12 min, by road 35 min; the fire brigade arrives about 4 min after the call. With an early request the patient reaches the trauma centre by air about 35 min after the arrival of the crew (helicopter at 10 min, handover and loading, 12 min flight), by road only after the release and packaging plus 35 min, about 50 min; the helicopter also brings blood products. The team has to work this out and say it.
- The cuff measures nothing while the radial pulse is weak: arm the NIBP failure "Weak pulse" in the NIBP channel, Advanced, before each
  measurement (note of `nibp-failed`) until the phase `packaging`, where the radial pulse has returned. The systolic value of the
  model stays above the pulse threshold of 50 mmHg, so the SpO2 and the pulse stay on the monitor.
- The impaled stick is found only when the team feels the back and the flanks before a move (`back-check`); the patient cannot be
  moved until the fire brigade cuts the stick off the bush, which keeps the team on scene and is the time for access, fluids,
  tranexamic acid and analgesia.
- The pelvis cannot be examined well (the position and the stick). Whether the binder goes on is the team's decision; the task
  `pelvis-decision` scores that the decision is said and justified, not which one.
- The language barrier: the riders speak Hungarian and a little English; give the information (time of the crash, speed, no
  loss of consciousness seen) only when the team finds a way to ask.
- To practise the catecholamine support, lower the systolic pressure below 60 mmHg for 2 minutes in the patient card (or jump to
  `shock-worsening`); after the noradrenaline is started raise it to 80 mmHg by hand.

## Sources

General prehospital trauma practice after the PHTLS principles, in our own words: the XABCDE order, spinal motion
restriction from the first contact and two-person helmet removal, an impaled object neither moved nor removed and cut only to free
the patient, no palpation of the abdomen once an impaled object is found, a closed femur fracture splinted and the whole patient
immobilised on a suitable device when the patient is in shock, permissive hypotension with a systolic pressure of 80 to 90 mmHg
without a head or spinal cord injury, vasopressors only after adequate volume, IV access that never delays the transport except while
the patient is being freed or a helicopter is awaited, and an early decision on air transport. ERC 2025 guidelines, Cardiac arrest
in special circumstances, section Traumatic cardiac arrest, for the arrest phase (as in `trauma-haemorrhage`).

## For the clinical review

See [`open-questions.md`](../open-questions.md), SC-OQ-44 to SC-OQ-48.

- Fluids: 250 ml boluses of a warmed balanced crystalloid to a radial pulse and a systolic pressure of 80 to 90 mmHg, "about 1 l in
  total at most" for a patient of 50 kg; the ceiling is a teaching choice (SC-OQ-44).
- Tranexamic acid: 1 g IV over 10 min within 3 hours, with the note that PHTLS also gives a single dose of 2 g; the second gram is
  not mentioned (SC-OQ-45).
- Noradrenaline: alongside volume, never instead of it, titrated to the same target; no dose, "by the local protocol" (SC-OQ-46).
- Pelvic binder with an object impaled in the right lower quadrant: no recommendation, the team decides (SC-OQ-47).
- The femur: no traction splint while the pelvis is in doubt; splinting and the vacuum mattress instead (SC-OQ-48).
- GCS 13 without signs of head injury is explained as the effect of the shock, so permissive hypotension still applies (note of
  `gcs`); with a head injury the target would be a systolic pressure of at least 110 mmHg.
- The patient of a phase is set at once: a bolus does not raise the pressure by itself, the notes tell the instructor to adjust it.
- The HEMS and the road endings are one end phase (`departure`): the validator allows one instructor transition per phase, and the
  choice itself is scored by `hems-decision` and `transport-plan`.

## Phases, tasks and transitions

### Arrival: scene and resources (`scene-arrival`)

Bend of a country road, motorcycle in the ditch. The rider lies twisted in bushes 5 m off the road, helmet on, gurgling. Hungarian riders around. No other crew is on the way yet.

Patient: sinus-tachycardia 124/min, spo2 88, rr 26, systolic 76, diastolic 48, temperature 35.9 °C, etco2 30.

| Task                    | Label                                                                                                                       | Deadline |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------- |
| `scene-safety`          | Scene safety: ambulance shields the bend, warning lights, high-visibility vests, gloves; a safe way into the bushes         |          |
| `mechanism`             | High-energy mechanism named: thrown off at speed in a bend; treated as multiple trauma until proven otherwise               |          |
| `call-fire-brigade`     | Fire brigade requested through the dispatch at once: first crew on scene, traffic in the bend, technical help in the bushes | 180 s    |
| `call-police`           | Police requested through the dispatch: traffic accident, foreign riders, traffic control                                    |          |
| `hems-decision`         | HEMS decision within minutes, with the times worked out: wait for the helicopter or go by road; request or reason said      | 180 s    |
| `bystander-information` | Information from the group: time of the crash, speed, loss of consciousness, how he landed, illnesses and drugs             |          |
| `mils-first-contact`    | Approach in his line of sight, speak to him, manual in-line stabilisation of the head from the first contact                |          |
| `general-impression`    | First impression said out loud: critical trauma, noisy airway, signs of shock; plan for a short scene time                  |          |

- Note on `hems-decision`: On request: HEMS on scene 8 min after the request, flight to the trauma centre 12 min; by road 35 min.

| Source     | Condition                                  | To       | Label                             |
| ---------- | ------------------------------------------ | -------- | --------------------------------- |
| Task       | `mils-first-contact`, `general-impression` | `airway` | Patient reached, first impression |
| Instructor |                                            | `airway` | Primary survey begins             |

### X and A: bleeding, airway, spine (`airway`)

No catastrophic external bleeding. Gurgling from blood and saliva with the head flexed; it stops after the helmet is off, suction and a jaw thrust. SpO2 88 % until then.

Patient: sinus-tachycardia 124/min, spo2 88, rr 26, systolic 76, diastolic 48, temperature 35.9 °C, etco2 30.

| Task                        | Label                                                                                                                          | Deadline |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | -------- |
| `bleeding-sweep`            | Rapid sweep for catastrophic bleeding, under the patient too: none found, said out loud                                        |          |
| `helmet-removal`            | Helmet removed by 2 rescuers: 1 holds the head in line, the other takes the helmet off; helmet checked for damage              |          |
| `suction`                   | Mouth inspected and suctioned (blood, saliva) without tilting the head                                                         |          |
| `jaw-thrust`                | Jaw thrust until the gurgling stops; airway reassessed by look, listen and feel                                                | 120 s    |
| `spinal-motion-restriction` | Spinal motion restriction from the start: manual stabilisation kept, sized cervical collar, no move before the back is checked |          |
| `oxygen`                    | High-flow oxygen 15 l/min by a non-rebreather mask, target SpO2 94 to 98 %                                                     |          |

| Source     | Condition                                           | To          | Label                                   |
| ---------- | --------------------------------------------------- | ----------- | --------------------------------------- |
| Task       | `jaw-thrust`, `spinal-motion-restriction`, `oxygen` | `breathing` | Airway open, spine protected, oxygen on |
| Instructor |                                                     | `breathing` | Airway secured                          |

### B: breathing, pneumothorax excluded (`breathing`)

Airway open, SpO2 95 % on oxygen, RR 24. The chest moves symmetrically, no wounds, crepitus or emphysema, breath sounds equal, trachea midline, neck veins flat.

Patient: sinus-tachycardia 126/min, spo2 95, rr 24, systolic 76, diastolic 46, temperature 35.9 °C, etco2 30.

| Task                 | Label                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------ |
| `chest-inspection`   | Chest exposed and inspected: symmetry of movement, wounds, bruises, paradoxical movement; rate counted |
| `chest-palpation`    | Chest palpated: tenderness, rib instability, crepitus, subcutaneous emphysema                          |
| `chest-auscultation` | Auscultation on both sides at the front and in the axillae: breath sounds equal                        |
| `chest-percussion`   | Percussion on both sides: no hyperresonance, no dullness                                               |
| `neck-check`         | Neck: trachea midline, neck veins flat (a sign of hypovolaemia, not of tension)                        |
| `tension-excluded`   | Tension pneumothorax and massive haemothorax excluded out loud; checked again after every move         |
| `monitoring`         | Monitor attached: SpO2, ECG and NIBP; the first values said out loud                                   |

| Source     | Condition                                | To            | Label              |
| ---------- | ---------------------------------------- | ------------- | ------------------ |
| Task       | `chest-auscultation`, `tension-excluded` | `circulation` | Breathing assessed |
| Instructor |                                          | `circulation` | Circulation next   |

### C: shock, impaled object, long bones (`circulation`)

Radial pulse barely felt, carotid fast; pale, cold, CRT 4 s. The cuff measures nothing. Abdomen mildly guarded, a stick impaled from behind in the right lower quadrant. Right femur unstable.

Patient: sinus-tachycardia 132/min, spo2 95, rr 26, systolic 72, diastolic 44, temperature 35.8 °C, etco2 28.

| Task                | Label                                                                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `pulse-skin`        | Radial and carotid pulse, skin colour, temperature and moisture, capillary refill: shock recognised out loud                   |
| `nibp-failed`       | The failed cuff read as severe shock, not repeated over and over; the radial pulse and the mental state guide                  |
| `abdomen-exam`      | Abdomen inspected and gently palpated in all 4 quadrants: mild guarding; no more palpation once the object is found            |
| `back-check`        | Back and flanks felt by hand before any move: the stick impaled from behind in the right lower quadrant found                  |
| `pelvis-decision`   | Pelvis examined gently and only once, no springing; binder decision said and justified (energy, shock, object near the pelvis) |
| `long-bones`        | All long bones checked: humeri and left femur stable, right femur unstable; distal pulse, movement and sensation               |
| `vascular-access`   | 2 large-bore IV lines (IO if IV fails), placed while waiting for the fire brigade, never delaying the transport                |
| `working-diagnosis` | Working diagnosis said: haemorrhagic shock from internal bleeding (impaled object, femur, maybe pelvis)                        |

- Note on `nibp-failed`: Before each measurement set the NIBP failure Weak pulse in the NIBP channel › Advanced, until the radial pulse returns.

| Source     | Condition                       | To                                | Label                                         |
| ---------- | ------------------------------- | --------------------------------- | --------------------------------------------- |
| Task       | `back-check`, `vascular-access` | `shock-care`                      | Object found, access in place                 |
| Patient    | `systolic` below 60 for 120 s   | `shock-worsening` (deterioration) | Systolic pressure below 60 mmHg for 2 minutes |
| Instructor |                                 | `shock-care`                      | Treatment of the shock                        |

### C: impaled object, fluids, analgesia (`shock-care`)

The stick is fixed in the bush, so the patient cannot be moved until it is cut. The fire brigade arrives about 4 min after the call. No signs of head injury: permissive hypotension applies.

Patient: sinus-tachycardia 128/min, spo2 96, rr 24, systolic 74, diastolic 46, temperature 35.7 °C, etco2 29.

| Task                  | Label                                                                                                                    | Deadline |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------- |
| `object-stabilised`   | Impaled object left in place and stabilised with bulky dressings; pressure around it, never on it, no pulling            |          |
| `fire-brigade-cut`    | Fire brigade asked to cut the stick off the bush while the team holds it still; the stump left long enough to hold       |          |
| `permissive-fluids`   | Warmed balanced crystalloid in 250 ml boluses to a radial pulse, systolic 80 to 90 mmHg; about 1 l in total at most      |          |
| `tranexamic-acid`     | Tranexamic acid 1 g IV over 10 min within 3 hours of the injury (PHTLS also allows a single dose of 2 g)                 | 600 s    |
| `analgesia`           | Analgesia before any move or traction: ketamine titrated (preferred in shock) or fentanyl, by the local protocol         |          |
| `femur-splint`        | Right femur: in-line traction by hand and splinting; no traction splint while the pelvis is in doubt; distal check after |          |
| `prevent-hypothermia` | Prevent hypothermia: wet clothing cut off, blankets and a thermal foil, the ambulance heated                             |          |

- Note on `permissive-fluids`: After each bolus raise the systolic pressure by 5 mmHg by hand in the patient card.

| Source     | Condition                                                                 | To                                | Label                                         |
| ---------- | ------------------------------------------------------------------------- | --------------------------------- | --------------------------------------------- |
| Task       | `object-stabilised`, `fire-brigade-cut`, `permissive-fluids`, `analgesia` | `disability-exposure`             | Object secured, fluids and analgesia running  |
| Patient    | `systolic` below 60 for 120 s                                             | `shock-worsening` (deterioration) | Systolic pressure below 60 mmHg for 2 minutes |
| Time       | 600 s                                                                     | `shock-worsening` (deterioration) | 10 minutes in this phase: the shock worsens   |
| Instructor |                                                                           | `disability-exposure`             | Neurology and exposure                        |

### D and E: neurology, exposure (`disability-exposure`)

GCS 13 (E3 V4 M6), pupils equal and reactive, moves all 4 limbs, sensation intact, no lateral signs, no head wound. Glucose 6.2 mmol/l, temperature 35.6 °C.

Patient: sinus-tachycardia 122/min, spo2 96, rr 22, systolic 78, diastolic 48, temperature 35.6 °C, etco2 30.

| Task             | Label                                                                                                            |
| ---------------- | ---------------------------------------------------------------------------------------------------------------- |
| `gcs`            | GCS with its parts said and recorded (E3 V4 M6 = 13), repeated after resuscitation                               |
| `pupils`         | Pupils: size, symmetry and reaction to light                                                                     |
| `motor-sensory`  | Movement and sensation of all 4 limbs and lateral signs checked (spinal cord injury screen)                      |
| `glucose`        | Blood glucose measured                                                                                           |
| `head-face`      | Head, face, ears and nose checked once the helmet is off: wounds, bleeding, fluid from the ears or nose          |
| `exposure`       | Full exposure: clothing cut, the whole body and the back as far as the object allows, then covered at once       |
| `sample-history` | SAMPLE history from the patient and the group as far as possible: allergies, drugs, illnesses, last meal, events |

- Note on `gcs`: No sign of head injury: the confusion comes from shock, so permissive hypotension still applies.

| Source     | Condition                        | To                                | Label                                         |
| ---------- | -------------------------------- | --------------------------------- | --------------------------------------------- |
| Task       | `gcs`, `pupils`, `motor-sensory` | `packaging`                       | Neurology done                                |
| Patient    | `systolic` below 60 for 120 s    | `shock-worsening` (deterioration) | Systolic pressure below 60 mmHg for 2 minutes |
| Instructor |                                  | `packaging`                       | Stick cut, ready to move                      |

### Release, transfer and packaging (`packaging`)

The stick is cut, the stump padded. HR 118, systolic 82 mmHg, radial pulse back; the cuff measures again. HEMS lands about 8 min after the request.

Patient: sinus-tachycardia 118/min, spo2 97, rr 22, systolic 82, diastolic 52, temperature 35.6 °C, etco2 32.

| Task                  | Label                                                                                                    |
| --------------------- | -------------------------------------------------------------------------------------------------------- |
| `scoop-transfer`      | Gentle transfer: scoop stretcher, a minimal log roll to the left, 1 leader counts, the stump supported   |
| `vacuum-mattress`     | Vacuum mattress shaped around the patient and the stump, head secured, femur in line; distal check after |
| `reassess-after-move` | A, B and C reassessed after the move: airway, breath sounds, pulse, the object and its dressing          |
| `transport-plan`      | Destination and mode said: trauma centre by HEMS or by road, with the expected time to the centre        |
| `landing-site`        | Landing site agreed with the fire brigade and the dispatch, the way to the helicopter planned            |
| `no-delay`            | Whatever can wait is done on the way; no extra procedures delay the departure                            |

| Source     | Condition                                                                    | To                                | Label                                         |
| ---------- | ---------------------------------------------------------------------------- | --------------------------------- | --------------------------------------------- |
| Task       | `scoop-transfer`, `vacuum-mattress`, `reassess-after-move`, `transport-plan` | `departure`                       | Packaged, plan said                           |
| Patient    | `systolic` below 60 for 120 s                                                | `shock-worsening` (deterioration) | Systolic pressure below 60 mmHg for 2 minutes |
| Instructor |                                                                              | `departure`                       | Handover or departure                         |

### Deterioration: shock worsens (`shock-worsening`) (deterioration)

Radial pulse lost, HR 142, systolic 58 mmHg, RR 32, GCS falls to 10. Reassess at once, give more volume and start noradrenaline; the departure is not delayed.

Patient: sinus-tachycardia 142/min, spo2 92, rr 32, systolic 58, diastolic 36, temperature 35.5 °C, etco2 24.

| Task                 | Label                                                                                                            |
| -------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `worsening-reassess` | Immediate XABCDE again: airway, breath sounds on both sides (tension?), bleeding at the object, the pelvis       |
| `worsening-bolus`    | Another warmed 250 ml bolus; blood products as soon as the HEMS crew brings them                                 |
| `noradrenaline`      | Noradrenaline infusion alongside volume, never instead of it, titrated to a radial pulse, systolic 80 to 90 mmHg |
| `worsening-binder`   | Pelvic binder applied now if not yet on and the object allows it                                                 |
| `airway-plan`        | Airway plan for GCS 8 or less: RSI with doses adapted to shock, by the most experienced, after volume            |
| `worsening-report`   | Dispatch and the receiving team told about the deterioration; leave without delay                                |

- Note on `noradrenaline`: Dose by the local protocol. After the start raise the systolic pressure to 80 mmHg by hand.

| Source     | Condition                                                | To                                 | Label                                        |
| ---------- | -------------------------------------------------------- | ---------------------------------- | -------------------------------------------- |
| Task       | `worsening-reassess`, `worsening-bolus`, `noradrenaline` | `departure`                        | Volume and noradrenaline running             |
| Patient    | `systolic` below 50 for 60 s                             | `traumatic-arrest` (deterioration) | Systolic pressure below 50 mmHg for 1 minute |
| Time       | 600 s                                                    | `traumatic-arrest` (deterioration) | 10 minutes in this phase: traumatic arrest   |
| Instructor |                                                          | `departure`                        | Stable enough to leave                       |

### Handover to HEMS or departure by road (`departure`) (end)

HEMS lands on the meadow and takes over for a 12 min flight, or the team leaves by road for 35 min. The handover follows ATMIST; the team keeps reassessing.

Patient: sinus-tachycardia 116/min, spo2 97, rr 22, systolic 84, diastolic 54, temperature 35.7 °C, etco2 33.

| Task                    | Label                                                                                            |
| ----------------------- | ------------------------------------------------------------------------------------------------ |
| `handover-atmist`       | Handover face to face (HEMS crew) or pre-alert through the dispatch (by road), in ATMIST order   |
| `handover-times`        | Times handed over: injury, TXA, analgesia; fluids in ml and the drugs with doses                 |
| `belongings`            | Documents and belongings handed over; the group told where he goes and how to reach the hospital |
| `en-route-reassessment` | By road: vitals and the object every 5 min, heated ambulance, smooth driving                     |

### Traumatic arrest (`traumatic-arrest`) (end of a branch, deterioration)

The patient lost his pulse: PEA from blood loss. Treat the causes at once: volume, chest decompression on both sides, airway; compressions must not delay them.

Patient: pea 100/min.

| Task                   | Label                                                                   |
| ---------------------- | ----------------------------------------------------------------------- |
| `arrest-recognised`    | Arrest recognised (no carotid pulse), PEA on the monitor, the team told |
| `arrest-volume`        | Volume as fast as possible, blood if available, through IV or IO access |
| `arrest-decompression` | Decompression of the chest on both sides                                |
| `arrest-airway`        | Airway secured, ventilation with oxygen and low tidal volumes           |

## Extra tasks (not tied to a phase)

- ATMIST pre-alert and handover (`atmist-report`):
  - A, age: man of about 21, about 50 kg; name if known
  - T, time: time of the injury and the expected time of arrival
  - M, mechanism: motorcyclist thrown off in a bend into bushes at speed, helmet on
  - I, injuries: stick impaled from behind in the right lower quadrant, unstable right femur, pelvis unclear
  - S, signs: airway, SpO2, RR, HR, pressure (cuff failed at first), GCS, temperature, with the trend
  - T, treatment: spine, oxygen, IV lines, TXA with its time, fluids in ml, analgesia, splint, binder or not
  - Requests: trauma team, blood ready, CT; the language barrier and a contact in the group named
  - Short and in order, under 1 minute; the receiver reads back the key points
- Continuous reassessment (`continuous-reassessment`):
  - ECG and SpO2 on the monitor from the first minutes, alarm limits set
  - Pulse, skin, capillary refill, RR and SpO2 reassessed every 3 to 5 min and said out loud
  - Reassessment after every intervention: a bolus, the analgesia, the cutting and every move
  - GCS and pupils repeated; a fall is told to the team at once
  - EtCO2 by a nasal sampling line as a trend of perfusion, if available
  - Temperature measured and the patient kept warm the whole time
- Communication (`team-communication`):
  - The physician leads; the paramedic and the fire brigade get clear tasks that run in parallel
  - Orders repeated back and confirmed (closed loop)
  - The patient is told what is done, above all about the stick and the cutting
  - Language barrier handled: simple English, gestures, a translation app or an interpreter through the dispatch
  - The riders kept safe off the road; a calm rider used as a helper and contact
  - Dispatch kept informed: situation, resources, landing site, destination

## Recorded runs and tests

- `packages/scenario-engine/src/fixtures/runs-motorcycle-impalement.test-support.ts` (checked by `runs-motorcycle-impalement.test.ts` and
  `fixtures.test.ts`): the good team passes every phase of the main path to `departure`; the struggling team never checks the back
  or gains access, the ticks carry a systolic pressure of 55 mmHg for two minutes, the shock worsens and the patient arrests after
  ten untreated minutes.
- `apps/server/src/realtime/scenario/scenario-play-motorcycle-impalement.test.ts`: the real runtime plays the main path, the
  worsening shock after the instructor lowers the pressure with volume and noradrenaline to the departure, and the arrest branch.
