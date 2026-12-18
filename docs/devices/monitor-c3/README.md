# MonitorC3 specification

MonitorC3 is the second simulated monitor/defibrillator of OpenResus, a modular
device. The simulated device is the compact variant: display module, patient
module and therapy module mechanically joined, operated with keys, a jog dial and seven softkeys.
It offers the functions the first device, MonitorL15, offers today.

Screen texts, menu labels and prompts are given exactly as the simulator shows them
(`docs/standards/naming-and-legal.md`).

## Working with this specification

- The device art is `devices/monitor-c3/assets/device-front.svg` with its hotspot layout `layout.svg`.
- Contributors work only from this specification. Where it is silent, implement the smallest
  reasonable and safe behaviour and add an entry with the status `open` to
  [`open-questions.md`](open-questions.md) that names it as the working default.

## Scope

The same functions as MonitorL15:

- power, batteries and messages
- the monitoring view with ECG, SpO2, CO2 and NIBP, their context menus and sounds
- manual defibrillation, the CPR metronome and synchronised cardioversion
- AED mode with voice prompts
- the pacer with FIX, DEMAND and OVERDRIVE
- the setup profile
- the diagnostic ECG (`D-ECG`): 12-lead preview, `Start`, patient dialog and analysis, with the
  result shown in the shared 12-lead view of the device page (file 10, MD-19), and
  its simulated transmission to a destination of the profile (`Send`, area `TX`)

Every other function of the device shows the Not Implemented notice
([11-not-implemented](11-not-implemented.md)). The alarm system is deferred, as
for MonitorL15.

## Modelling decisions

Requirements cite them as `(MD-n)`.

| ID    | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MD-1  | This specification is the only reference for behaviour, texts, layout, colours and timing. Where it is silent, an open question holds the working default.                                                                                                                                                                                                                                                                                                                               |
| MD-2  | Alarm system deferred. Physiological alarms are off: every parameter field shows the alarm-off symbol with its limits, and there are no alarm tones, no jog-dial light, no reminder signal and no alarm history. Technical alarm texts about a missing or loose sensor, electrode or cable, or a battery state, are shown in the status/alarm line as information: visual only, not confirmable, removed when the cause ends. Alarm rows in context menus are greyed and have no effect. |
| MD-3  | Not Implemented notice: every out-of-scope entry point shows `Not Implemented` in the message line for 3 s, without running the key's real action ([11-not-implemented](11-not-implemented.md)).                                                                                                                                                                                                                                                                                         |
| MD-4  | The main menu opens with a jog press in monitoring mode when no field is highlighted; every leaf shows the Not Implemented notice (in-scope settings come from the setup profile). Menu and context-menu timeout 30 s; softkey context menus close 3 s after the last press.                                                                                                                                                                                                             |
| MD-5  | Jog dial in therapy modes: manual mode changes the energy while it is unlocked. In AED mode with locked energy, and in pacer mode with no pacer field selected, it highlights parameter and curve fields as in monitoring mode. Clockwise = next, down, larger.                                                                                                                                                                                                                          |
| MD-6  | One fixed monitoring view, the factory view. `Views` shows the Not Implemented notice. In therapy modes the lower half is the therapy or pacer panel.                                                                                                                                                                                                                                                                                                                                    |
| MD-7  | The Charge key outside manual mode selects manual mode only (no charge), observing the manual-mode access code and the pacer prompt. In manual mode it charges.                                                                                                                                                                                                                                                                                                                          |
| MD-8  | The charging tone is silent while the setup's charging tone is disabled (factory). The ready tone (about 1378 Hz) sounds continuously until the shock or the discharge.                                                                                                                                                                                                                                                                                                                  |
| MD-9  | The QRS/pulse tone is off at every switch-on. No key click tone.                                                                                                                                                                                                                                                                                                                                                                                                                         |
| MD-10 | Every switch-on starts a new mission: shock counter, mode clock, CPR timer, NIBP results and pacer values reset, and the setup profile applies.                                                                                                                                                                                                                                                                                                                                          |
| MD-11 | Three module batteries (display module, patient module, therapy module) and mains; instructor conditions per battery slot, mains, therapy cable, next NIBP failure. The impedance indicator follows the pads only (`OK` with pads on the patient).                                                                                                                                                                                                                                       |
| MD-12 | Adult therapy electrodes only. Child energies and child electrode detection are not simulated. Paddles and spoons are out of scope.                                                                                                                                                                                                                                                                                                                                                      |
| MD-13 | The analysis uses the same shockable decision of the server patient model as MonitorL15. No motion detection; chest compressions during the analysis are ignored.                                                                                                                                                                                                                                                                                                                        |
| MD-14 | NIBP: realistic duration by default; the short demonstration profile is a simulation setup option. Failures come only from the instructor.                                                                                                                                                                                                                                                                                                                                               |
| MD-15 | Device actions carry the MonitorC3 facts (protocol schemas in `packages/protocol/src/device-action.ts`). `pacingChanged`: rate 30..300, FIX → `nonDemand`, DEMAND and OVERDRIVE → `demand` with `overdrive: true`, `paused: true` with `pauseKind: "stopped"` while the device does not stimulate. `syncChanged`: `mode` `sync` or `autoSync`. `cprMetronome`: `ratio` or `continuous: true`, plus `patient`. `defibrillate`: `synchronized: true` only for a shock released on a QRS.   |
| MD-16 | The art has no print key, so there is no print entry point and the device never prints. The softkey `Print` of the measured 12-lead ECG opens the shared 12-lead view instead (MD-19). LED overlay elements and the screen fit are layout elements ([01-controls](01-controls.md)).                                                                                                                                                                                                      |
| MD-17 | Voice prompts use the English wording of the voice table (12). The files are listed in `docs/assets.md`.                                                                                                                                                                                                                                                                                                                                                                                 |
| MD-18 | English screen texts are the reference; the Czech and the Ukrainian catalogues follow.                                                                                                                                                                                                                                                                                                                                                                                                   |
| MD-19 | The result of the 12-lead ECG is shown in the shared simulator view of the device page (`docs/architecture/twelve-lead.md`), not as the device's own printout; no interpretation statements, measurement tables, representative cycles, 22-lead option; the simulated sending is area `TX`. The device sends `twelveLeadAcquired` when a measurement completes; records live only in the device page's memory ([10-twelve-lead](10-twelve-lead.md)).                                     |

