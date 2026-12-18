# MonitorD3 specification

MonitorD3 is the fourth simulated device of OpenResus and its third monitor/defibrillator. It models
a compact monitor/defibrillator class: one housing with a 7-inch screen, three soft keys, a
navigation knob, a mode knob that also switches the device on and off, and a therapy column with
energy keys, Charge and Shock. It monitors ECG, SpO2, NIBP and CO2, and it offers manual
defibrillation, synchronised cardioversion, an AED mode with voice prompts, non-invasive pacing and
a full alarm system.

Screen texts, menu labels, messages and voice prompts that the simulator shows or plays are written
in backticks with their exact casing, voice prompts in double quotes. The rhythm analysis of the AED
mode is called the "shock advisory analysis (SAA)".

Work only from this specification. Where it is silent, implement the smallest reasonable and safe
behaviour and add an entry with the status `open` to [`open-questions.md`](open-questions.md).

## Device art

The device art is `devices/monitor-d3/assets/device-front.svg`, a vector drawing of the front face,
with its hotspot layout `devices/monitor-d3/assets/layout.svg` (its element IDs are the contract
with the code, [01-controls](01-controls.md)). Its geometry is given in "Art geometry" of 01.

## Scope

MonitorD3 has the same scope and fidelity as MonitorL15 and MonitorC3: monitoring, manual
defibrillation, synchronised cardioversion, the AED mode and pacing, on the shared therapy model. It
adds a full alarm system built from `@openresus/device-sdk/alarms` (ADR 0024) like MonitorB8; the
alarm state stays on the device and sends no device action.

Sounds: a tone with a settled definition is `verified` and plays; a tone without one is `unsure`,
silent and has an open question. Every voice prompt is specified, `unsure` and silent, because no
audio file exists; its text appears on the screen.

In scope, in the modelled variant (MD-2):

- the front face: mode knob, navigation knob, front keys, three soft keys, energy keys, Charge,
  Shock, alarm lamp and the status window with its indicators
- power: switch-on by the mode knob, fast start-up with lamp test, switch-off delay, one battery and
  mains, low and depleted battery, restart after a loss of power
- the screen: top row with patient category, date and time, alarm status, physiological and
  technical alarm areas and battery; waveform rows; parameter column; therapy and pacer windows;
  bottom row with runtime, prompt area and soft-key labels; menus with focus; high-contrast mode
- ECG (pads, 3-lead and 5-lead cable, lead, gain, filters, QRS tone), SpO2 with PR and pulse tone,
  NIBP (manual, interval, STAT, instructor failures), CO2 with EtCO2, FiCO2 and `awRR`
- manual defibrillation, the contact impedance indicator, synchronised cardioversion (local source),
  the AED mode with analysis, shock series, CPR status, CPR metronome and voice prompts (silent,
  text on screen), demand and fixed pacing with 4:1
- the alarm system, event marking, the setup profile and the built-in profiles

Every other function of the device shows the Not Implemented notice (MD-18,
[11-not-implemented](11-not-implemented.md)): trends, freeze, review, archives, data export,
recording, network, the configuration mode, user test, patient demographics, voice recording, remote
sync, the CPR sensor, impedance respiration, among others.

## Modelling decisions

The choices that shape the model. One without a definition of its own has an open question with the
choice as its working default. Requirements cite them as `(MD-n)`.

