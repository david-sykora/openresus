# 04 Monitoring

Patient-side signals (rhythm and QRS events, pleth pulses, capnogram, vitals, which sensors are on the patient, CPR, motion and noise flags) come from the server patient model. The device decides how to show them: leads, size, sweep, scales, averaging, texts, tones, and it simulates the NIBP measurement itself (MD-14). This file owns the content of the parameter windows HR, SpO2, NIBP, CO2 and temperature, the ECG, pleth and CO2 waveforms, the parameter menus opened from these windows (except their `Alarms` tabs, which belong to 05), the NIBP keys of the main menu bar and the NIBP measurement. Window shells, positions, fonts, colours, the waveform rows, the sweep component and the menu panel framework (title, tabs, controls, focus, `Close`) belong to 02; alarms, limits, priorities and the alarm-area texts belong to 05; the 12-lead analysis to 10; the Not Implemented notice and the menu tree to 11; the message catalogue and the tone table to 12.

Conventions. Texts in backticks are exact screen texts (MD-1, MD-15). "Window message" means the status text that 02 draws in place of the limits of a parameter window (B8-SCR-043); a window shows one message at a time, the first in the order given by each parameter. "No value" is the three dashes `---` in the value position of a window. "Flat line" is the waveform of a row without signal: a straight line at the baseline of the row, written by the sweep like a trace (OQ-1144). Every menu of this file opens by touching its parameter window; the path `Monitor Setup` > `Parameter Setup` shows the Not Implemented notice (11, B8-OPT-033; OQ-1197); touching a waveform does nothing. A menu setting changed by the user lasts until switch-off; every switch-on applies the setup profile in force (MD-9; OQ-1198). Times are session clock times, except the time of day (B8-PWR-051); timings are nominal and tested with a fake clock. Where this specification has no settled value, numbers are working defaults of open questions `OQ-1140`..`OQ-1199`.

## ECG

### Leads and lead sets

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-ECG-001 | Leads offered per server lead set (`attachments.ecgLeads.set`): `none` no lead; `limb3` (3-wire cable) `I`, `II`, `III`, of which only one is measured at a time, the one set as `ECG 1 Lead`; `limb5` (5-wire cable) `I`, `II`, `III`, `aVR`, `aVL`, `aVF` and `V1` from the single chest electrode `V` (the Va lead at the fixed Va lead position `V1`); `twelveLead` (10-wire cable) the six limb leads and `V1`..`V6`. | protocol `attachments.ts`; OQ-1140 |
| B8-ECG-002 | A lead is valid while its set offers it and none of its electrodes is in `ecgLeads.off`: `I` RA+LA; `II` RA+LL; `III` LA+LL; `aVR`, `aVL`, `aVF` RA+LA+LL; `V1` on `limb5` RA+LA+LL+V; `Vn` on `twelveLead` RA+LA+LL+Vn. `RL` belongs to no lead: `RL` off removes no lead and only gives its text (B8-ECG-041). | OQ-1140 |
| B8-ECG-003 | The three lead settings `ECG 1 Lead`, `ECG 2 Lead`, `ECG 3 Lead` each list the leads offered by the current lead set in the order of B8-ECG-001. With `limb3` only `ECG 1 Lead` is selectable (`I`, `II`, `III`); `ECG 2 Lead` and `ECG 3 Lead` are greyed and their waveform rows stay empty (no label, no trace). With `none` all three lead fields are greyed. A setting whose lead the set does not offer keeps its value. | OQ-1140 |
| B8-ECG-004 | Factory leads: `ECG 1 Lead` `II`, `ECG 2 Lead` `V1`, `ECG 3 Lead` `aVL` (B8-SET-100..B8-SET-102). | OQ-1141 |
| B8-ECG-005 | Automatic fallback of ECG 1: while the lead set as `ECG 1 Lead` is not valid and another limb lead is, the ECG1 row shows the first valid lead of `II`, `I`, `III`; when the set lead becomes valid again the row returns to it. Each switch shows the waveform message `Lead changed` on the ECG1 row for 10 s. The setting itself does not change. `ECG 2 Lead` and `ECG 3 Lead` have no fallback. | OQ-1147 |
| B8-ECG-006 | A lead chosen in the menu applies at once: the row label changes in the same frame and the trace of the new lead continues from the current sweep position. | OQ-1140 |

### ECG waveforms

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-ECG-010 | ECG rows: the first ECG waveform row of 02 shows ECG1, the second ECG2; ECG3 is shown only if 02 gives it a row (working default: no row, the setting is kept). | OQ-1141 |
| B8-ECG-011 | Row label at the top left in the ECG colour: the name of the lead the row shows (`II`, `V1`, `aVL`). The ECG1 row adds the second line `Monit. filter`, the name of the factory waveform filter. | OQ-1154 |
| B8-ECG-012 | Size: `0.5x`, `1x`, `2x`, `4x`, one setting for all ECG rows (B8-SET-103, factory `1x`). `1x` is 10 mm/mV = 34 px per mV (1 mm = 3.4 px on the 1280 x 1024 surface of the 19-inch display); `0.5x` 17 px, `2x` 68 px, `4x` 136 px per mV. The trace is clipped at the top and bottom of its row. Size changes only the display: the server's QRS events drive the heart rate whatever the size. | OQ-1142 |
| B8-ECG-013 | Calibration bar: every ECG row shows a vertical bar 1 mV high at the current size with the label `1 mV`, near the left of the trace. | OQ-1142 |
| B8-ECG-014 | Sweep: `Hemo Sweep Speed` `6.25 mm/s`, `12.5 mm/s`, `25 mm/s`, `50 mm/s` (factory `25 mm/s`, B8-SET-104), one setting for the ECG rows and the pleth; 25 mm/s = 85 px/s. A change applies at once to all of them. The CO2 waveform has its own speed (B8-CO2-008). | OQ-1143 |
| B8-ECG-015 | Chest compressions (`flags.cprInProgress`), patient motion (`flags.motion`) and electrical noise (`flags.ecgNoise`) add artefact to all ECG rows; the waveform engine draws it. | L15 and C3 waveform engine analogy |
| B8-ECG-016 | The waveform filter (`Diagnostic`, `Monitoring`, `Moderate`, `Maximum`, Advanced tab) is not simulated: the trace is the one the waveform engine produces, and the label of B8-ECG-011 always reads `Monit. filter`. | OQ-1154 |
| B8-ECG-017 | Pacemaker detection and pacemaker markers are not modelled: this monitor cannot pace and the paced rhythm of the platform is reached only through a device's own pacing, so no paced beat reaches it. | MD-6; physiology rhythm catalogue (`paced` not selectable); OQ-1155 |
| B8-ECG-018 | A row whose lead is not valid shows the flat line from the sweep position on, with the texts of B8-ECG-041 and B8-ECG-042 where they apply. Before the lead set has given a valid lead since switch-on the ECG rows show the flat line and no text. | OQ-1144, OQ-1146 |

