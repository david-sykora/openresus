# 05 Alarms

**Deferred.** The alarm system is not simulated yet (MD-2). The device behaves as with every physiological alarm disabled, and shows that state as in defibrillation mode, where physiological alarms are not monitored: a crossed bell with the limits printed in every parameter field, no alarm tone, no jog-dial light, no reminder signal, no alarm history. Technical texts that tell the trainee about a missing or loose sensor, electrode or cable, or about the battery, are shown in the status/alarm line as information only.

Conformance: the requirements of the sections "Alarm-off look", "Technical texts as information" and "Alarm controls and context-menu rows" are implemented. Every requirement of the section "Real alarm system" starts with "(deferred)" and is `deferred` in the conformance matrix. Geometry and colours of fields and of the status/alarm line belong to 02, the texts to 12, the Not Implemented notice to 11. "Dark palette" is the setup value `inverted`, "light palette" the setup value `default`.

## Alarm-off look

| ID | Behaviour |
| --- | --- |
| C3-ALM-001 | The device behaves as if every physiological alarm were disabled, in every mode: no limit is evaluated, no parameter field is ever shown in inverted colours, no alarm tone and no reminder signal sounds, the jog dial never lights for an alarm (its only light is the start-up flash of 01), and there is no alarm history. A server value beyond a printed limit (for example HR 40 with the lower limit `50`) changes nothing but the value. (MD-2) |
| C3-ALM-002 | Every parameter field of the fixed view (`HR`, `SpO2`, `PR`, `NIBP`, `CO2`) shows the symbol "physiological alarm disabled" (bell crossed out) in place of the alarm symbol in its top right corner (13 x 13 px, position of C3-SCR-021), in the parameter colour, in monitoring, AED, manual and pacer mode and in both palettes. |
| C3-ALM-003 | The limits stay printed beside the value, upper above lower, right-aligned in the parameter colour (C3-SCR-021), taken at switch-on from the setup profile (`alarms.hrLimitsPerMin`, `alarms.spo2LimitsPercent`, `alarms.prLimitsPerMin`, `alarms.co2LimitsMmHg`; factory values): HR `120` / `50`, SpO2 `--` / `90`, PR `120` / `50`, CO2 `50` / `30` mmHg, shown as `6.7` / `4.0` in kPa (C3-CO2-008). The NIBP field has no limits column. A limit that is switched off in the profile shows `--`. |
| C3-ALM-004 | The oximeter hourglass (calibrating, C3-SPO-004) replaces the crossed bell, and the NIBP clock (interval mode, C3-NBP-016) alternates with it, exactly as they would with the normal bell. The question mark of low confidence is not triggered in v1 (C3-SPO-009). |

## Technical texts as information

| ID | Behaviour |
| --- | --- |
| C3-ALM-005 | An in-scope technical text (table below) is shown in the left part of the status/alarm line in the look of an active alarm, from x 0 to x 355 (02, C3-SCR-015), over the patient label and the time block; the energy block and the connection icon stay visible. Layout: the alarm symbol (bell outline, 14 x 14 px at x 6..19, y 5..18), then from x 26 `(<n>)` with the number of active texts (also `(1)`), the priority marks `!!!`, `!!` or `!` and the long text form, separated by single spaces, in the status text class of 02 (cap 11 px, regular). Colours (OQ-634): high red (light palette `#C50000` with white text; dark palette salmon `#E89088` with text `#2B2220`); medium yellow (`#F0D040` with black text in both palettes); low blue (light palette `#0000A5` with white text; dark palette `#40B0E8` with text `#002850`). It is visual only: no tone, no jog-dial light, it cannot be confirmed (the Alarm key shows the Not Implemented notice, C3-ALM-006) and it is not stored in a history. Physiological texts (`HR < 50/min`, `RR > 18/min`, ...) never appear. |
| C3-ALM-009 | With several texts active the line shows one of them: the highest priority first, among equal priorities the newest; `(<n>)` counts all active texts. When the shown text ends, the next one by the same order appears at once (OQ-636). |
| C3-ALM-010 | A text is added when its condition starts, after the delay its owning requirement states, and removed in the frame its condition ends, at switch-off, or when its owning requirement replaces it; no key removes it. With no text active the status/alarm line shows the patient label and the time block again (C3-SCR-008, C3-SCR-009). (an alarm is active for as long as its triggering condition is present; OQ-634) |

In-scope technical texts of the monitoring channels (the texts of the other areas follow in the second table):