| ID    | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MD-1  | One consistent device is modelled. Behaviour, layout, colours, fonts, soft-key labels and screen texts are those this specification gives; where it is silent, an entry of [`open-questions.md`](open-questions.md) holds the working default.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| MD-2  | The modelled variant: the mode knob has the `Pacer` position; the first key of the key row is `NIBP` (not a record key); the SpO2, NIBP and CO2 options are fitted; the thermal recorder is fitted but not implemented (no key, every record entry point shows the Not Implemented notice); no CPR sensor, no remote-sync cable, no network. One battery. The real ECG cable may be 3-lead or 5-lead (setup, 04).                                                                                                                                                                                                                                                                                                                                         |
| MD-3  | The screen is a logical surface of 800 x 480 px, the resolution of the 7-inch panel; every position in this specification is in logical px of that surface. It is drawn with one scale per axis into a glass of about 1.76 : 1 (OQ-2011), so a logical px is 1.058 times as wide as it is high on the stage; 5.25 px per mm (152.4 mm wide panel) for sweep speeds. The art shows the front face from the alarm lamp down to the base with the shell crease, the base skirt and the speaker grille; the carry handle, the paddle tray, the side connectors, the therapy port and the recorder are not drawn. The front face is the stage (1301.20 x 1080 stage px, ADR 0026), scaled uniformly into the viewport. Colours are tokens of the device theme. |
| MD-4  | The mode knob is the only power control (there is no power key). Its positions in clockwise order are `manual`, `monitor`, `off`, `pacer`, `aed`. From `off`, any other position switches the device on and it starts in that mode. Turning it to `off` starts a 10 s switch-off delay with the shutdown countdown; at its end the device is off. A pointer press on a position label moves the knob straight there, a rotate gesture moves it one detent; positions in between are passed without effect; leaving `off` within the delay cancels the switch-off (OQ-2002).                                                                                                                                                                               |
| MD-5  | Start-up is the fast start-up: the device shows its splash and is ready 2 s after the knob turn. When the main screen appears, `tone-startup` sounds and the alarm lamp lights yellow, then red, then goes off (OQ-2004). The cold start is not simulated. The power-on auto test always passes silently (OQ-2014). Switched on into `manual` or `aed`, the alarm system is off when the lamp test ends; into `monitor` or `pacer` it is active.                                                                                                                                                                                                                                                                                                          |
| MD-6  | Every switch-on starts a new mission with the setup profile in force (a pending profile applies now): runtime `00:00`, shock counter 0, NIBP results and marked events cleared. After a loss of all power while the knob is not at `off`, the device restarts by itself in the knob's mode when power returns; within 60 s it keeps the latest settings, later (also between 60 s and 120 s) it uses the setup profile; a restart is always a new mission (OQ-2003).                                                                                                                                                                                                                                                                                      |
| MD-7  | Patient categories `Adu` and `Ped` are modelled, factory `Adu`; `Neo` is not offered in any mode (OQ-2001). The category is changed on the screen with the navigation knob; a change sets the default energy of the category (MD-10) and the default alarm limits of the category (05).                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| MD-8  | Power: one battery slot (`slot1`: a charge of 0-100 % or `absent`) and mains, both instructor conditions with setup-profile defaults. The simulator neither drains nor charges the battery. The battery symbol has five fill levels (03); `Low Battery` at 10 % or less and the depleted dialog at 2 % or less while mains is off, with the automatic switch-off about 3 min later (OQ-2005); without battery and mains the device has no power. Battery errors and battery ageing are not simulated.                                                                                                                                                                                                                                                     |
| MD-9  | Therapy electrodes are pads only. The patient attachment `pads` says whether pads are on the patient; the instructor condition `therapyCable` says whether the pads cable is plugged into the therapy port (`true`) or not (`false`); when the instructor never set it, the setup profile's `simulation.therapyCable` applies. The ECG source label is `Pads`. External paddles (with their paediatric plates and their Energy, Charge and Shock keys) and internal paddles are not simulated: they are not drawn, the `Paddles` ECG source and paddle-only messages never appear, and the front Shock key is always the shock key.                                                                                                                       |
| MD-10 | Energies (external): 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 30, 50, 70, 100, 150, 170, 200, 300, 360 J; the `-` and `+` energy keys step through this list up to the maximum 360 J. Default energy `Adu` 200 J, `Ped` 50 J. The protocol minimum of `defibrillate.energyJ` is 1 J, so 1 J is reachable and reported; the list is the model's `shockEnergiesJ` limit, so the server still refuses 1 J from the other models.                                                                                                                                                                                                                                                                                                                               |
| MD-11 | Charge, charge done, disarm and auto disarm are device-side (07); the charge time follows the table of 07. A stored charge is removed internally when the mode knob leaves the mode that charged; no shock is delivered and no `Charge Removed` text appears in the new mode (OQ-2006).                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| MD-12 | The AED analysis uses the shared decision of `@openresus/device-sdk/shock-advisory` with its default settings on the server patient's rhythm, like MonitorL15 and MonitorC3, and the instructor's forced decision (`setNextAnalysisOverride`: `shock`, `noShock` or `auto`, consumed by the next decision). The device sends `analysisStarted` and `analysisDecided`. Rhythm criteria of its own are not modelled (OQ-2007).                                                                                                                                                                                                                                                                                                                              |
| MD-13 | No shock physiology on the device: a delivered shock sends `defibrillate` (selected energy, `synchronized`, shock number) and the server applies the outcome the instructor armed. The device shows and reports the selected energy as delivered (OQ-2013).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| MD-14 | Pacing capture comes from the server (`flags.pacingCaptured`). `pacingChanged` carries the device facts: demand mode = `demand`, fixed mode = `nonDemand`, the 4:1 key held = `paused: true` with `pauseKind: "quarterRate"`, `Stop Pacing` = `on: false`; rate 30-210 ppm and output 0-200 mA are the model's action limits; there is no overdrive.                                                                                                                                                                                                                                                                                                                                                                                                      |
| MD-15 | The contact impedance indicator is fed by the setup field `simulation.padImpedanceOhm` (factory 80 Ω): green below 150 Ω, yellow 150-300 Ω, red above 300 Ω or with the pads off (value `---`), all dots off with the pads cable off; a shock above 300 Ω is not delivered and shows `Impedance Too High, Shock Not Delivered` (OQ-2008). The indicator is off in the factory profile.                                                                                                                                                                                                                                                                                                                                                                    |
| MD-16 | Impedance respiration is not implemented: the platform has no respiration impedance signal. The respiration rate comes from CO2 only (`awRR`); the parameter column shows the CO2 block where the Resp block would be; the Resp waveform, parameter, menu and its alarms never appear (OQ-2010).                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| MD-17 | The alarm system is in scope with `@openresus/device-sdk/alarms`; alarm state is device-side and sends no action. 05 specifies the alarms, 12 their tones. Entering `Manual Defib` and every exit from synchronised cardioversion switch the alarms off with `Alarm Off`, `Enter Sync` switches them on again (05); the AED mode pauses the physiological alarms. The device has an arrhythmia analysis; the simulator derives the arrhythmia alarms from the rhythm and the rate of the server patient snapshot (generator and ventricular rate), like MonitorB8 (MD-16 there), not from its own ECG analysis; 05 decides which alarms are derived.                                                                                                      |
| MD-18 | Not Implemented notice: every out-of-scope entry point shows `Not Implemented` in the prompt area of the bottom row for 3 s without running the real function; it is non-modal, plays no tone of its own (the triggering press plays the key tone, 12), sends no action and logs nothing, and a new trigger restarts the 3 s. While it shows, it replaces the prompt-area text; afterwards the prompt area shows its own content again. A key that is inactive in the current mode and a blank soft key do nothing and show no notice. This is the convention of MonitorC3 (MD-3 there) in the place of this screen.                                                                                                                                      |
| MD-19 | Event marking is in scope: the device sends `eventMarked` (one of the allowed actions of the model). In Monitor, Manual Defib and Pacer mode the Event key opens the `Mark Event` menu; in AED mode it marks event A `Generic` directly. Events A to F carry the factory names; G and H (custom events) are not offered (OQ-2009). The `eventKey` is the lower-case English factory name: `generic`, `adrenalin`, `lidocaine`, `atropine`, `nitroglycerin`, `morphine`. The event name and time show in the prompt area for 5 s.                                                                                                                                                                                                                          |
| MD-20 | Voice prompts are specified with an id, an English wording, a trigger and a nominal length, and are `unsure` and silent; each has an open question in 12. A silent prompt keeps its place and length in the voice queue, so the AED timing does not move. The prompt text is shown on the screen where the device shows it (the AED window). The voice-volume soft key changes the voice volume setting only.                                                                                                                                                                                                                                                                                                                                             |
| MD-21 | Tones: a `verified` tone plays; an `unsure` tone is silent with an open question. The key tone sounds for every key press and knob step that has an effect, a press that only shows the Not Implemented notice included, at the key volume of the setup profile; the Shock key and the mode knob play no key tone (01, OQ-2032, OQ-2350).                                                                                                                                                                                                                                                                                                                                                                                                                 |
| MD-22 | The CPR metronome runs in the CPR status of the AED mode (after a shock series, after `No Shock Advised!` with the CPR action, and in an initial CPR time) when the setup's metronome is on: 110 /min, with the compression/ventilation pattern of the category (30:2 `Adu`, 15:2 `Ped`, or compressions only) and the device action `cprMetronome`. The modelled variant has no `CPR` soft key in Manual Defib mode, so there is no metronome outside the AED mode (OQ-2012).                                                                                                                                                                                                                                                                            |
| MD-23 | High-contrast mode is in scope: `High Contrast` in the main menu and as an AED soft key switches the whole screen to the high-contrast palette (white background, black text and traces); it stays when the mode changes; every switch-on starts with the setup profile's value.                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| MD-24 | No 12-lead: the device has none and never sends `twelveLeadAcquired` or `reportTransmitted`. Scenarios that wait for a 12-lead acquisition are not offered with this model (ADR 0023 mechanism), as MonitorB8 does for therapy scenarios.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| MD-25 | NIBP measurements are simulated in the device like the other monitors; failures come only from the instructor (next NIBP failure, fail now). The NIBP key starts and stops a measurement.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| MD-26 | Setup: the device has one setup profile (groups in "Shared vocabulary"). Built-in profiles: `factory` (the factory configuration), `als-training` (mandatory: the control panel offers it as the default profile of every model) and `aed-training` (manual therapy access by password, for AED practice). The configuration mode is not simulated (MD-27); its settings come from the profile.                                                                                                                                                                                                                                                                                                                                                           |
| MD-27 | Not implemented (11): configuration mode, user test and its history, the daily and weekly auto tests, review, trends, freeze, archives, data export and import, recording, network, patient demographics, voice recording, remote sync, the CPR sensor and its filter, impedance respiration and the custom events.                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| MD-28 | English screen texts are the reference; the Czech and the Ukrainian catalogues follow. The screen language follows `general.language` of the setup profile.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

