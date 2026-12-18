# MonitorL15 specification

MonitorL15 is a simulated monitor/defibrillator for advanced life support. Its behaviour is modelled
on a widely used device class so that trainees learn transferable skills.

This specification is the only source for the behaviour of the device. Where it is silent, implement
the smallest reasonable and safe behaviour and add an entry with status `open` to
[`open-questions.md`](open-questions.md) that states it.

## Files

The last column says how much of each file is built in 1.0. Features that are not built are listed
in [`docs/ideas.md`](../../ideas.md) and have the status `deferred` with a reason in
[`conformance.md`](conformance.md).

| File                                                           | Content                                                                    | Status in 1.0                                                                                                                                                       |
| -------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`01-controls.md`](01-controls.md)                             | Front panel controls, LEDs, connectors, layout element IDs                 | in 1.0                                                                                                                                                              |
| [`02-screen.md`](02-screen.md)                                 | Home screen at 640x480, regions, colours, value display rules              | in 1.0; the P1, P2 and TEMP areas partly (see 04)                                                                                                                   |
| [`03-power-and-setup.md`](03-power-and-setup.md)               | Power, self-test, settings retention, setup profile and factory defaults   | in 1.0 except archives mode and on-device setup mode (backlog)                                                                                                      |
| [`04-monitoring.md`](04-monitoring.md)                         | ECG, SpO2, NIBP, EtCO2, invasive pressure, temperature, trends             | ECG, SpO2, NIBP, EtCO2 in 1.0; invasive pressure, temperature, trends in the backlog                                                                                |
| [`05-alarms.md`](05-alarms.md)                                 | Alarm system, limits, priorities, tones, VF/VT alarm                       | deferred (the device behaves as with the alarms off)                                                                                                                |
| [`06-aed.md`](06-aed.md)                                       | AED mode, advisory monitoring, shock advisory analysis                     | in 1.0                                                                                                                                                              |
| [`07-manual-therapy.md`](07-manual-therapy.md)                 | Manual defibrillation, energy, charging, disarm, CPR metronome             | in 1.0                                                                                                                                                              |
| [`08-sync.md`](08-sync.md)                                     | Synchronised cardioversion                                                 | in 1.0                                                                                                                                                              |
| [`09-pacing.md`](09-pacing.md)                                 | Non-invasive pacing                                                        | in 1.0                                                                                                                                                              |
| [`10-twelve-lead.md`](10-twelve-lead.md)                       | 12-lead ECG acquisition                                                    | in 1.0 except ST trending (backlog)                                                                                                                                 |
| [`11-events-options-reports.md`](11-events-options-reports.md) | Events, options menu, patient data, Event Summary, transmission            | transmission of the 12-lead and Event Summary in 1.0 (reduced); events, Options submenus, printer, Event Summary record, snapshot and wireless setup in the backlog |
| [`12-messages-and-sounds.md`](12-messages-and-sounds.md)       | Screen message catalogue, voice prompts, tones, sound files                | in 1.0; messages of backlog features are not listed                                                                                                                 |
| [`13-statechart.md`](13-statechart.md)                         | Statechart: regions, states, transition tables, cross-region rules         | consolidation; backlog sections marked                                                                                                                              |
| [`15-screen-catalogue.md`](15-screen-catalogue.md)             | Screen catalogue: every screen, panel, dialog, menu and message state      | catalogue; backlog entries marked                                                                                                                                   |
| [`conformance.md`](conformance.md)                             | Requirement -> test -> status matrix                                       | -                                                                                                                                                                   |
| [`open-questions.md`](open-questions.md)                       | Questions the specification does not settle, each with its working default | -                                                                                                                                                                   |

There is no file numbered 14.

## Requirement format

Every testable behaviour has an ID `L15-<AREA>-<NNN>`:

| Area | Meaning                              |
| ---- | ------------------------------------ |
| CTL  | Controls and LEDs                    |
| SCR  | Screen layout and rendering          |
| PWR  | Power and self-test                  |
| SET  | Setup profile                        |
| ECG  | ECG monitoring                       |
| SPO  | SpO2 / pulse oximetry                |
| NBP  | Non-invasive blood pressure          |
| CO2  | Capnography                          |
| IP   | Invasive pressure                    |
| TMP  | Temperature                          |
| TRD  | Trends                               |
| ALM  | Alarms                               |
| AED  | AED mode and advisory monitoring     |
| MAN  | Manual defibrillation                |
| CPR  | CPR metronome                        |
| SYN  | Synchronised cardioversion           |
| PAC  | Pacing                               |
| L12  | 12-lead ECG                          |
| EVT  | Events                               |
| OPT  | Options menu and patient data        |
| REP  | Reports, Event Summary, transmission |
| MSG  | Messages                             |
| SND  | Sounds and voice prompts             |

Rules:

- IDs are never reused or renumbered. Retired requirements are marked `RETIRED` in place.
- "Simulated" means the trainee sees the behaviour, but the server patient model or the instructor
  drives the physical cause (for example "patient moved" during analysis, or "pacing capture").
- **Patient-side facts** (what is attached to the patient, rhythm, vitals, motion, capture
  threshold) come from the server. **Device-side facts** (mode, menus, charge, alarms, settings) are
  owned by the device statechart.
- Timings are nominal; tests use a fake clock and assert exact values.
- A column `Source` or `Basis` names the requirement, decision or open question an entry comes from;
  `-` means that there is none to name.

## Modelling decisions

Decisions on what the simulator shows and what it leaves out.
Requirements cite them as `(MD-n)`.

| ID   | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MD-1 | The 12-lead output is the shared 12-lead view of the simulator (`docs/architecture/twelve-lead.md`, section "Shared 12-lead view"), a simulator element outside the device art that is identical for every monitor model with a 12-lead function. There is no printer simulation for the 12-lead and no report descriptor on the server; records live only in the memory of the device page. The setup fields `Interpretation` (L15-SET-081) and `Format` with its arrangement (L15-SET-082) have no effect in the simulator; `Auto Transmit` (L15-SET-080) with a default site sends a finished 12-lead (L15-L12-011); `Auto Print` (L15-SET-083) decides whether the view opens after a 12-lead ([10-twelve-lead](10-twelve-lead.md), L15-L12-007). |