In addition:

- The device is the compact variant with keys: no touch operation, no patient-module screen and no
  module separation.
- OVERDRIVE exists on the device side only: the server sees a demand pacer with `overdrive: true`.
- The dark palette is the default of every built-in profile.

## Files

| File                                                     | Content                                                                                      |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| [`01-controls.md`](01-controls.md)                       | Keys, jog dial, softkeys, LEDs, hold timings, layout element IDs                             |
| [`02-screen.md`](02-screen.md)                           | 640x480 screen, regions, the monitoring view, components, palettes, typography               |
| [`03-power-and-setup.md`](03-power-and-setup.md)         | Power, start-up, batteries, mains, access codes, setup profile, factory values               |
| [`04-monitoring.md`](04-monitoring.md)                   | ECG, SpO2, CO2, NIBP, context menus, QRS/pulse tone                                          |
| [`05-alarms.md`](05-alarms.md)                           | Deferred alarm system, alarm-off look, technical texts in the status line                    |
| [`06-aed.md`](06-aed.md)                                 | AED mode, analysis, shock, CPR phase, voice prompts                                          |
| [`07-manual-therapy.md`](07-manual-therapy.md)           | Therapy panel, manual defibrillation, energy, charging, CPR metronome                        |
| [`08-sync.md`](08-sync.md)                               | Synchronised cardioversion: Async, Sync, Auto Sync                                           |
| [`09-pacing.md`](09-pacing.md)                           | External pacer: FIX, DEMAND, OVERDRIVE, pause, prompts                                       |
| [`10-twelve-lead.md`](10-twelve-lead.md)                 | Diagnostic ECG: 12-lead preview, Start, patient dialog, analysis, Print, Send (transmission) |
| [`11-not-implemented.md`](11-not-implemented.md)         | Out-of-scope entry points, the Not Implemented notice, the main menu tree                    |
| [`12-messages-and-sounds.md`](12-messages-and-sounds.md) | Message model and catalogue, voice prompts, tones, sound rules                               |
| [`13-statechart.md`](13-statechart.md)                   | Statechart: regions, states, transition tables, cross-region rules                           |
| [`15-screen-catalogue.md`](15-screen-catalogue.md)       | Screen catalogue: every screen, panel, menu, prompt and message state                        |
| [`conformance.md`](conformance.md)                       | Requirement -> test -> status matrix                                                         |
| [`open-questions.md`](open-questions.md)                 | Questions the other files leave open, with their working defaults (OQ-501..OQ-899)           |

The numbering follows MonitorL15 so the files can be compared: 10 is the diagnostic ECG (MonitorL15:
12-lead ECG); there is no 14.

## Requirement format