## Files

| File                                                     | Content                                                                                        | Requirements                                        |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| [`01-controls.md`](01-controls.md)                       | Front face, keys, knobs, soft keys, indicators, layout element IDs, key matrix, event marking  | 68 (CTL 56, EVT 12)                                 |
| [`02-screen.md`](02-screen.md)                           | 800 x 480 screen, regions, components, menus and focus, palettes, high-contrast mode, fonts    | 127 (SCR)                                           |
| [`03-power-and-setup.md`](03-power-and-setup.md)         | Mode knob power, start-up, switch-off, battery, mains, retention, access, setup profile        | 92 (PWR 58, SET 34)                                 |
| [`04-monitoring.md`](04-monitoring.md)                   | ECG, SpO2 and PR, NIBP, CO2 and `awRR`, their menus and tones                                  | 170 (ECG 69, SPO 16, NBP 35, CO2 19, SET 31)        |
| [`05-alarms.md`](05-alarms.md)                           | Alarm system: limits, priorities, lamp, tones, Alarm Pause, alarm off, setup, technical alarms | 185 (ALM 163, SET 22)                               |
| [`06-aed.md`](06-aed.md)                                 | AED mode: window, analysis, auto charge, shock series, CPR status, prompts                     | 104 (AED 90, SET 14)                                |
| [`07-manual-therapy.md`](07-manual-therapy.md)           | Manual defibrillation, energy, charge, shock, disarm, impedance indicator, CPR metronome       | 83 (MAN 61, CPR 11, SET 11)                         |
| [`08-sync.md`](08-sync.md)                               | Synchronised cardioversion                                                                     | 24 (SYN 22, SET 2)                                  |
| [`09-pacing.md`](09-pacing.md)                           | Non-invasive pacing: demand, fixed, 4:1, pacer window                                          | 63 (PAC 58, SET 5)                                  |
| [`11-not-implemented.md`](11-not-implemented.md)         | Out-of-scope entry points, the Not Implemented notice, the menu tree                           | 55 (OPT)                                            |
| [`12-messages-and-sounds.md`](12-messages-and-sounds.md) | Message catalogue, tones, voice prompts, sound rules                                           | 50 (MSG 20, SND 29, SET 1)                          |
| [`conformance.md`](conformance.md)                       | Requirement -> test -> status matrix                                                           | all 1021 requirements                               |
| [`open-questions.md`](open-questions.md)                 | Behaviour without a definition of its own, with its working default                            | 330 entries (OQ-2001..OQ-2394 and OQ-2400..OQ-2493) |

Requirement counts: 1021 requirements in total, 120 of them setup rows (`D3-SET`).

The numbering follows the other monitors so the files can be compared. There is no 10: the device
has no 12-lead ECG (MD-24). As for MonitorB8 there is no 13 (statechart) and no 15 (screen
catalogue): each chapter carries its own transitions, and the screens are specified where they are
used.

## Requirement format

Every testable behaviour has an ID `D3-<AREA>-<NNN>`. Each area is written in one file only, except
`SET`:

| Area | Meaning                                                        | File |
| ---- | -------------------------------------------------------------- | ---- |
| CTL  | Controls, knobs, soft keys, indicators, layout                 | 01   |
| EVT  | Event key and event marking                                    | 01   |
| SCR  | Screen layout, components, menus, palettes, rendering          | 02   |
| PWR  | Power, start-up, switch-off, battery, mains, access, retention | 03   |
| SET  | Setup profile fields (ranges below)                            | all  |
| ECG  | ECG monitoring                                                 | 04   |
| SPO  | SpO2, PR and pulse tone                                        | 04   |
| NBP  | Non-invasive blood pressure                                    | 04   |
| CO2  | Capnography and `awRR`                                         | 04   |
| ALM  | Alarm system                                                   | 05   |
| AED  | AED mode                                                       | 06   |
| MAN  | Manual defibrillation, charge, shock, impedance indicator      | 07   |
| CPR  | CPR metronome                                                  | 07   |
| SYN  | Synchronised cardioversion                                     | 08   |
| PAC  | Pacing                                                         | 09   |
| OPT  | Out-of-scope entry points and the menu tree                    | 11   |
| MSG  | Messages                                                       | 12   |
| SND  | Sounds and voice prompts                                       | 12   |

