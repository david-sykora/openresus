# Ideas

A backlog of features OpenResus does not have yet. It is not a plan or a promise: nothing here is
scheduled. To take an idea up, first open an issue that names the entry, so that the approach can
be agreed before you build it.

How to read the entries:

- Requirement IDs (`L15-...`, `C3-...`, `B8-...`, `D3-...`, `G1-...`) point to the device
  specifications in [`devices/`](devices/); the conformance matrices mark them `deferred` or `todo`.
- Some ideas were turned down for 1.0 on purpose. Their entry says so, and taking one up starts by
  deciding again.

## MonitorL15: monitoring

| Idea                                                                                                        | Requirements                  | Notes                                                                                      |
| ----------------------------------------------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------ |
| Invasive pressures P1 and P2: transducers, zeroing, stopcock, area and channel menus, numbers and waveforms | L15-IP-001..006               | Needs patient model and protocol values, scenario phase values and control panel controls. |
| Temperature and the port configuration of the device                                                        | L15-TMP-001..003              |                                                                                            |
| Device trends: sampling, the channel dialog and the trend graph                                             | L15-TRD-001..005, L15-SCR-093 |                                                                                            |
| ST trending and the automatic 12-lead                                                                       | L15-L12-010                   | Builds on the 12-lead of 1.0.                                                              |
| Trend Summary and Vital Signs reports, printing a trend report                                              | L15-TRD-007..009              | Only `Options / Print` and TRANSMIT reach them.                                            |
| The effect of a shock on the patient decided by rules                                                       | L15-MAN-025                   | Today the instructor (or a scenario phase) sets the rhythm after a shock.                  |
| The pulse rate of the NIBP measurement, `PR (NIBP)` in the HR area                                          | L15-SCR-033 (OQ-248)          |                                                                                            |
| A display mode field (high contrast) in the setup profile                                                   | DS03 (OQ-229, OQ-189)         |                                                                                            |

## MonitorL15: keys, menus and records

Today these keys and `Options` rows show the `Not Implemented` panel (L15-OPT-008).

| Idea                                                                                                                                                                                | Requirements                                                    |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `Options / Patient`, `Options / Pacing` (mode, internal pacer detection), `Options / Date/Time`, `Options / Alarm Volume`, `Options / Print`                                        | L15-OPT-001..004, L15-OPT-006, part of L15-PAC-003, L15-ECG-011 |
| Archives mode (`Options / Archives...`) and saving records to the archives                                                                                                          | L15-OPT-005, L15-PWR-030..038, part of L15-PWR-006              |
| EVENT key: Events menu, event banner, `Cancel Last`, device events in the run record                                                                                                | L15-EVT-001..007                                                |
| Event Summary patient record and the EVENT SUMMARY key                                                                                                                              | L15-REP-010..015                                                |
| Transmission beyond the 12-lead: Wireless Setup, device search, snapshot, the other report kinds, instructor-made failures, the transmission report print, a receiving-station view | L15-REP-022 (failure part), L15-REP-026..029                    |
| The stored record list of the device and sending the Vital Signs Summary with the 12-lead                                                                                           | rest of L15-L12-011                                             |
| PRINT key and the printed strip                                                                                                                                                     | L15-REP-001                                                     |
| Automatic shock report and the other automatic print triggers (pacing, check patient, shock advisory, alarms, events, initial rhythm)                                               | L15-REP-003, L15-SET-111, L15-SET-112                           |
| Simulated printer fault (`Check Printer`) and pressure zero fault (`{port} Zero Failed`) as instructor commands                                                                     | -                                                               |

## MonitorC3: keys, menus and records

Today these keys, softkeys and menu entries show the `Not Implemented` notice (C3-OPT-001). The
complete list of entry points, with what belongs there, is in
[`devices/monitor-c3/11-not-implemented.md`](devices/monitor-c3/11-not-implemented.md).

