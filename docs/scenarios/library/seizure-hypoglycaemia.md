# Seizure with hypoglycaemia (`seizure-hypoglycaemia`)

| File                                   | Czech title            | Category | Group   | Patient              | Phases | Mode   | Minutes |
| -------------------------------------- | ---------------------- | -------- | ------- | -------------------- | ------ | ------ | ------- |
| `scenarios/seizure-hypoglycaemia.yaml` | Křeče při hypoglykemii | `neuro`  | `adult` | man, 45 years, 85 kg | 9      | `auto` | 20      |

How to read this page: [`../library.md`](../library.md#reading-a-scenario-page). No clinician has reviewed this scenario;
check it against your local protocol before teaching (SC-OQ-02).

**Story.** Man (45), type 1 diabetes, found by his wife in a tonic-clonic seizure for about 4 minutes. Glucose 1.9 mmol/l: glucose
first, then the post-ictal phase, waking up and handover or a safe discharge.

**Briefing for the team.** A woman calls for her husband, a diabetic on insulin: he has been convulsing on the bedroom floor for
several minutes and does not react. You arrive with the monitor and the drug bag.

**Clock.** "since the start of the seizure". **Key tasks.** `glucose-measure`, `iv-glucose`, `airway-oxygen`, `benzodiazepine`.

## Sources

ERC 2025 guidelines, First aid, checked against the guideline text (hypoglycaemia: suspect it in a diabetic with a
sudden change of responsiveness, a glucose below 4 mmol/l is low, 15 to 20 g of fast carbohydrate by mouth only when awake and
able to swallow, recheck the glucose 15 minutes after the sugar, a meal afterwards, glucagon when trained, nothing by mouth to an
unconscious person; the recovery position for a person with reduced responsiveness of non-traumatic cause who breathes normally;
oxygen titrated to a saturation of 94 to 98 %). ERC 2025 guidelines, Cardiac arrest in special circumstances (seizures are
treated with benzodiazepines in incremental doses; hypoxia and hypoglycaemia among the reversible causes). The prehospital drug
values (the IV glucose concentration and volume, glucagon 1 mg IM, a benzodiazepine at 5 minutes, midazolam IM or buccal) are
general clinical practice and are listed below for the clinical review; own wording.

## For the clinical review

- The glucose of 1.9 mmol/l is the story; the monitor has no glucose channel, so the note of `glucose-measure` tells the
  instructor to say the value when the team measures it. The recheck (5.4 mmol/l) is told the same way.
- "Glucose IV: 10 % glucose in steps of 100 ml (or 20 % by protocol) until the patient responds": the concentration and the step
  are general prehospital practice (the ERC first-aid text covers oral sugar and glucagon only); the text names no total dose
  and leaves the choice to the local protocol.
- "Glucagon 1 mg IM when no access" is the usual adult dose in general practice; the ERC first-aid text says "as the manufacturer
  says". The note says glucagon takes 10 to 15 minutes, so the instructor fires the transition by hand.
- The benzodiazepine "when the seizure lasts 5 minutes or more or recurs" follows the common definition of a prolonged seizure in
  prehospital protocols; the dose is left to the local protocol ("midazolam IM or buccal"). The ERC special-circumstances text
  names IV lorazepam and midazolam by weight for seizures of a toxic cause; the scenario does not quote those doses.
- The order glucose before benzodiazepine is deliberate: the seizure is hypoglycaemic, and the glucose is both the diagnosis and
  the treatment. The seizure has run over 4 minutes on arrival, so the benzodiazepine is still a key task (the patient is
  seizing beyond 5 minutes while the access is being secured).
- Recheck "10 to 15 minutes after the treatment": the ERC first-aid text says 15 minutes after oral sugar; the prehospital
  recheck after IV glucose is commonly earlier. The range is a simplification.
- The transport decision names common reasons for transport (an arrest, a first seizure, 5 minutes or more as a status
  epilepticus, a benzodiazepine, an injury, no supervision) and otherwise allows a discharge by protocol; whether a known
  diabetic with a known cause may be left at home is a matter of the local protocol, not of the ERC text.
- The deterioration branch (no glucose within 8 minutes, continuing seizures with SpO2 80 %, a hypoxic PEA arrest after 5 more
  minutes, asystole after 5 more) is a teaching construction that keeps the convention of the arrest scenarios (asystole after
  5 minutes).
- The team leaves the red branch by its treatment: the benzodiazepine and the glucose end the continuing seizures (`post-ictal`),
  CPR, ventilation and adrenaline end the arrest (`rosc-after-arrest`); the instructor can fire the same transitions by hand. After
  the arrest the patient does not go back to the post-ictal story: a post-ROSC phase (airway, normocapnia, a mean pressure of
  65 mmHg or above, the 12-lead ECG and the glucose) leads to its own end phase, the handover to intensive care
  (`handover-icu`), which keeps him ventilated; the end phase `handover` with the discharge belongs to the awake patient only.
  As a transition only leads to a later phase in file order, the red phases stand before `post-ictal` and the post-ROSC phases
  stand before the handover. A seizure that
  recurs after the post-ictal phase has no transition (it would lead backwards); the instructor uses `goToPhase` for it.
- The phases set explicit vitals (the SpO2 of 89 % and 80 % of the story) and no `hemodynamics` flag. The instructor sets the
  flag by hand if the device needs it. The vitals a phase sets win over the preset of `hemodynamics`, so the state could be added without changing the numbers.
- The vitals of the active seizure (SpO2 89 %, breathing 8/min irregular, heart rate 124) and of the status (SpO2 80 %, 140/min)
  are the story, not sourced values.

## Phases, tasks and transitions

### Active seizure, hypoglycaemia (`active-seizure`)

Tonic-clonic seizure, about 4 minutes on arrival; cyanotic, SpO2 89 %, breathing 8/min, irregular. Protect the head, time the
seizure, airway and oxygen, glucose first: 1.9 mmol/l. Glucose stops it.

Patient: sinus-tachycardia 124/min, spo2 89, systolic 150, diastolic 90, rr 8, etco2 52.

| Task                | Label                                                                                                                         | Deadline |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------- | -------- |
| `scene-safety-head` | Clear the surroundings and protect the head; do not restrain the limbs, put nothing in the mouth                              |          |
| `seizure-timing`    | Note the time the seizure started (about 4 minutes before arrival) and how long it lasts                                      |          |
| `airway-oxygen`     | Position the airway (side, jaw thrust) and give high-flow oxygen                                                              | 120 s    |
| `glucose-measure`   | Measure the blood glucose as the first measurement                                                                            | 180 s    |
| `iv-access`         | Secure IV access                                                                                                              |          |
| `iv-glucose`        | Glucose IV: 10 % glucose in steps of 100 ml (or 20 % by protocol) until the patient responds; glucagon 1 mg IM when no access | 420 s    |
| `benzodiazepine`    | A benzodiazepine when the seizure lasts 5 minutes or more or recurs: midazolam IM or buccal, dose by the local protocol       |          |

- Note on `glucose-measure`: Glucose 1.9 mmol/l: the instructor tells the team the value when the task is done.
- Note on `iv-glucose`: After the glucose the seizure stops; after glucagon it takes 10 to 15 minutes: fire the transition by hand.

| Source     | Condition                       | To                                   | Label                                          |
| ---------- | ------------------------------- | ------------------------------------ | ---------------------------------------------- |
| Task       | `glucose-measure`, `iv-glucose` | `post-ictal`                         | Glucose given, the seizure stops               |
| Time       | 480 s                           | `status-epilepticus` (deterioration) | 8 minutes in this phase: the seizures continue |
| Instructor |                                 | `post-ictal`                         | The seizure stops (glucagon took effect)       |

### Continuing seizures (`status-epilepticus`) (deterioration)

Seizure over 12 minutes: status epilepticus with hypoxia, SpO2 80 %, heart rate 140. Hypoglycaemia is still the cause: glucose
now with a benzodiazepine, airway, suction, oxygen, assisted ventilation.

Patient: sinus-tachycardia 140/min, spo2 80, systolic 160, diastolic 95, rr 6, etco2 60.

| Task                 | Label                                                                                                                      |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `benzodiazepine-now` | Give the benzodiazepine now (midazolam IM or buccal by the local protocol); repeat once if the seizure continues           |
| `glucose-now`        | Give glucose IV now, or glucagon 1 mg IM without access: the seizure does not stop while the glucose is low                |
| `airway-ventilation` | Open the airway, suction, high-flow oxygen; assist the breathing with a bag and mask, prepare a secured airway by protocol |

- Note on `airway-ventilation`: Ticking the benzodiazepine and the glucose moves the scenario to the post-ictal phase.

| Source     | Condition                           | To                           | Label                                                  |
| ---------- | ----------------------------------- | ---------------------------- | ------------------------------------------------------ |
| Task       | `benzodiazepine-now`, `glucose-now` | `post-ictal`                 | Benzodiazepine and glucose given, the seizure stops    |
| Time       | 300 s                               | `pea-arrest` (deterioration) | 5 minutes in this phase: hypoxic arrest                |
| Instructor |                                     | `post-ictal`                 | The seizure stops after glucose and the benzodiazepine |

### Hypoxic arrest, PEA (`pea-arrest`) (deterioration)

The convulsions stop, no breathing and no pulse; slow electrical activity without a pulse. Hypoxia and hypoglycaemia are the
reversible causes: compressions, oxygen, glucose, adrenaline.

Patient: pea 40/min.

| Task               | Label                                                                                                |
| ------------------ | ---------------------------------------------------------------------------------------------------- |
| `start-cpr`        | Start chest compressions and ventilation 30:2                                                        |
| `ventilate-oxygen` | Secure the airway and ventilate with oxygen                                                          |
| `adrenaline`       | Adrenaline 1 mg IV or IO as soon as possible, then every 3 to 5 minutes; glucose IV if not yet given |

| Source     | Condition                                     | To                         | Label                                                         |
| ---------- | --------------------------------------------- | -------------------------- | ------------------------------------------------------------- |
| Task       | `start-cpr`, `ventilate-oxygen`, `adrenaline` | `rosc-after-arrest`        | CPR, ventilation, adrenaline and glucose, circulation returns |
| Time       | 300 s                                         | `asystole` (deterioration) | 5 minutes in this phase without ROSC                          |
| Instructor |                                               | `rosc-after-arrest`        | ROSC after ventilation and glucose                            |

### Seizure stopped, post-ictal (`post-ictal`)

Seizure over; he breathes on his own, confused and sleepy, GCS 11, SpO2 96 %. Recovery position, reassessment, glucose rechecked
after 10 to 15 minutes (5.4 mmol/l), the wife asked about the causes.

Patient: sinus 98/min, spo2 96, systolic 140, diastolic 85, rr 14, etco2 44.

| Task                    | Label                                                                                                                                   | Deadline |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| `recovery-position`     | Recovery position, suction if needed, oxygen titrated to SpO2 94 to 98 %                                                                |          |
| `post-ictal-assessment` | Reassess ABCDE and GCS, the pupils, injuries from the seizure (tongue, head, shoulder) and the temperature                              |          |
| `glucose-recheck`       | Recheck the glucose 10 to 15 minutes after the treatment                                                                                | 900 s    |
| `history-causes`        | Ask the wife about the causes: insulin and meals, alcohol, missed medication, head injury, infection, a first seizure or known epilepsy |          |

- Note on `glucose-recheck`: Glucose 5.4 mmol/l.

| Source     | Condition | To      | Label                                            |
| ---------- | --------- | ------- | ------------------------------------------------ |
| Task       | all tasks | `awake` | Reassessed, glucose normal, the patient wakes up |
| Instructor |           | `awake` | The patient wakes up                             |

### Awake and oriented (`awake`)

GCS 15, oriented, no focal deficit, glucose stable, able to swallow. Food, a check of the neurology and the decision: transport,
or a safe discharge with the wife present if the protocol allows it.

Patient: sinus 84/min, spo2 97, systolic 135, diastolic 80, rr 14, etco2 38.

| Task                 | Label                                                                                                                                                                                   |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `oral-carbohydrate`  | Once awake and able to swallow: 15 to 20 g of fast carbohydrate, then a meal with complex carbohydrate                                                                                  |
| `neuro-recheck`      | Check GCS 15, orientation, speech and limb strength; look for a headache or a deficit that points to another cause                                                                      |
| `transport-decision` | Decide: transport after an arrest, a first seizure, a seizure of 5 minutes or more (status epilepticus), a benzodiazepine, an injury or no supervision; otherwise discharge by protocol |

| Source     | Condition | To         | Label                 |
| ---------- | --------- | ---------- | --------------------- |
| Task       | all tasks | `handover` | Decision made         |
| Instructor |           | `handover` | Handover or discharge |

### ROSC after the hypoxic arrest (`rosc-after-arrest`)

Ventilation, adrenaline and glucose restored a pulse; he is unconscious and ventilated. Post-ROSC care: airway, normocapnia, pressure target, 12-lead ECG, glucose, intensive care destination.

Patient: sinus-tachycardia 112/min, spo2 93, etco2 44, rr 12, systolic 104, diastolic 64.

| Task                    | Label                                                                                                                             |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `post-rosc-airway`      | Secure the airway, ventilate to normocapnia (EtCO2 35 to 45 mmHg) and titrate the oxygen to SpO2 94 to 98 %                       |
| `post-rosc-pressure`    | Keep the mean arterial pressure at 65 mmHg or above with fluids or a vasopressor                                                  |
| `post-rosc-ecg-glucose` | Acquire a 12-lead ECG and recheck the blood glucose                                                                               |
| `destination-icu`       | Choose a hospital with intensive care and pre-alert it: arrest after a hypoglycaemic seizure, the times of the arrest and of ROSC |

| Source     | Condition | To             | Label                      |
| ---------- | --------- | -------------- | -------------------------- |
| Task       | all tasks | `handover-icu` | Post-ROSC tasks completed  |
| Instructor |           | `handover-icu` | Handover to intensive care |

### Handover to intensive care (`handover-icu`) (end)

He stays unconscious and ventilated; the oxygen, the carbon dioxide and the pressure are in their target range. The team hands
him over to the intensive care team.

Patient: sinus 98/min, spo2 96, systolic 118, diastolic 72, rr 12, etco2 40.

| Task           | Label                                                                                                                                                    |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `icu-handover` | Hand over in a structured form: the seizure and the arrest, the times of the arrest and of ROSC, the glucose values, the drugs given and the ventilation |

### Handover or safe discharge (`handover`) (end)

The patient is handed over to the emergency department, or left at home with his wife with the documentation and the advice to
contact his diabetes team today.

Patient: sinus 80/min, spo2 97, systolic 130, diastolic 80, rr 14, etco2 38.

| Task                  | Label                                                                                                                         |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `structured-handover` | Hand over in a structured form (or document the discharge): seizure duration, glucose values, drugs given, insulin and advice |

### Asystole (`asystole`) (end of a branch, deterioration)

The hypoxic arrest has become asystole. The team continues with the non-shockable algorithm, ventilates with oxygen, gives glucose
and looks for the other reversible causes.

Patient: asystole.

| Task                 | Label                                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------- |
| `asystole-algorithm` | Continue with the non-shockable rhythm algorithm, ventilation with oxygen and adrenaline every 3 to 5 minutes |

## Extra tasks (not tied to a phase)

- Communication:
  - The team leader assigned roles
  - Orders are repeated back and confirmed
  - The wife is told what happened and what is being done
  - A refusal of transport is checked for capacity, the risks are explained and the wife stays with the patient
- Scene orientation:
  - Check the safety of the scene: furniture, sharp edges and hot objects away from the patient
  - Find the insulin, the pen or pump and the glucose meter, and read the last values

## Recorded runs and tests

- `packages/scenario-engine/src/fixtures/runs-seizure-hypoglycaemia.test-support.ts` (checked by `runs-seizure-hypoglycaemia.test.ts` and
  `fixtures.test.ts`): the good team passes `active-seizure`, `post-ictal`, `awake` and `handover`; the struggling team protects
  the head and times the seizure but never measures the glucose, and after 8 minutes passes `status-epilepticus`, `pea-arrest`
  and `asystole`.
- `apps/server/src/realtime/scenario/scenario-play-seizure-hypoglycaemia.test.ts`: the real runtime plays the same path, the
  team's way out of the continuing seizures to the post-ictal phase, the ROSC after the arrest with the post-ROSC phase and the handover to intensive care, and the time deteriorations to asystole.