Requirement tables use the form `| ID | Behaviour | Source |`, one testable behaviour per row.
Transition rows have IDs of two capital letters and two digits, never in the requirement-ID shape:
01 `KN`, 02 `MN`, 03 `PW`, 04 `EC`, `NB`, 05 `AL`, `AP`, 06 `AE`, 07 `MA`, `CP`, 08 `SY`, 09 `PA`.

Setup requirements by file: `D3-SET-001..099` in 03, `D3-SET-100..199` in 04, `D3-SET-200..299` in
05, `D3-SET-300..349` in 12, `D3-SET-400..449` in 06, `D3-SET-450..489` in 07, `D3-SET-490..499` in
08, `D3-SET-500..549` in 09. A field's SET row lives in the file that owns its behaviour, whatever
its profile group (for example `simulation.padImpedanceOhm` is in 07).

Open questions are `OQ-2001` to `OQ-2399` for the specification, so they never collide with those of
the other monitors: this README 2001..2029, 01 2030..2059, 02 2060..2109, 03 2110..2149, 04
2150..2199, 05 2200..2249, 06 2250..2289, 07 2290..2309, 08 2310..2319, 09 2320..2349, 11
2350..2369, 12 2370..2399. 2400..2499 are
further questions of any chapter, overflow 2700..2799.

Rules (as for the other monitors):

- IDs are never reused or renumbered. Retired requirements are marked `RETIRED` in place.
- "Simulated" means the trainee sees the behaviour, but the server patient model or the instructor
  drives the physical cause.
- **Patient-side facts** (attachments, rhythm, vitals, CPR in progress, pacing capture) come from
  the server. **Device-side facts** (power, mode, menus, settings, charge, pacer values, alarm
  state, NIBP measurement) are owned by the device statechart.
- A working default cites its open question (`OQ-nnnn`), and the tests of that requirement name the
  OQ.
- Timings are nominal; tests use a fake clock and assert exact values.

## Shared vocabulary

Every chapter uses these names. A chapter that needs a new name defines it in its own file and lists
it in its final section.

### Screen regions

Geometry in logical px, both ends inclusive (x from the left, y from the top). 02 owns these numbers
(D3-SCR-006 to D3-SCR-053) and every element inside a region; this table repeats them.

| Region               | Name in code    | Geometry (x, y)                             | Content                                                                                                                                                          |
| -------------------- | --------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Top row              | `topRow`        | 0..799, 0..44 (separator y 45..46)          | the five regions below                                                                                                                                           |
| Patient info         | `patientInfo`   | 0..227, 0..44                               | patient category (`Adu`, `Ped`, focusable), paced symbol, date and time                                                                                          |
| Alarm status         | `alarmStatus`   | 228..271, 0..44                             | alarm status symbol (alarm paused, alarm off, audio off, alarm reset)                                                                                            |
| Physiological alarms | `physAlarmArea` | 272..519, 0..44                             | physiological alarm messages (cycling), `Alarm Off`, remaining pause time                                                                                        |
| Technical alarms     | `techAlarmArea` | 520..743, 0..44                             | technical alarm and prompt messages (cycling)                                                                                                                    |
| Battery              | `battery`       | 744..799, 0..44                             | battery symbol                                                                                                                                                   |
| Waveform area        | `waveArea`      | 0..533, 47..424                             | waveform rows `wave1` (always ECG1), `wave2`, `wave3`                                                                                                            |
| Parameter column     | `paramColumn`   | 535..799, 47..424 (separator x 534)         | parameter blocks `ecgBlock`, `spo2Block` + `prBlock`, `co2Block`, `nibpBlock`                                                                                    |
| Therapy window       | `therapyWindow` | 0..799, 163..328; 259..424 without aux row  | Manual Defib and AED only: `therapyMode` (x 0..199), `therapyPrompt` (x 200..589), right column x 590..799 (`impedance`, `syncLabel`, `energyLine`, `shockLine`) |
| Auxiliary row        | `auxRow`        | 0..799, 330..424                            | Manual Defib and AED with `Monitor Para.` not `Off`: `auxWave` (x 0..533) and `auxBlock` (x 535..799); with `Off` there is no auxiliary row                      |
| Pacer window         | `pacerWindow`   | 0..799, 307..424                            | Pacer only: `pacerMode` (x 0..259), `pacerStatus` (x 0..532, centred on x 266), `pacerRate` (x 520..659), `pacerOutput` (x 660..799)                             |
| Bottom row           | `bottomRow`     | 0..799, 426..479 (separator y 425 per mode) | the regions below                                                                                                                                                |
| Runtime              | `runtime`       | 0..114, 426..479                            | time since switch-on, large digits (`00:42`)                                                                                                                     |
| Prompt area          | `promptArea`    | 115..458, 426..479                          | prompts (`CO2 Zeroing`, `Learning ECG`), marked event, the Not Implemented notice (MD-18); one text at a time by the precedence of 12 (D3-MSG-004)               |
| Soft-key labels      | `softLabel1..3` | 464..565, 579..680, 694..795; y 431..476    | labels of the soft keys `soft1..soft3`; a blank label is an inactive key                                                                                         |

Layouts per mode (02 D3-SCR-013 to D3-SCR-019):

- **Monitor** has three waveform rows (y 47..175, 176..305, 306..424) and the full parameter column
  (`ecgBlock` y 47..139, `spo2Block`/`prBlock` 141..234, `co2Block` 236..328, `nibpBlock` 330..424).