| Idea                                                                                                                                        | Requirements                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Paediatric therapy electrodes: detection, child energies (`50` / `100` softkeys, maximum 100 J), `Auto energy AED` ► `Child`                | C3-AED-031, C3-MAN-018 (OQ-669, OQ-688, OQ-863)                    |
| Event key: a time stamp, a list to add an event by hand and to take back the last one                                                       | C3-OPT-002, C3-OPT-003                                             |
| Browser key: printing the event log and browsing stored events                                                                              | C3-OPT-006, C3-OPT-007                                             |
| Softkeys of monitoring mode: `Trend` (graphic and table), long-term ECG, `Views` (`View 1`..`View 6`)                                       | C3-OPT-011, C3-OPT-021, C3-OPT-023 (Views: OQ-525, OQ-591, OQ-600) |
| Key lock (Home key held 3 s, with a question first)                                                                                         | C3-OPT-009 (OQ-509, OQ-764)                                        |
| Print key: real-time printout of the curves and the screenshot print                                                                        | C3-OPT-008 (OQ-502)                                                |
| `Connect` softkey: a radio connection to an external chest-compression device                                                               | C3-OPT-012                                                         |
| The configuration dialogues and functions behind the submenu entries of the main menu                                                       | C3-OPT-013, C3-OPT-027 (OQ-557, OQ-771)                            |
| Telemetry beyond the 12-lead ECG transmission, the short-range radio, remote text messages, the memory card and the upload of the event log | C3-OPT-015                                                         |
| Invasive pressures `P1`..`P4` and temperature `T1`, `T2` (curves, values and the `IBP` submenu with transducer calibration)                 | C3-OPT-014, C3-OPT-013                                             |
| Demo mode (`System` ► `Demo`, with its own patient label)                                                                                   | C3-SCR-008, C3-OPT-013                                             |

## MonitorL15 and MonitorC3

| Idea                                                                                                                            | Requirements                                                                                         | Notes                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Alarm system: limits, alarm messages and tones, alarm LEDs, alarm settings                                                      | L15-ALM-_, related L15-SCR, L15-PWR rows; C3-ALM-_, related C3-SET rows (C3: OQ-570, OQ-613, OQ-862) | Today these two devices behave as with the alarms off; MonitorB8 and MonitorD3 have their own. |
| Setup mode on the device itself                                                                                                 | -                                                                                                    | Today the setup profile is chosen in the session setup of the control panel.                   |
| Standard (hard) paddles                                                                                                         | OQ-005 (MonitorL15)                                                                                  | Open question.                                                                                 |
| Newborn and child patients: age group, child alarm limits and SpO2 ranges, a newborn mode, energy per kg, paediatric electrodes | MonitorL15 OQ-383..386; MonitorC3 OQ-862, OQ-864                                                     | Open questions.                                                                                |

## MonitorG1

The specification of MonitorG1 ([`devices/monitor-g1/`](devices/monitor-g1/)) leaves these for
later. The conformance matrix of MonitorG1 lists no `deferred` row for them: the device was
designed without these parts.

| Idea                                                                                                                                                                   | Decision or requirement | Notes                                                                                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An optional 12-lead step for models without a 12-lead, so that MonitorG1 can run the scenarios that wait for `twelveLeadAcquired` (pacing and cardioversion scenarios) | -                       | MonitorG1 runs 10 of the 26 built-in scenarios; `bradycardia-pacing` and `tachycardia-pulse` are not offered because they wait for a 12-lead. Needs a scenario rule, not a device change. |
| Sounds (charge, ready and shock tones, a pulse tone) and alarms for MonitorG1                                                                                          | G1-ECG-010              | The device is silent and has no alarms or limits; `docs/sounds.md` says so.                                                                                                               |
| Other colour themes (dark, high contrast, paper) and a theme or high-contrast setting                                                                                  | G1-SCR-001              | Only the theme `led` is built.                                                                                                                                                            |
| Editable setup profile fields for MonitorG1: the default energy, the pacing defaults and the default lead                                                              | G1-SET-002              | The profiles `factory` and `als-training` are empty and the defaults are fixed in the specification.                                                                                      |

## Scenarios, runs and evaluation