### Heart rate and the HR window

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-ECG-020 | HR window: label `HR` and unit `/min` at the top left, the alarm limits at the top right (05), the value large, the source label at the left of the value (`ECG` or `Pleth`). The PVC, ST and QT fields of the real window (Advanced tab, arrhythmia and ST options) are not shown. | OQ-1149 |
| B8-ECG-021 | HR from ECG: from the server QRS events (one per beat) while ECG1 shows a valid lead (B8-ECG-005): 60 000 divided by the mean of the last up to 8 R-R intervals in ms, rounded, redrawn at each QRS. Range 0-300 /min. | OQ-1148 |
| B8-ECG-022 | The first HR value appears 5 s after ECG1 becomes valid; until then the window shows no value. | OQ-1148 |
| B8-ECG-023 | With ECG1 valid and no QRS event for 6 s (asystole, fibrillation without QRS events) the value shows `0`; the R-R intervals before the pause are forgotten, and the value returns per B8-ECG-021 from the intervals of the new QRS complexes, from the second one on (OQ-1443). | OQ-1148 |
| B8-ECG-024 | Primary HR source (`Primary HR Source`, B8-SET-107): `AUTO` (factory), `ECG`, `Pleth`. `AUTO` takes the ECG while ECG1 is valid, otherwise the pulse rate of the SpO2 measurement while it has a value (B8-SPO-002), otherwise none; it changes back to ECG 5 s after ECG1 is valid again. The source label follows the source in use. | OQ-1149, OQ-1164 |
| B8-ECG-025 | `ECG` uses only the ECG; `Pleth` uses only the SpO2 pulse rate. A source without value gives no value in the HR window. | OQ-1149 |
| B8-ECG-026 | When the HR source in use loses its signal (ECG1 not valid, SpO2 without value) the value is replaced by no value in the same frame; with `AUTO` the pulse rate takes over at once when it has a value. | OQ-1149 |
| B8-ECG-027 | Beat source indicator: a heart symbol is shown in the window of the beat source in use (HR window for ECG beats, SpO2 window for pleth beats, B8-ECG-031) while that source gives beats; none without beats. | OQ-1152 |

### Beat tone

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-ECG-030 | `Beat Volume` 0-10 (0 = off), one setting shown in the ECG menu and in the SpO2 menu (B8-SET-105, factory 0). | OQ-1150 |
| B8-ECG-031 | `Beat Source` `Primary HR` (factory, B8-SET-106), `ECG`, `Pleth`, one setting shown in both menus. `Primary HR` takes the source in use for the HR (B8-ECG-024). One tone per beat of the beat source: ECG beats (each QRS while ECG1 is valid) play `tone-beat`, pleth beats (each pleth pulse while the SpO2 measurement has a value) play `tone-pulse`. | OQ-1151 |
| B8-ECG-032 | No beat tone sounds while the volume is 0 or the beat source gives no beats (lead not valid, no pulse, probe off). | OQ-1151 |
| B8-ECG-033 | Pitch: `tone-pulse` always sounds at the pitch for the displayed SpO2 (higher saturation, higher pitch; mapping in 12, B8-SND-011). While `Variable Beat Tone Source` is `SpO2` (B8-SET-113) and the SpO2 window shows a value, `tone-beat` sounds at that pitch too; with `Off` (factory) `tone-beat` keeps its fixed pitch (12, B8-SND-012). | OQ-1153 |
| B8-ECG-034 | The loudness of the beat tone follows the volume step (mapping in 12). A change of the volume applies from the next beat. | OQ-1150 |
| B8-ECG-035 | The beat tone on bradycardia only (`Beat Tone on Brady Only`, neonatal package only) is not modelled. | MD-7 |

### Leads off

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-ECG-040 | Lead-off texts are armed once the lead set has given a valid lead since switch-on; before that no lead-off text appears (B8-ECG-018). | OQ-1146 |
| B8-ECG-041 | Electrode off (armed, at least one limb lead still valid): the waveform message `<X> lead off` on the ECG1 row, with `<X>` the electrode name `RA`, `LA`, `LL`, `RL`, `V` (5-wire) or `V1`..`V6` (10-wire), for example `RA lead off`, `V3 lead off`. With several electrodes off the first in the order `RA`, `LA`, `LL`, `RL`, `V`, `V1`..`V6` is shown. A row whose own lead is lost shows the flat line (B8-ECG-018). | OQ-1145 |
| B8-ECG-042 | Leads off (armed): when no limb lead is valid, or the lead set changes to `none`, the waveform message `Leads off` replaces the electrode text on every ECG row, all ECG rows show the flat line and the HR follows B8-ECG-026. The technical alarm `Leads off` belongs to 05. | OQ-1146 |
| B8-ECG-043 | Lead-off texts appear in the frame the condition starts and go in the frame it ends; when the lead becomes valid again its trace resumes at the sweep position and the HR follows B8-ECG-022. | OQ-1146 |
| B8-ECG-044 | `Deactivate ECG Leads Off` is not offered; acknowledging lead-off alarms belongs to 05. | - |

### ECG menu

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-ECG-050 | Touching the HR window opens the menu titled `ECG` with the submenu tabs `ECG` (selected), `ST`, `QT`, `Arrhythmia` and the tabs `Setup` (selected), `Advanced`, `HR/PR Alarms`, `PVC/SVC Alarms`. | - |
| B8-ECG-051 | `Setup` tab, left column at x 143 on the row tops of the second row of tabs (B8-SCR-071, y 303 + 77.5 r): `ECG 1 Lead` (row 0), `ECG 2 Lead` (row 1), `ECG 3 Lead` (row 2), `Va Lead Position` (row 3) (drop-down lists), row 4 empty, then the buttons `Update Lead Set` (row 5) and `ECG Source` (row 6); right column at x 443: `Beat Volume` (row 0; decrease speaker, value, increase speaker), `Beat Source` (row 1; drop-down list, heart symbol at its right), row 2 empty, `Size` (row 3) and `Hemo Sweep Speed` (row 4) (drop-down lists), then the buttons `12 Lead Analysis` (row 5) and `All ECG Waveforms` (row 6), each with a chevron; `Close` at the bottom right. The last row ends at y 826, above the footer line; the list `Hemo Sweep Speed` opens below row 4 and ends at y 903 (OQ-1375). The focus starts on `ECG 1 Lead`. The English labels carry the device line breaks: `ECG 1`/`Lead`, `ECG 2`/`Lead`, `ECG 3`/`Lead`, `Va Lead`/`Position`, `Beat`/`Volume`, `Beat`/`Source`, `Hemo Sweep`/`Speed`, `Update`/`Lead Set`, `12 Lead`/`Analysis`, `All ECG`/`Waveforms`. | OQ-1375 |
| B8-ECG-052 | The lead lists follow B8-ECG-003; `Beat Source` lists `Primary HR`, `ECG`, `Pleth`; `Size` and `Hemo Sweep Speed` list the values of B8-ECG-012 and B8-ECG-014. A choice applies at once and the menu stays open. | - |
| B8-ECG-053 | `Beat Volume`: a touch on the decrease speaker lowers the value by 1, on the increase speaker raises it by 1; it stops at 0 and 10 and applies at once. | - |
| B8-ECG-054 | `Va Lead Position` shows `V1`; touching it, `ECG Source` or `All ECG Waveforms` shows the Not Implemented notice (11) and leaves the menu as it is. `Update Lead Set` is greyed without effect: the lead set follows the server. | OQ-1156 |
| B8-ECG-055 | `12 Lead Analysis` opens the 12-lead analysis of 10. | - |
| B8-ECG-056 | The submenu tabs `ST`, `QT`, `Arrhythmia` and the tabs `Advanced` and `PVC/SVC Alarms` show the Not Implemented notice (11); the menu stays on the current tab. The `HR/PR Alarms` tab belongs to 05 (B8-ALM-180). | - |
| B8-ECG-057 | The monitor draws no shock artefact: it has no therapy and does not learn of a shock that another device delivered to the patient, so no ECG row carries the shock overlay of the waveform engine. | OQ-1498 |