- **Manual Defib** and **AED** show `wave1` with `ecgBlock` (y 47..161), the therapy window (y
  163..328) and the auxiliary row (y 330..424). With `Monitor Para.` `Off` (the factory value) there
  is no auxiliary row, `wave1` and `ecgBlock` take y 47..257 and the therapy window y 259..424.
- **Pacer** shows `wave1` and `wave2` (y 47..175, 176..305) with their blocks above the pacer window
  (y 307..424).
- A **menu panel** or a **dialog** covers x 0..799, y 191..424. The top row, the first ECG row and
  the bottom row stay visible, and in Manual Defib mode the therapy window is hidden while it is
  open (02).

### Controls

| Control                     | ID                        | Notes                                                                                 |
| --------------------------- | ------------------------- | ------------------------------------------------------------------------------------- |
| Lead Select key (left edge) | `lead`                    | lead of the first ECG waveform; inactive in AED                                       |
| Gain key (left edge)        | `gain`                    | size of the first ECG waveform                                                        |
| NIBP key                    | `nibp`                    | starts and stops a NIBP measurement; inactive in AED                                  |
| Alarm Pause key             | `alarmPause`              | pause, reactivate or switch off alarms (05); inactive in AED                          |
| Event key                   | `event`                   | event marking (MD-19, 01)                                                             |
| Menu key                    | `menu`                    | opens the main menu; inactive in AED                                                  |
| Navigation knob             | `navKnob`                 | events `rotateCw`, `rotateCcw`, `press`; moves the focus and changes a selected field |
| Mode knob                   | `modeKnob`                | positions `manual`, `monitor`, `off`, `pacer`, `aed` (clockwise, MD-4)                |
| Energy keys                 | `energyDown`, `energyUp`  | the `-` and `+` keys under `Energy Select`                                            |
| Charge key                  | `charge`                  | `2 Charge`, yellow; Manual Defib only (inactive in Monitor, Pacer and AED)            |
| Shock key                   | `shock`                   | `3 Shock`, orange; held for a synchronised shock (08)                                 |
| Soft keys                   | `soft1`, `soft2`, `soft3` | under the screen, left to right                                                       |

### Indicators

| Indicator                    | ID                | Owner of the behaviour                                                         |
| ---------------------------- | ----------------- | ------------------------------------------------------------------------------ |
| Alarm lamp (top of bezel)    | `alarmLamp`       | 05 (alarm colours and flashing), 03 (lamp test at start-up)                    |
| AC power indicator           | `ledAc`           | 03 (green while mains is connected)                                            |
| Battery indicator            | `ledBattery`      | 03 (yellow while charging, green when full or on battery, off without battery) |
| Status indicator, red cross  | `ledService`      | 03 (flashing on a failure or, per setup, with no battery)                      |
| Status indicator, green tick | `ledOk`           | 03 (lit while mains is connected and the device works properly)                |
| Shock key light              | `shockLight`      | 07 (flashes while charged; 06 and 08 use it)                                   |
| Alarm Pause key backlight    | `alarmPauseLight` | 05 (red while alarms are paused or off)                                        |
| Key row backlight            | `keyBacklight`    | 01 (`nibp`, `alarmPause`, `event`, `menu` unlit in AED)                        |

### Modes

| Knob label     | Status `mode.name` | `TherapyMode` | Screen label                        | Owner |
| -------------- | ------------------ | ------------- | ----------------------------------- | ----- |
| `Monitor`      | `monitor`          | `monitoring`  | none                                | 02/04 |
| `Manual Defib` | `manual`           | `manual`      | `Manual` (therapy window)           | 07    |
| `AED`          | `aed`              | `aed`         | `AED` (therapy window)              | 06    |
| `Pacer`        | `pacer`            | `pacer`       | `Demand Mode` / `Fixed Mode`        | 09    |
| `Off`          | (device off)       | -             | shutdown countdown during the delay | 03    |

Synchronised cardioversion is a state inside `manual` (status `sync.on`, 08), not a mode.

### Tones and voice prompts

Tone ids (12 owns the definitions and statuses):

| Id                    | When                                                                         |
| --------------------- | ---------------------------------------------------------------------------- |
| `tone-key`            | a key press or knob step with an effect (not the Shock key or the mode knob) |
| `tone-startup`        | the main screen appears at switch-on                                         |
| `tone-charging`       | from charge start to charge done (rising pitch)                              |
| `tone-charge-done`    | repeating from charge done until shock or disarm                             |
| `tone-alarm-high`     | high-priority alarm pattern                                                  |
| `tone-alarm-medium`   | medium-priority alarm pattern                                                |
| `tone-alarm-low`      | low-priority alarm pattern                                                   |
| `tone-alarm-reminder` | reminder beep while alarms are silenced (setup)                              |
| `tone-qrs`            | per detected QRS when the QRS volume is above 0                              |
| `tone-pulse`          | per pulse from SpO2 with pitch, when the PR alarm is on                      |
| `tone-nibp-done`      | a NIBP measurement completes                                                 |
| `tone-metronome`      | each compression beat of the CPR metronome                                   |

Voice ids (all `unsure` and silent, MD-20; 12 owns lengths and the voice queue):

| Id                      | English wording                                       |
| ----------------------- | ----------------------------------------------------- |
| `voice-connect-cable`   | "Connect pads cable."                                 |
| `voice-apply-pads`      | "Apply pads."                                         |
| `voice-analyzing`       | "Analyzing now. Do not touch patient."                |
| `voice-shock-advised`   | "Shock advised. Charging."                            |
| `voice-press-shock`     | "Do not touch patient. Press the shock button."       |
| `voice-shock-delivered` | "Shock delivered."                                    |
| `voice-no-shock`        | "No shock advised."                                   |
| `voice-paused-cpr`      | "Paused. If needed, begin CPR."                       |
| `voice-nsa-monitor`     | "No shock advised. If needed, press Pause for CPR."   |
| `voice-impedance-high`  | "Impedance too high. Shock not delivered."            |
| `voice-ventilate`       | ventilation prompt of the metronome (wording unknown) |

### Messages and catalogue keys

