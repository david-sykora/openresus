# Anaphylaxis (`anaphylaxis`)

| File                         | Czech title | Category    | Group   | Patient                | Phases | Mode   | Minutes |
| ---------------------------- | ----------- | ----------- | ------- | ---------------------- | ------ | ------ | ------- |
| `scenarios/anaphylaxis.yaml` | Anafylaxe   | `breathing` | `adult` | woman, 34 years, 70 kg | 8      | `auto` | 20      |

How to read this page: [`../library.md`](../library.md#reading-a-scenario-page). No clinician has reviewed this scenario;
check it against your local protocol before teaching (SC-OQ-02).

**Story.** Woman (34) stung by a wasp 15 minutes ago, urticaria, swollen lips, wheeze, hypotension. Adrenaline 0.5 mg IM at once, a
repeat dose, legs raised, oxygen and fluids; delay ends in an arrest with PEA.

**Briefing for the team.** A woman in a garden was stung by a wasp on the neck about 15 minutes ago. She is covered in a rash, her
lips are swollen, she is hoarse and wheezing and feels faint. The family wants to sit her up.

**Clock.** "since the sting". **Key tasks.** `adrenaline-im`, `adrenaline-repeat`, `fluids`, `position`.

## Sources

ERC 2025 guidelines, Cardiac arrest in special circumstances, section "Management and prevention of cardiac arrest due
to anaphylaxis" (concise guidelines and the evidence text), checked against the guideline text: recognition by airway, breathing or
circulation problems with or without skin changes; remove the trigger without delaying the treatment; intramuscular adrenaline
0.5 mg at first suspicion into the lateral mid-thigh, repeated if there is no improvement within 5 minutes; the patient lies down
(supine with the legs raised, sitting with the legs stretched only for airway or breathing symptoms without circulation problems),
never sits or stands up; oxygen 15 L/min titrated to 94 to 98 %; vascular access right after the first dose and crystalloid boluses
of 10 to 20 mL/kg repeated by the response, large volumes may be needed; an IV adrenaline infusion only by trained staff with full
monitoring; a second vasoactive drug when adrenaline does not work; antihistamines are slow and must not delay adrenaline; no
routine corticosteroids; the anaphylactic arrest is mostly PEA and follows the standard ALS algorithm with IV adrenaline and the
correction of hypovolaemia and hypoxia. The ALS algorithm (adrenaline 1 mg IV or IO every 3 to 5 minutes, 30:2) is from the Adult
advanced life support chapter. Own wording.

## For the clinical review

- Nebulised salbutamol for the persistent wheeze is general clinical practice (anaphylaxis guidance of several resuscitation
  councils); the ERC 2025 text names nebulised adrenaline for upper airway obstruction or bronchospasm as an adjunct and does not
  name salbutamol for anaphylaxis. The task says "in addition to the adrenaline, not instead of it".
- The observation in hospital for a biphasic reaction and the referral to an allergist are general clinical practice; the ERC text
  mentions biphasic reactions only when it argues against routine corticosteroids and gives no observation period, so the scenario
  gives none.
- "Consider a prolonged resuscitation" in the arrest phase is a judgement call: the ERC text asks for the standard ALS algorithm
  and ECPR where available; a prolonged effort in a young patient with a reversible cause is general clinical practice.
- The injection site is written as "the anterolateral thigh" (the common wording in training); the ERC text says "lateral
  mid-thigh".
- The deadline of the first dose (3 minutes from the start) and of the repeat dose (7 minutes from the entry of the second phase,
  the dose being due at 5 minutes) are choices for the debriefing tiles, not guideline limits.
- The deterioration by time (no adrenaline for 6 minutes leads to the arrest; no second dose and no fluids for 10 minutes in the
  second phase) compresses the course for the training; real anaphylaxis is fatal within minutes to hours. The arrest phase moves
  to asystole after 8 minutes, as in the arrest scenarios.
- The patient transition "systolic pressure below 60 mmHg for 3 minutes" fires only when the instructor lowers the pressure by
  hand (the phases set 78, 85 and 72 mmHg); it is the way to punish a team that sits or stands the patient up.
- The phases set the patient at once: the improvement after the second dose and the fluids is a phase change, not an effect of the
  drug; the notes on `adrenaline-repeat`, `fluids` and `adrenaline-infusion` ask the instructor to raise the pressure by hand.
- The refractory phase is reached only by the instructor (after 2 IM doses without improvement); the adrenaline infusion has no
  dose in the text ("by the local protocol"), as the ERC rate is for monitored hospital settings.
- The improving phase uses `sinus` at 100/min because the catalogue's `sinus-tachycardia` starts at 101/min.
- No phase sets `hemodynamics`: the low pressure and the course of this patient are in the numbers of each phase. The vitals a phase sets win over the preset of `hemodynamics`, so the state could be added without changing the numbers.

## Phases, tasks and transitions

### Anaphylaxis (`anaphylaxis`)

Skin, airway, breathing and circulation are involved, this is anaphylaxis. Remove the trigger, call for help, adrenaline 0.5 mg IM
into the thigh at once, lay her down with the legs raised, oxygen.

Patient: sinus-tachycardia 128/min, spo2 91, rr 28, systolic 78, diastolic 45, etco2 30.

| Task             | Label                                                                                                                 | Deadline |
| ---------------- | --------------------------------------------------------------------------------------------------------------------- | -------- |
| `remove-trigger` | Remove the trigger, scrape out the sting and move the patient away from the wasps; do not delay the adrenaline for it |          |
| `call-for-help`  | Call for help early, a second crew or a physician, as the airway may close                                            |          |
| `adrenaline-im`  | Adrenaline 0.5 mg (500 micrograms) IM into the anterolateral thigh at once                                            | 180 s    |
| `position`       | Lay her flat with the legs raised; sit her up only for breathing difficulty, never let her stand or walk              |          |
| `oxygen`         | High-flow oxygen 15 L/min through a mask with a reservoir, titrated to SpO2 94 to 98 %                                |          |

- Note on `adrenaline-im`: Note the time of the dose; the response is judged after 5 minutes.
- Note on `oxygen`: After the oxygen, raise the SpO2 by hand in the patient card.

| Source     | Condition                     | To                           | Label                                         |
| ---------- | ----------------------------- | ---------------------------- | --------------------------------------------- |
| Task       | `adrenaline-im`               | `persistent`                 | First dose of adrenaline given                |
| Time       | 360 s                         | `pea-arrest` (deterioration) | 6 minutes in this phase: arrest with PEA      |
| Patient    | `systolic` below 60 for 180 s | `pea-arrest` (deterioration) | Systolic pressure below 60 mmHg for 3 minutes |
| Instructor |                               | `persistent`                 | Adrenaline given, symptoms persist            |

### Persistent after the first dose (`persistent`)

The first dose is in. If the wheeze and the low pressure do not improve within 5 minutes, the dose is repeated; meanwhile IV or IO
access, a crystalloid bolus and nebulised salbutamol for the wheeze.

Patient: sinus-tachycardia 118/min, spo2 93, rr 26, systolic 85, diastolic 50, etco2 32.

| Task                | Label                                                                                            | Deadline |
| ------------------- | ------------------------------------------------------------------------------------------------ | -------- |
| `adrenaline-repeat` | Repeat adrenaline 0.5 mg IM after 5 minutes if there is no improvement                           | 420 s    |
| `fluids`            | IV or IO access and a crystalloid bolus of 10 to 20 mL/kg, repeated by the response              | 300 s    |
| `salbutamol`        | Nebulised salbutamol for the persistent wheeze, in addition to the adrenaline, not instead of it |          |
| `reassess`          | Reassess airway, breathing, circulation and skin after each dose and tell the team the response  |          |

- Note on `adrenaline-repeat`: After the second dose, raise the pressure by hand in the patient card.
- Note on `fluids`: After the fluids, raise the pressure by hand in the patient card.

| Source     | Condition                     | To                           | Label                                         |
| ---------- | ----------------------------- | ---------------------------- | --------------------------------------------- |
| Task       | `adrenaline-repeat`, `fluids` | `improving`                  | Second dose and fluids given                  |
| Patient    | `systolic` below 60 for 180 s | `pea-arrest` (deterioration) | Systolic pressure below 60 mmHg for 3 minutes |
| Time       | 600 s                         | `pea-arrest` (deterioration) | 10 minutes in this phase: arrest with PEA     |
| Instructor |                               | `refractory`                 | No improvement after 2 IM doses               |

### Refractory anaphylaxis (`refractory`)

2 IM doses have not restored the pressure or eased the breathing. An adrenaline infusion by the local protocol, further fluid
boluses and expert help; a second vasopressor is considered.

Patient: sinus-tachycardia 124/min, spo2 90, rr 28, systolic 72, diastolic 40, etco2 28.

| Task                  | Label                                                                                                    |
| --------------------- | -------------------------------------------------------------------------------------------------------- |
| `adrenaline-infusion` | Start an adrenaline infusion by the local protocol, titrated to the pressure, with continuous monitoring |
| `expert-help`         | Get expert help, a physician crew or the intensive care unit, and plan the airway early                  |
| `more-fluids`         | Repeat the crystalloid bolus; large volumes may be needed                                                |

- Note on `adrenaline-infusion`: Once the infusion takes effect, raise the pressure by hand in the patient card.

| Source     | Condition                     | To                           | Label                                         |
| ---------- | ----------------------------- | ---------------------------- | --------------------------------------------- |
| Task       | all tasks                     | `improving`                  | Infusion running, pressure recovering         |
| Patient    | `systolic` below 60 for 180 s | `pea-arrest` (deterioration) | Systolic pressure below 60 mmHg for 3 minutes |
| Instructor |                               | `improving`                  | Patient improving                             |

### Improving (`improving`)

Pressure rising, wheeze easing, rash fading. She stays lying down. Antihistamines only now, no routine steroids; the team plans the
observation for a biphasic reaction and the transport.

Patient: sinus 100/min, spo2 96, rr 20, systolic 105, diastolic 65, etco2 36.

| Task               | Label                                                                                          |
| ------------------ | ---------------------------------------------------------------------------------------------- |
| `keep-lying`       | Keep her lying with the legs raised; no standing up even when she feels better                 |
| `antihistamine`    | Antihistamine for the skin symptoms only now, after the adrenaline; no routine corticosteroid  |
| `observation-plan` | Plan the observation in hospital for a biphasic reaction and the transport with the monitor on |
| `document`         | Record the trigger, the times and doses of adrenaline, the fluids given and the response       |

| Source     | Condition | To         | Label                   |
| ---------- | --------- | ---------- | ----------------------- |
| Task       | all tasks | `handover` | Ready for transport     |
| Instructor |           | `handover` | Handover of the patient |

### Handover (`handover`) (end)

She is stable, lying down and monitored. Handover to the emergency department with a structured report; she needs observation for a
biphasic reaction and a referral to an allergist.

Patient: sinus 92/min, spo2 97, rr 18, systolic 112, diastolic 70, etco2 37.

| Task                  | Label                                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------------------ |
| `structured-handover` | Hand over in a structured form, with the trigger, the doses of adrenaline, the fluids and the response |

### Anaphylactic arrest (PEA) (`pea-arrest`) (deterioration)

An arrest with electrical activity but no pulse after airway swelling and vasodilation. Standard ALS, CPR, adrenaline 1 mg IV or
IO, large fluid volumes, an early airway and a prolonged resuscitation.

Patient: pea 90/min.

| Task            | Label                                                                                                       |
| --------------- | ----------------------------------------------------------------------------------------------------------- |
| `start-cpr`     | Start CPR 30:2 and follow the non-shockable rhythm algorithm                                                |
| `adrenaline-iv` | Adrenaline 1 mg IV or IO at once, repeated every 3 to 5 minutes                                             |
| `large-fluids`  | Large volumes of crystalloid in repeated boluses to fill the dilated circulation                            |
| `early-airway`  | Secure the airway early, the swelling makes it harder with every minute; consider a prolonged resuscitation |

| Source     | Condition | To                         | Label                                    |
| ---------- | --------- | -------------------------- | ---------------------------------------- |
| Time       | 480 s     | `asystole` (deterioration) | 8 minutes in this phase without ROSC     |
| Instructor |           | `rosc`                     | Return of spontaneous circulation (ROSC) |

### ROSC after anaphylactic arrest (`rosc`) (end)

Circulation returned after adrenaline and fluids. She is unconscious and ventilated, the pressure is low. An adrenaline infusion by
the local protocol, the post-ROSC targets and intensive care.

Patient: sinus-tachycardia 112/min, spo2 94, etco2 38, rr 14, systolic 92, diastolic 55.

| Task             | Label                                                                                                                |
| ---------------- | -------------------------------------------------------------------------------------------------------------------- |
| `post-rosc-care` | Post-ROSC care, oxygen to SpO2 94 to 98 %, an adrenaline infusion by the local protocol, transport to intensive care |

### Asystole (`asystole`) (end of a branch, deterioration)

The arrest with PEA has deteriorated into asystole. The team continues the non-shockable rhythm algorithm with fluids and
adrenaline.

Patient: asystole.

| Task                 | Label                                            |
| -------------------- | ------------------------------------------------ |
| `asystole-algorithm` | Continue with the non-shockable rhythm algorithm |

## Extra tasks (not tied to a phase)

- Communication:
  - The team leader assigned roles
  - Orders are repeated back and confirmed
  - The patient is told what is happening and why she must stay lying down
- Scene orientation:
  - Check the scene for further wasps and move the patient away from the nest
  - Ask about earlier allergic reactions, an own auto-injector and the regular medication

## Recorded runs and tests

- `packages/scenario-engine/src/fixtures/runs-anaphylaxis.test-support.ts` (checked by `runs-anaphylaxis.test.ts` and `fixtures.test.ts`): the
  good team passes `anaphylaxis`, `persistent`, `improving` and `handover`; the struggling team calls for help but gives no
  adrenaline and ends in `pea-arrest` and `asystole`.
- `apps/server/src/realtime/scenario/scenario-play-anaphylaxis.test.ts`: the real runtime plays the same path, the refractory
  phase opened by the instructor, the arrest after six minutes without adrenaline with ROSC by the instructor, and the arrest by
  a systolic pressure below 60 mmHg for three minutes followed by asystole.