| Text (long form) | Priority | Shown while | Owning requirement | Source |
| --- | --- | --- | --- | --- |
| `ECG electrode <X> loose` | medium | exactly one electrode of the connected cable is off, after the cable delivered a valid ECG in this mission | C3-ECG-019 | - |
| `ECG electrodes loose` | medium | two or more electrodes are off (same arming) | C3-ECG-019 | - |
| `ECG cable (4-pole) loose` | medium | the ECG cable is off the patient after it delivered a valid ECG | C3-ECG-019 | - |
| `ECG cable (6-pole) loose` | medium | the 6-pole cable is off after it delivered a valid chest lead | C3-ECG-019 | - |
| `Oxi: Calibrating` | low | the 10 s calibration after the SpO2 sensor is put on | C3-SPO-004 | - |
| `Oxi sensor loose` | medium | the SpO2 sensor is off after a valid reading | C3-SPO-009 | - |
| `Oxi: Low perfusion` | medium | perfusion index below 0.3 % while measuring | C3-SPO-009 | - |
| `CO2 sensor loose` | high | the CO2 sensor is off after it was ready | C3-CO2-009 | - |
| `NIBP weak signal`, `NIBP noisy/erratic signal`, `NIBP measurement failed`, `NIBP cuff overpressure` | medium | after an instructor failure of the matching kind, until the next start, at most 60 s | C3-NBP-022 | - |
| `NIBP inflating impossible` | medium | after the failure `airLeak` or a start without cuff, until the next start, at most 60 s | C3-NBP-022, C3-NBP-023 | - |
| `NIBP automeas. failed` | medium | together with the failure text of an automatic measurement | C3-NBP-022 | - |
| `NIBP no signal` | medium | after a pulseless snapshot, until the next start, at most 60 s | C3-NBP-025 | - |

No other technical text exists in this area, because the condition cannot occur or the feature is out of scope: defective, invalid or expired sensors and cables, interference, a low confidence of the SpO2 value (C3-SPO-009), faults of a module, the hardware faults and the range of the NIBP measurement (C3-NBP-025), apnoea and the VT/VF surveillance (deferred below).

In-scope technical texts of the other areas. They use the same display rule; their triggers are defined by the owning requirements.

| Text (long form) | Priority | Shown while | Owning requirement | Source |
| --- | --- | --- | --- | --- |
| `Battery low` | high | a present battery is below 20 % on battery operation | C3-PWR-045 | - |
| `No battery inserted` | high | a battery slot is empty | C3-PWR-046 | - |
| `Selftest failed` | high | from the end of the start-up after a failed self-test until switch-off | C3-PWR-016 | - |
| `Connect therapy electr.` | high | the pads are not plugged into the device in AED or manual mode | C3-AED-026, C3-MAN-063 | - |
| `Therapy electrodes loose` | high | the pads are plugged in but off the patient after they had contact, in AED or manual mode | C3-AED-028, C3-MAN-010 | - |
| `No ECG cable (Pacer)` | high | the active pacer is in DEMAND or OVERDRIVE without a valid lead II | C3-PAC-061 | - |
| `Pacer circuit open` | high | the active pacer has the pads off the patient (circuit open) | C3-PAC-089 | - |

Battery faults are not simulated (C3-PWR-047). An aborted shock has no text in the status/alarm line while the alarm system is deferred; the trainee sees the panel texts `Shock aborted` (manual mode, C3-MAN-040) and `Shock aborted - Perform CPR` (AED mode, C3-AED-052) instead (OQ-761).

## Alarm controls and context-menu rows

| ID | Behaviour |
| --- | --- |
| C3-ALM-006 | Alarm key (`button_bell`): a short press and a hold of more than 3 s both show the Not Implemented notice (11, C3-OPT-004, C3-OPT-005) in every powered-on state; neither removes a technical text nor suspends anything. |
| C3-ALM-007 | The alarm rows of the parameter context menus of 04 (`Alarm ON`, `Autolimits`, `VT/VF alarm ON`) are drawn in the greyed text colour of 02. The jog dial can highlight them like any row; a press on them has no effect: no notice, no tone, the menu stays open with the row highlighted. The toggle rows read `Alarm ON` and `VT/VF alarm ON` (the action that would enable the deferred function) to match the crossed bell; the device shows `Alarm OFF` and `VT/VF alarm OFF` while an alarm is enabled (OQ-635). |
| C3-ALM-008 | The main-menu item `Alarms` with its submenu `Settings`, `Limits`, `Autolimits` (order of C3-OPT-031) is navigable like every main-menu item, and each leaf shows the Not Implemented notice (11). The limits come only from the setup profile (C3-ALM-003). |