## SpO2

### SpO2 window and pleth

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-SPO-001 | SpO2 window: label `SpO2` and unit `%` at the top left, the alarm limits at the top right (05), the value large (integer 0-100), the signal-strength indicator of three positions stacked vertically left of the value, and below the value `PR <n> /min` while `Show Pulse Rate` is on (B8-SET-111). | - |
| B8-SPO-002 | Values: SpO2 is the server `spo2` and PR the server `hr` while the probe is on and the patient has a pulse, each the mean of 1 s samples over the `Averaging` time (B8-SET-112, factory `8 s`), rounded, redrawn once per second. PR range 0-300 /min. | OQ-1158, OQ-1166 |
| B8-SPO-003 | Probe put on (`attachments.spo2Probe` true): the pleth starts 2 s later and the values appear 8 s after the probe is on; until then no value. | OQ-1157 |
| B8-SPO-004 | Signal-strength indicator: three asterisks while the perfusion index (`perfusionIndex`) is 1 % or more, two from 0.3 % up to below 1 %, one below 0.3 % or while `flags.motion` is set; none while there is no value. | OQ-1159 |
| B8-SPO-005 | The perfusion index is not shown as a number. | OQ-1159 |
| B8-SPO-006 | Pleth waveform row (02): label `Pleth` at the top left in the SpO2 colour; sweep at `Hemo Sweep Speed` (B8-ECG-014); pulses as the waveform engine draws them from the rhythm and `perfusionIndex`. At `1x` a pulse with a perfusion index of 1 % or more is 49 % of the row height peak to peak (`PLETH_SCALE_SHARE_AT_1X` 0.49), its foot on the foot of the bracket (B8-SCR-030) and its peak at the bracket top; smaller pulses in proportion; `Size` `2x`, `4x`, `8x` multiply it; the trace is clipped at the row edges. The flat line of the row is on the bracket foot (OQ-1425). | OQ-1162 |
| B8-SPO-007 | Pleth pulses (`patient.pulseBeat`) drive the pulse rate and the pulse tone (B8-ECG-031); motion and CPR artefacts are drawn by the waveform engine. | L15 and C3 analogy |

### Probe and signal states

Window message order: `Probe off`, `No pulse`, `Low perfusion`, `Artifact`.

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-SPO-010 | Probe not on since switch-on: no value, no indicator, flat line in the pleth row, no window message. | OQ-1160 |
| B8-SPO-011 | Probe taken off after a value was shown since switch-on: the window message `Probe off`, no value, no indicator, flat line, in the frame the probe comes off. The technical alarm `SpO2 probe off` belongs to 05. Put back on: the message goes and B8-SPO-003 applies. | OQ-1160 |
| B8-SPO-012 | No pulse (`flags.pulsePresent` false with the probe on): the pleth runs flat on its baseline, the values show no value once the averaging time has passed without a pulse, and the window message `No pulse` is shown. The technical alarm `No SpO2 pulse` belongs to 05 (B8-ALM-078). | OQ-1161 |
| B8-SPO-013 | Low perfusion (perfusion index below 0.3 % with a pulse): the window message `Low perfusion`; the values continue. | OQ-1161 |
| B8-SPO-014 | Motion (`flags.motion` with the probe on): the window message `Artifact`; the values continue. | OQ-1161 |

### SpO2 menu

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-SPO-020 | Touching the SpO2 window opens the menu titled `SpO2` with the submenu tabs `SpO2` (selected) and `SpO2(2)` and the tabs `Setup` (selected), `Alarms`. | - |
| B8-SPO-021 | `Setup` tab, left column: `Size`, `Hemo Sweep Speed`, `Primary HR Source` (drop-down lists), `Show Pulse Rate` (check box), `Averaging` (drop-down list), `Sensitivity` (radio buttons `Normal`, `Maximum`); right column: `Beat Volume`, `Beat Source` (heart symbol at its right), `Variable Beat Tone Source`; `Close` at the bottom right. The focus starts on `Size`. The English labels carry the device line breaks: `Primary HR`/`Source`, `Show`/`Pulse Rate`, `Hemo Sweep`/`Speed`, `Beat`/`Volume`, `Beat`/`Source`. | OQ-1165 |
| B8-SPO-022 | `Size` lists `1x`, `2x`, `4x`, `8x` (B8-SET-110, factory `1x`); `Hemo Sweep Speed` is the shared setting of B8-ECG-014; `Primary HR Source` is the setting of B8-ECG-024 and lists `AUTO`, `ECG`, `Pleth`. A choice applies at once. | OQ-1164 |
| B8-SPO-023 | `Show Pulse Rate` toggles the PR line of the window at once (factory on). | OQ-1163 |
| B8-SPO-024 | `Averaging` lists `2 s`, `4 s`, `8 s`, `10 s`, `12 s`, `14 s`, `16 s` (factory `8 s`); a change applies to the next 1 s sample. | OQ-1158 |
| B8-SPO-025 | `Sensitivity` shows `Normal` selected; touching `Maximum` shows the Not Implemented notice (11) and `Normal` stays selected. | OQ-1165 |
| B8-SPO-026 | `Beat Volume` and `Beat Source` are the shared settings of B8-ECG-030, B8-ECG-031, with the controls of B8-ECG-053. | OQ-1150 |
| B8-SPO-027 | `Variable Beat Tone Source` lists `SpO2`, `SpO2(2)`, `Off` (B8-SET-113, factory `Off`); choosing `SpO2(2)` shows the Not Implemented notice and keeps the value. Effect: B8-ECG-033. | OQ-1153 |
| B8-SPO-028 | The submenu tab `SpO2(2)` shows the Not Implemented notice (11). The `Alarms` tab belongs to 05. | - |

## NIBP

The modelled acquisition module measures by step deflation with an adult cuff (MD-7). Cuff pressures are integers in mmHg.

