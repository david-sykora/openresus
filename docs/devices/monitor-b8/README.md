# MonitorB8 specification

MonitorB8 is the third simulated device of OpenResus and the first one without therapy: a bedside
patient monitor with a separate 19-inch touch display, modelled on the class of modular bedside
monitors. It monitors ECG, SpO2, NIBP, CO2 with the respiration rate and temperature, acquires a
12-lead ECG and has a full alarm system. It cannot defibrillate, pace or run an AED protocol.

Screen texts, menu labels and messages that the simulator shows are written verbatim in backticks;
every name follows `docs/standards/naming-and-legal.md`. Behaviour that this specification does not
cover gets the smallest reasonable and safe behaviour in the simulator and an entry with the status
`open` in [`open-questions.md`](open-questions.md). The `Source` column of the requirement tables
names the decision (`MD-n`), the open question (`OQ-n`), the requirement or the document that a row
rests on; `-` means that there is nothing to add.

The device art is `devices/monitor-b8/assets/device-front.svg` with its hotspot layout
`layout.svg`.

## Scope

The basics that MonitorL15 and MonitorC3 offer, as far as this monitor has them, plus its alarm
system:

- the display unit: touch screen, rotary knob, on/standby button, alarm light; mains only
- power: switch-on, welcome screen and self-test, standby and switch-off, mains loss
- the main screen: alarm area, information area, waveform area, upper and lower parameter
  windows, main menu bar, menu panels with focus
- ECG (leads, size, sweep speed, HR, beat tone, leads off), SpO2 (pleth, PR, pulse tone with
  pitch by saturation), NIBP (manual, cycling, STAT, cuff size, window with cuff pressure and
  interval bar, completed tone, instructor failures), CO2 (capnogram, EtCO2, respiration rate),
  temperature (numeric)
- the 12-lead analysis, shown in the shared 12-lead view of the device page
- the alarm system: limits, priorities, visual and audible signals, audio pause, the alarm setup
  menu, technical alarms
- the setup profile and the built-in profiles

Every other function of the monitor shows the Not Implemented notice
([11-not-implemented](11-not-implemented.md)): trends, invasive pressures, printing, patient
admission and discharge data, calculations, gases, networks and other patients, among others.

## Modelling decisions

The choices this specification rests on. Requirements cite them as `(MD-n)`.