Every testable behaviour has an ID `C3-<AREA>-<NNN>`:

| Area | Meaning                                     |
| ---- | ------------------------------------------- |
| CTL  | Controls, LEDs and layout                   |
| SCR  | Screen layout, components and rendering     |
| PWR  | Power, start-up, batteries, access codes    |
| SET  | Setup profile                               |
| ECG  | ECG monitoring                              |
| SPO  | SpO2 / pulse oximetry                       |
| NBP  | Non-invasive blood pressure                 |
| CO2  | Capnography                                 |
| ALM  | Alarm system (deferred) and technical texts |
| AED  | AED mode                                    |
| MAN  | Therapy panel and manual defibrillation     |
| CPR  | CPR metronome                               |
| SYN  | Synchronised cardioversion                  |
| PAC  | Pacing                                      |
| L12  | Diagnostic 12-lead ECG                      |
| TX   | Transmission of a 12-lead ECG               |
| OPT  | Out-of-scope entry points and the main menu |
| MSG  | Messages                                    |
| SND  | Sounds and voice prompts                    |

Rules (as for MonitorL15):

- IDs are never reused or renumbered. Retired requirements are marked `RETIRED` in place. Gaps
  in the numbering are rows merged while the specification was written.
- Open questions are `OQ-501` to `OQ-899`, so they never collide with those of MonitorL15.
- "Simulated" means the trainee sees the behaviour, but the server patient model or the
  instructor drives the physical cause.
- **Patient-side facts** (attachments, rhythm, vitals, capture threshold, CPR in progress) come
  from the server. **Device-side facts** (mode, menus, charge, pacer values, settings) are owned
  by the device statechart.
- Timings are nominal; tests use a fake clock and assert exact values.

## Parity with MonitorL15

Where MonitorC3 specifies each function MonitorL15 has today. The two devices differ in their own
ways: this specification decides, not the first device.