### NIBP window

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-NBP-001 | Header of the NIBP window: `NIBP`, `mmHg` and the cuff size `Adult` at the top, the alarm limits at the top right (05). | - |
| B8-NBP-002 | `Display Format` `Sys/Dia (Mean)` (factory, B8-SET-122): small labels `SYS` and `DIA` above a large `<sys>/ <dia>`, small label `M` above `(<mean>)` below it. | - |
| B8-NBP-003 | `Display Format` `(Mean) Sys/Dia`: small label `M` above a large `(<mean>)`, small labels `SYS` and `DIA` above a smaller `<sys> / <dia>` below it. A format change applies at once. | - |
| B8-NBP-004 | Before the first result since switch-on, and after a failure (B8-NBP-061), the values read `---/---` and `(---)`. | - |
| B8-NBP-005 | Idle without NIBP Auto and STAT: at the bottom right the start mode of the last measurement (`Manual`, `Auto` or `STAT`) and its result time `H:MM` (local time of day, hour without leading zero), in white; before the first result `Manual` alone. | OQ-1172 |
| B8-NBP-006 | While a measurement runs: `Cuff <p>` with the live cuff pressure at the bottom right, redrawn at least 4 times per second, from the start until the cuff is empty after the measurement (B8-NBP-025); the previous result stays shown until the new one replaces it. | - |
| B8-NBP-007 | While NIBP Auto is on: at the bottom right the progress bar `0` [bar] `<cycle time>` (for example `0` [bar] `15 min`, `2.5 min`, `1 h`); the filled part is the elapsed fraction of the current cycle, from the last automatic start to the next scheduled one. The mode text and time of B8-NBP-005 are not shown; `Cuff <p>` stands above the bar during a measurement. | OQ-1185 |
| B8-NBP-008 | While STAT runs: `STAT` left of the cuff pressure field and the bar `0` [bar] `5 min` whose filled part is the remaining STAT time. | OQ-1185 |
| B8-NBP-009 | Window messages of NIBP (B8-NBP-030, B8-NBP-061, B8-NBP-063, B8-NBP-064) are shown in the window message line; only one at a time, the newest. | OQ-1184 |

### Starting and stopping

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-NBP-010 | Main menu bar key `NIBP Start`: when no measurement runs, a touch starts a manual measurement (B8-NBP-020). While any measurement runs (manual, automatic or STAT) the key reads `NIBP Cancel` and a touch cancels it (B8-NBP-013). The label changes in the frame the measurement starts or ends. | - |
| B8-NBP-011 | Main menu bar key `NIBP Auto Start`: a touch starts NIBP Auto with the current `Cycle Time` (B8-NBP-040); the key then reads `NIBP Auto Stop`, and a touch on it ends NIBP Auto and cancels a running automatic measurement. The key look while active belongs to 02. | OQ-1175 |
| B8-NBP-012 | The NIBP menu offers the same functions (B8-NBP-070): `Start Manual NIBP` reads `Cancel NIBP` while a measurement runs; the NIBP Auto button reads `Start Cycling`, and while NIBP Auto is on `Stop Cycling` above `ON` with the progress bar of B8-NBP-007 inside the button; `Start STAT` reads `Stop STAT` while STAT runs. The progress bar inside the key is 19 px high (2 px outline), 26 px from each side of the key (x 169..274 for the key at x 143) and its bottom 14 px above the bottom edge of the key (y 326..344 for the key at y 222). | OQ-1183, OQ-1451 |
| B8-NBP-013 | Cancel: the cuff empties at 50 mmHg/s, `Cuff` goes when it reaches 0, no result, the previous values stay, no tone, no device action. NIBP Auto and its schedule continue unless B8-NBP-011 or B8-NBP-052 ends them. | OQ-1175 |
| B8-NBP-014 | A start (key, menu or schedule) while a measurement runs does not start a second one: the keys cancel instead (B8-NBP-010), and a scheduled start that falls into a running measurement is handled by B8-NBP-042. | - |

### Measurement simulation

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-NBP-020 | Start: `Cuff 0` appears in the frame of the start; the pump starts 1.0 s later. | OQ-1167 |
| B8-NBP-021 | Inflation: the cuff pressure rises at 25 mmHg/s to the target pressure. | OQ-1167 |
| B8-NBP-022 | Target pressure: the first measurement after switch-on, and the first after a change of `Init. Pressure`, `Auto Initial Inflate` or `Cuff Size`, inflates to the initial pressure (`Auto Initial Inflate` on: 135 mmHg for `Adult`; off: the `Init. Pressure` value). Every later measurement inflates to the systolic value of the previous result + 30 mmHg, rounded to the nearest 5 and limited to 100-250 mmHg. | OQ-1168 |
| B8-NBP-023 | Step deflation: from the target the pressure falls in steps of 10 mmHg; each step is held for two heartbeats at the server `hr` (2 x 60 / hr s), at least 1.0 s and at most 3.0 s, 2.0 s while `hr` is null or 0. `Cuff` shows the step pressure. | OQ-1169 |
| B8-NBP-024 | Systolic search: if the server systolic is above the target minus 5 mmHg when the inflation ends, the cuff re-inflates once, after the first step, at 25 mmHg/s to the server systolic + 30 mmHg (rounded to 5, at most 280 mmHg), then the step deflation continues. | OQ-1170 |
| B8-NBP-025 | End: the step deflation ends at the first step at or below the server diastolic minus 10 mmHg (40 mmHg while the diastolic is null). The result appears in that frame (B8-NBP-027); the cuff then empties at 50 mmHg/s and `Cuff` goes when it reaches 0. | OQ-1169 |
| B8-NBP-026 | Example: server 126/81 mmHg, HR 60, target 135 mmHg: inflation from 1.0 s to 6.4 s, steps 125 to 65 mmHg of 2.0 s each, result at 20.4 s after the start, cuff empty at 21.7 s. | B8-NBP-020..B8-NBP-025 |
| B8-NBP-027 | Result: the server systolic and diastolic at the moment of the result (a snapshot, not live) and the mean = the server `mean` at that moment, or round((systolic + 2 x diastolic) / 3) while it is null. The window shows them per the display format with the start mode and the time (B8-NBP-005). | OQ-1171 |
| B8-NBP-028 | Every result (manual, automatic, STAT) sends `nibpMeasured { systolic, diastolic, mean }` with the displayed values. | protocol `device-action.ts`; MD-14 |
| B8-NBP-029 | Every result plays `tone-nibp-done` once at the `Completed NIBP Volume` (B8-SET-121, 0-10, factory 3; 0 = silent). Cancel and failures play no completed tone. | OQ-1182 |
| B8-NBP-030 | Pulseless snapshot (server systolic or diastolic null at the result): the values read `---/---` and `(---)`, the window message `Weak pulsation`, no tone, no `nibpMeasured` and no `nibpFailed` (it is not an instructor failure); the alarm area shows `Check NIBP` (05, B8-ALM-073). | OQ-1179 |
| B8-NBP-031 | Early systolic values during STAT are not shown. | OQ-1176 |

### NIBP Auto

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-NBP-040 | `Cycle Time` lists `1 min`, `2 min`, `2.5 min`, `3 min`, `4 min`, `5 min`, `10 min`, `15 min`, `20 min`, `30 min`, `1 h`, `2 h`, `4 h` (B8-SET-120, factory `15 min`). | OQ-1173 |
| B8-NBP-041 | Clock synchronisation: starting NIBP Auto starts the first automatic measurement at once; the following ones start at the times of day that are whole multiples of the cycle time counted from 0:00 local time (5 min cycle started at 4:02: 4:05, 4:10, 4:15). | OQ-1174 |
| B8-NBP-042 | At least 30 s pass between the end of a measurement and the next automatic start: when a measurement ends less than 30 s before a scheduled time, that start waits until 30 s after the end, and the following start is again on the clock grid. A scheduled time that passes while a measurement runs is not made up: the next start is the first grid time at least 30 s after the end. | - |
| B8-NBP-043 | A change of `Cycle Time` while NIBP Auto is on applies from the next scheduled start, computed on the new grid from the time of the change. | OQ-1174 |
| B8-NBP-044 | A manual start while NIBP Auto is on is allowed when no measurement runs; it does not move the grid, and its end counts for the 30 s rule of B8-NBP-042. | OQ-1174 |
| B8-NBP-045 | NIBP Auto is off at every switch-on (the setup profile holds only the cycle time). | MD-9; OQ-1198 |