The catalogue file is `packages/i18n/locales/<locale>/device.monitor-d3.json` with the root
`device.monitorD3`. Key families: `name`, `profileHint`, `frontPanel.<control id>` (accessible
names), `screen.<key>` (fixed screen labels), `softkey.<key>`, `menu.<menu>.<item>`, `msg.<key>`
(messages, prompts and alarm texts) and `setup.<group>.<field>` (setup editor labels). Message keys
are `device.monitorD3.msg.<key>` with a camelCase key from the English text (`applyPads`,
`connectPadsCable`, `chargeRemoved`); one text has one key wherever it appears. Each chapter lists
the keys it triggers; 12 holds the catalogue.

### Setup profile groups

`general` (language, patient category, profile name, date format), `display` (high-contrast mode,
brightness, the waveform rows of Monitor mode), `ecg`, `spo2`, `nibp`, `co2`, `alarms`, `sounds`
(key volume), `manual`, `aed`, `pacer`, `cpr` (metronome, CPR mode), `simulation` (simulator-only
fields: battery, mains, pads cable, pad impedance and other simulation values). Field names are
camelCase (`manual.therapyAccess`, `aed.shockSeries`).

### Platform interface

- Patient facts read: `rhythm` (with its shock advisory descriptor), vitals `hr`, `spo2`,
  `perfusionIndex`, blood pressure (`systolic`, `diastolic`, `mean`), `etco2` and `rr`. The protocol
  has no FiCO2 and no pulse-rate vital: FiCO2 comes from the capnogram baseline (04 D3-CO2-004) and
  the pulse rate of SpO2 is the server `hr` (04 D3-SPO-003). Attachments `pads`, `ecgLeads { set,
off }`, `spo2Probe`, `nibpCuff`, `co2Line`, flags `cprInProgress`, `motion`, `ecgNoise`,
  `pulsePresent`, `pacingCaptured`. The temperature probe is not used.
- Device actions sent: `defibrillate`, `syncChanged` (no `mode`: plain sync), `pacingChanged`,
  `analysisStarted`, `analysisDecided`, `cprMetronome` (`ratio` `30:2` or `15:2`, or `continuous:
true`; `patient` `adult` for `Adu`, `child` for `Ped`), `nibpMeasured`, `nibpFailed`,
  `powerChanged`, `eventMarked`. Action limits: energies of MD-10, pacing rate 30-210 ppm, output
  0-200 mA.
- Instructor conditions (as MonitorC3 with one battery slot): `slot1` (battery charge or `absent`),
  `mains`, `therapyCable`, `nextNibpFailure`; device commands `setBattery` (well 1), `setAuxPower`,
  `setTherapyCable`, `setNextAnalysisOverride`, `setNextNibpFailure`, `failNibpNow`,
  `applySetupProfile`.
- Status view: `mode` (table above), `selectedEnergyJ`, `shockCount`, `sync`, `pacer {on, rateBpm,
currentMa, demand, paused, pauseKind}`, `nibp`, `batteries` (one slot), `mains`.

### Names added by the chapters

Each chapter lists its own names in its final section; the main ones are:

- 01: statechart events `press.<id>`, `release.<id>`, `navKnob.rotateCw`, `navKnob.rotateCcw`,
  `navKnob.press`, `modeKnob.turn { position }`; layout elements `screen`, `modeKnobManual`,
  `modeKnobMonitor`, `modeKnobOff`, `modeKnobPacer`, `modeKnobAed`; the state `markEventMenu`.
- 02: UI states `ui.main.browse`, `ui.main.edit`, `ui.panel.browse`, `ui.panel.list`,
  `ui.panel.number`, `ui.dialog`; palettes `palette.fullColor`, `palette.highContrast`; the cursor
  home per mode; the palette tokens (`therapyBg`, `energy`, `energyCharged`, `chargeBar`,
  `pacerFocusFill` and the others) and the type classes.
- 03: power states `off`, `noPower`, `starting`, `on` (`on.lampTest`, `on.running`), `shuttingDown`
  (`countdown`, `closing`); battery symbol states `absent`, `empty`, `level1` to `level5`.
- 05: alarm states `normal`, `audioOff`, `paused`, `off`, `aed`; clearing classes A, B, C and S.
- 06: AED states `aed.connectCable`, `aed.applyPads`, `aed.analyzing`, `aed.shockAdvised`,
  `aed.charging`, `aed.charged`, `aed.shockDelivered`, `aed.impedanceHigh`, `aed.noShock`,
  `aed.nsaMonitor`, `aed.cpr`; pictograms `cable`, `pads`, `shock`, `cpr`.
- 07, 08, 09: Manual Defib states `ready`, `charging`, `charged`, `chargeRemoved`, `shockDelivered`,
  `impedanceHigh`; metronome states `off`, `beating`, `pause`; sync states `confirm`, `source`,
  `armed`; pacer states `stopped` (`blocked`, `ready`) and `pacing` (`full`, `quarter`).
- 11: the region `notice` (`notice.none`, `notice.shown`).
- 12: message places and kinds, the alarm timbre and the QRS timbre, the voice queue.

### Who owns what

| Topic                                                                                                                                                                                           | Owner                       |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| Front face, element IDs, key matrix per mode, inactive keys, event marking                                                                                                                      | 01                          |
| Region geometry, soft-key label rendering, menu panels and focus, palettes                                                                                                                      | 02                          |
| Monitor-mode soft keys: `Freeze`, `Trends` (to 11), `Alarm Reset` (05)                                                                                                                          | 02 lists, 11 and 05 specify |
| Mode knob power, start-up and lamp test, switch-off, retention, battery and mains, manual therapy access dialogs                                                                                | 03                          |
| Patient category on the screen and its effects                                                                                                                                                  | 03 (energy 07, limits 05)   |
| Lead, gain, NIBP key effects, parameter blocks and menus, QRS and pulse tones                                                                                                                   | 04                          |
| Alarm lamp behaviour, Alarm Pause key and backlight, `Alarm Reset`, alarm areas, alarm tones                                                                                                    | 05                          |
| AED window content, AED soft keys (`Pause for CPR`, `Resume Analyzing`, `High Contrast`, voice volume), when the metronome runs in AED                                                          | 06                          |
| Manual window content, manual soft keys (`Disarm`), energy keys, the charge model, charge tones, Shock key light, disarm and auto disarm, the contact impedance indicator, the metronome itself | 07                          |
| `Enter Sync` / `Exit Sync`, the sync dialog, R-wave markers, held Shock                                                                                                                         | 08                          |
| Pacer window and soft keys (`Start Pacing`, `Stop Pacing`, `4:1`)                                                                                                                               | 09                          |
| Every Not Implemented entry point and the menu tree                                                                                                                                             | 11                          |
| Message catalogue, tone and voice tables, sound rules, the prompt-area precedence (D3-MSG-004)                                                                                                  | 12                          |