| Idea                                                                                  | Status              | Notes                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Several runs in one session ("New run") with a run selector                           | Turned down for 1.0 |                                                                                                                                                                                                                                                                                                                     |
| Run export as JSON, CSV and a printable PDF                                           | Turned down for 1.0 |                                                                                                                                                                                                                                                                                                                     |
| CPR quality: compression rate, EtCO2 with good CPR and the rise at ROSC               | Turned down for 1.0 |                                                                                                                                                                                                                                                                                                                     |
| One-shot artefacts from the control panel: a CPR burst and a shock artefact on demand | Turned down for 1.0 | Artefacts follow the CPR switch and shocks.                                                                                                                                                                                                                                                                         |
| Structured doses in the event sheet                                                   | Partly done         | The doses of the medication catalogue are a number and a unit; a dose typed by hand stays free text.                                                                                                                                                                                                                |
| Medication and task effects on the patient, a drug effect catalogue                   | Turned down for 1.0 | The instructor changes the patient, a task note says so. A drug recorded with `recordEvent` changes nothing today; `medicationId` was removed from the event catalogue in protocol version 22.                                                                                                                      |
| Holding trends while a scenario is paused                                             | Turned down for 1.0 |                                                                                                                                                                                                                                                                                                                     |
| Critical items, verdicts, points and scoring                                          | Turned down for 1.0 | The evaluation shows each task as done, late or not done, with notes.                                                                                                                                                                                                                                               |
| Scenario tags, random ALS generator, chaining scenarios, standalone checklists        | Turned down for 1.0 |                                                                                                                                                                                                                                                                                                                     |
| Session-level pause (`SessionStatus` `paused`, reserved in the protocol)              | Reserved            | No producer yet; a paused run keeps the session `running`.                                                                                                                                                                                                                                                          |
| Findings on request in a phase (`findings[]` is reserved in the scenario schema)      | Reserved            | Never read so far.                                                                                                                                                                                                                                                                                                  |
| Scenario import and custom libraries; an in-app (visual) scenario editor              | Partly done         | Import per training is done (the server reads a YAML file into the run record of one training, ADR 0032). A library of custom scenarios, export from the app and an editor stay ideas.                                                                                                                              |
| A scenario field `ecgPathology`, so that a phase sets the 12-lead pattern             | -                   | Today a phase sets the rhythm, the rate, the vitals, `hemodynamics` and the vitals while pacing captures (`pacedVitals`) only. The instructor sets the pattern by hand on the run screen ("Advanced" › "Myocardial ischemia", one of the 15 acute coronary syndrome presets); the task note of `acs-stemi` says so. |

## Waveforms and the device SDK

| Idea                                                                                | Requirements                                                        | Notes                                                                                                                                                                                   |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The W of lead I of the high lateral ACS preset                                      | -                                                                   | A second or a wider early pulse of the Q/R mechanics; see "Preset data" in [`architecture/waveforms.md`](architecture/waveforms.md).                                                    |
| Sweep of the device SDK: resume a trace at the write position, swept no-signal line | C3-ECG-012, C3-ECG-013, C3-ECG-015, C3-ECG-020 (C3: OQ-533, OQ-678) | The sweep has one origin per channel and draws the no-signal baseline once, without the erase gap (see [`devices/monitor-c3/open-questions.md`](devices/monitor-c3/open-questions.md)). |
| Invasive pressure                                                                   | L15-IP-001..006                                                     | The generator, its golden files and the protocol fields were removed after 1.0; building the feature starts again from the MonitorL15 spec (see "MonitorL15: monitoring").              |

## Platform and deployment

| Idea                                                       | Status                                     | Notes                                                                                           |
| ---------------------------------------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Projector or viewer link (a read-only screen for the room) | Turned down for 1.0                        |                                                                                                 |
| Hardware manikin integration through the protocol          | Non-goal of 1.0 ([`vision.md`](vision.md)) |                                                                                                 |
| More languages                                             | -                                          | A language is a catalogue (`packages/i18n/locales/<locale>/`) plus scenario texts and pictures. |
| Voice prompts in more languages                            | -                                          | Today the voice prompts are English only.                                                       |

Done and no longer ideas: the production build, in which the server serves the web app, and the
container image ([ADR 0025](adr/0025-raspberry-pi-appliance-image.md)).

## New devices

| Idea                               | Notes                                                                         |
| ---------------------------------- | ----------------------------------------------------------------------------- |
| Syringe pump                       | A device plugin ([`architecture/device-sdk.md`](architecture/device-sdk.md)). |
| Ventilator, coupled to the patient | A device plugin plus patient model work.                                      |

## Development

| Idea                           | Notes                                                                                                                           |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| A log sink for the browser app | The web app discards the warnings of its injected logger on purpose (no console output, TS-37); a sink would make them visible. |

## Open points that are not features

None of these blocks anything: every open question has a working default that the simulator
implements.

- Clinical review of the built-in scenarios:
  [`scenarios/open-questions.md`](scenarios/open-questions.md).
- Native-speaker and clinical review of the Ukrainian texts, which are a provisional translation:
  I18-01 in [`architecture/i18n.md`](architecture/i18n.md) and the Ukrainian entries of the open
  questions below.
- Device behaviour that is not settled:
  [`devices/monitor-l15/open-questions.md`](devices/monitor-l15/open-questions.md),
  [`devices/monitor-c3/open-questions.md`](devices/monitor-c3/open-questions.md),
  [`devices/monitor-b8/open-questions.md`](devices/monitor-b8/open-questions.md),
  [`devices/monitor-d3/open-questions.md`](devices/monitor-d3/open-questions.md),
  [`devices/monitor-g1/open-questions.md`](devices/monitor-g1/open-questions.md).
- MonitorC3 start-up tone: settle the four tones and set `tone-startup` to
  `verified` (C3-PWR-017, C3-SND-005, OQ-544); silent so far.