### STAT

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-NBP-050 | `Start STAT` cancels a running measurement (B8-NBP-013, no result) and starts the first STAT measurement at once. STAT lasts 5 min from its start; each next STAT measurement starts 4 s after the previous result or failure. | OQ-1176 |
| B8-NBP-051 | After 5 min no new STAT measurement starts; a running one completes. Then the monitor returns to NIBP Auto if it was on (next start per B8-NBP-042 on the grid) or to manual mode. While STAT runs, NIBP Auto stays on but makes no automatic start. | OQ-1176 |
| B8-NBP-052 | `Stop STAT`, and `NIBP Cancel` during STAT, end STAT and cancel the running measurement (B8-NBP-013); B8-NBP-051 then applies at once. | OQ-1176 |
| B8-NBP-053 | `Start STAT` again while STAT runs is not offered (the button reads `Stop STAT`); a new 5 min period starts only after STAT has ended. | OQ-1176 |

### Failures and cuff states

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-NBP-060 | Failures come only from the instructor: the command `setNextNibpFailure { kind }` arms a failure (the condition `nextNibpFailure` of this model) that the next measurement reaching its result consumes; `failNibpNow { kind }` fails the running measurement at once and is ignored while none runs. A cancelled measurement does not consume an armed failure. | MD-14; protocol `nibp-failure.ts`, `device-conditions.ts`; C3-NBP-022 analogy |
| B8-NBP-061 | A failed measurement: no result; the cuff empties at 50 mmHg/s; the values read `---/---` and `(---)`; the window message of the kind; no completed tone; `nibpFailed { kind }` is sent. Window messages: `weakPulse` `Weak pulsation`, `motion` `Artifacts`, `timeOut` `Long meas. time`, `overpressure` `Cuff overpressure`, `airLeak` `Air leakage`. The alarm-area text (`Check NIBP`, `NIBP cuff occlusion` or `NIBP air leakage`) belongs to 05 (B8-ALM-073). | OQ-1177 |
| B8-NBP-062 | A failure message stays until the next measurement starts. NIBP Auto and STAT continue after a failure (STAT: B8-NBP-050). | OQ-1177 |
| B8-NBP-063 | Start with the cuff off the patient (`attachments.nibpCuff` false): `Cuff 0` stays for 10 s, then the measurement ends with the window message `Cuff loose` and the alarm `NIBP cuff loose` of 05 (B8-ALM-073), the previous values stay, no tone, no device action; an armed failure stays armed. | OQ-1178 |
| B8-NBP-064 | Cuff taken off during a measurement: the measurement ends at once, the cuff pressure drops to 0, the window message `Cuff loose` and the alarm `NIBP cuff loose` of 05 (B8-ALM-073), the previous values stay, no device action; an armed failure stays armed. | OQ-1178 |
| B8-NBP-065 | The cuff off while no measurement runs gives no message. | OQ-1178 |

### NIBP menu

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-NBP-070 | Touching the NIBP window opens the menu titled `Non-Invasive Blood Pressure` with the tabs `Setup` (selected) and `Alarms`. `Setup`, left column at x 143: the NIBP Auto key (158 x 137 px, rows 0 and 1, B8-NBP-012) with the stopwatch symbol and the two-line label `NIBP`/`Auto`, `Cycle Time` (drop-down list, row 2), row 3 empty, `Completed NIBP Volume` (decrease speaker, value, increase speaker, row 4), `Display Format` (drop-down list, row 5); right column at x 443: the cuff symbol with `Start Manual NIBP` (row 0), `Start STAT` (row 1), rows 2 and 3 empty, `Cuff Size` with a pale asterisk (drop-down list, row 4), `Auto Initial Inflate` (check box, row 5), `Init. Pressure` `mmHg` (spinner with down and up arrows, row 6); `Close` at the bottom right. The rows are those of B8-SCR-071 (y 222 + 77.5 r), so the empty rows stay empty and the page ends with row 6 (y 687..744). The stopwatch (20 x 24 px) stands left of the label at x 63..82, y 241..264 (80 px left of the key and 19 px below its top); the label is right-aligned 6 px left of the key and centred on the top 58 px of the key (two lines 28 px apart); the cuff (33 x 22 px) stands at x 376..408, 67 px left of `Start Manual NIBP` and centred on its height (y 240..261); the asterisk of `Cuff Size` is a 5 x 7 px superscript in `menuAsterisk`, 3 px after the ink end of `Size`, its top at the cap top of that line, and the label block with the asterisk ends 6 px left of the field (OQ-1451). The focus starts on the NIBP Auto button. The English labels carry the device line breaks: `Cycle`/`Time`, `Completed`/`NIBP Volume`, `Display`/`Format`, `Cuff`/`Size`, `Start`/`Manual NIBP`, `Auto Initial`/`Inflate` and `NIBP`/`Auto`. | OQ-1183, OQ-1451 |
| B8-NBP-071 | `Cycle Time` opens a list of five visible entries with a scroll bar, the current value highlighted; a choice applies at once (B8-NBP-043). | - |
| B8-NBP-072 | `Completed NIBP Volume` steps by 1 between 0 and 10 like `Beat Volume` (B8-ECG-053); it applies to the next result. | - |
| B8-NBP-073 | `Display Format` lists `Sys/Dia (Mean)`, `(Mean) Sys/Dia`. | - |
| B8-NBP-074 | `Cuff Size` lists `Adult`, `Child`, `Infant`; `Adult` is the factory value; choosing `Child` or `Infant` shows the Not Implemented notice (11) and `Adult` stays. | MD-7; OQ-1181 |
| B8-NBP-075 | `Auto Initial Inflate` (factory checked, B8-SET-124): while checked, `Init. Pressure` is greyed and shows the initial pressure of the cuff size (`135`); unchecking it enables the spinner with that value. | - |
| B8-NBP-076 | `Init. Pressure` spinner: 100-250 mmHg in steps of 5 (B8-SET-125, factory 135); stops at both ends; applies per B8-NBP-022. | OQ-1180 |
| B8-NBP-077 | The `Alarms` tab belongs to 05. Venous stasis (`Start Venous Stasis`) exists only with another module and is not offered. | - |

## CO2 and respiration rate

The monitor measures CO2 with a sidestream module through a sampling line. The module is always present (MD-2); the server attachment `co2Line` stands for the sampling line connected to the patient's airway. The respiration rate comes from CO2 only (MD-12).

