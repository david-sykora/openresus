# Opioid poisoning (`poisoning`)

| File                       | Czech title        | Category | Group   | Patient                | Phases | Mode   | Minutes |
| -------------------------- | ------------------ | -------- | ------- | ---------------------- | ------ | ------ | ------- |
| `scenarios/poisoning.yaml` | Intoxikace opioidy | `neuro`  | `adult` | woman, 24 years, 60 kg | 8      | `auto` | 20      |

How to read this page: [`../library.md`](../library.md#reading-a-scenario-page). No clinician has reviewed this scenario;
check it against your local protocol before teaching (SC-OQ-02).

**Story.** Woman (24) found with syringes nearby, unresponsive, pinpoint pupils, 6 breaths per minute, SpO2 78 %. Ventilation and
oxygen first, then naloxone titrated to breathing; untreated, a hypoxic arrest.

**Briefing for the team.** A friend finds a young woman unresponsive on the floor of a flat, used syringes nearby. Her lips are
blue, she breathes slowly and shallowly. You arrive with the monitor, airway kit and drug bag.

**Clock.** "since arrival at the patient". **Key tasks.** `ventilate-first`, `naloxone`, `glucose`, `twelve-lead`.

## Sources

ERC 2025 guidelines, Cardiac arrest in special circumstances, checked against the guideline text: "Toxic agents"
(assess every arrest for intoxication, give antidotes where available as soon as possible, consult a poison centre, be prepared for
a prolonged resuscitation) and "Intoxication with opioids" (the evidence is not sufficient to recommend an opioid antagonist for an
arrest caused by opioid poisoning); First aid and the executive summary, "Opioid overdose" (suspect it with slow, irregular or
absent breathing, drowsiness or unresponsiveness and pinpoint pupils; CPR when not breathing normally; intranasal or
intramuscular naloxone, reassess with ABCDE, repeat doses). The arrest branch follows the ALS algorithm for a non-shockable rhythm
(adrenaline 1 mg as soon as possible, then every 3 to 5 minutes; hypoxia as the reversible cause) and the post-ROSC targets (SpO2
94 to 98 %, normocapnia). The naloxone doses and routes, the observation for re-sedation and the 12-lead ECG for co-ingestion are
general clinical practice; own wording.

## For the clinical review

- Values not in the ERC 2025 text, from general practice: naloxone 400 micrograms IV titrated, 800 micrograms IM or 2 mg intranasal
  without access, repeated every 2 to 3 minutes until breathing is adequate; "not to full wakefulness" (withdrawal, agitation,
  vomiting); the shorter action of naloxone compared with many opioids as the reason for observation and transport; the 12-lead ECG
  for co-ingestion (QRS width, QT interval); the list of other toxins (benzodiazepines, alcohol, stimulants, tricyclics).
- The deterioration by time, "no ventilation within 3 minutes", is a teaching simplification: a `time` transition fires whatever the
  team has done, so the first phase is left by the ventilation task alone (`ventilate-first`) and the naloxone belongs to the
  second phase (`ventilated`). The 3 minutes are a training choice, not a physiological value.
- The re-sedation branch (`rr` below 8 for 3 minutes in the two phases with a breathing patient) fires only when the instructor
  lowers the respiratory rate by hand to simulate re-sedation; the bound and the time are training choices.
- In the arrest phase the text says the evidence does not support naloxone in the arrest itself (ERC 2025, "Intoxication with
  opioids") and the task `cpr-not-delayed` is the team's restraint; the instructor ticks it when CPR and ventilation are not delayed
  for the antidote.
- The rate of the first two phases is 52 and 58/min (`sinus-bradycardia`, range 30 to 59), EtCO2 68 and 58 mmHg for the
  hypoventilation; the PEA of the arrest is 40/min.
- `hemodynamics` is not set in any phase; the saturation and the pressures the story depends on are written in every phase (the
  same applies to `sepsis`). The vitals a phase sets win over the preset of `hemodynamics`, so the state could be added without changing the numbers.
- The temperature is set in every phase with a pulse (35.4 °C until the awake phase, then 35.8 to 35.9 °C; 35.2 °C after the
  arrest), so a monitor with a temperature channel shows the mild hypothermia.
- The refusal of transport is an extra communication task (capacity, risk of re-sedation, a doctor, documentation) rather than a
  phase, because the scenario has no branch for a patient who stays on scene.
- The poison centre is named generically ("the poison centre"), without a national name or number.

## Phases, tasks and transitions

### Unresponsive, hypoventilating (`unresponsive`)

GCS 6, pinpoint pupils, 6 shallow breaths per minute, SpO2 78 %: opioid poisoning. Scene safety, open the airway and ventilate with
oxygen before any drug. No ventilation within 3 minutes: arrest.

Patient: sinus-bradycardia 52/min, spo2 78, etco2 68, rr 6, systolic 95, diastolic 60, temperature 35.4 °C.

| Task               | Label                                                                                              | Deadline |
| ------------------ | -------------------------------------------------------------------------------------------------- | -------- |
| `scene-safety`     | Check the scene: needles and sharps, other substances, protection of the team from exposure        |          |
| `recognise-opioid` | Recognise opioid poisoning: slow shallow breathing, pinpoint pupils, unresponsive, syringes nearby |          |
| `ventilate-first`  | Open the airway and ventilate with a bag-valve mask and oxygen before any drug                     | 120 s    |

- Note on `ventilate-first`: After effective ventilation, raise the SpO2 by hand in the patient card.

| Source     | Condition         | To                               | Label                                   |
| ---------- | ----------------- | -------------------------------- | --------------------------------------- |
| Task       | `ventilate-first` | `ventilated`                     | Ventilation started                     |
| Time       | 180 s             | `hypoxic-arrest` (deterioration) | 3 minutes in this phase: hypoxic arrest |
| Instructor |                   | `ventilated`                     | Ventilation effective                   |

### Ventilated, still unresponsive (`ventilated`)

Bag-valve-mask ventilation with oxygen raised the SpO2 to 93 %; on her own she still breathes too little. Access, naloxone titrated
every 2 to 3 minutes to adequate breathing, not to full wakefulness.

Patient: sinus-bradycardia 58/min, spo2 93, etco2 58, rr 6, systolic 100, diastolic 62, temperature 35.4 °C.

| Task                   | Label                                                                                                                                       | Deadline |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| `continue-ventilation` | Continue ventilating until she breathes adequately on her own                                                                               |          |
| `iv-access`            | Secure IV access                                                                                                                            |          |
| `naloxone`             | Naloxone 400 micrograms IV (800 micrograms IM or 2 mg intranasal without access), repeated every 2 to 3 minutes until breathing is adequate | 300 s    |
| `not-to-wakefulness`   | Titrate to adequate breathing, not to full wakefulness (withdrawal, agitation, vomiting)                                                    |          |

- Note on `naloxone`: After each dose, raise the respiratory rate and the SpO2 by hand in the patient card.

| Source     | Condition  | To                 | Label              |
| ---------- | ---------- | ------------------ | ------------------ |
| Task       | `naloxone` | `breathing-drowsy` | Naloxone given     |
| Instructor |            | `breathing-drowsy` | She breathes again |

### Breathing again, drowsy (`breathing-drowsy`)

After naloxone she breathes 14 times a minute, SpO2 95 %, opens her eyes to voice. Glucose, temperature, a 12-lead ECG for
co-ingestion; naloxone is shorter than many opioids, watch for re-sedation.

Patient: sinus 78/min, spo2 95, etco2 48, rr 14, systolic 108, diastolic 68, temperature 35.4 °C.

| Task                 | Label                                                                                                                 | Auto               | Deadline |
| -------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------ | -------- |
| `glucose`            | Measure the blood glucose                                                                                             |                    | 300 s    |
| `temperature`        | Measure the temperature and prevent further cooling (blanket, warm vehicle)                                           |                    |          |
| `twelve-lead`        | Acquire a 12-lead ECG for co-ingestion (QRS width, QT interval)                                                       | twelveLeadAcquired |          |
| `observe-resedation` | Monitor breathing and SpO2 continuously; naloxone is shorter than many opioids, repeat it if she becomes drowsy again |                    |          |
| `other-toxins`       | Consider other toxins (benzodiazepines, alcohol, stimulants, tricyclics) and ask what was taken                       |                    |          |

- Note on `temperature`: The monitor shows 35.4 °C.

| Source     | Condition                                      | To                               | Label                                                      |
| ---------- | ---------------------------------------------- | -------------------------------- | ---------------------------------------------------------- |
| Task       | `glucose`, `temperature`, `observe-resedation` | `awake-observed`                 | Glucose, temperature and observation in place              |
| Patient    | `rr` below 8 for 180 s                         | `hypoxic-arrest` (deterioration) | Re-sedation: fewer than 8 breaths per minute for 3 minutes |
| Instructor |                                                | `awake-observed`                 | Patient wakes up                                           |

### Awake and observed (`awake-observed`)

GCS 15, breathes normally, mildly agitated. Hospital observation is needed, the opioid may outlast the naloxone; poison centre
advice, transport although she feels well, a plan if she refuses.

Patient: sinus 84/min, spo2 97, etco2 40, rr 16, systolic 118, diastolic 74, temperature 35.8 °C.

| Task               | Label                                                                                                 |
| ------------------ | ----------------------------------------------------------------------------------------------------- |
| `poison-centre`    | Call the poison centre for advice: the substance, the observation time and a naloxone infusion        |
| `transport-awake`  | Explain why she must be observed in hospital even though she is awake, and transport her              |
| `monitor-en-route` | Monitor breathing, SpO2 and consciousness during the transport; naloxone ready for a repeat dose      |
| `pre-alert`        | Pre-alert the emergency department: opioid poisoning, naloxone doses and times, possible co-ingestion |

| Source     | Condition              | To                               | Label                                                      |
| ---------- | ---------------------- | -------------------------------- | ---------------------------------------------------------- |
| Task       | all tasks              | `handover`                       | Ready for the handover                                     |
| Patient    | `rr` below 8 for 180 s | `hypoxic-arrest` (deterioration) | Re-sedation: fewer than 8 breaths per minute for 3 minutes |
| Instructor |                        | `handover`                       | Handover of the patient                                    |

### Hypoxic arrest (`hypoxic-arrest`) (deterioration)

Without ventilation the hypoxia led to PEA. CPR with ventilation and oxygen, adrenaline, the non-shockable algorithm; the evidence
does not support naloxone in the arrest itself.

Patient: pea 40/min.

| Task              | Label                                                                       |
| ----------------- | --------------------------------------------------------------------------- |
| `cpr-ventilation` | Start CPR 30:2 with effective ventilation and oxygen; the arrest is hypoxic |
| `adrenaline`      | Adrenaline 1 mg IV or IO as soon as possible, repeated every 3 to 5 minutes |
| `cpr-not-delayed` | Do not delay CPR or ventilation for naloxone: ventilation treats the cause  |

| Source     | Condition                       | To                         | Label                                                    |
| ---------- | ------------------------------- | -------------------------- | -------------------------------------------------------- |
| Task       | `cpr-ventilation`, `adrenaline` | `rosc-after-arrest`        | CPR with ventilation and adrenaline, circulation returns |
| Time       | 300 s                           | `asystole` (deterioration) | 5 minutes in this phase without ROSC                     |
| Instructor |                                 | `rosc-after-arrest`        | Return of spontaneous circulation (ROSC)                 |

### Asystole (`asystole`) (end of a branch, deterioration)

The untreated hypoxic PEA has deteriorated into asystole.

Patient: asystole.

| Task                 | Label                                            |
| -------------------- | ------------------------------------------------ |
| `asystole-algorithm` | Continue with the non-shockable rhythm algorithm |

### ROSC after the hypoxic arrest (`rosc-after-arrest`)

Ventilation and adrenaline restored a pulse; she is unconscious and ventilated. Post-ROSC care: oxygen to SpO2 94 to 98 %,
normocapnia, 12-lead ECG, temperature control, intensive care destination.

Patient: sinus-tachycardia 110/min, spo2 94, etco2 42, rr 12, systolic 104, diastolic 62, temperature 35.2 °C.

| Task              | Label                                                                                                  |
| ----------------- | ------------------------------------------------------------------------------------------------------ |
| `post-rosc-care`  | Post-ROSC care: oxygen to a SpO2 of 94 to 98 %, ventilation to normocapnia, blood glucose, temperature |
| `destination-icu` | Choose a hospital with intensive care and pre-alert it                                                 |

| Source     | Condition | To         | Label                     |
| ---------- | --------- | ---------- | ------------------------- |
| Task       | all tasks | `handover` | Post-ROSC tasks completed |
| Instructor |           | `handover` | Handover of the patient   |

### Handover (`handover`) (end)

The patient is oxygenating well and is handed over to the emergency department with an ATMIST report.

Patient: sinus 88/min, spo2 97, rr 16, systolic 118, diastolic 74, temperature 35.9 °C, etco2 38.

| Task                  | Label                                                                                                         |
| --------------------- | ------------------------------------------------------------------------------------------------------------- |
| `structured-handover` | Hand over in ATMIST form: the substances, the naloxone doses and their times, the lowest SpO2 and the glucose |

## Extra tasks (not tied to a phase)

- Communication:
  - The team leader assigned roles
  - Orders are repeated back and confirmed
  - If she refuses transport: explain the risk of re-sedation, assess her capacity, involve a doctor and document it
- Scene orientation:
  - Find out from the friend what was taken, how much and when, and whether she has had naloxone before
  - Collect the substances, packaging and syringes safely for the hospital

## Recorded runs and tests

- `packages/scenario-engine/src/fixtures/runs-poisoning.test-support.ts` (checked by `runs-poisoning.test.ts` and `fixtures.test.ts`): the good
  team passes `unresponsive`, `ventilated`, `breathing-drowsy`, `awake-observed` and `handover`; the struggling team secures the
  scene but never ventilates and the run ends in `hypoxic-arrest` and `asystole`.
- `apps/server/src/realtime/scenario/scenario-play-poisoning.test.ts`: the real runtime plays the same path, the hypoxic arrest and
  asystole branch by time, and the instructor's ROSC after the arrest that joins the handover.