## Real alarm system

The behaviour of the alarm system for a later version; nothing in this section is simulated in v1.

| ID | Behaviour |
| --- | --- |
| C3-ALM-011 | (deferred) Classes: high, medium and low priority; physiological alarms (a value beyond a limit) and technical alarms (sensor, cable, device); active alarms (condition present) and non-active alarms (condition gone, kept in the history for information). A higher priority is never interrupted by a lower one. In AED and manual mode only technical alarms are signalled and no physiological alarm event is stored. |
| C3-ALM-012 | (deferred) Physiological alarms with a text that names the parameter, the side of the limit and its value: HR, PR and RR below or above their limits (high); SpO2, CO2 (mmHg or kPa), NIBP sys and NIBP dia below or above their limits (medium); apnoea (high, technical patient alarm, no time given). While a value is beyond its limit the parameter field is drawn in inverted colours (light palette: black field, white text; dark palette: light green field, dark text), also after the alarm is confirmed, until the value is back or the alarm of that parameter is disabled. |
| C3-ALM-013 | (deferred) Status/alarm line and history: the alarm symbol, `(<n>)` active alarms, `!!!`, `!!`, `!` and the text with the limit on the priority colour. A first press of the Alarm key opens the alarm history (last 8 alarms with time; up to 256 kept; sorted active before non-active, then by priority, then newest first); each further press confirms the newest alarm and removes it from the line. Some technical alarms in red type cannot be removed. |
| C3-ALM-014 | (deferred) Alarm tones, only the highest active priority sounds: high = 10 pulses of 90 ms in two groups of five (523, 659, 784, 784, 1047 Hz; 50 ms between pulses, 190 ms between pulses 3 and 4), repeated every 10 s; medium = 3 pulses of 130 ms (523, 659, 784 Hz), 250 ms apart, repeated every 20 s; low = 2 pulses of 190 ms (523, 659 Hz), 250 ms apart, once. Onsets of a high burst: 0, 0.14, 0.30, 0.54, 0.68 s, second group 1.12 s later. |
| C3-ALM-015 | (deferred) Jog-dial light for the highest active alarm: high red 2 Hz with 40 % on, medium yellow 0.5 Hz with 40 % on, low cyan steady; reminder white 110 ms. High priority is red 0.2 s on / 0.3 s off. |
| C3-ALM-016 | (deferred) Suspension: holding the Alarm key more than 3 s suspends the physiological alarms for a set time with a message and a countdown in the line (1 per second); another 3 s hold ends it with a message. |
| C3-ALM-017 | (deferred) Reminder signal: while an alarm is disabled or suspended, one pulse of 110 ms at 3.5 kHz every 60 s. |
| C3-ALM-018 | (deferred) Context rows and menus: `Alarm OFF` / `Alarm ON` switches the alarm of one parameter (crossed bell while off; an active alarm of it is confirmed automatically; it is enabled again when the field is no longer shown); `Autolimits` sets the limits of that parameter from the current value; `VT/VF alarm OFF` / `VT/VF alarm ON` switches the VT/VF surveillance. Main menu `Alarms` ► `Limits` (manual limits), `Settings`, `Autolimits` (dialog with all automatically set limits, `OK` keeps them, `Cancel` the previous ones). |
| C3-ALM-019 | (deferred) VT/VF surveillance in monitoring mode: an alarm of high priority, and a message when the surveillance is switched. |
| C3-ALM-020 | (deferred) Volume `Alarming` ► `Volume` 3-10, never below `Min. volume`; covert mode (no speaker output and no jog-dial light; alarms only in the history) and clinic mode (low-priority alarms repeated every 30 s until confirmed). |
| C3-ALM-021 | (deferred) Technical alarms with tone and jog-dial light, confirmable with the Alarm key, and the abbreviated text form on the patient-module screen (not modelled in the compact device). |

Factory limits of the deferred system (only the printed values are used in v1, C3-ALM-003): HR 50-120 /min, SpO2 lower 90 % (upper off), PR 50-120 /min, CO2 30-50 mmHg, RR 8-18 /min, NIBP sys 80-200 mmHg, NIBP dia 40-100 mmHg (sys and dia only in their own fields, which the fixed view does not show).
