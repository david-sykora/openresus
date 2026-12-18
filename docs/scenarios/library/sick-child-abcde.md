# Seriously ill child (`sick-child-abcde`)

| File                              | Czech title          | Category | Group   | Patient                           | Phases | Mode   | Minutes |
| --------------------------------- | -------------------- | -------- | ------- | --------------------------------- | ------ | ------ | ------- |
| `scenarios/sick-child-abcde.yaml` | Závažně nemocné dítě | `child`  | `child` | boy, 18 months (1.5 years), 11 kg | 8      | `auto` | 20      |

How to read this page: [`../library.md`](../library.md#reading-a-scenario-page). No clinician has reviewed this scenario;
check it against your local protocol before teaching (SC-OQ-02).

**Story.** Boy (18 months, 11 kg) after 2 days of vomiting and diarrhoea, now lethargic, in compensated shock. ABCDE with a
weight estimate, oxygen, IV or IO access, boluses of 10 ml/kg, glucose, antibiotics.

**Briefing for the team.** Parents call for a boy of 18 months with vomiting and diarrhoea for 2 days; he drinks little and is now
hard to wake. You find a pale, mottled child breathing fast and have paediatric equipment.

**Clock.** "since arrival at the child". **Key tasks.** `weight-estimate`, `access`, `fluid-bolus`, `glucose`.

## Sources

ERC 2025 guidelines, Paediatric life support, checked against the guideline text: the section on the recognition
and management of the critically ill child (ABCDE; weight asked from the caregivers or estimated with a length-based method;
several variables and trends to recognise circulatory failure, hypotension as a late sign; 100 % oxygen first, then titration to
SpO2 94 to 98 %; no more than 5 minutes or two attempts at IV access in shock, then IO; boluses of 10 ml/kg of balanced isotonic
crystalloid, repeated, with reassessment for fluid overload after each and 40 to 60 ml/kg possibly needed in the first hour;
maintenance fluids once the signs of shock recede; 0.2 g/kg glucose as 2 ml/kg of 10 % glucose for hypoglycaemia with a recheck
after 5 to 10 minutes; broad-spectrum antibiotics within 1 hour in suspected septic shock; avoiding hypothermia and hyperthermia),
the paragraph on circulatory failure due to bradycardia (oxygenation and ventilation first, chest compressions when the heart rate
stays below 60/min with poor perfusion) and the paediatric advanced life support algorithm for non-shockable rhythms (15:2,
adrenaline 10 µg/kg IV or IO as soon as possible and every 4 minutes, rhythm check every 2 minutes). Own wording.

## For the clinical review

- The child (18 months, 11 kg, vomiting and diarrhoea, fever 38.4 °C, capillary refill 4 s, heart rate 170/min, respiratory rate
  45/min, SpO2 94 %, systolic 72 mmHg) and the vitals of every phase are an invented case; the per-kilogram doses in the labels
  are worked out for 11 kg (bolus 110 ml, glucose 22 ml, adrenaline 110 µg).
- The initial systolic pressure of 72 mmHg sits at the usual rule-of-thumb threshold of hypotension for the age; the scenario calls
  it a late sign and the red branch starts when the pressure stays below 65 mmHg for 4 minutes (the bound and the time are
  teaching choices, not guideline values). The instructor lowers the pressure by hand when the team gives no fluid.
- The blood glucose of 2.4 mmol/l in the note of `glucose` is a teaching value chosen to be low under every usual definition of
  hypoglycaemia; the ERC text gives the treatment but no cut-off.
- Antibiotics are "according to the local protocol": the ERC text asks for a broad-spectrum antibiotic within the first hour of
  suspected septic shock and gives no agent or dose. The scenario treats the fever with shock as suspected sepsis although the
  main story is dehydration; the ambiguity is intended for the debriefing.
- `rescue-bolus` in the bradycardia phase says "consider adrenaline according to the local protocol" without a dose: the ERC
  2025 paediatric text gives small bolus doses in its treatment section and 10 µg/kg in its evidence section (open question).
- The improvement after each bolus (heart rate 170, 150, 130/min) is set by the phases on entry, not by the task; the note on
  `fluid-bolus` says so. The capillary refill times in the descriptions (4, 3, 2 s) are the story, the monitor does not show them.
- The bradycardia phase keeps the rate at 45/min with a sinus rhythm; the time to PEA (3 minutes) and from PEA to asystole
  (5 minutes) follow the convention of the other scenarios, the former shortened because a bradycardic infant with poor perfusion
  arrests quickly.
- `recovered` is a single non-red end for both the bradycardia and the PEA phase (the schema allows transitions only forward);
  its description tells the instructor to jump back into the main story with `goToPhase` if the training should continue.
- The phases set no `hemodynamics`: the pressure, SpO2, respiratory rate and temperature are written explicitly in every phase. The vitals a phase sets win over the preset of `hemodynamics`, so the state could be added without changing the numbers.
- The weight estimate is a task of the first phase (with a 2-minute deadline, so it is a timed tile of the debriefing) instead of an
  extra task; the extra group "Scene orientation" holds the history from the parents instead.

## Phases, tasks and transitions

### First assessment, shock (`first-assessment`)

Lethargic, mottled boy, capillary refill 4 s, heart rate 170/min; shock from dehydration. Weight, ABCDE, oxygen, access, bolus
10 ml/kg, glucose. Without fluids lower the pressure by hand.

Patient: sinus-tachycardia 170/min, spo2 94, rr 45, systolic 72, diastolic 40, temperature 38.4 °C, etco2 28.

| Task               | Label                                                                                                                                             | Deadline |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| `weight-estimate`  | Estimate the weight (ask the parents or use a length-based tape), about 11 kg; doses and energies by weight                                       | 120 s    |
| `abcde-assessment` | Structured ABCDE; recognise the circulatory failure (heart rate 170/min, capillary refill 4 s, mottling, lethargy; a low pressure is a late sign) |          |
| `oxygen`           | Give high-flow oxygen, then titrate to SpO2 94 to 98 %                                                                                            |          |
| `access`           | Vascular access, IV with at most 2 attempts or 5 minutes, then IO (proximal tibia)                                                                | 300 s    |
| `fluid-bolus`      | First bolus of balanced crystalloid 10 ml/kg (110 ml at 11 kg) by push or pressure bag, then reassess                                             | 600 s    |
| `glucose`          | Measure the blood glucose; if low, 10 % glucose 2 ml/kg (22 ml at 11 kg) IV or IO and recheck after 5 to 10 minutes                               | 600 s    |
| `temperature`      | Check the temperature (38.4 °C) and keep the undressed child warm                                                                                 |          |

- Note on `oxygen`: After the oxygen, raise the SpO2 by hand in the patient card.
- Note on `fluid-bolus`: The transition after the bolus sets the improved vitals of the next phase.
- Note on `glucose`: The glucose reads 2.4 mmol/l.

| Source     | Condition                     | To                            | Label                                         |
| ---------- | ----------------------------- | ----------------------------- | --------------------------------------------- |
| Task       | `access`, `fluid-bolus`       | `after-first-bolus`           | Access and first bolus                        |
| Patient    | `systolic` below 65 for 240 s | `bradycardia` (deterioration) | Systolic pressure below 65 mmHg for 4 minutes |
| Instructor |                               | `after-first-bolus`           | Bolus given, reassessment                     |

### After the first bolus (`after-first-bolus`)

The heart rate fell to 150/min, capillary refill 3 s, systolic 78 mmHg; the child responds to fluid. Reassess after each bolus,
repeat the bolus, antibiotics for the suspected sepsis.

Patient: sinus-tachycardia 150/min, spo2 97, rr 38, systolic 78, diastolic 44, temperature 38.4 °C, etco2 32.

| Task           | Label                                                                                                                                                        |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `reassess`     | Reassess ABCDE after the bolus, heart rate, capillary refill, consciousness, and the signs of fluid overload (crepitations, enlarged liver)                  |
| `second-bolus` | Second bolus 10 ml/kg (110 ml) while the signs of shock persist, then reassess again; 40 to 60 ml/kg may be needed in the first hour                         |
| `antibiotics`  | Suspect sepsis (fever and shock), broad-spectrum antibiotic according to the local protocol within the first hour; blood culture first if it causes no delay |

| Source     | Condition                     | To                            | Label                                         |
| ---------- | ----------------------------- | ----------------------------- | --------------------------------------------- |
| Task       | `reassess`, `second-bolus`    | `stabilised`                  | Second bolus given and reassessed             |
| Patient    | `systolic` below 65 for 240 s | `bradycardia` (deterioration) | Systolic pressure below 65 mmHg for 4 minutes |
| Instructor |                               | `stabilised`                  | Child stabilised                              |

### Stabilised (`stabilised`)

After 20 ml/kg the heart rate is 130/min, capillary refill 2 s, the child is awake and crying; the shock is receding. Maintenance
fluids, pre-alert, warmth, monitoring during the transport.

Patient: sinus-tachycardia 130/min, spo2 97, rr 32, systolic 88, diastolic 52, temperature 38 °C, etco2 34.

| Task                    | Label                                                                                                                               | Deadline |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------- |
| `fluid-plan`            | Signs of shock receding, continue with maintenance fluids and rehydration at a slower pace; a further bolus only after reassessment |          |
| `paediatric-unit-alert` | Pre-alert the paediatric intensive care unit, age, weight, suspected sepsis with shock, fluids and drugs given                      | 600 s    |
| `temperature-care`      | Keep the child warm during the transport and avoid both cooling and overheating                                                     |          |
| `monitoring`            | Monitor continuously during the transport (ECG, SpO2, pressure) and repeat the ABCDE                                                |          |

| Source     | Condition | To         | Label                 |
| ---------- | --------- | ---------- | --------------------- |
| Task       | all tasks | `handover` | Tasks completed       |
| Instructor |           | `handover` | Handover of the child |

### Handover (`handover`) (end)

The child is warm, monitored and perfused, and is handed over to the paediatric unit with a structured report; the parents are
informed.

Patient: sinus-tachycardia 125/min, spo2 98, rr 30, systolic 90, diastolic 54, temperature 38 °C, etco2 35.

| Task                  | Label                                                                                                       |
| --------------------- | ----------------------------------------------------------------------------------------------------------- |
| `structured-handover` | Hand over the child in a structured form, with the weight, the fluids, the glucose and the antibiotic given |

### Bradycardia, pre-arrest (`bradycardia`) (deterioration)

The pressure stayed low without fluids and the shock decompensated; heart rate 45/min, grey, barely responsive. Bradycardia with
poor perfusion means imminent arrest; oxygen, ventilation, fluid now.

Patient: sinus-bradycardia 45/min, spo2 86, rr 20, systolic 55, diastolic 30, temperature 38 °C, etco2 24.

| Task                   | Label                                                                                                                        |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `recognise-pre-arrest` | Recognise the bradycardia with poor perfusion as imminent arrest; oxygenate and ventilate with bag and mask first            |
| `cpr-under-60`         | Start chest compressions 15:2 when the heart rate stays below 60/min with poor perfusion despite oxygenation and ventilation |
| `rescue-bolus`         | Bolus 10 ml/kg (110 ml) by IO if there is no access yet; consider adrenaline IV or IO according to the local protocol        |

| Source     | Condition                              | To                    | Label                                                            |
| ---------- | -------------------------------------- | --------------------- | ---------------------------------------------------------------- |
| Task       | `recognise-pre-arrest`, `rescue-bolus` | `recovered`           | Oxygen, ventilation and the bolus given, the heart rate recovers |
| Time       | 180 s                                  | `pea` (deterioration) | 3 minutes in this phase: arrest with PEA                         |
| Instructor |                                        | `recovered`           | Heart rate recovers after oxygen and fluid                       |

### PEA (`pea`) (deterioration)

The child has no pulse, the monitor shows a slow organised rhythm, PEA. CPR 15:2 with oxygen, adrenaline 10 µg/kg every
4 minutes, hypovolaemia and hypoglycaemia as the reversible causes.

Patient: pea 50/min.

| Task                | Label                                                                                                               | Deadline |
| ------------------- | ------------------------------------------------------------------------------------------------------------------- | -------- |
| `cpr-15-2`          | Chest compressions and ventilation 15:2 with oxygen, rhythm check every 2 minutes, change the person compressing    |          |
| `adrenaline`        | Adrenaline 10 µg/kg (110 µg at 11 kg) IV or IO as soon as possible, repeated every 4 minutes                        | 180 s    |
| `reversible-causes` | Treat the reversible causes, hypovolaemia (bolus 10 ml/kg), hypoglycaemia (10 % glucose 2 ml/kg), hypoxia           |          |
| `secure-airway`     | Secure the airway (supraglottic airway or tube by a competent provider), continuous compressions once it is secured |          |

| Source     | Condition | To                         | Label                                    |
| ---------- | --------- | -------------------------- | ---------------------------------------- |
| Time       | 300 s     | `asystole` (deterioration) | 5 minutes in this phase without ROSC     |
| Instructor |           | `recovered`                | Return of spontaneous circulation (ROSC) |

### Asystole (`asystole`) (end of a branch, deterioration)

PEA has deteriorated into asystole. Continue the non-shockable algorithm with adrenaline every 4 minutes and the reversible causes;
in a child hypovolaemia and hypoxia come first.

Patient: asystole.

| Task                 | Label                                            |
| -------------------- | ------------------------------------------------ |
| `asystole-algorithm` | Continue with the non-shockable rhythm algorithm |

### Circulation recovered (`recovered`) (end)

The circulation recovered after the rescue treatment, fast sinus rhythm, a weak palpable pulse. Back to the ABCDE and boluses with
reassessment; the instructor may jump back to the main story.

Patient: sinus-tachycardia 160/min, spo2 93, rr 40, systolic 70, diastolic 40, temperature 38 °C, etco2 30.

| Task             | Label                                                                                    |
| ---------------- | ---------------------------------------------------------------------------------------- |
| `continue-abcde` | Reassess ABCDE, continue the boluses 10 ml/kg with reassessment and prepare the handover |

## Extra tasks (not tied to a phase)

- Communication:
  - The team leader assigned roles
  - Orders are repeated back and confirmed
  - A parent stays with the child and is informed at every step
- Scene orientation:
  - Check the safety of the scene
  - Take the history from the parents, duration of vomiting and diarrhoea, fluid intake, wet nappies, fever, rash

## Recorded runs and tests

- `packages/scenario-engine/src/fixtures/runs-sick-child-abcde.test-support.ts` (checked by `runs-sick-child-abcde.test.ts` and
  `fixtures.test.ts`): the good team passes `first-assessment`, `after-first-bolus`, `stabilised` and `handover`; the struggling
  team gives oxygen but no fluid, the pressure stays at 60 mmHg and the run passes `bradycardia` and `pea` to end in `asystole`.
- `apps/server/src/realtime/scenario/scenario-play-sick-child-abcde.test.ts`: the real runtime plays the same path (with the
  heart rate of each phase in the snapshots), the deterioration after the instructor lowers the systolic pressure by hand
  (`setVitals`), and the instructor's ROSC from `pea` into `recovered`.
