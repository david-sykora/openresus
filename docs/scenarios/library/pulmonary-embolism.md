# Cardiac arrest from pulmonary embolism (`pulmonary-embolism`)

| File                                | Czech title                | Category | Group   | Patient                | Phases | Mode   | Minutes |
| ----------------------------------- | -------------------------- | -------- | ------- | ---------------------- | ------ | ------ | ------- |
| `scenarios/pulmonary-embolism.yaml` | Zástava při plicní embolii | `arrest` | `adult` | woman, 48 years, 72 kg | 7      | `auto` | 30      |

How to read this page: [`../library.md`](../library.md#reading-a-scenario-page). No clinician has reviewed this scenario;
check it against your local protocol before teaching (SC-OQ-02).

**Story.** Woman (48) collapsed at the airport after a 12-hour flight; contraception, swollen calf. PEA, very low EtCO2, adrenaline,
embolism suspected, fibrinolysis, CPR 60 to 90 minutes, ROSC with hypoxia.

**Briefing for the team.** A woman collapsed at the baggage claim after a long flight. Airport staff compress, a public defibrillator
advised no shock. Her friend mentions the pill and a swollen left calf for 2 days.

**Clock.** "since the collapse". **Key tasks.** `adrenaline`, `no-shock-pea`, `suspect-pe`, `fibrinolysis`.

## Sources

ERC 2025 guidelines, Adult advanced life support: the non-shockable algorithm (adrenaline 1 mg as soon as possible and
every 3 to 5 minutes, CPR 30:2, waveform capnography), "Thrombolytic drugs" (immediate thrombolytic therapy when pulmonary embolism is
the suspected or confirmed cause, CPR for 60 to 90 minutes after it), "Use of ultrasound imaging during advanced life support"
(skilled operators only, no prolonged interruptions, right ventricular dilation in isolation does not diagnose the embolism) and
"Extracorporeal CPR". ERC 2025 Cardiac arrest in special circumstances, section "Pulmonary embolism" (low EtCO2 below 13 mmHg with
good compressions as a non-specific supporting sign; fibrinolytic drugs for a suspected cause, fibrinolysis or embolectomy or
mechanical thrombectomy for a known cause; ECPR as a rescue therapy with flow within 60 minutes of the collapse; cautious volume
loading only, vasopressors; anticoagulation with heparin while the diagnosis is confirmed by CT pulmonary angiography; the 12-lead ECG
for right ventricular strain). ERC 2025 Post-resuscitation care for the SpO2 target 94 to 98 %. Own wording.

## For the clinical review

- The fibrinolytic is "according to the local protocol" without a drug or a dose: the ERC 2025 text says the evidence does not
  settle the drug and the dose during CPR and lists alteplase 50 mg IV with or without a further 50 mg after 30 minutes, or 0.6 to
  1.0 mg/kg up to 100 mg, as what the studies used. Open question SC-OQ (fibrinolytic dose).
- EtCO2 is set to 10 mmHg (then 12 mmHg) on the PEA phases so a monitor with a capnography channel shows the very low value during
  CPR; the ERC threshold is below 13 mmHg (1.7 kPa). The note of the capnography task says the sign supports and does not prove the
  embolism.
- The VF branch is fired by the instructor from the fibrinolysis phase only, because a phase may list one instructor transition (a
  transition after an instructor one is shadowed). The first two PEA phases keep their instructor exit to the next phase of the main
  story; the instructor can still reach `vf` with `goToPhase`. The VF phase is marked as a deterioration; its shock of at least 150 J
  (monitor transition) or the instructor's ROSC lead to the same `rosc` phase, and five minutes without a shock lead to `asystole`.
- The 10 minutes without ROSC from the first PEA phase to asystole is a time transition and fires whatever the team does unless it
  gives adrenaline and names PEA non-shockable (the task transition leaves the phase first); it keeps the convention of
  `traumatic-arrest`.
- The ROSC phase makes the circulation return after all fibrinolysis-phase tasks are ticked (a task transition), so the main story
  plays without the instructor; in reality the return of circulation after fibrinolysis takes longer than the scenario shows.
- The ROSC vitals (`sinus-tachycardia` 115/min, SpO2 86 %, 85/55 mmHg) are a teaching picture of the failing right ventricle. "Cautious
  fluids only (a small bolus)" follows the ERC text (aggressive volume is of no benefit, cautious loading of about 500 ml may help);
  the label names no volume.
- The anticoagulation after a fibrinolytic is left to the receiving centre; the ERC text names heparin 80 IU/kg during the diagnostic
  process for the patient who has not been thrombolysed, so the label names no dose.
- The amiodarone mention in the VF description ("after 3 shocks") follows the ALS algorithm; the phase has no amiodarone task, since
  the shock leads to ROSC.
- The ROSC phase sets its vitals directly (SpO2 86 %, 85/55 mmHg) and no `hemodynamics` state. The description says the patient is unstable. The vitals a phase sets win over the preset of `hemodynamics`, so the state could be added without changing the numbers.
- The POCUS task is ticked when the team uses ultrasound correctly or says it is not available; the airport setting makes it
  optional ("if available").

## Phases, tasks and transitions

### PEA – first cycles (`pea-first-cycles`)

Unresponsive, pulseless, organised narrow complexes at 110/min. CPR 30:2 and pads, the rhythm is not shockable. Adrenaline at once,
airway and capnography; EtCO2 is 10 mmHg despite good compressions.

Patient: pea 110/min, etco2 10.

| Task                 | Label                                                                    | Auto            | Deadline |
| -------------------- | ------------------------------------------------------------------------ | --------------- | -------- |
| `start-cpr`          | Start chest compressions and ventilation 30:2, apply the pads            |                 |          |
| `analyse-rhythm`     | Start rhythm analysis                                                    | analysisStarted |          |
| `no-shock-pea`       | Recognise PEA as a non-shockable rhythm; no shock, compressions continue |                 |          |
| `adrenaline`         | Adrenaline 1 mg IV or IO as soon as possible, then every 3 to 5 minutes  |                 | 180 s    |
| `airway-capnography` | Secure the airway and connect waveform capnography                       |                 |          |

- Note on `airway-capnography`: EtCO2 stays around 10 mmHg with good compressions; a very low value supports a pulmonary embolism but does not prove it.

| Source     | Condition                    | To                         | Label                                 |
| ---------- | ---------------------------- | -------------------------- | ------------------------------------- |
| Task       | `adrenaline`, `no-shock-pea` | `pea-cause-search`         | Adrenaline given, no shock            |
| Time       | 600 s                        | `asystole` (deterioration) | 10 minutes in this phase without ROSC |
| Instructor |                              | `pea-cause-search`         | PEA persists after 2 cycles           |

### PEA persists, cause search (`pea-cause-search`)

PEA persists, the rate falls to 80/min. The team works through the 4 Hs and 4 Ts; the flight, the contraception and the swollen calf
point to thrombosis. Ultrasound only by a skilled operator.

Patient: pea 80/min, etco2 10.

| Task                | Label                                                                                                                                              | Deadline |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| `reversible-causes` | Review the 4 Hs and 4 Ts against the history (long flight, contraception, swollen calf)                                                            |          |
| `suspect-pe`        | Name pulmonary embolism as the probable cause of the arrest                                                                                        | 300 s    |
| `pocus`             | Point-of-care ultrasound if available, without prolonging the pauses; a dilated right ventricle supports the suspicion but alone does not prove it |          |
| `repeat-adrenaline` | Repeat adrenaline 1 mg every 3 to 5 minutes, keep the compressions continuous and swap the person doing them                                       |          |

| Source     | Condition    | To                   | Label                        |
| ---------- | ------------ | -------------------- | ---------------------------- |
| Task       | `suspect-pe` | `fibrinolysis-given` | Embolism suspected           |
| Instructor |              | `fibrinolysis-given` | Pulmonary embolism suspected |

### Fibrinolysis, prolonged CPR (`fibrinolysis-given`)

The embolism is the working diagnosis. The fibrinolytic is given per the local protocol and CPR continues for 60 to 90 minutes before
termination is considered; a centre with ECPR or thrombectomy.

Patient: pea 70/min, etco2 12.

| Task                 | Label                                                                                                                          | Deadline |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ | -------- |
| `fibrinolysis`       | Give the fibrinolytic drug for the suspected pulmonary embolism according to the local protocol                                | 180 s    |
| `prolonged-cpr`      | After the fibrinolytic continue CPR for 60 to 90 minutes before considering termination, with a mechanical device if available |          |
| `ecpr-thrombectomy`  | Consider ECPR or mechanical thrombectomy at a capable centre; ECPR needs flow within 60 minutes of the collapse                |          |
| `transport-decision` | Decide on the transport with ongoing CPR and pre-alert the centre (collapse time, PEA, drugs, fibrinolytic)                    |          |

- Note on `fibrinolysis`: No single drug and dose is agreed for fibrinolysis during CPR; follow the local protocol.

| Source     | Condition | To                   | Label                                                  |
| ---------- | --------- | -------------------- | ------------------------------------------------------ |
| Task       | all tasks | `rosc`               | Fibrinolysis given, CPR continued, circulation returns |
| Instructor |           | `vf` (deterioration) | Ventricular fibrillation                               |

### Ventricular fibrillation (`vf`) (deterioration)

The rhythm has changed to coarse VF; the arrest is now shockable. Charge during compressions, shock at 150 J or more, resume
compressions at once, amiodarone after 3 shocks.

Patient: vf-coarse.

| Task           | Label                                                                      | Auto                 | Deadline |
| -------------- | -------------------------------------------------------------------------- | -------------------- | -------- |
| `first-shock`  | Shock of at least 150 J, then compressions at once                         | defibrillate ≥ 150 J | 60 s     |
| `shock-safety` | Check the safety before the shock and keep the pause in compressions short |                      |          |

| Source     | Condition            | To                         | Label                                    |
| ---------- | -------------------- | -------------------------- | ---------------------------------------- |
| Monitor    | defibrillate ≥ 150 J | `rosc`                     | Shock                                    |
| Time       | 300 s                | `asystole` (deterioration) | 5 minutes in this phase without ROSC     |
| Instructor |                      | `rosc`                     | Return of spontaneous circulation (ROSC) |

### ROSC, hypotension and hypoxia (`rosc`)

A pulse is back. Tachycardia 115/min, pressure 85/55, SpO2 86 %; the right ventricle still fails. Oxygen, cautious fluids, a 12-lead
ECG, anticoagulation agreed with the centre with CT angiography.

Patient: sinus-tachycardia 115/min, spo2 86, etco2 32, rr 24, systolic 85, diastolic 55.

| Task                       | Label                                                                                                                             | Auto               |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| `confirm-rosc`             | Confirm pulse and signs of life, continue the ventilation                                                                         |                    |
| `oxygen-titration`         | Oxygen to SpO2 94 to 98 %                                                                                                         |                    |
| `careful-fluids`           | Cautious fluids only (a small bolus); a large volume worsens the failing right ventricle, a vasopressor if the pressure stays low |                    |
| `twelve-lead`              | Acquire a 12-lead ECG (right ventricular strain, exclude an acute coronary syndrome)                                              | twelveLeadAcquired |
| `anticoagulation-decision` | Agree the anticoagulation (heparin) with the receiving centre; after the fibrinolytic the timing is their decision                |                    |
| `ct-centre-alert`          | Pre-alert a centre with CT pulmonary angiography, thrombectomy and intensive care                                                 |                    |

- Note on `oxygen-titration`: After adjusting the oxygen, raise the SpO2 by hand in the patient card.
- Note on `careful-fluids`: After fluids or a vasopressor, raise the pressure by hand in the patient card.

| Source     | Condition | To         | Label                     |
| ---------- | --------- | ---------- | ------------------------- |
| Task       | all tasks | `handover` | Post-ROSC tasks completed |
| Instructor |           | `handover` | Handover of the patient   |

### Handover (`handover`) (end)

The patient has a pulse and is handed over at the centre with a structured report.

Patient: sinus-tachycardia 108/min, spo2 93, etco2 36, rr 20, systolic 96, diastolic 60.

| Task                  | Label                                                                                                                                        |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `structured-handover` | Hand over in a structured form, with the collapse time, the PEA, the adrenaline doses, the fibrinolytic and its time and the duration of CPR |

### Asystole (`asystole`) (end of a branch, deterioration)

PEA has become asystole. Continue the non-shockable algorithm with adrenaline; fibrinolysis remains an option when the embolism is
suspected, and CPR then continues for 60 to 90 minutes.

Patient: asystole.

| Task                 | Label                                                                         |
| -------------------- | ----------------------------------------------------------------------------- |
| `asystole-algorithm` | Continue with the non-shockable rhythm algorithm and the search for the cause |

## Extra tasks (not tied to a phase)

- Communication:
  - The team leader assigned roles
  - Orders are repeated back and confirmed
  - The leader announced the suspected embolism and the plan of prolonged CPR to the team
  - The friend was informed about the condition and the destination
- Scene orientation:
  - Check the safety of the scene and make room in the crowd
  - Take over the compressions from the bystanders without a gap
  - Obtain the history from the friend and the staff (the flight, medicines, the calf, the time of the collapse)

## Recorded runs and tests

- `packages/scenario-engine/src/fixtures/runs-pulmonary-embolism.test-support.ts` (checked by `runs-pulmonary-embolism.test.ts` and
  `fixtures.test.ts`): the good team passes `pea-first-cycles`, `pea-cause-search`, `fibrinolysis-given`, `rosc` and `handover`; the
  struggling team compresses without adrenaline and ends in `asystole` after ten minutes.
- `apps/server/src/realtime/scenario/scenario-play-pulmonary-embolism.test.ts`: the real runtime plays the same path (with the
  EtCO2 of 10 mmHg shown on the PEA phase), the instructor's VF after the fibrinolysis shocked into the same ROSC phase and the
  handover, and the asystole end after ten minutes of PEA.