| MonitorL15 function                                | MonitorC3 counterpart                                                                                         | Covered by                                                                                                                                                                                                                                    |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Power, self-test, 30 s rule, start mode            | Power by On/Off, AED or Manual key, start-up sequence, new mission at every switch-on (03, C3-PWR)            | `e2e/journeys/monitor-c3-shell.spec.ts` (start-up, power-off prompt, shutdown); `devices/monitor-c3/src/machine/start-up.test.ts`, `machine/retention.test.ts`, `machine/power-off.test.ts`                                                   |
| Two battery wells, auxiliary power                 | Three module batteries, mains, power LED, remaining minutes (03, C3-PWR; 01 LEDs)                             | `e2e/journeys/monitor-c3-shell.spec.ts` (570 min, power LED); `e2e/journeys/control-panel-c3.spec.ts` (CC-05); `devices/monitor-c3/src/power/battery-model.test.ts`, `machine/batteries.test.ts`                                              |
| Home screen, vital areas, channels                 | Status/alarm line, five parameter fields, curve fields, message and softkey lines (02, C3-SCR)                | `e2e/journeys/monitor-c3-shell.spec.ts` (factory view, limits); `e2e/visual/monitor-c3-screens.spec.ts`; `devices/monitor-c3/src/screen/monitoring-view.test.tsx`                                                                             |
| Display mode key                                   | Monitor key held 3 s: dark and light palette (02)                                                             | `e2e/journeys/monitor-c3-shell.spec.ts` (palette toggle); `devices/monitor-c3/src/machine/hold-keys.test.ts`, `screen/palettes.test.tsx`                                                                                                      |
| ECG leads, LEAD and SIZE keys, QRS beep            | Auto lead `IIauto`/`DEauto`, curve context menu, QRS softkey menu (04, C3-ECG)                                | `e2e/journeys/monitor-c3-shell.spec.ts` (QRS tone menu); `devices/monitor-c3/src/machine/monitoring-ecg.test.ts`, `monitoring/ecg-leads.test.ts`, `monitoring/qrs-tone.test.ts`                                                               |
| SpO2, CO2                                          | SpO2/PR/pleth, CO2/RR/capnogram with context menus (04, C3-SPO, C3-CO2)                                       | `e2e/journeys/monitor-c3-shell.spec.ts` (sensors from the panel "Monitor"); `devices/monitor-c3/src/monitoring/spo2.test.ts`, `monitoring/co2.test.ts`, `machine/monitoring-spo2-co2.test.ts`                                                 |
| Area menus and channel dialog                      | Parameter and curve context menus by the jog dial (02, 04)                                                    | `e2e/journeys/monitor-c3-shell.spec.ts` (HR context menu); `devices/monitor-c3/src/monitoring/context-menus.test.ts`, `machine/context-menu.test.ts`                                                                                          |
| NIBP module, instructor failures                   | NIBP softkey user interface, intervals, instructor failures (04, C3-NBP)                                      | `e2e/journeys/monitor-c3-shell.spec.ts` (result, failure); `e2e/journeys/monitor-c3-therapy.spec.ts` (run record); `devices/monitor-c3/src/machine/nibp-measure.test.ts`, `machine/nibp-failure.test.ts`, `machine/nibp-interval.test.ts`     |
| Manual defibrillation, energy, charge, disarm      | Therapy panel, jog dial energy, `100`/`200` softkeys, charge bar, ready tone, internal discharge (07, C3-MAN) | `e2e/journeys/monitor-c3-therapy.spec.ts` (manual shock); `devices/monitor-c3/src/machine/manual-energy.test.ts`, `machine/manual-charge.test.ts`, `machine/manual-shock.test.ts`                                                             |
| CPR metronome                                      | Metronome softkey menu: adult/child, ratio or continuous, ventilation cues (07, C3-CPR)                       | `e2e/journeys/monitor-c3-therapy.spec.ts` (metronome with the manual shock); `devices/monitor-c3/src/machine/metronome-modes.test.ts`, `metronome/metronome-pattern.test.ts`                                                                  |
| AED protocol, advisory monitoring, special options | AED mode, 4 s analysis blocks, charging during analysis, preShock CPR, CPR timer, Autostart (06, C3-AED)      | `e2e/journeys/monitor-c3-therapy.spec.ts` (shockable and non-shockable cycle, voice prompts); `devices/monitor-c3/src/machine/aed-analysis.test.ts`, `machine/aed-charge.test.ts`, `machine/aed-cpr.test.ts`, `machine/aed-autostart.test.ts` |
| Manual access from AED                             | Manual key with the optional access code (03, 06)                                                             | `e2e/journeys/monitor-c3-shell.spec.ts` (aed-training profile); `devices/monitor-c3/src/machine/access-code.test.ts`                                                                                                                          |
| Sync mode                                          | `Sync` softkey menu: Async, Sync, Auto Sync (08, C3-SYN)                                                      | `e2e/journeys/monitor-c3-therapy.spec.ts` (Sync, Auto Sync with and without a QRS); `devices/monitor-c3/src/machine/sync-menu.test.ts`, `machine/sync-shock.test.ts`                                                                          |
| Pacer region and pacing view                       | Pacer panel, FIX/DEMAND, OVERDRIVE, pause, ECG loss in DEMAND, prompts (09, C3-PAC)                           | `e2e/journeys/monitor-c3-therapy.spec.ts` (DEMAND with capture, OVERDRIVE, pause, ECG loss); `devices/monitor-c3/src/machine/pacer-modes.test.ts`, `machine/pacer-pause.test.ts`, `machine/pacer-ecg-loss.test.ts`                            |
| "Not Implemented" panel                            | Not Implemented notice and the main menu tree (11, C3-OPT)                                                    | `e2e/journeys/monitor-c3-shell.spec.ts` (main menu, notice); `devices/monitor-c3/src/machine/not-implemented.test.ts`, `screen/notice.test.tsx`                                                                                               |
| Message catalogue and sounds                       | Message model, catalogue, voice prompts, tones (12, C3-MSG, C3-SND)                                           | `e2e/journeys/monitor-c3-therapy.spec.ts` (voice prompt files requested); `devices/monitor-c3/src/catalogue.test.ts`, `messages/message-model.test.ts`, `sound/tone-engine.test.ts`                                                           |
| Setup profile, built-in profiles, settings editor  | Setup profile with factory values, built-in profiles `factory`, `aed-training`, `als-training` (03, C3-SET)   | `e2e/journeys/monitor-c3-shell.spec.ts` (factory, aed-training); `devices/monitor-c3/src/setup-fields.test.ts`, `apps/web/src/control-panel/settings/settings-c3.test.tsx` (no journey runs the settings editor of MonitorC3)                 |
| 12-lead ECG, acquisition, report                   | 12-lead ECG preview, `Start`, patient dialog, analysis, `Print` to the shared 12-lead view (10, C3-L12)       | `e2e/journeys/twelve-lead.spec.ts` (12-lead ECG, `Print`, `Cont.`, run record); `e2e/visual/monitor-c3-ecg12.spec.ts`; `devices/monitor-c3/src/machine/ecg12-analysis.test.ts`                                                                |
