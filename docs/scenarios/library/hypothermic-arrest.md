# Hypothermic cardiac arrest (`hypothermic-arrest`)

| File                                | Czech title            | Category | Group   | Patient              | Phases | Mode   | Minutes |
| ----------------------------------- | ---------------------- | -------- | ------- | -------------------- | ------ | ------ | ------- |
| `scenarios/hypothermic-arrest.yaml` | Zástava při hypotermii | `arrest` | `adult` | man, 45 years, 78 kg | 8      | `auto` | 25      |

How to read this page: [`../library.md`](../library.md#reading-a-scenario-page). No clinician has reviewed this scenario;
check it against your local protocol before teaching (SC-OQ-02).

**Story.** Man (45) found in the snow after a night outdoors, core temperature 26 °C, in VF. Three shocks,
a single dose of adrenaline, no amiodarone below 30 °C, rewarming, a centre with ECLS; ROSC once warmer.

**Briefing for the team.** A hiker is found in the snow at dawn after a night lost in the hills. He is unresponsive, stiff and ice
cold; the finder feels no pulse. You arrive after a 40-minute walk with the monitor.

**Clock.** "since the patient was found". **Key tasks.** `first-shock`, `core-temperature`, `adrenaline-once`, `ecls-alert`.

## Sources

ERC 2025 guidelines, Cardiac arrest in special circumstances, checked against the guideline text (accidental hypothermia: signs of life checked for up to one
minute, up to three shocks and adrenaline 1 mg once below 30 °C unless extracorporeal CPR starts at once, no amiodarone below 30 °C, adrenaline
intervals doubled between 30 and 35 °C, rewarming, transport with
continuous CPR to a centre with extracorporeal life support, the HOPE score for the prognosis, no termination before rewarming); own
wording.

## For the clinical review

- Adrenaline below 30 °C: the ERC 2025 text is not uniform. The concise guideline gives 1 mg once unless extracorporeal CPR starts at
  once, the detailed text of the same chapter allows adrenaline to be withheld until 30 °C. The scenario takes place in the field, long
  before extracorporeal CPR, so it teaches the single dose; further doses wait for 30 °C and amiodarone is withheld below it (SC-OQ-49).
- The three shocks below 30 °C are split between two phases: the first shock moves the scenario (monitor transition), the second and
  the third are tasks ticked by hand, as in `als-adult`.
- "Tolerate the bradycardia and the low pressure while the patient is cold, no pacing or atropine" in the ROSC phase is the team's
  restraint, ticked by the instructor when the team does not treat the slow rhythm.
- The prognosis task names the HOPE score and its inputs instead of a potassium cut-off: ERC 2025 bases the in-hospital prognostication
  of rewarming on the HOPE score (SC-OQ-01, closed).
- The deterioration branch (asystole after five minutes without a shock) keeps the convention of the other arrest scenarios; in
  hypothermia the asystole phase tells the team not to stop before the patient is warm.
- The phases that wait for a shock show a coarse VF, which the shock advisory analysis of the AED mode answers with a shock. The
  phases after the third shock (`transport-decision`, `ecls-handover`) keep a fine VF, which the analysis answers with "no shock"
  by default, as the pause of the shocks below 30 °C asks.
- Every phase sets `temperatureC`, so a monitor with a temperature channel shows the core temperature (26 °C until the instructor
  announces 30 °C, then 30 to 32 °C).

## Phases, tasks and transitions

### Found, VF (`found-in-vf`)

The patient is unresponsive and ice cold, the monitor shows VF. Signs of life are looked for over a full minute, handling is gentle, resuscitation starts and the core temperature is measured.

Patient: vf-coarse, temperature 26 °C.

| Task               | Label                                                                                | Auto                 | Deadline |
| ------------------ | ------------------------------------------------------------------------------------ | -------------------- | -------- |
| `signs-of-life`    | Look for signs of life for up to 1 minute (pulse and ECG), handle the patient gently |                      |          |
| `start-cpr`        | Start chest compressions and ventilation 30:2                                        |                      |          |
| `analyse-rhythm`   | Apply the pads and start rhythm analysis                                             | analysisStarted      |          |
| `first-shock`      | First shock (at least 150 J)                                                         | defibrillate ≥ 150 J | 120 s    |
| `core-temperature` | Measure the core temperature (oesophageal or epitympanic probe)                      |                      | 300 s    |

- Note on `core-temperature`: The monitor shows a core temperature of 26 °C.

| Source     | Condition            | To                         | Label                                |
| ---------- | -------------------- | -------------------------- | ------------------------------------ |
| Monitor    | defibrillate ≥ 150 J | `vf-below-thirty`          | First shock                          |
| Time       | 300 s                | `asystole` (deterioration) | 5 minutes in this phase without ROSC |
| Instructor |                      | `vf-below-thirty`          | Core temperature known, VF persists  |

### VF below 30 °C (`vf-below-thirty`)

Core temperature 26 °C, VF persists. Below 30 °C up to three shocks in total, a single dose of adrenaline and no amiodarone; then
neither shocks nor drugs. Airway, access, warmed fluids, insulation.

Patient: vf-coarse, temperature 26 °C.

| Task                  | Label                                                                                                          | Deadline |
| --------------------- | -------------------------------------------------------------------------------------------------------------- | -------- |
| `second-shock`        | Second shock after the rhythm check (at least 150 J)                                                           |          |
| `third-shock`         | Third shock after the rhythm check (at least 150 J)                                                            |          |
| `adrenaline-once`     | Adrenaline 1 mg IV or IO once, unless ECPR starts at once; further doses only from a core temperature of 30 °C | 480 s    |
| `withhold-amiodarone` | Withhold amiodarone while the core temperature is below 30 °C                                                  |          |
| `pause-shocks`        | After the third shock give no further shock until the core temperature is 30 °C or above                       |          |
| `airway`              | Secure the airway and ventilate with oxygen, with a secured airway 10 breaths per minute                       |          |
| `vascular-access`     | Secure IV or IO access and give warmed fluids                                                                  |          |
| `insulate`            | Remove wet clothing, insulate the whole body and apply heat packs to the trunk                                 |          |

| Source     | Condition                                                               | To                   | Label                                                                                 |
| ---------- | ----------------------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------- |
| Task       | `third-shock`, `adrenaline-once`, `withhold-amiodarone`, `pause-shocks` | `transport-decision` | Three shocks and the dose of adrenaline given, amiodarone and further shocks withheld |
| Instructor |                                                                         | `transport-decision` | Transport decision                                                                    |

### Way to an ECLS centre (`transport-decision`)

VF persists, the core temperature is 26 °C. The team chooses a centre with extracorporeal life support, keeps compressions going
during the move and gathers what the centre needs for the prognosis.

Patient: vf-fine, temperature 26 °C.

| Task              | Label                                                                                                                               | Deadline |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------- |
| `ecls-alert`      | Pre-alert a centre with extracorporeal life support (ECLS) and agree on the destination                                             | 900 s    |
| `continuous-cpr`  | Continue compressions during the move, with a mechanical device if available; interrupt them only when continuous CPR is impossible |          |
| `horizontal-move` | Move the patient horizontally and gently, keep the insulation on                                                                    |          |
| `prognosis-data`  | Gather the data for the HOPE score of the ECLS centre (age, sex, asphyxia, duration of CPR, core temperature, potassium)            |          |

| Source     | Condition | To                | Label                                  |
| ---------- | --------- | ----------------- | -------------------------------------- |
| Task       | all tasks | `ecls-handover`   | Transport tasks completed              |
| Instructor |           | `vf-above-thirty` | Core temperature 30 °C after rewarming |

### VF above 30 °C (`vf-above-thirty`)

The core temperature has reached 30 °C. Shocks resume; adrenaline is given again, with twice the usual interval (every 6 to 10
minutes), until the core temperature reaches 35 °C.

Patient: vf-coarse, temperature 30 °C.

| Task                 | Label                                                                                              | Deadline |
| -------------------- | -------------------------------------------------------------------------------------------------- | -------- |
| `resume-shocks`      | Resume the shocks after the rhythm check (at least 150 J)                                          |          |
| `adrenaline-doubled` | Adrenaline 1 mg IV or IO, repeated every 6 to 10 minutes while the core temperature is 30 to 35 °C | 180 s    |
| `amiodarone`         | Amiodarone 300 mg IV or IO                                                                         |          |

| Source     | Condition            | To                         | Label                                    |
| ---------- | -------------------- | -------------------------- | ---------------------------------------- |
| Monitor    | defibrillate ≥ 150 J | `rosc`                     | Shock above 30 °C                        |
| Time       | 480 s                | `asystole` (deterioration) | 8 minutes in this phase without ROSC     |
| Instructor |                      | `rosc`                     | Return of spontaneous circulation (ROSC) |

### ROSC, still cold (`rosc`)

The shock restored a slow sinus rhythm. The patient is cold, hypotensive and breathing poorly. Rewarming continues, ventilation is
careful, the destination stays a centre with intensive care and ECLS.

Patient: sinus-bradycardia 48/min, spo2 91, etco2 30, rr 10, systolic 84, diastolic 50, temperature 31 °C.

| Task                   | Label                                                                                          | Auto               |
| ---------------------- | ---------------------------------------------------------------------------------------------- | ------------------ |
| `confirm-rosc`         | Confirm pulse and signs of life                                                                |                    |
| `continue-rewarming`   | Continue active rewarming and prevent a further fall of the temperature during the transport   |                    |
| `ventilation-targets`  | Ventilate to normocapnia and titrate oxygen to SpO2 94 to 98 %                                 |                    |
| `twelve-lead`          | Acquire a 12-lead ECG                                                                          | twelveLeadAcquired |
| `tolerate-bradycardia` | Tolerate the bradycardia and the low pressure while the patient is cold, no pacing or atropine |                    |

- Note on `ventilation-targets`: After adjusting the ventilation, correct the vitals by hand in the patient card.

| Source     | Condition | To         | Label                     |
| ---------- | --------- | ---------- | ------------------------- |
| Task       | all tasks | `handover` | Post-ROSC tasks completed |
| Instructor |           | `handover` | Handover of the patient   |

### Handover (`handover`) (end)

The patient has a pulse, is insulated and warming, and is handed over to the intensive care unit with a structured report.

Patient: sinus-bradycardia 56/min, temperature 32 °C, spo2 93, systolic 90, diastolic 54, rr 12, etco2 32.

| Task                  | Label                                                                                     |
| --------------------- | ----------------------------------------------------------------------------------------- |
| `structured-handover` | Hand over in a structured form, with the core temperature, the shocks and the drugs given |

### Handover in arrest (`ecls-handover`) (end)

The patient reaches the ECLS centre in VF with compressions running. The report names the time found, the core temperature, the
three shocks, the dose of adrenaline and the data for the prognosis.

Patient: vf-fine, temperature 27 °C.

| Task              | Label                                                                                          |
| ----------------- | ---------------------------------------------------------------------------------------------- |
| `arrest-handover` | Hand over in arrest in a structured form; compressions continue until the ECLS team takes over |

### Asystole (`asystole`) (end of a branch, deterioration)

VF has deteriorated into asystole. In hypothermia resuscitation is not stopped for the rhythm alone; the patient is rewarmed before
death is considered, unless the injuries are clearly fatal.

Patient: asystole.

| Task                 | Label                                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------- |
| `asystole-algorithm` | Continue with the non-shockable rhythm algorithm and the rewarming; no termination before the patient is warm |

## Extra tasks (not tied to a phase)

- Communication:
  - The team leader assigned roles
  - Orders are repeated back and confirmed
  - The leader announced the modified algorithm for hypothermia to the team
- Scene orientation:
  - Check the safety of the scene and protect the team from the cold
  - Find out how long the patient was exposed and whether the head was under snow or water

## Recorded runs and tests

- `packages/scenario-engine/src/fixtures/runs-hypothermic-arrest.test-support.ts` (checked by `runs-hypothermic-arrest.test.ts` and
  `fixtures.test.ts`): the good team passes `found-in-vf`, `vf-below-thirty`, `transport-decision`, `vf-above-thirty` (fired by the
  instructor), `rosc` and `handover`; the struggling team compresses without a shock and ends in `asystole`.
- `apps/server/src/realtime/scenario/scenario-play-hypothermic-arrest.test.ts`: the real runtime plays the same path, the handover
  in arrest after all transport tasks, and the asystole branch.
