# Post-ROSC care (child) (`post-rosc-child`)

| File                             | Czech title         | Category   | Group   | Patient              | Phases | Mode   | Minutes |
| -------------------------------- | ------------------- | ---------- | ------- | -------------------- | ------ | ------ | ------- |
| `scenarios/post-rosc-child.yaml` | Péče po ROSC (dítě) | `postRosc` | `child` | girl, 6 years, 22 kg | 6      | `auto` | 15      |

How to read this page: [`../library.md`](../library.md#reading-a-scenario-page). No clinician has reviewed this scenario;
check it against your local protocol before teaching (SC-OQ-02).

**Story.** Girl (6 years, 22 kg) after resuscitation for a drowning in a pool, ROSC 5 minutes ago. Low SpO2, high EtCO2, systolic
74 mmHg, 35.5 °C. Below 80 mmHg for 4 minutes she arrests again in PEA.

**Briefing for the team.** A girl was pulled out of a garden pool by her father, who started CPR. Your crew resuscitated her for
10 minutes and the pulse is back. She is unconscious and ventilated through a tracheal tube.

**Clock.** "since ROSC". **Key tasks.** `oxygen-target`, `pressure-target`, `twelve-lead`, `temperature`.

## Sources

ERC 2025 guidelines, Paediatric life support, checked against the guideline text (post-resuscitation care in the
prehospital setting: oxygenation and ventilation to normoxaemia and normocapnia, a normal respiratory rate for age with tidal
volumes of 6 to 8 ml/kg, shock treated with fluid boluses of 10 ml/kg of balanced crystalloid and vasoactive drugs, the systolic
and mean pressure above the 10th percentile for age with the 5th percentile as the minimum, the table of blood pressure
percentiles by age, glucose checked and a low value treated with 0.2 g/kg, analgesia and sedation without boluses that drop the
pressure, fever treated actively, the cause of the arrest sought, the parents present; drowning: hypoxia and hypothermia
reversed, an underlying cause looked for; the DOPES mnemonic for a ventilated child that deteriorates; adrenaline 10 µg/kg every
3 to 5 minutes and CPR 15:2 in a re-arrest with a non-shockable rhythm) and Post-resuscitation care (SpO2 94 to 98 %,
normocapnia 35 to 45 mmHg, fever prevented by a temperature of 37.5 °C or less, no active rewarming of a patient with mild
hypothermia after ROSC); own wording. The scenario frame (a garden pool, the paediatric intensive care unit as the destination,
the 30 minutes of transport) is general clinical practice.

## For the clinical review

- The pressure target is a systolic pressure of at least 80 mmHg. Derivation: the ERC 2025 paediatric table gives for the 50th
  height percentile a 10th percentile of systolic pressure of 80 mmHg at 5 years and 85 mmHg at 10 years, and a 5th percentile of
  75 mmHg at 5 years and 80 mmHg at 10 years; for 6 years the 10th percentile is about 81 mmHg and the 5th about 76 mmHg. The
  usual bedside rule (70 + 2 × age in years) gives 82 mmHg. ERC 2025 recommends the 10th percentile after ROSC and the 5th as the
  minimum; 80 mmHg sits between the two for this age and is easy to remember, so the label names it as "above the 10th
  percentile". The red branch fires on a systolic pressure below 80 mmHg for 4 minutes; the systolic pressure is used rather
  than the mean so the team sees the same number on the monitor that the label names.
- The initial systolic pressure of 74 mmHg is below the bound, so the red branch runs from the start unless the team ticks the
  three target tasks (or the instructor raises the pressure by hand after a bolus, as the note on the task says).
- Temperature: the child is at 35.5 °C after the drowning. The task says prevent further heat loss, avoid fever and aim for 36 to
  37.5 °C without rapid rewarming; the fever threshold is from the adult chapter (37.5 °C) and the "no rapid rewarming" for a
  comatose patient with mild hypothermia is also an adult recommendation, applied here by analogy. The paediatric chapter's own
  rewarming rule (at least 1 °C per hour, stop active rewarming at 35 °C) is written for a hypothermic child with an intact
  circulation before an arrest, so the scenario does not quote it.
- The fluid bolus is 10 ml/kg (220 ml at 22 kg), repeated once before a vasoactive drug; the guideline allows up to three or four
  boluses in shock, but after a drowning with a possible aspiration the scenario keeps the volume conservative and asks for the
  drug earlier. The vasoactive drug is not named in the task (noradrenaline as vasopressor and adrenaline as inotrope in the
  guideline); the team chooses with its own protocol.
- The re-arrest is PEA at 40/min: the guideline notes that most paediatric arrests are non-shockable, and a hypotensive child
  after a hypoxic arrest fits that; the phase therefore has no shock matcher, and the rhythm is deliberately not VF as in the
  adult post-ROSC scenario.
- The 12-lead ECG is the only `auto` matcher (any earlier 12-lead record meets the task). No shock, Sync, pacing or analysis
  belongs to the story.
- `rosc-again` has only an instructor way in (from the red `re-arrest` phase), as the engine has no loops; the file order puts the
  recovery phase before `handover` so the way back ends in the green end.
- No phase sets `hemodynamics`: the instability is told by the numbers of the phase. The vitals a phase sets win over the preset of `hemodynamics`, so the state could be added without changing the numbers.

## Phases, tasks and transitions

### Post-ROSC targets (`goals`)

SpO2 88 %, EtCO2 50 mmHg, systolic 74 mmHg, 35.5 °C. Titrate oxygen, ventilate to normocapnia, raise the pressure with a bolus
and a vasoactive drug. Below 80 mmHg for 4 minutes she re-arrests.

Patient: sinus-tachycardia 150/min, spo2 88, etco2 50, rr 10, systolic 74, diastolic 40, temperature 35.5 °C.

| Task              | Label                                                                                                                                                                               | Auto               | Deadline |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | -------- |
| `oxygen-target`   | Titrate the oxygen to SpO2 94 to 98 %                                                                                                                                               |                    |          |
| `normocapnia`     | Ventilate to normocapnia (EtCO2 35 to 45 mmHg), about 20 breaths a minute and 6 to 8 ml/kg, no hyperventilation                                                                     |                    |          |
| `pressure-target` | Keep the systolic pressure at least 80 mmHg (above the 10th percentile at 6 years) with a bolus of 10 ml/kg (220 ml) of balanced crystalloid, repeated once, then a vasoactive drug |                    |          |
| `twelve-lead`     | Acquire a 12-lead ECG                                                                                                                                                               | twelveLeadAcquired | 600 s    |
| `glucose`         | Measure the blood glucose; if low give 2 ml/kg of 10 % glucose                                                                                                                      |                    |          |
| `temperature`     | Measure the core temperature, prevent further heat loss and avoid fever, aim for 36 to 37.5 °C, no rapid rewarming                                                                  |                    |          |

- Note on `oxygen-target`: After adjusting the oxygen, raise the SpO2 by hand in the patient card.
- Note on `normocapnia`: After adjusting the ventilation, lower the EtCO2 by hand in the patient card.
- Note on `pressure-target`: After the bolus or the drug, raise the pressure by hand in the patient card.

| Source     | Condition                                         | To                          | Label                                         |
| ---------- | ------------------------------------------------- | --------------------------- | --------------------------------------------- |
| Task       | `oxygen-target`, `normocapnia`, `pressure-target` | `stabilised`                | Oxygen, ventilation and pressure on target    |
| Patient    | `systolic` below 80 for 240 s                     | `re-arrest` (deterioration) | Systolic pressure below 80 mmHg for 4 minutes |
| Instructor |                                                   | `stabilised`                | Patient stabilised                            |

### Stabilised child (`stabilised`)

SpO2 97 %, EtCO2 40 mmHg, systolic 95 mmHg. Analgesia and sedation for the tube, the cause of the drowning, a pre-alert to a
paediatric intensive care unit, and the parents stay close.

Patient: sinus-tachycardia 120/min, spo2 97, etco2 40, rr 20, systolic 95, diastolic 55, temperature 36 °C.

| Task                 | Label                                                                                             | Deadline |
| -------------------- | ------------------------------------------------------------------------------------------------- | -------- |
| `analgesia-sedation` | Analgesia and sedation for the ventilated child, titrated, without boluses that drop the pressure |          |
| `cause-search`       | Look for the cause of the drowning (seizure, arrhythmia, injury, intoxication) and for aspiration |          |
| `picu-alert`         | Pre-alert a paediatric intensive care unit and agree on the destination                           | 300 s    |
| `reassess-abcde`     | Repeat ABCDE and the targets every 5 minutes during the transport; watch the pressure and EtCO2   |          |

| Source     | Condition                     | To                          | Label                                         |
| ---------- | ----------------------------- | --------------------------- | --------------------------------------------- |
| Task       | all tasks                     | `handover`                  | Tasks completed                               |
| Patient    | `systolic` below 80 for 240 s | `re-arrest` (deterioration) | Systolic pressure below 80 mmHg for 4 minutes |
| Instructor |                               | `handover`                  | Handover of the child                         |

### Re-arrest, PEA (`re-arrest`) (deterioration)

The low pressure persisted and the child arrested again with pulseless electrical activity, a non-shockable rhythm as in most
children. CPR 15:2, adrenaline at once and the reversible causes.

Patient: pea 40/min.

| Task                | Label                                                                                                                        |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `restart-cpr`       | Restart CPR 15:2 with 100 % oxygen and check the airway (DOPES, displacement, obstruction, pneumothorax, equipment, stomach) |
| `adrenaline`        | Adrenaline 10 µg/kg (220 µg at 22 kg) IV or IO at once, then every 3 to 5 minutes                                            |
| `reversible-causes` | Treat the reversible causes, hypoxia, hypovolaemia (bolus 10 ml/kg), tension pneumothorax, hypothermia (4Hs and 4Ts)         |

| Source     | Condition                   | To                         | Label                                          |
| ---------- | --------------------------- | -------------------------- | ---------------------------------------------- |
| Task       | `restart-cpr`, `adrenaline` | `rosc-again`               | CPR and adrenaline, circulation returns        |
| Time       | 300 s                       | `asystole` (deterioration) | 5 minutes in this phase without ROSC           |
| Instructor |                             | `rosc-again`               | Return of circulation after CPR and adrenaline |

### ROSC again (`rosc-again`)

CPR and adrenaline restored the pulse. The pressure is low again and the child is unstable; the targets are reached again and the
causes checked before the transport.

Patient: sinus-tachycardia 140/min, spo2 90, etco2 42, rr 10, systolic 78, diastolic 42, temperature 35.8 °C.

| Task                   | Label                                                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `post-rosc-care-again` | Reach the targets again, SpO2 94 to 98 %, normocapnia, systolic at least 80 mmHg with fluids and a vasoactive drug |
| `recheck-causes`       | Re-check the reversible causes before the transport (pneumothorax, volume, tube position)                          |

- Note on `post-rosc-care-again`: After the treatment, raise the pressure and the SpO2 by hand in the patient card.

| Source     | Condition | To         | Label                 |
| ---------- | --------- | ---------- | --------------------- |
| Task       | all tasks | `handover` | Targets reached again |
| Instructor |           | `handover` | Handover of the child |

### Handover (`handover`) (end)

The child is stable and handed over to the paediatric intensive care unit with a structured report.

Patient: sinus-tachycardia 115/min, spo2 97, etco2 40, rr 20, systolic 98, diastolic 58, temperature 36.3 °C.

| Task                  | Label                                                                                                                                |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `structured-handover` | Hand over the child in a structured form, with the submersion, the first rhythm, the time to ROSC, the drugs and the targets reached |

### Asystole (`asystole`) (end of a branch, deterioration)

Untreated pulseless electrical activity has deteriorated into asystole.

Patient: asystole.

| Task                 | Label                                                                                |
| -------------------- | ------------------------------------------------------------------------------------ |
| `asystole-algorithm` | Continue with the non-shockable rhythm algorithm and reverse hypoxia and hypothermia |

## Extra tasks (not tied to a phase)

- Communication:
  - The team leader assigned roles
  - Orders are repeated back and confirmed
  - The parents were informed about the condition and the next steps and a parent stays with the child
- Scene orientation:
  - Check the safety of the scene (pool edge, wet floor)
  - Obtain the course of the drowning from the father, time under water, first rhythm, bystander CPR

## Recorded runs and tests

- `packages/scenario-engine/src/fixtures/runs-post-rosc-child.test-support.ts` (checked by `runs-post-rosc-child.test.ts` and
  `fixtures.test.ts`): the good team acquires the 12-lead, ticks the oxygen, ventilation and pressure targets within the four
  minutes and passes `goals`, `stabilised` and `handover`; the struggling team leaves the systolic pressure at 74 mmHg, re-arrests
  in PEA and ends in `asystole`.
- `apps/server/src/realtime/scenario/scenario-play-post-rosc-child.test.ts`: the real runtime plays the same path (heart rate,
  systolic pressure and SpO2 of the snapshots checked after each phase change), the re-arrest from the snapshot pressure after
  four minutes with the instructor's way back through `rosc-again` to the handover, and the asystole branch after five untreated
  minutes.