| ID    | Decision                                                                                                                                                                                                                                                                                                                                                                                            |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MD-1  | One look: dark menu panels with flat tabs and `Alarms Setup` in the menu bar. No other look, menu variant or palette of the monitor class is modelled; a point that is not settled is an open question.                                                                                                                                                                                             |
| MD-2  | The display unit is the 19-inch variant without hard keys: touch screen, rotary knob, on/standby button with its power indicators, alarm light on top. The processing unit, module frame and patient module are not drawn; the monitor behaves as if the acquisition modules for ECG, SpO2, NIBP, CO2 and temperature are always present. Mains only: there is no battery and no battery indicator. |
| MD-3  | Not Implemented notice: every out-of-scope entry point shows the informational message `Not Implemented` in the alarm area for 3 s without running the real function; it is non-modal, plays no tone and a new trigger restarts the 3 s ([11-not-implemented](11-not-implemented.md)). This follows the convention of MonitorC3 (MD-3 there).                                                       |
| MD-4  | The alarm system is in scope. Factory alarm limits, colours and tone details that the specification does not settle are working defaults of open questions.                                                                                                                                                                                                                                         |
| MD-5  | Tones are synthesised from the tone table of [12-messages-and-sounds](12-messages-and-sounds.md). A tone whose definition is settled is `verified` (`docs/sounds.md`); every other tone stays `unsure` and silent, with an open question.                                                                                                                                                           |
| MD-6  | No therapy: the monitor has no pads, therapy cable, shock, pacing, synchronisation or AED, and sends no therapy device action. A session with this monitor offers only the scenarios that do not wait for therapy events (ADR 0023).                                                                                                                                                                |
| MD-7  | One care unit, adult: the factory profile is an adult intensive-care setup. Neonatal and paediatric patient types, other care-unit packages and their defaults are not modelled.                                                                                                                                                                                                                    |
| MD-8  | One screen page, the normal screen of the factory profile. Page selection, screen setup, split screen and minitrends show the Not Implemented notice.                                                                                                                                                                                                                                               |
| MD-9  | No patient data: admission, discharge, the patient name, the case and the patient demographics are out of scope. The information area shows the profile name and the time without a patient name; touching it shows the Not Implemented notice. Every switch-on starts with the values of the setup profile in force.                                                                               |
| MD-10 | Input: a touch acts on release; in the simulator a pointer press and release on the same screen element is a touch. The rotary knob moves the focus (clockwise = next) and a press of the knob selects the focused element.                                                                                                                                                                         |
| MD-11 | The screen is a logical surface of 1280 x 1024 px (the native resolution of the display), placed into the glass of the device art. All screen coordinates in this specification are logical px of that surface. Colours are tokens of the device theme.                                                                                                                                             |
| MD-12 | The respiration rate comes from CO2 only: the platform has no impedance respiration signal, so impedance respiration is out of scope. Temperature is a numeric only (`temperatureC`), from one probe (T1).                                                                                                                                                                                          |
| MD-13 | The 12-lead result is shown in the shared 12-lead view of the device page (ADR 0018), not as a replica of the monitor's own report. The device sends `twelveLeadAcquired` for every completed analysis.                                                                                                                                                                                             |
| MD-14 | NIBP measurements are simulated in the device like the other monitors; failures come only from the instructor (next NIBP failure condition).                                                                                                                                                                                                                                                        |
| MD-15 | English screen texts are the reference; the Czech and the Ukrainian catalogues follow. The screen language follows the language of the setup profile.                                                                                                                                                                                                                                               |
| MD-16 | The monitor has no arrhythmia algorithm. It derives the arrhythmia alarms `Asystole`, `V Fib/V Tach` and `V Tach` from the rhythm of the server patient snapshot (generator and ventricular rate), not from its own analysis of the ECG ([05-alarms](05-alarms.md), OQ-1220).                                                                                                                       |

## Files

| File                                                     | Content                                                                                    |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| [`01-controls.md`](01-controls.md)                       | Display unit, touch, rotary knob, on/standby button, power indicators, alarm light, layout |
| [`02-screen.md`](02-screen.md)                           | 1280 x 1024 screen, regions, parameter windows, menu bar, menu panels, focus, colours      |
| [`03-power-and-setup.md`](03-power-and-setup.md)         | Power, welcome screen, self-test, standby, mains loss, setup profile, factory values       |
| [`04-monitoring.md`](04-monitoring.md)                   | ECG, SpO2, NIBP, CO2 and respiration rate, temperature, their menus and tones              |
| [`05-alarms.md`](05-alarms.md)                           | Alarm system: limits, priorities, signals, audio pause, alarm setup, technical alarms      |
| [`10-twelve-lead.md`](10-twelve-lead.md)                 | 12-lead analysis and the shared 12-lead view                                               |
| [`11-not-implemented.md`](11-not-implemented.md)         | Out-of-scope entry points, the Not Implemented notice, the menu tree                       |
| [`12-messages-and-sounds.md`](12-messages-and-sounds.md) | Message catalogue, tones, sound rules                                                      |
| [`conformance.md`](conformance.md)                       | Requirement -> test -> status matrix                                                       |
| [`open-questions.md`](open-questions.md)                 | Behaviour the specification does not settle, with working defaults (OQ-1001..OQ-1499)      |

The numbering follows MonitorL15 and MonitorC3 so the files can be compared; the therapy chapters
(06 to 09) do not exist for a monitor without therapy.

## Requirement format

Every testable behaviour has an ID `B8-<AREA>-<NNN>`:

| Area | Meaning                                             |
| ---- | --------------------------------------------------- |
| CTL  | Controls, touch, rotary knob, indicators and layout |
| SCR  | Screen layout, components, menus and rendering      |
| PWR  | Power, start-up, standby, mains                     |
| SET  | Setup profile                                       |
| ECG  | ECG monitoring                                      |
| SPO  | SpO2 / pulse oximetry                               |
| NBP  | Non-invasive blood pressure                         |
| CO2  | Capnography and respiration rate                    |
| TMP  | Temperature                                         |
| ALM  | Alarm system                                        |
| L12  | 12-lead analysis                                    |
| OPT  | Out-of-scope entry points and the menu tree         |
| MSG  | Messages                                            |
| SND  | Sounds                                              |