Window message order of the CO2 window: `Calibrating`, `Check sample line`, `Apnea deactivated`.

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-CO2-001 | After every switch-on the CO2 module calibrates: the CO2 window shows the window message `Calibrating` and no values for 20 s; the capnogram row shows the flat line at zero. | OQ-1187 |
| B8-CO2-002 | CO2 window: label `CO2` and unit `mmHg` at the top left, the alarm limits at the top right (05), the EtCO2 value large with the small label `Et`, and below it `Fi <n>` (FiCO2) and `RR <n> /min` (respiration rate from CO2) small. | OQ-1186 |
| B8-CO2-003 | EtCO2 is the plateau maximum of the last exhalation, the server `etco2` rounded, updated at the end of each exhalation; FiCO2 is the minimum of the last inspiration taken from the capnogram (0 with the waveform engine's baseline). | OQ-1186 |
| B8-CO2-004 | RR is the server `rr` rounded, updated at the end of each breath of the capnogram. | MD-12; OQ-1199 |
| B8-CO2-005 | Capnogram row (02): label `CO2` at the top left, the scale maximum at the top and `0` at the bottom of the row; one cycle per breath at the server `rr`, rising at exhalation to a plateau at the server `etco2` and falling to 0 at inspiration (waveform engine); with `rr` 0 a flat line at zero. Chest compressions modulate it as the server provides. Chest compressions without ventilation (`flags.cprInProgress` with `rr` 0) move CO2 but are no breath: while they run, EtCO2 shows the server `etco2` and the capnogram shows their trace, also during the apnea display (B8-CO2-012). | L15 and C3 waveform engine analogy; OQ-1189 |
| B8-CO2-006 | `Scale` `0 - 50`, `0 - 75`, `0 - 100` mmHg (B8-SET-130, factory `0 - 50`). Values above the scale are clipped at the top of the row, and the waveform message `Over scale` is shown while they are. | OQ-1189 |
| B8-CO2-007 | `CO2 Sweep Speed` `0.625 mm/s`, `6.25 mm/s`, `12.5 mm/s`, `25 mm/s`, `50 mm/s` (B8-SET-131, factory `6.25 mm/s`). | OQ-1190 |
| B8-CO2-008 | Sampling line not attached since switch-on: no values, flat line at zero, no window message. | OQ-1188 |
| B8-CO2-009 | Line attached (after the calibration): the values appear at the end of the first complete breath; until then no value, except EtCO2 during chest compressions without ventilation (B8-CO2-005). | OQ-1188 |
| B8-CO2-010 | Line taken off after values were shown since switch-on: the window message `Check sample line`, no values, flat line at zero, in the frame the line comes off. Put back on: the message goes and B8-CO2-009 applies. The technical alarm belongs to 05. | OQ-1188 |
| B8-CO2-011 | While the sampling line is attached, the calibration is over and the CO2 alarms of 05 are not armed (B8-ALM-054: 60 s of measurement without apnea and a displayed RR of at least 3 /min), the window message `Apnea deactivated` is shown. | OQ-1191 |
| B8-CO2-012 | Apnea display: with the line attached and no breath for the apnea limit (`alarms.apneaLimitS`, factory 20 s, B8-SET-211), RR shows `0` and EtCO2 shows `0`; the capnogram is the flat line at zero. Chest compressions do not stop or delay it, but EtCO2 and the capnogram follow them while they run (B8-CO2-005); when they stop, EtCO2 shows `0`. The values return at the end of the next breath. The alarm `Apnea (CO2)` belongs to 05. | OQ-1191 |
| B8-CO2-013 | The unit is always mmHg; `%` and `kPa` are not offered. | OQ-1193 |
| B8-CO2-014 | Touching the CO2 window opens the menu titled `Airway Gas` with the submenu tab `CO2` (the only one) and the tabs `Setup` (selected) and `Alarms`. `Setup`: `Scale`, `CO2 Sweep Speed`, `Show with EtCO2` (drop-down lists), `FiO2 level`, `N2O level` (drop-down lists); `Close` at the bottom right. The focus starts on `Scale`. | OQ-1192 |
| B8-CO2-015 | `Scale` and `CO2 Sweep Speed` list the values of B8-CO2-006 and B8-CO2-007 and apply at once. `Show with EtCO2` lists `FiCO2` and `FiO2`; choosing `FiO2` shows the Not Implemented notice (11) and `FiCO2` stays. `FiO2 level` and `N2O level` show the Not Implemented notice when touched. The `Alarms` tab belongs to 05. | OQ-1192 |

## Temperature

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-TMP-001 | Temperature window: the site label (factory `T1`) and the unit `°C` at the top left, the alarm limits at the top right (05), the value with one decimal (`36.9`). There is no waveform. | MD-12 |
| B8-TMP-002 | The value is the server `temperatureC` rounded to 0.1 °C, redrawn once per second; it appears at the first redraw after the probe is on (`attachments.tempProbe`). | OQ-1194 |
| B8-TMP-003 | Probe not on since switch-on: no value, no window message. | OQ-1194 |
| B8-TMP-004 | Probe taken off after a value was shown since switch-on: no value and the window message `No sensor detected`. | OQ-1194 |
| B8-TMP-005 | `Measurement` `Off`: the value field reads `Off`, no window message and no temperature alarms (05); `On` (factory) restores B8-TMP-002..B8-TMP-004. | OQ-1196 |
| B8-TMP-006 | Touching the temperature window opens the menu titled `Temperature` with the submenu tabs `T1` (selected) and `T2` and the tabs `Setup` (selected) and `Alarms`. `Setup`: `Measurement` (`On`, `Off`), `Label` (drop-down list); `Close` at the bottom right. The `T2` tab shows the Not Implemented notice (11); `Alarms` belongs to 05. | OQ-1195 |
| B8-TMP-007 | `Label` lists `T1`, `Eso`, `Naso`, `Tymp`, `Rect`, `Axil`, `Skin`, `AirW`, `Room`, `Myo`, `Core`, `Surf`, `Blad` (B8-SET-141, factory `T1`); a choice renames the window at once. | - |

## Menus of this file

Panel framework, `Close`, focus and timeouts: 02. "notice" = the Not Implemented notice of 11.

| Menu | Opened by | Tabs | Fields (in scope) | Notice or other chapter | Source |
| --- | --- | --- | --- | --- | --- |
| `ECG` | HR window | `ECG` (`ST`, `QT`, `Arrhythmia`: notice); `Setup`, `Advanced` (notice), `HR/PR Alarms` (05), `PVC/SVC Alarms` (notice) | `ECG 1 Lead`, `ECG 2 Lead`, `ECG 3 Lead`, `Beat Volume`, `Beat Source`, `Size`, `Hemo Sweep Speed` | `Va Lead Position`, `ECG Source`, `All ECG Waveforms`: notice; `Update Lead Set` greyed; `12 Lead Analysis`: 10 | B8-ECG-050..B8-ECG-056 |
| `SpO2` | SpO2 window | `SpO2` (`SpO2(2)`: notice); `Setup`, `Alarms` (05) | `Size`, `Hemo Sweep Speed`, `Primary HR Source`, `Show Pulse Rate`, `Averaging`, `Beat Volume`, `Beat Source`, `Variable Beat Tone Source` | `Sensitivity` `Maximum`, `Variable Beat Tone Source` `SpO2(2)`: notice | B8-SPO-020..B8-SPO-028 |
| `Non-Invasive Blood Pressure` | NIBP window | `Setup`, `Alarms` (05) | NIBP Auto button, `Cycle Time`, `Start Manual NIBP`, `Start STAT`, `Completed NIBP Volume`, `Display Format`, `Cuff Size`, `Auto Initial Inflate`, `Init. Pressure` | `Cuff Size` `Child`, `Infant`: notice | B8-NBP-070..B8-NBP-077 |
| `Airway Gas` | CO2 window | `CO2`; `Setup`, `Alarms` (05) | `Scale`, `CO2 Sweep Speed`, `Show with EtCO2` (`FiCO2`) | `Show with EtCO2` `FiO2`, `FiO2 level`, `N2O level`: notice | B8-CO2-014, B8-CO2-015 |
| `Temperature` | temperature window | `T1` (`T2`: notice); `Setup`, `Alarms` (05) | `Measurement`, `Label` | - | B8-TMP-006, B8-TMP-007 |

## NIBP transitions

States: `idle`, `starting` (`Cuff 0`, pump not yet running), `inflating`, `deflating` (steps), `venting` (after a result, a failure or a cancel), `noCuff` (B8-NBP-063). Modes beside the state: `auto` (on/off), `stat` (on/off with its 5 min timer). Timers: `timer.pumpStart` 1.0 s, `timer.step` 1.0-3.0 s, `timer.noCuff` 10 s, `timer.stat` 5 min, `timer.statGap` 4 s, `timer.autoSlot` (next grid time, B8-NBP-041, B8-NBP-042).

| From | Event | Condition | To | Actions | Source |
| --- | --- | --- | --- | --- | --- |
| `idle` | `NIBP Start`, `Start Manual NIBP` | cuff on | `starting` | `Cuff 0`; keys `NIBP Cancel`, `Cancel NIBP`; start mode `Manual` | B8-NBP-010, B8-NBP-020 |
| `idle` | `NIBP Auto Start`, `Start Cycling` | cuff on | `starting` | `auto` on; keys `NIBP Auto Stop`, `Stop Cycling`; start mode `Auto` | B8-NBP-011, B8-NBP-041 |
| `idle` | `timer.autoSlot` | `auto` on, `stat` off, cuff on | `starting` | start mode `Auto` | B8-NBP-041, B8-NBP-042 |
| `idle`, any running state | `Start STAT` | - | `starting` | running measurement cancelled without result; `stat` on, `timer.stat` started; start mode `STAT` | B8-NBP-050 |
| `idle` | `timer.statGap` | `stat` on, `timer.stat` running | `starting` | start mode `STAT` | B8-NBP-050 |
| `idle` | any start | cuff off | `noCuff` | `Cuff 0` | B8-NBP-063 |
| `noCuff` | `timer.noCuff` | - | `idle` | `Cuff loose`; previous values stay | B8-NBP-063 |
| `starting` | `timer.pumpStart` | - | `inflating` | pressure rises 25 mmHg/s | B8-NBP-020, B8-NBP-021 |
| `inflating` | target reached | - | `deflating` | first step; systolic search armed per B8-NBP-024 | B8-NBP-022..B8-NBP-024 |
| `deflating` | `timer.step` | next step above end pressure | `deflating` | pressure -10 mmHg (or one re-inflation per B8-NBP-024) | B8-NBP-023, B8-NBP-024 |
| `deflating` | `timer.step` | end pressure reached, no failure armed | `venting` | result, `nibpMeasured`, `tone-nibp-done` (or B8-NBP-030 when pulseless) | B8-NBP-025..B8-NBP-030 |
| `deflating` | `timer.step` | end pressure reached, failure armed | `venting` | dashes, failure message, `nibpFailed` | B8-NBP-060, B8-NBP-061 |
| `starting`, `inflating`, `deflating` | `failNibpNow` | - | `venting` | dashes, failure message, `nibpFailed` | B8-NBP-060, B8-NBP-061 |
| `starting`, `inflating`, `deflating`, `noCuff` | `NIBP Cancel`, `Cancel NIBP` | - | `venting` | no result; `stat` off if on | B8-NBP-013, B8-NBP-052 |
| `starting`, `inflating`, `deflating`, `noCuff` | `NIBP Auto Stop`, `Stop Cycling` | start mode `Auto` | `venting` | `auto` off; no result | B8-NBP-011 |
| `starting`, `inflating`, `deflating` | `nibpCuff` false | - | `idle` | pressure 0, `Cuff loose` | B8-NBP-064 |
| `venting` | pressure 0 | - | `idle` | `Cuff` removed; `timer.statGap` while `stat`; next `timer.autoSlot` | B8-NBP-025, B8-NBP-042, B8-NBP-050 |
| any | `timer.stat` | - | same | `stat` off after the running measurement; no new STAT start | B8-NBP-051 |

## Timings

| Item | Value | Source |
| --- | --- | --- |
| `Lead changed` message | 10 s | B8-ECG-005, OQ-1147 |
| Valid ECG to first HR value | 5 s | B8-ECG-022, OQ-1148 |
| No QRS to HR `0` | 6 s | B8-ECG-023, OQ-1148 |
| `AUTO` back from pleth to ECG | 5 s after ECG1 is valid | B8-ECG-024, OQ-1149 |
| ECG and pleth sweep | 25 mm/s = 85 px/s (factory) | B8-ECG-014 |
| SpO2 probe on to pleth / to values | 2 s / 8 s | B8-SPO-003, OQ-1157 |
| SpO2 and PR redraw; averaging | 1 s; `Averaging` (factory 8 s) | B8-SPO-002, B8-SPO-024 |
| NIBP start to pump | 1.0 s | B8-NBP-020, OQ-1167 |
| NIBP inflation, systolic search | 25 mmHg/s | B8-NBP-021, B8-NBP-024, OQ-1167 |
| NIBP deflation step | 10 mmHg per 2 beats, 1.0-3.0 s per step | B8-NBP-023, OQ-1169 |
| NIBP venting | 50 mmHg/s | B8-NBP-013, B8-NBP-025 |
| NIBP example duration | 20.4 s to the result (126/81, HR 60, target 135) | B8-NBP-026 |
| NIBP cuff off at start to `Cuff loose` | 10 s | B8-NBP-063, OQ-1178 |
| NIBP Auto | first at once, then clock grid; at least 30 s from an end to the next automatic start | B8-NBP-041, B8-NBP-042 |
| STAT | 5 min; 4 s from a result to the next start | B8-NBP-050, B8-NBP-051 |
| NIBP cuff pressure redraw | at least 4 per second | B8-NBP-006 |
| CO2 calibration after switch-on | 20 s | B8-CO2-001, OQ-1187 |
| CO2 apnea display | `alarms.apneaLimitS` (factory 20 s) without a breath | B8-CO2-012, OQ-1191 |
| `Apnea deactivated` | until the CO2 alarms of 05 are armed (B8-ALM-054) | B8-CO2-011 |
| Temperature redraw | 1 s | B8-TMP-002 |

## Sounds

Tone ids, frequencies, durations, pitch mapping and loudness per volume step are in 12.

| Tone | When | Volume | Source |
| --- | --- | --- | --- |
| `tone-beat` | each QRS of the valid ECG1 lead while the beat source is ECG | `Beat Volume` (0 = silent) | B8-ECG-031..B8-ECG-034 |
| `tone-pulse` | each pleth pulse while the beat source is the pleth and the SpO2 measurement has a value | `Beat Volume` | B8-ECG-031, B8-SPO-007 |
| pitch by saturation | `tone-pulse` always; `tone-beat` while `Variable Beat Tone Source` is `SpO2` and SpO2 has a value | - | B8-ECG-033 |
| `tone-nibp-done` | each NIBP result (not on cancel, failure or a pulseless snapshot) | `Completed NIBP Volume` (0 = silent) | B8-NBP-029 |
| NIBP pump | not modelled | - | OQ-1182 |

## Configuration

Setup profile fields of this file (groups of 03). Applied at every switch-on (MD-9); menu changes last until switch-off.

| ID | Setup field | On-screen setting | Values | Factory | Source |
| --- | --- | --- | --- | --- | --- |
| B8-SET-100 | `ecg.ecg1Lead` | `ECG 1 Lead` | `I`, `II`, `III`, `aVR`, `aVL`, `aVF`, `V1`..`V6` | `II` | B8-ECG-004 |
| B8-SET-101 | `ecg.ecg2Lead` | `ECG 2 Lead` | as B8-SET-100 | `V1` | B8-ECG-004 |
| B8-SET-102 | `ecg.ecg3Lead` | `ECG 3 Lead` | as B8-SET-100 | `aVL` | B8-ECG-004 |
| B8-SET-103 | `ecg.size` | `Size` | `0.5x`, `1x`, `2x`, `4x` | `1x` | B8-ECG-012 |
| B8-SET-104 | `ecg.hemoSweepSpeedMmPerS` | `Hemo Sweep Speed` | 6.25, 12.5, 25, 50 | 25 | B8-ECG-014; OQ-1143 |
| B8-SET-105 | `ecg.beatVolume` | `Beat Volume` | 0-10 | 0 | B8-ECG-030; OQ-1150 |
| B8-SET-106 | `ecg.beatSource` | `Beat Source` | `primaryHr`, `ecg`, `pleth` | `primaryHr` | B8-ECG-031 |
| B8-SET-107 | `ecg.primaryHrSource` | `Primary HR Source` | `auto`, `ecg`, `pleth` | `auto` | B8-ECG-024 |
| B8-SET-110 | `spo2.size` | `Size` (SpO2) | `1x`, `2x`, `4x`, `8x` | `1x` | B8-SPO-022 |
| B8-SET-111 | `spo2.showPulseRate` | `Show Pulse Rate` | on, off | on | B8-SPO-023; OQ-1163 |
| B8-SET-112 | `spo2.averagingS` | `Averaging` | 2, 4, 8, 10, 12, 14, 16 | 8 | B8-SPO-024 |
| B8-SET-113 | `spo2.variableBeatToneSource` | `Variable Beat Tone Source` | `spo2`, `off` | `off` | B8-SPO-027; OQ-1153 |
| B8-SET-120 | `nibp.cycleTimeMin` | `Cycle Time` | 1, 2, 2.5, 3, 4, 5, 10, 15, 20, 30, 60, 120, 240 | 15 | B8-NBP-040; OQ-1173 |
| B8-SET-121 | `nibp.completedVolume` | `Completed NIBP Volume` | 0-10 | 3 | B8-NBP-029 |
| B8-SET-122 | `nibp.displayFormat` | `Display Format` | `sysDiaMean`, `meanSysDia` | `sysDiaMean` | B8-NBP-002, B8-NBP-003 |
| B8-SET-123 | `nibp.cuffSize` | `Cuff Size` | `adult` | `adult` | B8-NBP-074; MD-7 |
| B8-SET-124 | `nibp.autoInitialInflate` | `Auto Initial Inflate` | on, off | on | B8-NBP-075 |
| B8-SET-125 | `nibp.initPressureMmHg` | `Init. Pressure` | 100-250 in steps of 5 | 135 | B8-NBP-076; OQ-1180 |
| B8-SET-130 | `co2.scaleMaxMmHg` | `Scale` | 50, 75, 100 | 50 | B8-CO2-006; OQ-1189 |
| B8-SET-131 | `co2.sweepSpeedMmPerS` | `CO2 Sweep Speed` | 0.625, 6.25, 12.5, 25, 50 | 6.25 | B8-CO2-007; OQ-1190 |
| B8-SET-140 | `temperature.measurement` | `Measurement` | on, off | on | B8-TMP-005 |
| B8-SET-141 | `temperature.label` | `Label` | `T1`, `Eso`, `Naso`, `Tymp`, `Rect`, `Axil`, `Skin`, `AirW`, `Room`, `Myo`, `Core`, `Surf`, `Blad` | `T1` | B8-TMP-007 |

Not in the profile: the NIBP Auto and STAT state (off at switch-on, B8-NBP-045), the CO2 unit (always mmHg, B8-CO2-013), the waveform filter (label only, B8-ECG-016).

## Server interface

- Patient facts read: the rhythm waveform and QRS events, the pleth pulse events and the capnogram of the waveform engine; vitals `hr`, `spo2`, `perfusionIndex`, `systolic`, `diastolic`, `mean`, `etco2`, `rr`, `temperatureC`; attachments `ecgLeads { set, off }`, `spo2Probe`, `nibpCuff`, `co2Line`, `tempProbe`; flags `cprInProgress`, `motion`, `ecgNoise`, `pulsePresent`. `pads`, `cohb`, `methb` are not used.
- Device actions sent: `nibpMeasured { systolic, diastolic, mean }` at every NIBP result (B8-NBP-028); `nibpFailed { kind }` for instructor failures only, with the unchanged kinds `weakPulse`, `motion`, `timeOut`, `overpressure`, `airLeak` (B8-NBP-061). `twelveLeadAcquired` belongs to 10. Nothing else.
- Instructor conditions: `nextNibpFailure` of this model's conditions schema and the command `failNibpNow` (B8-NBP-060). No other condition is needed for this file.
- ECG lead description for the control panel (`ecgLeads` of the device definition): the offered leads of B8-ECG-001 and the electrodes of B8-ECG-002.

## Not implemented entry points

Each shows the Not Implemented notice of 11 and leaves the open menu as it is: in the `ECG` menu the submenu tabs `ST`, `QT`, `Arrhythmia`, the tab `PVC/SVC Alarms`, the tab `Advanced` (waveform filter, QRS width, lead analysis, `Relearn QRS`, pacemaker detection, second HR source, PVC, ST and QT fields, grid), `Va Lead Position`, `ECG Source`, `All ECG Waveforms`; in the `SpO2` menu the submenu tab `SpO2(2)`, `Sensitivity` `Maximum`, `Variable Beat Tone Source` `SpO2(2)`; in the `Non-Invasive Blood Pressure` menu `Cuff Size` `Child` and `Infant`; in the `Airway Gas` menu `Show with EtCO2` `FiO2`, `FiO2 level`, `N2O level`; in the `Temperature` menu the tab `T2`. The `Monitor Setup` > `Parameter Setup` path to the menus of this file (B8-OPT-033) and the out-of-scope parameters (impedance respiration, invasive pressures, gases, delta temperature, unit settings, colours), are owned by 11. `12 Lead Analysis` belongs to 10.
