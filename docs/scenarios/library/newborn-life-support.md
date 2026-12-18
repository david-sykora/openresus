# Newborn life support (`newborn-life-support`)

| File                                  | Czech title             | Category  | Group     | Patient                              | Phases | Mode   | Minutes |
| ------------------------------------- | ----------------------- | --------- | --------- | ------------------------------------ | ------ | ------ | ------- |
| `scenarios/newborn-life-support.yaml` | Resuscitace novorozence | `newborn` | `newborn` | girl, 0 years (born at term), 3.4 kg | 7      | `auto` | 20      |

How to read this page: [`../library.md`](../library.md#reading-a-scenario-page). No clinician has reviewed this scenario;
check it against your local protocol before teaching (SC-OQ-02).

**Story.** Term girl born unexpectedly at home, not breathing, heart rate about 50. Inflation breaths, reassessment every 30 s,
compressions 3:1 and adrenaline; the heart rate recovers, then the handover.

**Briefing for the team.** A woman at term calls for labour pains; the baby is born into your hands a minute after you arrive,
blue, floppy and not breathing. The mother is awake and bleeding only a little.

**Clock.** "since birth". **Key tasks.** `inflation-breaths`, `reassess-heart-rate`, `compressions-3-1`, `keep-warm`.

## Sources

ERC 2025 guidelines, Newborn resuscitation and support of transition, checked against the guideline text (thermal
control 36.5 to 37.5 °C, drying, a hat and skin to skin; the cord clamped in under 30 s when resuscitation is needed; assessment
of tone, breathing and heart rate; the neutral head position; 5 inflation breaths of 2 to 3 s with 21 % oxygen in a term baby,
ideally within 60 s; reassessment of breathing and heart rate every 30 s; ventilation breaths at about 30 a minute with an
inflation time of about 1 s while the heart rate is below 100; the two-person jaw thrust when the chest does not move; chest
compressions 3:1 at about 90 compressions and 30 breaths a minute when the heart rate stays below 60 after 30 s of effective
ventilation, with 100 % oxygen; adrenaline 10 to 30 µg/kg umbilical venous or IO, repeated every 4 minutes; 10 ml/kg of
crystalloid or blood for hypovolaemia; 2 ml/kg of 10 % glucose for a low glucose; the pre-ductal SpO2 targets 70 to 75 % at
3 minutes, 80 to 85 % at 5 minutes and 85 to 95 % at 10 minutes; stopping considered after 20 minutes without a heart rate); own
wording. The prehospital frame (an unexpected birth at home, the mother as a second patient, the pre-alert of the neonatal unit)
is general clinical practice.

## For the clinical review

- The scenario has no `auto` matcher: the newborn algorithm uses no shock, Sync, 12-lead or analysis, so every task is ticked by
  hand and every phase is left by a `task` transition or by the instructor. The recovery of the heart rate (to 90, then 150) is
  a change of the phase, not an effect of a task; the instructor fires it when the team works faster than the recording.
- Heart rates are rhythms of the catalogue: `sinus-bradycardia` at 50 and 48 stands for "below 60", `sinus` at 90 for "between
  60 and 100", `sinus-tachycardia` at 150 and 140 for the recovered baby. The oximeter values (60 to 94 %) follow the minutes
  of life of a baby that needed compressions; they are a teaching aid, not a measured series.
- `temperatureC` is set in every phase with a pulse (36.0 rising to 36.8 °C) so a monitor with a temperature channel shows the
  thermal story; a term baby of 3.4 kg needs no plastic wrap, so the warmth tasks name towels, a hat and skin to skin.
- The red branch (asystole after 5 minutes without effective ventilation in the first two phases, 8 minutes without a rising
  heart rate during the compressions) keeps the convention of the arrest scenarios; the asystole phase says that the airway
  comes first and that stopping is considered only after 20 minutes without a heart rate.
- The adrenaline range 35 to 100 µg is 10 to 30 µg/kg at 3.4 kg, rounded; the route is the umbilical vein or IO as the guideline
  prefers, without a tracheal dose (the team may not be intubating).
- The cord is clamped early (under 30 s) because the baby needs resuscitation; delayed cord clamping is mentioned nowhere else,
  as the story starts with a baby that needs help.
- Only one `instructor` transition per phase: a second one would be shadowed (validator warning). An instructor who wants to
  skip the compressions after the inflation breaths uses "go to phase" (`goToPhase`) instead.
- No phase sets `hemodynamics`: the instability is told by the numbers of the phase. The vitals a phase sets win over the preset of `hemodynamics`, so the state could be added without changing the numbers.

## Phases, tasks and transitions

### Born, not breathing (`born-not-breathing`)

Floppy, blue, not breathing; heart rate about 50 on auscultation. Dry and stimulate, keep warm, clamp the cord, neutral head
position, 5 inflation breaths with air, then check the heart rate.

Patient: sinus-bradycardia 50/min, spo2 60, rr 0, temperature 36 °C, systolic 50, diastolic 28, etco2 0.

| Task                | Label                                                                                                             | Deadline |
| ------------------- | ----------------------------------------------------------------------------------------------------------------- | -------- |
| `dry-and-stimulate` | Dry the baby, remove the wet towels and stimulate by rubbing the back                                             |          |
| `keep-warm`         | Keep the baby warm with dry towels, a hat and skin to skin with the mother or a warm wrap, target 36.5 to 37.5 °C | 120 s    |
| `cord-clamp`        | Clamp and cut the cord within 30 s, as the baby needs resuscitation                                               |          |
| `assess`            | Assess tone, breathing and heart rate; auscultate and attach the pulse oximeter to the right hand                 |          |
| `inflation-breaths` | Head in the neutral position, 5 inflation breaths of 2 to 3 s with air (21 %), watch for the chest to rise        | 60 s     |

- Note on `inflation-breaths`: Ideally within 60 s of birth; the mask seal and the head position decide whether the chest moves.

| Source     | Condition                     | To                         | Label                                       |
| ---------- | ----------------------------- | -------------------------- | ------------------------------------------- |
| Task       | `inflation-breaths`, `assess` | `ventilation-hr-low`       | Inflation breaths given, heart rate checked |
| Time       | 300 s                         | `asystole` (deterioration) | 5 minutes in this phase: asystole           |
| Instructor |                               | `ventilation-hr-low`       | Chest rises, heart rate stays below 60      |

### Chest moves, heart rate below 60 (`ventilation-hr-low`)

The chest rises, yet after 30 s the heart rate is about 50 and not rising. Ventilation at 30 breaths a minute, reassess every
30 s; if the chest does not move, fix the airway first.

Patient: sinus-bradycardia 50/min, spo2 62, rr 0, temperature 36.3 °C, systolic 50, diastolic 28, etco2 0.

| Task                  | Label                                                                                                                                      | Deadline |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | -------- |
| `reassess-heart-rate` | Reassess breathing and heart rate every 30 s by auscultation, pulse oximeter or ECG electrodes                                             | 60 s     |
| `ventilation-breaths` | Ventilation breaths about 30 a minute with an inflation time of about 1 s while the heart rate is below 100                                |          |
| `two-person-airway`   | If the chest does not move, use the two-person technique with jaw thrust, reposition the mask, raise the pressure or add an airway adjunct |          |
| `start-oxygen`        | Start with air and titrate the oxygen to the SpO2 target for the minute of life                                                            |          |

- Note on `start-oxygen`: Targets on the right hand are 70 to 75 % at 3 minutes, 80 to 85 % at 5 minutes and 85 to 95 % at 10 minutes.

| Source     | Condition                                    | To                         | Label                                                     |
| ---------- | -------------------------------------------- | -------------------------- | --------------------------------------------------------- |
| Task       | `reassess-heart-rate`, `ventilation-breaths` | `compressions`             | Effective ventilation for 30 s, heart rate still below 60 |
| Time       | 300 s                                        | `asystole` (deterioration) | 5 minutes in this phase: asystole                         |
| Instructor |                                              | `compressions`             | Heart rate stays below 60                                 |

### Compressions 3:1 and adrenaline (`compressions`)

After 30 s of effective ventilation the heart rate is still below 60. Compressions 3:1 with 100 % oxygen, airway if competent,
umbilical venous or IO access and adrenaline; reassess every 30 s.

Patient: sinus-bradycardia 48/min, spo2 65, rr 0, temperature 36.4 °C, systolic 50, diastolic 28, etco2 0.

| Task                           | Label                                                                                                                                   | Deadline |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| `compressions-3-1`             | Chest compressions 3:1 with the two-thumb encircling technique, about 90 compressions and 30 breaths a minute                           | 60 s     |
| `oxygen-100`                   | Increase the oxygen to 100 % when the compressions start                                                                                |          |
| `airway-and-access`            | Secure the airway if competent and gain umbilical venous or IO access, with minimal interruption of the compressions                    |          |
| `adrenaline`                   | Adrenaline 10 to 30 µg/kg umbilical venous or IO (35 to 100 µg at 3.4 kg), repeated every 4 minutes while the heart rate stays below 60 | 180 s    |
| `reassess-during-compressions` | Reassess the heart rate every 30 s and stop the compressions once it is above 60                                                        |          |
| `consider-causes`              | Consider pneumothorax, hypovolaemia (10 ml/kg crystalloid or blood) and low glucose when there is no response                           |          |

| Source     | Condition                                                        | To                         | Label                                                |
| ---------- | ---------------------------------------------------------------- | -------------------------- | ---------------------------------------------------- |
| Task       | `compressions-3-1`, `adrenaline`, `reassess-during-compressions` | `heart-rate-rising`        | Compressions and adrenaline given, heart rate rising |
| Time       | 480 s                                                            | `asystole` (deterioration) | 8 minutes in this phase: asystole                    |
| Instructor |                                                                  | `heart-rate-rising`        | Heart rate rises above 60                            |

### Heart rate rising (`heart-rate-rising`)

Heart rate about 90 and rising. Compressions stop, ventilation continues until the baby breathes regularly and the heart rate is
above 100; oxygen is titrated down, the neonatal unit pre-alerted.

Patient: sinus 90/min, spo2 78, rr 12, temperature 36.5 °C, systolic 55, diastolic 30, etco2 30.

| Task                | Label                                                                                              | Deadline |
| ------------------- | -------------------------------------------------------------------------------------------------- | -------- |
| `stop-compressions` | Stop the compressions and continue the ventilation breaths while the heart rate is below 100       |          |
| `titrate-oxygen`    | Titrate the oxygen to the SpO2 target for the minute of life and reduce it when SpO2 is above 95 % |          |
| `glucose`           | Check the blood glucose if possible; if low give 2 ml/kg of 10 % glucose                           |          |
| `pre-alert`         | Pre-alert the neonatal unit and arrange the transport of the baby and the mother                   | 240 s    |

- Note on `titrate-oxygen`: After adjusting the oxygen, raise the SpO2 by hand in the patient card.

| Source     | Condition | To          | Label                                                |
| ---------- | --------- | ----------- | ---------------------------------------------------- |
| Task       | all tasks | `recovered` | Ventilation continued, oxygen titrated, unit alerted |
| Instructor |           | `recovered` | Heart rate above 100, regular breathing              |

### Recovered (`recovered`)

Heart rate 150, regular breathing, SpO2 90 % at about 10 minutes of life. Oxygen is weaned, the baby stays warm and goes skin to
skin with the mother; the times are recorded for the handover.

Patient: sinus-tachycardia 150/min, spo2 90, rr 45, temperature 36.6 °C, systolic 62, diastolic 36, etco2 40.

| Task           | Label                                                                                                         |
| -------------- | ------------------------------------------------------------------------------------------------------------- |
| `wean-oxygen`  | Wean the oxygen as SpO2 reaches 85 to 95 % at 10 minutes; avoid SpO2 above 95 %                               |
| `skin-to-skin` | Dry towels, a hat and skin to skin with the mother once stable; keep the temperature between 36.5 and 37.5 °C |
| `record-times` | Record the times of birth, first inflation breaths, compressions and adrenaline for the handover              |

| Source     | Condition | To         | Label                                  |
| ---------- | --------- | ---------- | -------------------------------------- |
| Task       | all tasks | `handover` | Recovered baby ready for the transport |
| Instructor |           | `handover` | Handover of the baby                   |

### Handover (`handover`) (end)

The baby is pink, breathing and warm, and is handed over with the mother to the neonatal unit with a structured report.

Patient: sinus-tachycardia 140/min, spo2 94, rr 40, temperature 36.8 °C, systolic 66, diastolic 40, etco2 40.

| Task                  | Label                                                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `structured-handover` | Hand over the baby and the mother in a structured form, with the times of birth, ventilation, compressions and adrenaline |

### Asystole (`asystole`) (end of a branch, deterioration)

The heart rate fell to zero without effective ventilation. Airway first, the chest must move. Compressions 3:1 and adrenaline
continue; stopping is considered after 20 minutes without a heart rate.

Patient: asystole.

| Task                 | Label                                                                                                                                         |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `asystole-algorithm` | Check the airway and the ventilation first, continue compressions 3:1 and adrenaline every 4 minutes, discuss stopping with the neonatal team |

## Extra tasks (not tied to a phase)

- Communication:
  - The team leader assigned roles
  - Orders are repeated back and confirmed
  - Help was called early (a second crew or the neonatal team)
  - The mother is told what is happening and who looks after her baby
- Scene orientation:
  - Warm the room, close the windows and prepare a dry and warm place for the baby
  - Note the time of birth and start the clock
  - Look after the mother at the same time (bleeding after birth, the placenta, warmth)

## Recorded runs and tests

- `packages/scenario-engine/src/fixtures/runs-newborn-life-support.test-support.ts` (checked by `runs-newborn-life-support.test.ts` and
  `fixtures.test.ts`): the good team passes `born-not-breathing`, `ventilation-hr-low`, `compressions`, `heart-rate-rising`,
  `recovered` and `handover` through task transitions; the struggling team dries and warms the baby but never inflates the lungs
  and ends in `asystole`.
- `apps/server/src/realtime/scenario/scenario-play-newborn-life-support.test.ts`: the real runtime plays the same path (with the
  heart rate and SpO2 of the snapshots checked after each phase change), the instructor transitions that skip the ventilation
  phase and end the compressions, and the asystole branch after five minutes.