Number ranges of the setup requirements by file: `B8-SET-001..099` in 03, `B8-SET-100..199` in
04, `B8-SET-200..299` in 05, `B8-SET-300..349` in 12, `B8-SET-350..379` in 10.

Open questions are `OQ-1001` to `OQ-1499`, so they never collide with those of the other
monitors: 01 uses 1001..1039, 02 1040..1099, 03 1100..1139, 04 1140..1219, 05 1220..1299,
10 1300..1319, 11 1320..1339, 12 1340..1399, this README 1400..1419, and details of the
implementation 1420 and up.

Rules (as for MonitorL15 and MonitorC3):

- IDs are never reused or renumbered. Retired requirements are marked `RETIRED` in place.
- "Simulated" means the trainee sees the behaviour, but the server patient model or the
  instructor drives the physical cause.
- **Patient-side facts** (attachments, rhythm, vitals) come from the server. **Device-side facts**
  (power, menus, settings, alarm state, NIBP measurement) are owned by the device statechart.
- Timings are nominal; tests use a fake clock and assert exact values.

## Parity with the other monitors

| Function of MonitorL15 and MonitorC3         | MonitorB8 counterpart                                                    | Covered by                                                                                                                                                                                                                                                                                                                                                                               |
| -------------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Power, self-test, start-up                   | On/standby button, welcome screen, self-test (03)                        | `e2e/journeys/monitor-b8-power.spec.ts` (realistic start, Powering Down, switch-off); `e2e/journeys/monitor-b8-shell.spec.ts`; `e2e/visual/monitor-b8-power.spec.ts`; `devices/monitor-b8/src/machine/power.test.ts`, `devices/monitor-b8/src/machine/power-alarms.test.ts`                                                                                                              |
| Batteries, auxiliary power                   | Mains only; mains loss as an instructor condition (03)                   | `e2e/journeys/monitor-b8-power.spec.ts` (mains off and on from the panel "Monitor"); `e2e/visual/monitor-b8-power.spec.ts` (`noPower`, `powerFail`); `devices/monitor-b8/src/machine/power.test.ts`, `devices/monitor-b8/src/front-panel/FrontPanel.test.tsx`                                                                                                                            |
| Home screen, vital areas, channels           | Alarm and information areas, waveforms, parameter windows, menu bar (02) | `e2e/journeys/monitor-b8-screens.spec.ts`; `e2e/visual/monitor-b8-screens.spec.ts`; `devices/monitor-b8/src/screen/main-screen.test.tsx`, `devices/monitor-b8/src/screen/windows.test.ts`, `devices/monitor-b8/src/screen/layout.test.ts`                                                                                                                                                |
| ECG leads, size, QRS beep                    | ECG menu, lead labels, size, sweep, beat tone (04)                       | `e2e/journeys/monitor-b8-monitoring.spec.ts`; `e2e/visual/monitor-b8-screens.spec.ts` (`ecg-menu`, `monitoring-leads-off`); `devices/monitor-b8/src/monitoring/ecg-leads.test.ts`, `devices/monitor-b8/src/monitoring/beat-tone.test.ts`, `devices/monitor-b8/src/menus/ecg-menu.test.ts`                                                                                                |
| SpO2, CO2                                    | SpO2/PR/pleth with pitch, CO2/RR/capnogram (04)                          | `e2e/journeys/monitor-b8-monitoring.spec.ts` (sensors from the panel "Monitor"); `e2e/visual/monitor-b8-screens.spec.ts` (`spo2-menu`, `monitoring-all-sensors`); `e2e/visual/monitor-b8-menus.spec.ts` (`co2-menu`); `devices/monitor-b8/src/monitoring/spo2-channel.test.ts`, `devices/monitor-b8/src/monitoring/co2-channel.test.ts`                                                  |
| NIBP, instructor failures                    | NIBP window and menu, manual, cycling, STAT, failures (04)               | `e2e/journeys/monitor-b8-monitoring.spec.ts` (result, failure, cycling, STAT; run record); `e2e/visual/monitor-b8-screens.spec.ts` (`nibp-*`); `devices/monitor-b8/src/nibp/nibp-measure.test.ts`, `devices/monitor-b8/src/nibp/nibp-failure.test.ts`, `devices/monitor-b8/src/machine/nibp-commands.test.ts`                                                                            |
| Temperature (MonitorL15 backlog)             | Temperature numeric (04)                                                 | `e2e/journeys/monitor-b8-monitoring.spec.ts`; `e2e/visual/monitor-b8-menus.spec.ts` (`temperature-menu`); `devices/monitor-b8/src/monitoring/temperature-channel.test.ts`, `devices/monitor-b8/src/machine/monitoring-temperature.test.ts`                                                                                                                                               |
| Alarm system (deferred on both)              | Full alarm system (05)                                                   | `e2e/journeys/monitor-b8-alarms.spec.ts`; `e2e/visual/monitor-b8-alarms.spec.ts`, `e2e/visual/monitor-b8-menus.spec.ts` (`alarms-setup-*`, `ecg-hr-pr-alarms`, `spo2-alarms`); `devices/monitor-b8/src/alarm/alarm-machine.test.ts`, `devices/monitor-b8/src/alarm/audio-pause-key.test.ts`, `devices/monitor-b8/src/alarm/alarm-limits.test.ts`                                         |
| Area menus, context menus, main menu         | Menu panels from the menu bar and the parameter windows (02, 04, 05)     | `e2e/journeys/monitor-b8-menus.spec.ts`; `e2e/visual/monitor-b8-menus.spec.ts`; `devices/monitor-b8/src/menus/panel-reducer.test.ts`, `devices/monitor-b8/src/machine/panel.test.ts`, `devices/monitor-b8/src/input/focus.test.ts`                                                                                                                                                       |
| Not Implemented panel or notice              | Not Implemented notice in the alarm area (11)                            | `e2e/journeys/monitor-b8-screens.spec.ts`, `e2e/journeys/monitor-b8-menus.spec.ts`; `e2e/visual/monitor-b8-screens.spec.ts` (`main-notice`); `devices/monitor-b8/src/machine/not-implemented.test.ts`, `devices/monitor-b8/src/menus/alarm-notice-entries.test.ts`                                                                                                                       |
| Messages and sounds                          | Message catalogue, tones (12)                                            | `devices/monitor-b8/src/messages/message-model.test.ts`, `devices/monitor-b8/src/catalogue.test.ts`, `devices/monitor-b8/src/sound/tone-engine.test.ts`, `devices/monitor-b8/src/sound/sound-status.test.ts`, `devices/monitor-b8/src/machine/silent-actions.test.ts`; the sound status list is `docs/sounds.md`                                                                         |
| Setup profile, built-in profiles             | Setup profile, built-in profiles (03)                                    | `e2e/journeys/monitor-b8-shell.spec.ts` (profile names, settings editor, applied profile); `devices/monitor-b8/src/setup-fields.test.ts`, `devices/monitor-b8/src/machine/setup-profile.test.ts`, `apps/web/src/control-panel/settings/settings-b8.test.tsx`, `apps/web/src/control-panel/settings/field-schema.test.ts`, `apps/web/src/control-panel/preparation/profile-names.test.ts` |
| 12-lead ECG and the shared view              | 12-lead analysis and the shared view (10)                                | `e2e/journeys/monitor-b8-twelve-lead.spec.ts`; `e2e/visual/monitor-b8-twelve-lead.spec.ts`; `devices/monitor-b8/src/twelve-lead/acquisition.test.ts`, `devices/monitor-b8/src/machine/twelve-lead-region.test.ts`, `devices/monitor-b8/src/machine/twelve-lead-leaving.test.ts`                                                                                                          |
| Defibrillation, AED, sync, pacing, metronome | none: not a function of this monitor (MD-6)                              | none: no therapy to cover                                                                                                                                                                                                                                                                                                                                                                |
