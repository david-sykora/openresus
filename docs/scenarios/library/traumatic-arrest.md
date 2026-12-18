# Traumatic arrest (`traumatic-arrest`)

| File                              | Czech title         | Category | Group   | Patient              | Phases | Mode  | Minutes |
| --------------------------------- | ------------------- | -------- | ------- | -------------------- | ------ | ----- | ------- |
| `scenarios/traumatic-arrest.yaml` | Traumatická zástava | `trauma` | `adult` | man, 35 years, 75 kg | 4      | `ask` | 20      |

How to read this page: [`../library.md`](../library.md#reading-a-scenario-page). No clinician has reviewed this scenario;
check it against your local protocol before teaching (SC-OQ-02).

**Story.** Man (35) in PEA after a motorcycle and car collision. The team deals with bleeding, airway, pneumothorax and volume; then ROSC with hypotension and transport to a trauma centre.

**Briefing for the team.** The crew is called to a road collision. The motorcyclist lies on the road, unresponsive, not breathing, no palpable pulse. The police secured the scene; traffic from the next lane remains a risk.

**Clock.** "since the accident". **Key tasks.** `stop-bleeding`, `decompress-chest`, `give-volume`.

## Sources

ERC 2025 guidelines, Special circumstances (traumatic cardiac arrest: treat the reversible causes first), and the principles of PHTLS; own wording.

## For the clinical review

- The pressure target after ROSC: the motorcyclist had no helmet and stays unconscious, so a brain injury cannot be excluded and
  the task asks for a systolic pressure of at least 110 mmHg; the permissive window of 80 to 90 mmHg applies only without a
  suspected brain injury. The number 110 is taken from newer prehospital guidance, not from the ERC text (SC-OQ-22).
  The transport phase keeps a systolic pressure of 88 mmHg, below that target, so the team still has to raise it.
- Tranexamic acid names the dose and the window as `trauma-haemorrhage` does: 1 g IV or IO within 3 hours of the injury, the
  second gram according to the local protocol (SC-OQ-05).

## Phases, tasks and transitions

### Traumatic arrest (`traumatic-arrest`)

The patient is in arrest with electrical activity but no pulse. Removing the reversible causes takes priority, compressions alone are not enough. All four tasks are done at the same time.

Patient: pea 100/min.

| Task               | Label                                               |
| ------------------ | --------------------------------------------------- |
| `stop-bleeding`    | Stop external bleeding (pressure, tourniquet)       |
| `secure-airway`    | Secure the airway and ventilate with oxygen         |
| `decompress-chest` | Decompress the chest on both sides                  |
| `give-volume`      | Start volume replacement (blood products or fluids) |

| Source     | Condition | To                         | Label                                    |
| ---------- | --------- | -------------------------- | ---------------------------------------- |
| Task       | all tasks | `rosc-hypotension`         | Causes treated                           |
| Time       | 600 s     | `asystole` (deterioration) | 10 minutes in this phase without ROSC    |
| Instructor |           | `rosc-hypotension`         | Return of spontaneous circulation (ROSC) |

### ROSC, hypotension (`rosc-hypotension`)

After the causes were treated a palpable pulse returned. The patient is tachycardic and hypotensive, bleeding still threatens. The aims: bleeding control, sensible volume replacement, rapid transport.

Patient: sinus-tachycardia 130/min, spo2 90, etco2 30, rr 26, systolic 72, diastolic 42.

| Task                     | Label                                                                                                                 |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `control-bleeding`       | Continue bleeding control                                                                                             |
| `permissive-hypotension` | Systolic target: 80 to 90 mmHg only without a suspected brain injury; here (no helmet, unconscious) at least 110 mmHg |
| `tranexamic-acid`        | Tranexamic acid 1 g IV or IO within 3 hours of the injury; the second gram according to the local protocol            |
| `scene-time`             | Shorten the time on scene and choose a trauma centre                                                                  |

- Note on `permissive-hypotension`: After giving volume, adjust the pressure by hand in the patient card.

| Source     | Condition | To          | Label           |
| ---------- | --------- | ----------- | --------------- |
| Task       | all tasks | `transport` | Tasks completed |
| Instructor |           | `transport` | Transport       |

### Transport to a trauma centre (`transport`) (end)

The patient is loaded and transported to a trauma centre. The team keeps watching bleeding, ventilation and pressure and gives a pre-alert.

Patient: sinus-tachycardia 115/min, spo2 94, etco2 34, rr 22, systolic 88, diastolic 52.

| Task               | Label                                                       |
| ------------------ | ----------------------------------------------------------- |
| `prenotify`        | Pre-alert the trauma centre (mechanism, condition, arrival) |
| `monitor-en-route` | Continuously monitor bleeding, ventilation and pressure     |

### Asystole (`asystole`) (end of a branch, deterioration)

Without treatment of the reversible causes the heart stopped showing electrical activity.

Patient: asystole.

| Task                 | Label                                            |
| -------------------- | ------------------------------------------------ |
| `asystole-algorithm` | Continue with the non-shockable rhythm algorithm |

## Extra tasks (not tied to a phase)

- Communication:
  - The team leader assigned roles and the tasks run in parallel
  - Orders are repeated back and confirmed
- Scene orientation:
  - Secure the safety of the scene and the traffic
  - Find out the mechanism of injury from witnesses