## Parity with the other monitors

| Function of MonitorL15, MonitorC3 or MonitorB8 | MonitorD3 counterpart                                                                                                                              | Covered by                                                                                                                                                                                                                                                                                                                                                               |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Power, self-test, start-up                     | Mode knob power, fast start-up with lamp test, switch-off delay (03, D3-PWR-001..D3-PWR-025)                                                       | `e2e/journeys/monitor-d3-power.spec.ts`; `e2e/journeys/monitor-d3-shell.spec.ts`; `e2e/visual/monitor-d3-power.spec.ts`; `devices/monitor-d3/src/machine/power-start.test.ts`; `devices/monitor-d3/src/machine/power-off.test.ts`; `devices/monitor-d3/src/machine/power-off-regions.test.ts`                                                                            |
| Batteries, mains                               | One battery slot, mains, low and depleted battery, status window (03 D3-PWR-040..D3-PWR-064, 01)                                                   | `e2e/journeys/monitor-d3-power.spec.ts` (mains and battery from the panel "Monitor", Low Battery, the depleted dialog); `e2e/visual/monitor-d3-battery.spec.ts`; `e2e/visual/monitor-d3-power.spec.ts` (no-battery-service-lit); `devices/monitor-d3/src/machine/power-battery.test.ts`; `devices/monitor-d3/src/power/battery.test.ts`                                  |
| Retention after switch-off or power loss       | New mission at every switch-on; 60 s restore after a loss of power (03 D3-PWR-030..D3-PWR-036, D3-PWR-090)                                         | `e2e/journeys/monitor-d3-power.spec.ts`; `devices/monitor-d3/src/machine/power-loss.test.ts`; `devices/monitor-d3/src/machine/power-mission.test.ts`; `devices/monitor-d3/src/machine/power-regions.test.ts`; `devices/monitor-d3/src/power/retention.test.ts`                                                                                                           |
| Home screen, vital areas, channels             | Top row, waveform rows, parameter column, bottom row (02)                                                                                          | `e2e/journeys/monitor-d3-screens.spec.ts`; `e2e/visual/monitor-d3-screens.spec.ts`; `devices/monitor-d3/src/screen/main-screen.test.tsx`; `devices/monitor-d3/src/screen/layout.test.ts`                                                                                                                                                                                 |
| Display palettes                               | High-contrast mode (02)                                                                                                                            | `e2e/journeys/monitor-d3-menus.spec.ts` (High Contrast); `e2e/visual/monitor-d3-menus.spec.ts` (main-high-contrast, manual-aux-high-contrast, menu-high-contrast); `devices/monitor-d3/src/screen/main-screen.test.tsx`; `devices/monitor-d3/src/screen/brightness.test.tsx`                                                                                             |
| ECG leads, size, QRS beep                      | Lead and gain keys, pads and cable leads, filters, QRS tone (04)                                                                                   | `e2e/journeys/monitor-d3-monitoring.spec.ts`; `e2e/visual/monitor-d3-monitoring.spec.ts`; `devices/monitor-d3/src/machine/monitoring-ecg.test.ts`; `devices/monitor-d3/src/sound/beat-tone.test.ts`; `devices/monitor-d3/src/menus/ecg-menus.test.ts`                                                                                                                    |
| SpO2, CO2                                      | SpO2 with PR and pulse tone, CO2 with EtCO2, FiCO2 and `awRR` (04)                                                                                 | `e2e/journeys/monitor-d3-monitoring.spec.ts` (sensors from the control panel); `e2e/visual/monitor-d3-monitoring.spec.ts` (monitoring-all-sensors); `devices/monitor-d3/src/machine/monitoring-spo2.test.ts`; `devices/monitor-d3/src/machine/monitoring-co2.test.ts`; `devices/monitor-d3/src/menus/spo2-menu.test.ts`; `devices/monitor-d3/src/menus/co2-menu.test.ts` |
| NIBP, instructor failures                      | NIBP key, manual, interval, STAT, failures (04)                                                                                                    | `e2e/journeys/monitor-d3-monitoring.spec.ts` (NIBP key, failure, Interval, STAT); `e2e/visual/monitor-d3-monitoring.spec.ts` (nibp-measuring, nibp-result, menu-nibp-setup); `devices/monitor-d3/src/machine/nibp-region.test.ts`; `devices/monitor-d3/src/machine/nibp-power.test.ts`; `devices/monitor-d3/src/menus/nibp-menu.test.ts`                                 |
| Temperature (MonitorB8)                        | none: the modelled variant has no temperature                                                                                                      | not applicable: the modelled variant has no temperature                                                                                                                                                                                                                                                                                                                  |
| Area menus, context menus, main menu           | Main menu, parameter setup menus with the navigation knob (02, 04, 05)                                                                             | `e2e/journeys/monitor-d3-menus.spec.ts`; `e2e/journeys/monitor-d3-monitoring.spec.ts`; `e2e/visual/monitor-d3-menus.spec.ts`; `e2e/visual/monitor-d3-monitoring.spec.ts` (menu-*); `devices/monitor-d3/src/menus/main-menu.test.ts`; `devices/monitor-d3/src/menus/panel-life.test.ts`; `devices/monitor-d3/src/menus/panel-reducer.test.ts`                             |
| Alarm system (MonitorB8)                       | Full alarm system (05, D3-ALM-001..D3-ALM-216)                                                                                                     | `e2e/journeys/monitor-d3-alarms.spec.ts`; `e2e/visual/monitor-d3-alarms.spec.ts`; `devices/monitor-d3/src/machine/alarm-triggers.test.ts`; `devices/monitor-d3/src/machine/alarm-lamp-timeline.test.ts`; `devices/monitor-d3/src/sound/alarm-tones.test.ts`; `devices/monitor-d3/src/menus/alarm-menus.test.ts`                                                          |
| Manual defibrillation, energy, charge, disarm  | Manual Defib mode, energy keys, charge, Shock, `Disarm`, auto disarm (07)                                                                          | `e2e/journeys/monitor-d3-therapy.spec.ts`; `e2e/visual/monitor-d3-therapy.spec.ts`; `devices/monitor-d3/src/machine/manual-charge.test.ts`; `devices/monitor-d3/src/machine/manual-energy.test.ts`; `devices/monitor-d3/src/machine/manual-shock.test.ts`                                                                                                                |
| Impedance or pads indicator                    | Contact impedance indicator (07)                                                                                                                   | `e2e/visual/monitor-d3-therapy.spec.ts` (manual-impedance-high, manual-impedance-amber, manual-cable-off); `devices/monitor-d3/src/machine/manual-impedance.test.ts`; `devices/monitor-d3/src/screen/impedance-indicator.test.tsx`                                                                                                                                       |
| CPR metronome                                  | Metronome in the AED CPR status (07 D3-CPR-001..D3-CPR-011, 06 D3-AED-081..D3-AED-084)                                                             | `e2e/visual/monitor-d3-aed.spec.ts` (aed-cpr); `devices/monitor-d3/src/machine/aed-metronome.test.ts`; `devices/monitor-d3/src/machine/metronome-region.test.ts`; `devices/monitor-d3/src/sound/therapy-tones.test.ts`                                                                                                                                                   |
| AED protocol, analysis, voice prompts          | AED mode, shock series, CPR status, silent voice prompts with screen text (06, 12)                                                                 | `e2e/journeys/monitor-d3-aed.spec.ts`; `e2e/visual/monitor-d3-aed.spec.ts`; `devices/monitor-d3/src/machine/aed-sequences.test.ts`; `devices/monitor-d3/src/machine/aed-forced.test.ts`; `devices/monitor-d3/src/sound/aed-voice.test.ts`                                                                                                                                |
| Manual access from AED, access codes           | Manual therapy access: direct, confirmed or password (03 D3-PWR-070..D3-PWR-075)                                                                   | `e2e/journeys/monitor-d3-menus.spec.ts` (password dialog with aed-training); `e2e/visual/monitor-d3-menus.spec.ts` (dialog-password); `devices/monitor-d3/src/machine/therapy-access.test.ts`                                                                                                                                                                            |
| Sync mode                                      | `Enter Sync` / `Exit Sync`, held Shock (08)                                                                                                        | `e2e/journeys/monitor-d3-therapy.spec.ts` (Enter Sync, held Shock); `e2e/visual/monitor-d3-therapy.spec.ts` (sync-confirm, sync-on, sync-charged, sync-source-dialog); `devices/monitor-d3/src/machine/sync-shock.test.ts`; `devices/monitor-d3/src/machine/sync-dialog.test.ts`; `devices/monitor-d3/src/machine/sync-markers.test.ts`                                  |
| Pacer                                          | Demand and fixed pacing, 4:1 (09)                                                                                                                  | `e2e/journeys/monitor-d3-pacing.spec.ts`; `e2e/visual/monitor-d3-pacer.spec.ts`; `devices/monitor-d3/src/machine/pacer-order.test.ts`; `devices/monitor-d3/src/machine/pacer-sensing.test.ts`; `devices/monitor-d3/src/machine/pacer-softkeys.test.ts`                                                                                                                   |
| Event key                                      | `Mark Event` menu and `eventMarked` (01)                                                                                                           | `e2e/journeys/monitor-d3-menus.spec.ts` (Event key, Mark Event); `e2e/visual/monitor-d3-menus.spec.ts` (menu-mark-event, prompt-mark); `devices/monitor-d3/src/menus/mark-event.test.ts`                                                                                                                                                                                 |
| Not Implemented panel or notice                | Not Implemented notice in the prompt area (11)                                                                                                     | `e2e/journeys/monitor-d3-menus.spec.ts` (Freeze); `e2e/visual/monitor-d3-menus.spec.ts` (prompt-notice); `devices/monitor-d3/src/machine/not-implemented.test.ts`; `devices/monitor-d3/src/machine/notice.test.ts`                                                                                                                                                       |
| Messages and sounds                            | Message catalogue, tones, silent voice prompts (12)                                                                                                | `devices/monitor-d3/src/messages/message-catalogue.test.ts`; `devices/monitor-d3/src/sound/sound-status.test.ts`; `devices/monitor-d3/src/sound/sound-wiring.test.ts`; `devices/monitor-d3/src/sound/sound-volume-sources.test.ts`; `devices/monitor-d3/src/sound/sound-silences.test.ts`                                                                                |
| Setup profile, built-in profiles               | Setup profile, `factory`, `als-training` (with CO2 as auxiliary parameter and the impedance indicator), `aed-training` (03 D3-SET-001..D3-SET-069) | `apps/web/src/control-panel/settings/settings-d3.test.tsx`; `e2e/journeys/monitor-d3-shell.spec.ts` (the profiles of the training setup, the settings editor against the server); `devices/monitor-d3/src/setup-fields.test.ts`; `packages/protocol/src/devices/monitor-d3/setup-profile.test.ts`                                                                        |
| 12-lead ECG and the shared view                | none: the device has no 12-lead (MD-24)                                                                                                            | not applicable: the device has no 12-lead (MD-24)                                                                                                                                                                                                                                                                                                                        |
| Report transmission (MonitorL15, MonitorC3)    | none: no network in the modelled variant (MD-2)                                                                                                    | not applicable: no network in the modelled variant (MD-2)                                                                                                                                                                                                                                                                                                                |
