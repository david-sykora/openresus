# 04 Monitoring

Patient-side signals (rhythm and QRS events, vitals, which sensors are on the patient, CPR, motion and noise flags) come from the server patient model. The device decides how to show them: leads, gain, sweep, scales, timing, texts. This file owns the content and behaviour of the ECG, SpO2, CO2 and NIBP parameter fields and curve fields, their context menus, the QRS softkey context menu and the NIBP user interface. Geometry, fonts, colours and the generic field, curve, highlight and menu components belong to 02 (`C3-SCR-xxx`); the alarm-off look and the display of technical texts belong to 05; all texts are catalogued in 12.

Conventions. The device runs one fixed monitoring view, the factory View 1 of 02 (C3-SCR-075, C3-SCR-076): parameter fields `HR`, `SpO2`, `PR`, `NIBP`, `CO2` (left to right) and curve fields 1 `Auto II/DE`, 2 `III`, 3 `Pleth`, 4 `CO2`. The alarm system is deferred (05): every field shows the alarm-off symbol with its limits, and the technical texts of this file are shown as information in the status/alarm line (C3-ALM-005). "Dark palette" is the setup value `inverted`, "light palette" the setup value `default`. Texts in backticks are exact English screen texts. Event names follow 01 and 11 (`press.soft1`..`press.soft7`, `dial.rotate { delta }`, `dial.press`, `patient.*`, `server.*`, `timer.*`). Context names in this file are descriptive; the names in the code can differ ([13-statechart](13-statechart.md#how-the-statechart-maps-to-the-code)).

## ECG

### Sources and leads

| ID | Behaviour |
| --- | --- |
| C3-ECG-001 | ECG sources: (a) the 4-pole ECG monitoring cable with the limb electrodes R, L, F and the neutral electrode N (CODE 1 colours red, yellow, green, black; CODE 2 RA white, LA black, LL red, RL green) gives the leads `I`, `II`, `III`, `aVR`, `aVL`, `aVF` and `-aVR`; (b) the complementary 6-pole cable with the chest electrodes C1..C6 (CODE 2: V1..V6), usable only together with the 4-pole cable, adds the leads `V1`..`V6`; (c) the therapy electrodes give the lead `DE` (ECG recorded through the pads). There is no 3-wire or 5-wire cable. In monitoring the chest leads are shown in the curve fields like any other lead; all twelve leads together are shown by the diagnostic ECG (10, C3-L12-008). Paddles and spoons are out of scope. |
| C3-ECG-030 | Server lead sets on this device (the server models 3-wire, 5-wire and 12-lead cables): `ecgLeads.set` `none` = no ECG cable on the patient; `limb3` = 4-pole cable with N treated as on; `limb5` = 4-pole cable, the single chest electrode `V` is ignored (no lead uses it and its state gives no text); `twelveLead` = 4-pole and 6-pole cables. Electrode names: `RA` = R, `LA` = L, `LL` = F, `RL` = N, `V1`..`V6` = C1..C6. An electrode listed in `ecgLeads.off` is off the patient. (protocol `attachments.ts`; OQ-594) |
| C3-ECG-031 | Electrode letters in texts follow the setup field `ecg.electrodeCode` (C3-SET-051): `code1` (factory) `R`, `L`, `F`, `N`; `code2` `RA`, `LA`, `LL`, `RL`. Chest electrodes are always named `V1`..`V6`. (OQ-568) |
| C3-ECG-002 | Lead `DE` uses a fixed 0.5-25 Hz band (not configurable), never shows pacer spikes and has no implanted-pacemaker detection. |
| C3-ECG-014 | A lead is valid while all of its electrodes are on: `I` R+L; `II` R+F; `III` L+F; `aVR`, `aVL`, `aVF`, `-aVR` R+L+F; `Vn` R+L+F+Cn; `DE` the pads on the patient (`attachments.pads`). With one electrode off only the leads that use it are lost and the others continue (R off: only `III` remains, so a single ECG curve is left). N off removes no lead; it only gives its text (C3-ECG-019; OQ-584). |
| C3-ECG-003 | Auto lead (monitoring, AED and manual mode): a curve field set to `Auto II/DE` shows lead II of the 4-pole cable or DE of the pads; DE is shown preferentially when both are valid. The source changes only when the other source delivers a valid ECG (C3-ECG-014), never on the mere connection of a cable: II shown and DE becomes valid: DE; DE shown, DE lost and II valid: II. Label `DEauto` while DE is shown, `IIauto` while II is shown. With no valid ECG since switch-on the label is `DEauto`; when the shown source is lost and no other source is valid the label keeps the last source (OQ-595). In pacer mode and while the pacer is active lead II is preferred instead (09, C3-PAC-008); when that preference ends, a shown `IIauto` stays, also with DE valid, until one of the changes above occurs (OQ-639). |
| C3-ECG-004 | In AED and manual defibrillation mode curve field 1 is pre-set to `Auto II/DE`, the gain is fixed to `x1` (10 mm/mV) and `Auto` gain is off. Curve field 1 cannot be configured there: in its curve context menu the lead row and the gain row are greyed without effect (OQ-597). Curve field 2 keeps its curve context menu: its gain row works and sets the common gain of C3-ECG-010, which curve field 1 shows again in monitoring mode (OQ-638). Back in monitoring mode the monitoring lead and gain of curve field 1 return. |
| C3-ECG-005 | Curves of the fixed view (02): monitoring mode curve field 1 `Auto II/DE`, 2 `III`, 3 `Pleth`, 4 `CO2`; AED and manual mode (defibrillator view) `Auto II/DE` and `III` above the therapy panel; pacer mode (pacer view) `Auto II/DE` and `CO2` above the pacer panel. |
| C3-ECG-032 | Lead row list of an ECG curve context menu, in rotation order (clockwise = down the list; OQ-592): `Auto II/DE`, `Lead DE`, `Lead I`, `Lead II`, `Lead III`, `Lead aVR`, `Lead aVL`, `Lead aVF`, `Lead -aVR`, then `Lead V1`..`Lead V6` only while the server lead set is `twelveLead`. The row shows the current lead in the same form (`Auto II/DE`, `Lead III`, `Lead V1`). A lead can be chosen whether or not its electrodes are on; a lead that is not valid shows the no-signal line (C3-ECG-013). |

### Curve display

| ID | Behaviour |
| --- | --- |
| C3-ECG-006 | Curve label at the top left of the ECG curve field (C3-SCR-027) in the ECG colour: `IIauto` or `DEauto` for the auto lead, otherwise the plain lead name `I`, `II`, `III`, `aVR`, `aVL`, `aVF`, `-aVR`, `V1`..`V6` or `DE`. The label carries no gain (unlike the first device's `II x1.0`). |
| C3-ECG-010 | Gain: `Auto`, `x0.25`, `x0.5`, `x1`, `x2`, one setting for all ECG curves, at switch-on from `ecg.amplitude` (factory `x1`). `x1` = 10 mm/mV = 37 px per mV (3.743 px/mm, C3-SCR-002). `Auto` sets the gain so that the ECG curve with the largest amplitude fills 50 % of its curve field height; the simulator picks the largest fixed gain whose peak-to-peak QRS height stays within 50 % of the field (47 px in a 94 px field) and re-evaluates it at each lead change and each rhythm change of the server (OQ-599). Not available in AED and manual mode (C3-ECG-004). |
| C3-ECG-011 | Calibration mark at the left of every ECG curve field (C3-SCR-028): a rectangular pulse of 1 mV at the current gain with the label `1mV` (37 px high at `x1`, 18 px at `x0.5`, 9 px at `x0.25`); at `x2` the mark shows 0.5 mV (37 px) with the label `0.5mV`; with `Auto` it follows the gain in use (OQ-583). |
| C3-ECG-012 | Sweep: `12.5 mm/s`, `25 mm/s`, `50 mm/s` (46.8, 93.6, 187.1 px/s), one setting for all ECG curves, at switch-on from `ecg.speedMmPerS` (factory 25 mm/s). The trace is written left to right from x 31 (OQ-537), right of the calibration mark, to x 638 and overwrites the old trace with the erase gap of C3-SCR-030; at the right end it continues at the left. |
| C3-ECG-013 | No signal: a curve whose lead is not valid (C3-ECG-014) shows a dotted line (2 px dot, 2 px gap) at the vertical centre of its curve field in the curve colour, written by the sweep like a trace (no-signal line of C3-SCR-033). |
| C3-ECG-015 | When a new lead is confirmed in the curve context menu the label changes at once, the curve field is cleared, and the trace of the new lead starts at the left edge of the trace area 1 s later. |
| C3-ECG-016 | Filters: the monitoring band is 0.5-25 Hz (the settings `Monitoring` ► `Low pass` 25/40/150 Hz and `High pass` 0.05/0.25/0.5/0.67 Hz, C3-SET-049, are not modelled; OQ-585). The 20 Hz filter is set at switch-on from `ecg.filter20Hz` (factory off) and toggled by the filter row of the ECG curve context menu; it acts on all ECG curves including DE. While it is on, a framed `20Hz` box is drawn in the label row of the upper curve field right of the heart position (about x 127..168, y +3..+20) and the ECG traces are drawn smoothed (waveform low-pass; OQ-585). The diagnostic ECG uses its own band (0.05-150 Hz or 0.05-40 Hz) and ignores the 20 Hz filter (10, C3-L12-018). |
| C3-ECG-021 | CPR compressions (`flags.cprInProgress`), patient motion (`flags.motion`) and electrical noise (`flags.ecgNoise`) add artefact to all ECG curves including DE; the waveform engine draws it. (L15-ECG-010 analogy) |
| C3-ECG-009 | Implanted-pacemaker pulses (a flashing lozenge `♦` in the upper curve field) are never drawn: the server rhythms carry no implanted pacemaker (OQ-582). Spikes of this device's own pacer: 09. |
| C3-ECG-008 | QRS markers: a filled triangle, apex up, 5 px wide and 5 px high, in the bottom rows of the upper ECG curve field (y +89..+93 of a 94 px field), centred on the x of each QRS that drives the HR (C3-ECG-017), written at the trace position of that QRS and erased by the sweep like the trace (OQ-581). Shown while `ecg.qrsMarker` is on (factory on); none while it is off, except in manual mode with the sync mode `Sync` or `Auto Sync`, where they are always shown (C3-SYN-007, OQ-709). |
| C3-ECG-007 | Heart symbol in the label row of the upper curve field (C3-SCR-029), 14 x 14 px at x 61..74, y +7..+20, in the curve colour: drawn for 200 ms at each QRS that drives the HR (OQ-580), otherwise not drawn. When the beats come from the SpO2 pulse (C3-SPO-010) it is drawn in the SpO2 colour. |

### Heart rate

| ID | Behaviour |
| --- | --- |
| C3-ECG-017 | HR parameter field (first field): label `HR`, unit `1/min`, value in the ECG colour from the QRS events of the server rhythm (one event per beat, as L15-ECG-007) while the lead of the upper curve field is valid. HR = arithmetic mean of 6 selected R-R intervals of the last 9 beats: of the last 8 intervals the longest and the shortest are dropped (OQ-586). The value is redrawn at each QRS and follows an abrupt rate change within 5 s (rise) and 4 s (fall). Display range 18-300 /min: outside it, without a valid ECG in the upper curve field, or with no QRS for more than 3.3 s (a rate below 18/min) the value shows the no-value bars (C3-SCR-032). The HR field never changes its source; the pulse rate has its own field (C3-SPO-002). Alarm-off symbol and limits: 05. |
| C3-ECG-018 | The first HR value appears 5 s after the lead of the upper curve field becomes valid, from the intervals measured so far; until then the field shows the no-value bars (OQ-586). |

### Lead-off states

| ID | Behaviour |
| --- | --- |
| C3-ECG-019 | Lead-off texts (technical texts shown as information, C3-ALM-005; long form, medium priority). They are armed once the 4-pole cable has delivered a valid limb lead in this mission (C3-ECG-014): then one electrode off shows `ECG electrode <X> loose` (`<X>` per C3-ECG-031, for example `ECG electrode R loose`, `ECG electrode V2 loose`) and two or more electrodes off show `ECG electrodes loose`. When the server lead set becomes `none` after that, `ECG cable (4-pole) loose` replaces them; when it changes from `twelveLead` to a limb set after a valid chest lead, `ECG cable (6-pole) loose` is shown. Each text appears 1 s after its condition starts (OQ-587) and is removed in the frame the condition ends, at switch-off, or when a replacing text starts. Before the cable has delivered a valid ECG no text is shown, only the no-signal lines (OQ-596). |
| C3-ECG-020 | Pads off while a curve shows `DE` or `DEauto`: that curve shows the no-signal line from the sweep position; with the auto lead a valid lead II takes over (C3-ECG-003). The text `Therapy electrodes loose` belongs to 06 and 07. |

### QRS/pulse tone

| ID | Behaviour |
| --- | --- |
| C3-ECG-022 | QRS/pulse tone: one tone per QRS that drives the HR while the volume is not `Off`; while no valid ECG drives the HR, one tone per pleth pulse instead (pulse tone, C3-SPO-010). Sound of the factory setting (`qrsPulseTone.qrsTone` = `Tone 2`): about 431 Hz, about 0.16 s including the decay. The other tone variants (`Tone 1`..`Tone 4` of `qrsPulseTone.qrsTone`; pulse tone `qrsPulseTone.pulseTone`, factory `Tone 4`), the pitch that follows the SpO2 value with `qrsPulseTone.dynamic` (factory off) and the loudness of the volume steps are open (OQ-588). |
| C3-ECG-023 | Softkey 1 in monitoring mode reads `QRS/PT` followed by a speaker symbol for the volume: crossed speaker `Off`, plain speaker `4`, one wave `6`, two waves `8`, three waves `10`. The symbol changes in the frame the volume changes. In AED, manual and pacer mode the softkey line belongs to the panel and the volume set here stays in force. |
| C3-ECG-024 | QRS softkey context menu: the first press of softkey 1 in monitoring mode opens a column standing on the softkey line above slot 1 (component C3-SCR-057; rows of 24 px, bottom to top `Off`, `4`, `6`, `8`, `10`) with `Off` highlighted, whatever the current volume (the column always opens on `Off`), and `Off` applies at once: the tone stops and the symbol shows the crossed speaker. Each further press of softkey 1 while the column is open moves the highlight one row up, and that volume applies at once (the tone sounds with the column still open); after `10` the next press wraps to `Off` (OQ-589). The column closes 3 s after the last press; the applied volume stays. |
| C3-ECG-025 | The QRS/pulse tone is `Off` at every switch-on (crossed speaker) unless the simulation field `simulation.qrsToneAtSwitchOn` names a step (C3-SET-159, factory `off`, `als-training` `4`). The setup field `qrsPulseTone.enabled` (factory on) only enables softkey 1: while it is off, slot 1 shows `QRS/PT` with the crossed speaker in the greyed text colour and a press has no effect. The setup volume `qrsPulseTone.volume` (3-10, factory 4) is not used; the softkey steps are the only volumes (OQ-590). |
| C3-ECG-034 | While the CPR metronome runs the QRS/pulse tone is silent; the set volume sounds again when the metronome stops (07, C3-CPR-013). |

### ECG and HR context menus

The generic component, its position, row navigation, the 30 s timeout, Back and Home are those of 02 (C3-SCR-049..C3-SCR-055, C3-SCR-070..C3-SCR-073). In AED, manual and pacer mode the context menus open where 01 lets the jog dial highlight fields (C3-CTL-038); there only the parameter fields and curve fields 1-2 exist.

| ID | Behaviour |
| --- | --- |
| C3-ECG-026 | ECG curve context menu (curve field 1 or 2 highlighted, jog press): rows top to bottom `ECG` (value icon), the lead row (`Auto II/DE` or `Lead <x>`, value icon, C3-ECG-032), the sweep row (`25 mm/s`, value icon), the gain row (`x1`, value icon) and the filter row; `ECG` highlighted at open; value rows show the current values. The filter row is an action row without value icon: it reads `20 Hz filter on` while the filter is off and `20 Hz filter Off` while it is on; a press toggles the filter for all ECG curves (C3-ECG-016) and closes the menu, the field stays highlighted. |
| C3-ECG-027 | Value rows (lead, sweep, gain): a press marks the row for editing (row yellow, jog symbol filled, C3-SCR-051), rotation steps the value in place through its list and stops at both ends, a press confirms: the menu closes, the field stays highlighted and the change applies at once (lead: C3-ECG-015 for that curve field; sweep and gain: all ECG curves). Back while editing leaves the edit with the old value (C3-SCR-070). Lists: sweep `12.5 mm/s`, `25 mm/s`, `50 mm/s`; gain `Auto`, `x0.25`, `x0.5`, `x1`, `x2`. (the confirmation closes the curve context menu by itself; OQ-598) |
| C3-ECG-033 | The first row of every parameter and curve context menu of this file (`HR`, `SpO2`, `PR`, `NIBP`, `CO2`, `ECG`, `Pleth`) would assign another parameter or curve to the field. The view is fixed (02), so a press on it shows the Not Implemented notice (11) and the menu stays open with the first row highlighted (OQ-591). |
| C3-ECG-028 | HR parameter context menu: rows `HR` (value icon), `Alarm ON`, `Autolimits`, `VT/VF alarm ON`; `HR` highlighted at open; `HR` per C3-ECG-033; the three alarm rows are greyed without effect (C3-ALM-007). |
| C3-ECG-029 | VT/VF surveillance in monitoring mode belongs to the deferred alarm system: no surveillance runs and no text of it appears; only the greyed context row `VT/VF alarm ON` (C3-ALM-007) is drawn. |
| C3-ECG-035 | Every switch-on applies the setup profile to the display settings of this file: the leads of the fixed view, `ecg.amplitude`, `ecg.speedMmPerS`, `ecg.filter20Hz`, `ecg.qrsMarker`, `oximetry.speedMmPerS`, `co2.unit`, `co2.scaleMaxMmHg`, `co2.speedMmPerS`. Changes made in the context menus last until switch-off. |
| C3-ECG-036 | Every shock the device delivers (Async, Sync, Auto Sync and AED; exactly the shocks that send `defibrillate`, C3-MAN-064) adds the shock artefact of the waveform engine to every ECG curve from the time of delivery, the pads lead `DE` included: the amplifier saturates at its rail for a short time and the trace returns to the isoline exponentially, with the polarity of the lead; a later shock restarts the artefact. The 20 Hz filter (C3-ECG-016) acts on it like on the rest of the curve. Internal discharges (C3-MAN-037 to C3-MAN-040, C3-AED-030, C3-AED-052) deliver no energy and draw none. The device draws only the shocks it delivered; the shock times stay on the device. | OQ-867 |

## SpO2, PR and pleth

| ID | Behaviour |
| --- | --- |
| C3-SPO-001 | SpO2 parameter field (second field): label `SpO2`, unit `%`, the pulse-signal bar right of the unit (C3-SCR-023: 24 x 11 px outline, filled from the left in proportion to the signal: the perfusion index divided by 10 %, full at 10 % and above; OQ-603), the value large (integer), the alarm-off symbol and the limits `--` / `90` (05). Without a value: no-value bars (C3-SCR-032) and an empty bar. |
| C3-SPO-002 | PR parameter field (third field): label `PR`, unit `1/min`, the pulse rate of the oximeter, display range 25-240 /min, no-value bars without a pulse or outside the range; limits `120` / `50`. A PI field (`PI`, `%`, 0.02-20 % with one decimal) exists on the device but is not part of the fixed view and is not shown (OQ-600). SpO2 and PR are redrawn once per second. |
| C3-SPO-003 | SpO2 is shown as an integer 1-100 % (rounded); there is no `<50` rule as on the first device. |
| C3-SPO-014 | Values: SpO2 is the server `spo2` and PR the server `hr` while the oximeter measures a pulse (C3-SPO-009), both averaged per C3-SPO-006. The pleth pulses follow the QRS events of perfused beats by 200 ms, as the waveform engine draws them. (L15 waveform engine analogy) |
| C3-SPO-004 | Measurement starts by itself when the sensor is on the patient (`attachments.spo2Probe`); a sensor that is on at switch-on starts when monitoring starts. While the oximeter calibrates, an hourglass replaces the alarm-off symbol in the top right corner of the SpO2 field, SpO2 and PR show the no-value bars and the status/alarm line shows `Oxi: Calibrating` (low, C3-ALM-005). The first values appear 10 s after the sensor is put on (OQ-601). |
| C3-SPO-005 | Pleth curve (curve field 3): label `Pleth` in the SpO2 colour, a normalised curve whose peaks fill 70 % of the curve field (30 % with low perfusion; OQ-603), sweep `12.5 mm/s`, `25 mm/s`, `50 mm/s` from `oximetry.speedMmPerS` (factory 25 mm/s), erase-bar sweep as the ECG (C3-ECG-012). Without a sensor or after the sensor came off it shows the no-signal line (C3-ECG-013) in the SpO2 colour. `oximetry.autoCurve` (factory on) has no visible effect, because the fixed view always holds the pleth. (the pleth is drawn normalised) |
| C3-SPO-006 | Averaging: the displayed SpO2 and PR are the mean of the server values over the averaging time `oximetry.averaging` (`2-4 s` = 3 s, `4-6 s` = 5 s, `8 s`..`16 s` in 2 s steps; factory 8 s), sampled once per second (OQ-602). The fast-averaging mode (factory off) and the sensitivity (`Max.`, `Norm` and an adaptive mode; factory `Normal`) have no simulated effect. |
| C3-SPO-009 | Sensor and signal states: (a) sensor not on since switch-on: SpO2 and PR no-value bars, empty bar, no-signal pleth, no text; (b) sensor removed after a valid reading in this mission: `Oxi sensor loose` (medium) while it is off, values no-value bars, empty bar, no-signal pleth; (c) low perfusion (server perfusion index below 0.3 %; OQ-603): `Oxi: Low perfusion` (medium), small pleth, the values continue; (d) no pulse (`flags.pulsePresent` false): flat pleth on its baseline (not the no-signal line), SpO2 and PR no-value bars after the averaging time, no text; (e) a low confidence of the value is not shown in v1 (OQ-604). Texts are shown as information (C3-ALM-005). |
| C3-SPO-010 | Pulse source: while no valid ECG drives the HR (C3-ECG-017) and the oximeter measures a pulse, the heart symbol of the upper curve field (C3-ECG-007) is drawn in the SpO2 colour at each pleth pulse and the QRS/pulse tone (C3-ECG-022) sounds per pulse. |
| C3-SPO-007 | SpO2 parameter context menu: rows `SpO2` (value icon), `Fast averaging on`, `Sens. Normal` (value icon), `Alarm ON`, `Autolimits`; `SpO2` highlighted at open. `SpO2` per C3-ECG-033; a press on `Fast averaging on` or `Sens. Normal` shows the Not Implemented notice (11) and the menu stays open (OQ-602); the alarm rows are greyed without effect (C3-ALM-007). |
| C3-SPO-008 | PR parameter context menu: rows `PR` (value icon), `Alarm ON`, `Autolimits`; `PR` highlighted at open; `PR` per C3-ECG-033; alarm rows greyed (C3-ALM-007). |
| C3-SPO-013 | Pleth curve context menu: rows `Pleth` (value icon), the sweep row (`25 mm/s`, value icon); `Pleth` highlighted at open; `Pleth` per C3-ECG-033; the sweep row is edited like the ECG value rows (C3-ECG-027), applies to the pleth at once and closes the menu (OQ-607). |
| C3-SPO-011 | Respiration rate from the pleth (a licensed option with an `RR` field sourced `Pleth` and the context row `Prio Oximetry`) is not simulated: no field, no row, no text (OQ-605). |
| C3-SPO-012 | Extended oximetry (carboxy-, met- and total haemoglobin) is not simulated: no fields, no context rows, no texts (OQ-606). |

## CO2 and capnogram

The device measures CO2 with a mainstream sensor on the airway adapter; the server attachment `co2Line` stands for that sensor being on the patient's airway.

| ID | Behaviour |
| --- | --- |
| C3-CO2-001 | No sensor: while the CO2 sensor has not been on since switch-on (`attachments.co2Line` false), the CO2 field shows `No` / `Sensor` on two centred lines in the value position and the CO2 curve field shows the label `CO2` followed by `No Sensor` and the no-signal line on the zero line of the scale. |
| C3-CO2-002 | Sensor put on: there is no warm-up; the sensor is ready 5 s after it is put on (OQ-608). Until then, and until the first exhalation gives a value, the field shows the no-value bars and the capnogram is the flat zero line. |
| C3-CO2-003 | CO2 parameter field (fifth field): label `CO2`, unit `mmHg` or `kPa`, value = the maximum CO2 partial pressure of the last exhalation (server `etco2`), integer in mmHg, one decimal in kPa (kPa = mmHg x 0.1333, `5.5`). It is updated at the end of each exhalation and at least every 10 s (OQ-608). Display range 1-100 mmHg / 0.1-13.3 kPa; outside it the field shows the no-value bars. Limits `50` / `30` mmHg (`6.7` / `4.0` kPa, 05). |
| C3-CO2-014 | Capnogram shape: the waveform engine draws one cycle per breath at the server `rr`, rising at exhalation to a plateau at the server `etco2` and falling to 0 at inspiration; with `rr` 0 the curve is the flat zero line. (L15 waveform engine analogy) |
| C3-CO2-005 | Capnogram (curve field 4): the area under the trace is filled in the CO2 colour; label `CO2` with the unit (`mmHg` or `kPa`) on its second line (C3-SCR-027); a vertical axis line at the left with the mid-scale label and the zero label (C3-SCR-031; `30` and `0` at `0 - 60`, about 1.47 px per mmHg in a 94 px field; `4.0` and `0.0` at `0 - 8.0`). Scales `0 - 60`, `0 - 80`, `0 - 100` mmHg or `0 - 8.0`, `0 - 10.7`, `0 - 13.3` kPa, at switch-on from `co2.scaleMaxMmHg` (factory `0 - 60`); mid labels `30`, `40`, `50` and `4.0`, `5.3`, `6.7` (OQ-609); the zero label is `0` on every mmHg scale and `0.0` on every kPa scale, in the number format of the mid label. Values above the scale are clipped at the top. Sweep `3.13 mm/s`, `6.25 mm/s`, `12.5 mm/s`, `25 mm/s` from `co2.speedMmPerS` (factory 6.25 mm/s = 23.4 px/s). |
| C3-CO2-006 | `co2.autoCurve` (factory on) shows the CO2 curve as soon as valid values exist; the fixed view always holds the CO2 curve, so the setting has no visible effect. |
| C3-CO2-004 | RR from CO2: the device has an `RR` field with the second label line `CO2` (CO2 colour), unit `1/min`, range 3-150 /min, but it is not part of the fixed view (factory field set), so RR is not displayed in v1 (OQ-614). |
| C3-CO2-007 | CO2 curve context menu: rows `CO2` (value icon), the unit row (`mmHg`, value icon), the sweep row (`6.25 mm/s`, value icon), the scale row (`0 - 60`, value icon), showing the current values; `CO2` highlighted at open; `CO2` per C3-ECG-033. Unit (`mmHg`, `kPa`), sweep and scale (list of the current unit) are edited like the ECG value rows (C3-ECG-027), apply at once and close the menu on confirm. |
| C3-CO2-013 | CO2 parameter context menu: rows `CO2` (value icon), the unit row (`mmHg`), the scale row (`0 - 60`), `Alarm ON`, `Autolimits`; `CO2` highlighted at open; `CO2` per C3-ECG-033; unit and scale as in the curve menu (C3-CO2-007, C3-CO2-008); alarm rows greyed (C3-ALM-007). (the parameter context menu offers the unit and the scale too; OQ-610) |
| C3-CO2-008 | A unit change applies at once to the field value, the limits, the curve label and the scale; the scale keeps its position in the list (`0 - 60` and `0 - 8.0`, `0 - 80` and `0 - 10.7`, `0 - 100` and `0 - 13.3`). `co2.unit` (factory `mmHg`) sets the unit at switch-on. |
| C3-CO2-009 | Sensor taken off after it was ready in this mission (`co2Line` true to false): `CO2 sensor loose` (high, C3-ALM-005) while it is off, the field shows the no-value bars and the curve the no-signal line on the zero line of the scale (C3-CO2-001; OQ-611). Put back on: the text goes and C3-CO2-002 applies. A loose cable has no text of its own: the server has no separate cable state. |
| C3-CO2-010 | Self-calibration interruptions of the capnogram (short dashed segments) are not simulated (OQ-612). |
| C3-CO2-011 | The apnoea alarm belongs to the deferred alarm system: no apnoea text or counter is shown; the field follows C3-CO2-003 and the curve stays flat (OQ-613). Without breathing outside CPR the server gives no EtCO2 above 0, so the field shows the no-value bars and no normal value over the flat curve. |
| C3-CO2-012 | During CPR the capnogram oscillations and the EtCO2 value follow the server (compressions modulate the waveform; EtCO2 reflects CPR quality). (L15-CO2-006 analogy) |

## NIBP

### NIBP user interface

| ID | Behaviour |
| --- | --- |
| C3-NBP-001 | Entry: softkey 6 `NIBP` in monitoring mode opens the NIBP user interface over the lower part of the screen (x 0..639, y 264..455, over curve fields 3 and 4) in the large view. The parameter area and curve fields 1-2 stay visible and live; the softkey line shows the NIBP softkeys (C3-NBP-004). |
| C3-NBP-002 | Large view: `NIBP` bold (x 14..74, y 280..297), `mmHg` (x 14..89, y 322..343), the framed R-wave gating indicator (x 20..69, y 366..390, only while active, C3-NBP-024), an arrow `➜` (x 87..105) left of the pressure scale at the height of the selected initial pressure, the vertical pressure scale (outline x 110..150, y 279..399, 0.4 px per mmHg; ticks and labels `300`, `200`, `100`, `0` at x 152..176), the result `<sys>/<dia>` large (digits about 53 px high, x 229..509, y 282..335), `(<MAP>)` (x 354..399, y 349..369) with the three quality stars (x 400..495) to its right, `Last:` (x 476..518, y 385..398) with the time `H:MM` (x 543..592), and the bottom row (y 432..445) with the patient mode (`Adult`, x 19) above `Mode`, the initial pressure (`180`, x 119..151) above `Initial` and, in interval mode, the interval above `Interv.` and the countdown above `Auto` (C3-NBP-014). |
| C3-NBP-003 | Trend view (`View` toggles between large and trend view): the last five results of this mission, newest first; the first row larger (`123 / 83`, x 244..346, y 283..301) with `(<MAP>)`, the stars and the time `H:MM`, a separator line, then four smaller rows (17 px pitch, y 318..401); rows without a result stay empty (OQ-624). The left part (title, unit, indicator, scale) and the bottom row stay as in the large view. |
| C3-NBP-004 | Softkeys while the user interface is open (slots 1-7): `Mode`, `Initial`, `Interv.`, `Auto`, `View`, `Start`, `Close`; `Start` reads `Stop` while a measurement runs. `Interv.` is greyed while `Auto` is not selected. `Auto` selected is drawn inverted (light palette: white box with navy text; dark palette: black box with white text). Greyed softkeys have no effect. |
| C3-NBP-031 | Colours of the user interface. Light palette: background `#0000A5`, texts and scale labels white, scale outline `#3A3D3A`, cuff bar `#F7F7F7`, greyed softkey text `#C5C2C5`. Dark palette: background `#40B0E8`, texts, scale and cuff bar dark navy `#002850`, greyed softkey text `#B8DCEC`, selected or edited item black box with white text. |
| C3-NBP-005 | `Mode` cycles `Adult`, `Child`, `Neonate`, `Adult` (bottom-row text); the initial pressure becomes the setup value of the new mode (`nibp.initialPressureAdultMmHg`, `nibp.initialPressureChildMmHg`, `nibp.initialPressureNeonateMmHg`; factory Adult 180, Child 120, Neonate 90 mmHg; OQ-615). The mode stays for the later measurements of the mission. Greyed during a measurement and the lockout. |
| C3-NBP-006 | `Initial` marks the initial pressure in the bottom row (light palette: white box with navy digits; dark palette: black box with white digits); jog-dial rotation changes it in steps of 10 mmHg within the range of the mode (Adult 120-280, Child 80-170, Neonate 60-140; clockwise = higher; stops at the ends); a jog press or another `Initial` press ends the edit and keeps the value (OQ-628). Greyed during a measurement and the lockout. |
| C3-NBP-017 | `Close` closes the user interface; a running measurement and the interval continue in the background and their results appear in the NIBP field. Back, Home and Monitor also close it, and a key that selects AED, manual or pacer mode closes it because the lower half becomes the therapy or pacer panel (OQ-620, OQ-630). |

### Measurement

| ID | Behaviour |
| --- | --- |
| C3-NBP-007 | `Start` (idle, cuff on the patient): in the same frame `Start` becomes `Stop` and `Mode` and `Initial` grey out; the cuff starts to inflate 0.1 s later. |
| C3-NBP-008 | Cuff pressure: only the pressure scale of the user interface shows the live cuff pressure, as a bar filled from `0` upwards; there is no numeric cuff pressure and the NIBP field shows nothing of it. During a measurement the value area keeps the previous result, or `--/--`, `(--)`, `Last: --:--` before the first result of the mission. (the pressure scale shows the live cuff pressure at all times) |
| C3-NBP-009 | Measurement profile (simulation setup field `simulation.nibpDurationProfile`, C3-SET-145): `realistic` (default): inflation from 0 to the initial pressure at 32 mmHg/s, then linear deflation to 0 at 6 mmHg/s, result 1.0 s after the bar reaches 0 (Start to result 36.7 s at 180 mmHg, 30.8 s at 150 mmHg; OQ-616); `demo` (a short profile for demonstrations): inflation to the initial pressure in 4.9 s, linear deflation to 0 in 4.8 s, result 1.0 s later (Start to result 10.8 s). |
| C3-NBP-010 | Result: large `<sys> / <dia>` in the large view (spaces around the slash), `<sys>/<dia>` without spaces in the field, `(<MAP>)`, the quality stars and `Last: <H:MM>` (local time of the result, C3-PWR-072, hour without leading zero: `9:32`, `15:21`). MAP = round(dia + (sys - dia) / 3) (for example `123/83 (96)`, `131/67 (88)`, `97/59 (72)`; OQ-622). The NIBP field shows the same values. |
| C3-NBP-020 | Quality in the simulation: `★★★` when the patient has neither `motion` nor `ecgNoise` at the moment of the result, `★★☆` with one or both (OQ-621). (noise on the ECG lowers the quality indicator) |
| C3-NBP-021 | Values: a snapshot of the server systolic and diastolic at the moment of the result (not live), MAP per C3-NBP-010; the device sends `nibpMeasured { systolic, diastolic, mean }` with mean = the displayed MAP for every manual and automatic result, and logs `NIBP result: <sys>/<dia> (<MAP>) mmHg`. (L15-NBP-008 analogy) |
| C3-NBP-011 | After each result, and after each failure (OQ-624), the measurement softkeys `Mode`, `Initial`, `Interv.`, `Auto` and `Start` are greyed for 5 s; another measurement can start only after these 5 s (lockout). `View` and `Close` stay active (OQ-629). (the softkeys are greyed as soon as a measurement ends, and the next one can start 5 s later) |
| C3-NBP-012 | `Stop` during a measurement ends it: the bar drops to 0 at once, no value, the previous result stays, no device action, no lockout; in interval mode the area above `Auto` shows `--:--` and no automatic measurement follows until the next `Start` (OQ-629). (the cuff is deflated at once) |
| C3-NBP-013 | Initial pressure adaptation: after each result the initial pressure becomes the systolic value + 30 mmHg rounded to the nearest 10 and limited to the range of the mode (`123/83` gives `150` on two devices; `122/82` gives `150`; OQ-617). (from the first result on, the initial pressure is fitted to the patient) |
| C3-NBP-025 | Measurement ranges per mode: Adult sys 40-260, dia 20-200, MAP 26-220; Child 40-160 / 20-120 / 26-133; Neonate 40-130 / 20-100 / 26-110 mmHg. A server value outside the range of the mode is shown as measured, without an automatic failure (OQ-626). A snapshot with systolic or diastolic `null` (pulseless patient) ends with `NIBP no signal` (medium, C3-ALM-005), dashes, no `nibpMeasured` and no `nibpFailed`; it is not a failure (OQ-626). (L15-NBP-008 analogy) |
| C3-NBP-022 | Failures come only from the instructor: `setNextNibpFailure { kind }` arms a failure that the next completed measurement of this device consumes (a stopped measurement does not consume it), `failNibpNow { kind }` fails a running measurement at once (ignored when none runs). The device then drops the bar to 0, shows `--/--`, `(--)` and `☆☆☆` in the field and the large view, shows the text of the kind in the status/alarm line (medium, C3-ALM-005) and sends `nibpFailed { kind }`. Texts (OQ-623): `weakPulse` `NIBP weak signal`; `motion` `NIBP noisy/erratic signal`; `timeOut` `NIBP measurement failed`; `overpressure` `NIBP cuff overpressure`; `airLeak` `NIBP inflating impossible`. A failed automatic measurement also shows `NIBP automeas. failed`. The texts stay until the next measurement starts, at most 60 s (OQ-624). (L15-NBP-006 analogy) |
| C3-NBP-023 | `Start`, or an automatic start, with no cuff on the patient: the pump cannot build pressure; for 3 s the softkeys show `Stop` with `Mode` and `Initial` greyed, as during a measurement (OQ-637); after the 3 s `NIBP inflating impossible` appears (medium, C3-ALM-005), no value, no `nibpFailed` (it is not an instructor failure), lockout as after a failure; in interval mode the schedule continues (OQ-625). |
| C3-NBP-028 | Cuff taken off (`nibpCuff` false) during a measurement: the measurement ends at once, the bar drops to 0, no value, no text, no device action; an armed failure stays armed (OQ-631). (L15 NB14 analogy) |
| C3-NBP-030 | No NIBP sound is modelled (OQ-632). |

### Interval measurement

| ID | Behaviour |
| --- | --- |
| C3-NBP-014 | Interval mode: `Auto` selects it (inverted softkey) and the bottom row shows the interval `MM:SS` above `Interv.` (from `nibp.autoIntervalMin`, factory `05:00`) and `--:--` above `Auto`. `Interv.` steps through `01:00`, `02:00`, `03:00`, `05:00`, `10:00`, `15:00`, `30:00`, `60:00`, then `01:00` again (OQ-618). `Start` starts the first measurement; while an interval measurement runs the area above `Auto` shows `--:--`; afterwards it counts down `MM:SS` to the next automatic measurement, measured from the start of the previous automatic measurement (start to start). At `00:00` the next measurement starts by itself as soon as no measurement and no lockout runs. A manual `Start` between two automatic measurements is allowed and does not move the schedule (OQ-629). A changed interval applies at once to the running countdown, start to start, not below `00:00` (OQ-618). `Auto` pressed again leaves interval mode: interval and countdown are removed; a running measurement continues. |
| C3-NBP-015 | `nibp.autoEnabled` (factory off): when on, `Auto` is selected when the user interface first opens in a mission, and `Start` begins the interval measurement at once. |
| C3-NBP-016 | Interval display in the NIBP field while interval mode is selected: the countdown `MM:SS` (or `--:--` while a measurement runs or after `Stop`), bold, between the label `NIBP` and the unit `mmHg`, and a clock symbol alternating with the alarm-off symbol in the top right corner, 1 s each (OQ-619). |

### NIBP field, context menu and other modes

| ID | Behaviour |
| --- | --- |
| C3-NBP-018 | NIBP parameter field (fourth field, C3-SCR-023): label `NIBP` top left, `mmHg` bottom left, `<sys>/<dia>`, `(<MAP>)` below left, three stars below right, the alarm-off symbol top right, no limits column. Before the first result of the mission: `--/--`, `(--)` and three outline stars `☆☆☆`. |
| C3-NBP-019 | Symbols: `--/--` = no systolic and diastolic value; `(--)` = no MAP; the three stars are the quality indicator: filled `★` good, outline `☆` poor; `★★★` best, `★★☆` two of three, `☆☆☆` no measurement or no quality. With 0-1 filled stars the measurement should be repeated. |
| C3-NBP-024 | R-wave gating indicator: while the setup field `nibp.rWaveGating` is on (factory on) and the lead of the upper curve field is valid (C3-ECG-014), the framed indicator `R-wave` is shown in the large view and in the NIBP field above the value; otherwise it is hidden. It has no effect on the simulated values (OQ-633). |
| C3-NBP-026 | NIBP parameter context menu: rows `NIBP` (value icon), `Alarm ON`, `Autolimits`; `NIBP` highlighted at open; `NIBP` per C3-ECG-033; alarm rows greyed (C3-ALM-007). Rows `Auto ON` and `Start NIBP` are not modelled (OQ-627). |
| C3-NBP-027 | In AED, manual and pacer mode a running measurement, the interval schedule and the lockout continue and the NIBP field keeps updating; the user interface is reachable only in monitoring mode, where it reopens in the large view with the current state (OQ-630). (the user interface is opened with the softkey `NIBP` in monitoring mode) |
| C3-NBP-029 | Every switch-on starts without results (`--/--`, `(--)`, `☆☆☆`, `Last: --:--`, empty trend view), interval mode per C3-NBP-015, the patient mode from `nibp.initialPatient` (factory `Adult`) and its initial pressure from the field of that mode (C3-NBP-005); an instructor failure armed for this device stays armed. (new-mission rule of 03) |

## Menus and panels of this file

Catalogue input for 15. Context menus close 30 s after the last input (02, C3-SCR-072); the QRS softkey context menu 3 s after the last press. "greyed" rows: C3-ALM-007.

| Menu or panel | Opened by | Rows or content, top to bottom (exact) | Default | Closes | Source |
| --- | --- | --- | --- | --- | --- |
| QRS softkey context menu | `press.soft1` in monitoring mode | bottom to top `Off`, `4`, `6`, `8`, `10` | `Off` (applied at once) | 3 s after the last press; Back, Home, jog press | C3-ECG-024, C3-SCR-057 |
| ECG curve context menu | jog press on curve field 1 or 2 | `ECG`, `Auto II/DE` or `Lead <x>`, `25 mm/s`, `x1`, `20 Hz filter on` or `20 Hz filter Off` | `ECG` | confirm of a value row, filter row, 30 s, Back, Home | C3-ECG-026, C3-ECG-027 |
| Pleth curve context menu | jog press on curve field 3 | `Pleth`, `25 mm/s` | `Pleth` | confirm, 30 s, Back, Home | C3-SPO-013, OQ-607 |
| CO2 curve context menu | jog press on curve field 4 | `CO2`, `mmHg` or `kPa`, `6.25 mm/s`, `0 - 60` | `CO2` | confirm, 30 s, Back, Home | C3-CO2-007, C3-CO2-008 |
| HR parameter context menu | jog press on the HR field | `HR`, `Alarm ON` (greyed), `Autolimits` (greyed), `VT/VF alarm ON` (greyed) | `HR` | 30 s, Back, Home | C3-ECG-028, C3-ALM-007 |
| SpO2 parameter context menu | jog press on the SpO2 field | `SpO2`, `Fast averaging on`, `Sens. Normal`, `Alarm ON` (greyed), `Autolimits` (greyed) | `SpO2` | 30 s, Back, Home | C3-SPO-007, C3-ALM-007 |
| PR parameter context menu | jog press on the PR field | `PR`, `Alarm ON` (greyed), `Autolimits` (greyed) | `PR` | 30 s, Back, Home | C3-SPO-008, C3-ALM-007 |
| NIBP parameter context menu | jog press on the NIBP field | `NIBP`, `Alarm ON` (greyed), `Autolimits` (greyed) | `NIBP` | 30 s, Back, Home | C3-NBP-026, OQ-627 |
| CO2 parameter context menu | jog press on the CO2 field | `CO2`, `mmHg` or `kPa`, `0 - 60`, `Alarm ON` (greyed), `Autolimits` (greyed) | `CO2` | confirm, 30 s, Back, Home | C3-CO2-013, OQ-610 |
| NIBP user interface, large view | `press.soft6` in monitoring mode | `NIBP`, `mmHg`, indicator, scale with cuff bar and arrow, `<sys> / <dia>`, `(<MAP>)`, stars, `Last: <H:MM>`, bottom row `<mode>`, `<initial>` (interval mode: `<interval>`, `<countdown>`); softkeys `Mode`, `Initial`, `Interv.`, `Auto`, `View`, `Start`/`Stop`, `Close` | large view | `Close`, Back, Home, Monitor, therapy mode keys | C3-NBP-001..C3-NBP-004 |
| NIBP user interface, trend view | `View` | first row `<sys> / <dia>`, `(<MAP>)`, stars, `<H:MM>`; four smaller rows; left part and bottom row as the large view | - | as the large view | C3-NBP-003, OQ-624 |
| NIBP user interface, measuring | `Start` | cuff bar rising and falling; `Stop`; `Mode` and `Initial` greyed; previous result or `--/--`, `(--)`, `Last: --:--` | - | result, failure, `Stop` | C3-NBP-007..C3-NBP-009 |
| NIBP user interface, initial edit | `Initial` | initial pressure boxed | current value | jog press, `Initial`, `Mode`, `Start` | C3-NBP-006, OQ-628 |
| NIBP user interface, lockout | result or failure | result or dashes; measurement softkeys greyed | - | 5 s | C3-NBP-011, OQ-629 |

## Control matrices

### Monitoring mode (entries of this file)

States: MON (monitoring mode, no menu open; a field may be highlighted), QRS (QRS softkey context menu open), CTX (a context menu of this file open, navigating), EDIT (a value row of it being edited). Field highlight, the main menu, Back and Home in general, the Monitor key and the softkey rules while a menu is open belong to 01 and 02; Not Implemented entries to 11.

| Control | MON | QRS | CTX | EDIT |
| --- | --- | --- | --- | --- |
| `soft1` `QRS/PT` | opens the QRS menu with `Off` applied (MO01); greyed and no effect while `qrsPulseTone.enabled` is off (MO06) | next row up, applied at once, 3 s restart (MO02) | closes the menu (02), then as MON | as CTX |
| `soft6` `NIBP` | opens the NIBP user interface (NB01) | closes the QRS menu, then opens the user interface | closes the menu (02), then opens the user interface | as CTX |
| `soft2`..`soft5` | Not Implemented notice (11) | Not Implemented notice (11); the QRS menu stays open (C3-SCR-058, OQ-699) | per 02 and 11 | per 02 and 11 |
| `soft7` (empty; `Metr. off` while the metronome runs, C3-CPR-023) | empty: no effect; `Metr. off`: stops the metronome | empty: no effect, the QRS menu stays open; `Metr. off`: closes the QRS menu without applying because the softkey labels change, then stops the metronome (UI35, C3-SCR-058) | per 02 | per 02 |
| Jog rotate | moves the field highlight (02) | moves the highlight one row (clockwise = larger volume), applied at once, no wrap, 3 s restart (MO04; OQ-589) | moves the row highlight (02); greyed rows can be highlighted | steps the value, stops at the ends (MO11) |
| Jog press | field highlighted: opens its context menu (02); none: main menu (11) | closes the menu, volume stays (MO05) | first row: notice, menu stays (MO08); value row: EDIT (MO10); filter row: toggle and close (EC21, EC22); `Fast averaging on`, `Sens. Normal`: notice (MO13); greyed row: no effect (MO09) | confirms, applies, closes (MO12) |
| Back | removes the highlight (02) | closes the menu, volume stays (MO05) | closes the menu, field stays highlighted (02) | leaves the edit, old value (MO14) |
| Home | removes the highlight (02) | closes the menu, volume stays (MO05) | closes menu and highlight (02) | discards the edit, closes (02) |
| Alarm key | Not Implemented notice (C3-ALM-006) | notice, menu stays | notice, menu stays | notice, menu stays |

### NIBP user interface

Column `measuring` also covers the 3 s of `meas.noCuff` after a start without a cuff (NB05, OQ-637).

| Control | `idle` | `measuring` | `initialEdit` | `lockout` |
| --- | --- | --- | --- | --- |
| `soft1` `Mode` | next patient mode, initial pressure of the mode (NB15) | greyed, no effect | ends the edit, then next mode | greyed, no effect |
| `soft2` `Initial` | starts the edit (NB16) | greyed, no effect | ends the edit, value kept (NB18) | greyed, no effect |
| `soft3` `Interv.` | next interval while `Auto` is selected (NB26), else greyed | next interval (NB26) | as `idle` (ends the edit) | greyed, no effect |
| `soft4` `Auto` | toggles interval mode (NB19, NB25) | toggles; leaving does not stop the measurement (NB25) | as `idle` (ends the edit) | greyed, no effect |
| `soft5` `View` | large and trend view (NB02) | same | same (edit stays) | same |
| `soft6` `Start` / `Stop` | cuff on: starts (NB04, NB20); no cuff: NB05 | `Stop`: ends without value (NB12, NB27) | ends the edit and starts | greyed, no effect |
| `soft7` `Close` | closes the user interface (NB03) | closes; the measurement continues (NB03) | closes, value kept | closes |
| Jog rotate | no effect (OQ-628) | no effect | +-10 mmHg within the mode range (NB17) | no effect |
| Jog press | no effect (OQ-628) | no effect | ends the edit, value kept (NB18) | no effect |
| Back, Home, Monitor | close the user interface (NB03) | close; the measurement continues | close, value kept | close |
| AED, Manual, Charge, Pacer | user interface closes; mode change per 06, 07, 09 (NB03) | same; the measurement continues (C3-NBP-027) | same | same |

## Transitions

Columns as in 13. State names are relative to the region. Message keys (`msg+<key>`, `msg-<key>`) are those of 12; the technical texts among them are shown in the status/alarm line by 05. Timers: `timer.leadOff` 1 s, `timer.hrFirst` 5 s, `timer.hrNoBeat` 3.3 s, `timer.traceStart` 1 s, `timer.heartFlash` 200 ms, `timer.softkeyMenu` 3 s (02), `timer.spo2Ready` 10 s, `timer.co2Ready` 5 s, `timer.co2Update` 10 s, `timer.nibpResult` 1.0 s, `timer.nibpNoCuff` 3 s, `timer.nibpLockout` 5 s, `timer.nibpSecond` 1 s, `timer.nibpClock` 1 s, `timer.nibpText` 60 s.

### ECG (EC) and monitoring menus (MO)

The MO rows refine the generic rows of the region `ui` of 02 (UI07-UI15 for the context menus, UI24-UI29 for the QRS menu) and use its state names (`ui.idle`, `ui.highlight`, `ui.contextMenu`, `ui.contextEdit`, `ui.softkeyMenu`).

Region context: `autoSource` (`de`, `ii`, `none`), `ecgCableSeen`, `chestCableSeen`, `qrsVolume` (`Off`, `4`, `6`, `8`, `10`; `Off` at every switch-on), `gain`, `sweep`, `filter20Hz`, `hrIntervals`. In pacer mode and while the pacer is active the auto-lead preference of 09 (C3-PAC-008) replaces EC01..EC06.

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| EC01 | `auto.none` | `patient.updated` | DE valid | `auto.de` | label `DEauto`; DE trace from the sweep position | C3-ECG-003 |
| EC02 | `auto.none` | `patient.updated` | DE not valid, lead II valid | `auto.ii` | label `IIauto`; lead II trace from the sweep position | C3-ECG-003 |
| EC03 | `auto.ii` | `patient.padsOn` | DE valid | `auto.de` | label `DEauto` (DE preferred) | C3-ECG-003 |
| EC04 | `auto.de` | `patient.padsOff` | lead II valid | `auto.ii` | label `IIauto` | C3-ECG-003, C3-ECG-020 |
| EC05 | `auto.de`, `auto.ii` | `patient.padsOff`, `patient.leadOff`, `patient.ecgCableOff` | the shown source is lost, no other source valid | `auto.lost` | label unchanged; no-signal line from the sweep position; `raise:ecg.sourceLost` | C3-ECG-003, OQ-595 |
| EC06 | `auto.lost` | `patient.updated` | DE or lead II valid | `auto.de` or `auto.ii` | as EC01 or EC02, DE preferred; `raise:ecg.sourceSensed` | C3-ECG-003 |
| EC07 | `signal.ok` | `patient.leadOff { electrodes }`, `patient.ecgCableOff` | the curve's lead uses an electrode that is now off | `signal.off` | `start:timer.leadOff`; then the no-signal line from the sweep position | C3-ECG-013, OQ-587 |
| EC08 | `signal.off` | `patient.leadOn`, `patient.ecgCableOn` | all electrodes of the lead on | `signal.ok` | trace resumes at the sweep position | C3-ECG-013, C3-ECG-014 |
| EC09 | `texts.unarmed` | `patient.updated` | a limb lead of the 4-pole cable is valid | `texts.armed` | `set:ecgCableSeen = true` (until switch-off) | C3-ECG-019, OQ-596 |
| EC10 | `texts.armed` | `patient.leadOff`, `patient.leadOn` | cable connected | same | after `timer.leadOff`: exactly one electrode off `msg+ecgElectrodeLoose { electrode }`; two or more `msg+ecgElectrodesLoose`; none `msg-` both | C3-ECG-019, C3-ECG-031 |
| EC11 | `texts.armed` | `patient.ecgCableOff` | - | same | `msg-` electrode texts; after `timer.leadOff` `msg+ecgCable4Loose` | C3-ECG-019, C3-ECG-030 |
| EC12 | `texts.armed` | `patient.ecgCableOn` | - | same | `msg-ecgCable4Loose`; electrode texts per EC10 | C3-ECG-019 |
| EC13 | `texts.armed` | `patient.updated` | lead set `twelveLead` to a limb set, `chestCableSeen` | same | `msg+ecgCable6Loose`; chest leads not valid | C3-ECG-019, C3-ECG-030 |
| EC14 | `texts.armed` | `patient.updated` | lead set back to `twelveLead` | same | `msg-ecgCable6Loose` | C3-ECG-019 |
| EC15 | `hr.*` | `patient.qrs { at }` | the lead of the upper curve field is valid | same | heart symbol on, `start:timer.heartFlash`; QRS marker if `ecg.qrsMarker`, or in manual mode with the sync mode `Sync` or `Auto Sync` (C3-SYN-007, C3-ECG-008); `tone:tone-qrs` if `qrsVolume` not `Off` and the metronome is not running; interval into `hrIntervals`; `start:timer.hrNoBeat` | C3-ECG-007, C3-ECG-008, C3-ECG-017, C3-ECG-022 |
| EC16 | `hr.none` | `ecg.sourceSensed` | upper curve field | `hr.pending` | `start:timer.hrFirst` | C3-ECG-018, OQ-586 |
| EC17 | `hr.pending` | `timer.hrFirst` | - | `hr.value` | HR value from the intervals so far | C3-ECG-017, C3-ECG-018 |
| EC18 | `hr.pending`, `hr.value` | `ecg.sourceLost` (upper curve field), `timer.hrNoBeat` | - | `hr.none` | no-value bars; `hrIntervals` cleared; pulse source per SP11 | C3-ECG-017, C3-SPO-010 |
| EC19 | `hr.value` | `patient.qrs` | rate outside 18-300 /min | same | no-value bars until the rate is in range again | C3-ECG-017 |
| EC20 | `source.*` | `ui.leadSelect { field, lead }` | - | the new lead | label at once; curve field cleared; `start:timer.traceStart`, then the trace from the left edge | C3-ECG-015, C3-ECG-027 |
| EC21 | `filter.off` | `ui.filterToggle` | - | `filter.on` | `20Hz` box; smoothed ECG traces; row text `20 Hz filter Off`; `raise:ui.menu.close` | C3-ECG-016, C3-ECG-026 |
| EC22 | `filter.on` | `ui.filterToggle` | - | `filter.off` | box removed; row text `20 Hz filter on`; `raise:ui.menu.close` | C3-ECG-016, C3-ECG-026 |
| EC23 | `*` | `ui.gainSelect { gain }`, `ui.sweepSelect { ecg }` | - | same | `set:gain` or `set:sweep` for all ECG curves; calibration mark per gain | C3-ECG-010, C3-ECG-011, C3-ECG-012 |
| EC24 | `*` | `mode.enterAed`, `mode.enterManual` | - | same | curve field 1 `Auto II/DE`, gain `x1`, `Auto` off; lead and gain rows of curve field 1 greyed; the monitoring values return with monitoring mode | C3-ECG-004, OQ-597 |
| EC25 | `*` | `patient.motionStart`, `patient.noiseStart`, CPR flag | - | same | artefact on all ECG curves including DE (waveform engine) | C3-ECG-021; L15-ECG-010 |
| MO01 | `ui.idle`, `ui.highlight` | `press.soft1` | monitoring mode, `qrsPulseTone.enabled` | `ui.softkeyMenu` (QRS menu) | column above slot 1, `Off` highlighted; `set:qrsVolume = Off` (tone stops, crossed speaker); `start:timer.softkeyMenu`; any other menu closes (02) | C3-ECG-024 |
| MO02 | `ui.softkeyMenu` (QRS menu) | `press.soft1` | - | same | highlight one row up (`10` to `Off`); `set:qrsVolume` = highlighted row at once; symbol per C3-ECG-023; restart `timer.softkeyMenu` | C3-ECG-024, OQ-589 |
| MO03 | `ui.softkeyMenu` (QRS menu) | `timer.softkeyMenu` | - | `ui.idle` | column removed; volume stays | C3-ECG-024 |
| MO04 | `ui.softkeyMenu` (QRS menu) | `dial.rotate { delta }` | - | same | highlight one row (clockwise = larger volume, no wrap); applied at once; restart `timer.softkeyMenu` | C3-ECG-024, OQ-589 |
| MO05 | `ui.softkeyMenu` (QRS menu) | `dial.press`, `press.back`, `release.home` held less than 3 s | - | `ui.idle` | column removed; volume stays | C3-ECG-024, OQ-589 |
| MO06 | `ui.idle`, `ui.highlight` | `press.soft1` | not `qrsPulseTone.enabled` | same | no effect | C3-ECG-025, OQ-590 |
| MO07 | `ui.highlight` | `dial.press` on a highlighted field of this file | - | `ui.contextMenu` | context menu of the field (02 position and look), first row highlighted; greyed rows per C3-ALM-007 | C3-ECG-026, C3-SCR-049 |
| MO08 | `ui.contextMenu` | `dial.press` | first row | same | Not Implemented notice (11); menu stays | C3-ECG-033, OQ-591 |
| MO09 | `ui.contextMenu` | `dial.press` | greyed alarm row | same | no effect (no notice, no tone) | C3-ALM-007, OQ-635 |
| MO10 | `ui.contextMenu` | `dial.press` | value row, not greyed | `ui.contextEdit` | row yellow, jog symbol filled | C3-ECG-027, C3-SCR-051 |
| MO11 | `ui.contextEdit` | `dial.rotate { delta }` | - | same | value one step in its list; stops at the ends | C3-ECG-027, OQ-598 |
| MO12 | `ui.contextEdit` | `dial.press` | - | `ui.highlight` (field stays highlighted) | `raise:` the select event of the row (`ui.leadSelect`, `ui.gainSelect`, `ui.sweepSelect`, `ui.co2Unit`, `ui.co2Scale`); menu closes | C3-ECG-027, OQ-598 |
| MO13 | `ui.contextMenu` | `dial.press` | SpO2 row `Fast averaging on` or `Sens. Normal` | same | Not Implemented notice (11); menu stays | C3-SPO-007, OQ-602 |
| MO14 | `ui.contextEdit` | `press.back` | - | `ui.contextMenu` | edit left; value unchanged | C3-ECG-027, C3-SCR-070 |

### SpO2 (SP)

Region context: `spo2Seen` (a valid reading in this mission), `spo2Window` (server values of the averaging time).

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| SP01 | `noSensor` | `patient.spo2ProbeOn` | - | `calibrating` | hourglass in the SpO2 field; SpO2 and PR no-value bars; `msg+oxiCalibrating`; `start:timer.spo2Ready` | C3-SPO-004, OQ-601 |
| SP02 | `calibrating` | `timer.spo2Ready` | `pulsePresent` | `measuring` | `msg-oxiCalibrating`; values per C3-SPO-006, bar, pleth; `set:spo2Seen = true` | C3-SPO-004, C3-SPO-014 |
| SP03 | `calibrating` | `timer.spo2Ready` | not `pulsePresent` | `noPulse` | `msg-oxiCalibrating`; flat pleth; values no-value bars | C3-SPO-009 |
| SP04 | `measuring`, `lowPerfusion`, `noPulse` | `patient.spo2ProbeOff` | `spo2Seen` | `loose` | `msg+oxiSensorLoose`; values no-value bars; empty bar; no-signal pleth; `raise:spo2.pulseLost` | C3-SPO-009, C3-SPO-010 |
| SP05 | `calibrating`, `noPulse` | `patient.spo2ProbeOff` | not `spo2Seen` | `noSensor` | hourglass and `msg-oxiCalibrating` removed; no text | C3-SPO-009 |
| SP06 | `loose` | `patient.spo2ProbeOn` | - | `calibrating` | `msg-oxiSensorLoose`; as SP01 | C3-SPO-004, C3-SPO-009 |
| SP07 | `measuring` | `patient.updated` | perfusion index below 0.3 % | `lowPerfusion` | `msg+oxiLowPerfusion`; pleth peaks 30 % | C3-SPO-009, OQ-603 |
| SP08 | `lowPerfusion` | `patient.updated` | perfusion index 0.3 % or more | `measuring` | `msg-oxiLowPerfusion`; pleth peaks 70 % | C3-SPO-009, OQ-603 |
| SP09 | `measuring`, `lowPerfusion` | `patient.updated` | not `pulsePresent` | `noPulse` | flat pleth; values no-value bars after the averaging time; `msg-oxiLowPerfusion`; `raise:spo2.pulseLost` | C3-SPO-009 |
| SP10 | `noPulse` | `patient.updated` | `pulsePresent` | `measuring` | values return per C3-SPO-006; `set:spo2Seen = true` | C3-SPO-009, C3-SPO-006 |
| SP11 | `measuring`, `lowPerfusion` | `patient.pulseBeat` | no valid ECG drives the HR | same | heart symbol in the SpO2 colour for 200 ms; `tone:tone-qrs` (pulse tone) if `qrsVolume` not `Off` and the metronome is not running | C3-SPO-010, C3-ECG-022 |
| SP12 | `measuring`, `lowPerfusion` | `timer.spo2Second` (1 s) | - | same | `spo2Window` sample; SpO2 and PR redrawn; bar = perfusion index / 10 % | C3-SPO-002, C3-SPO-006 |
| SP13 | `*` | `ui.sweepSelect { pleth }` | - | same | pleth sweep set | C3-SPO-013, OQ-607 |

### CO2 (CO)

Region context: `co2Seen` (the sensor was ready in this mission), `unit`, `scale`, `sweep`.

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| CO01 | `noSensor` | `patient.co2LineOn` | - | `starting` | `No` / `Sensor` and `No Sensor` removed; field no-value bars; flat zero line; `start:timer.co2Ready` | C3-CO2-001, C3-CO2-002 |
| CO02 | `starting` | `timer.co2Ready` | - | `measuring` | capnogram from the server; value at the end of the first exhalation; `set:co2Seen = true`; `start:timer.co2Update` | C3-CO2-002, C3-CO2-003 |
| CO03 | `starting`, `measuring` | `patient.co2LineOff` | `co2Seen` | `loose` | `msg+co2SensorLoose`; field no-value bars; no-signal line | C3-CO2-009, OQ-611 |
| CO04 | `starting` | `patient.co2LineOff` | not `co2Seen` | `noSensor` | `No` / `Sensor` and `No Sensor` again | C3-CO2-001, C3-CO2-009 |
| CO05 | `loose` | `patient.co2LineOn` | - | `starting` | `msg-co2SensorLoose`; as CO01 (no `No Sensor` texts) | C3-CO2-009, C3-CO2-002 |
| CO06 | `measuring` | end of an exhalation, `timer.co2Update` | - | same | field = server `etco2` in the unit; no-value bars outside 1-100 mmHg; `start:timer.co2Update` | C3-CO2-003, C3-CO2-014 |
| CO07 | `*` | `ui.co2Unit { unit }` | - | same | field, limits, curve label and scale converted at once; scale keeps its list position | C3-CO2-008 |
| CO08 | `*` | `ui.co2Scale { scale }`, `ui.sweepSelect { co2 }` | - | same | scale or sweep set at once | C3-CO2-005, C3-CO2-007 |

### NIBP (NB)

The region has the parallel parts `ui` (`closed`, `large`, `trend`), `meas` (`idle`, `inflate`, `deflate`, `noCuff`, `initialEdit`, `lockout`) and `interval` (`off`, `armed`, `running`, `counting`). Context: `mode`, `initialPressure`, `intervalMin`, `lastAutoStartAt`, `measureKind` (`manual`, `auto`), `nextFailure` (armed instructor failure or `null`), `results` (last five), `profile` (`simulation.nibpDurationProfile`).

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| NB01 | `ui.closed` | `press.soft6` | monitoring mode | `ui.large` | user interface over curve fields 3-4; NIBP softkeys; on the first opening of the mission `Auto` selected if `nibp.autoEnabled` (NB19) | C3-NBP-001, C3-NBP-015 |
| NB02 | `ui.large`, `ui.trend` | `press.soft5` | - | `ui.trend`, `ui.large` | view toggled | C3-NBP-003 |
| NB03 | `ui.large`, `ui.trend` | `press.soft7`, `press.back`, `release.home` and `release.monitor` (short presses, C3-CTL-054), a key that selects AED, manual or pacer mode | - | `ui.closed` | user interface removed; `meas` and `interval` continue; an initial edit ends with the value kept | C3-NBP-017, OQ-620 |
| NB04 | `meas.idle` | `press.soft6` (`Start`) | cuff on, `interval.off` or `interval.counting` | `meas.inflate` | `Stop`; `Mode`, `Initial` greyed; after 0.1 s the cuff bar rises at the rate of `profile`; `set:measureKind = manual`; `msg-` NIBP texts | C3-NBP-007, C3-NBP-009 |
| NB05 | `meas.idle` | `press.soft6` (`Start`), automatic start | no cuff | `meas.noCuff` | `Stop`; `Mode`, `Initial` greyed as in NB04 (OQ-637); `start:timer.nibpNoCuff`; `msg-` NIBP texts | C3-NBP-023, OQ-625, OQ-637 |
| NB06 | `meas.noCuff` | `timer.nibpNoCuff` | - | `meas.lockout` | `msg+nibpInflatingImpossible`; `start:timer.nibpText`; no value; no device action; `start:timer.nibpLockout` | C3-NBP-023, OQ-625 |
| NB07 | `meas.inflate` | the cuff bar reaches the initial pressure | - | `meas.deflate` | the bar falls linearly at the rate of `profile` | C3-NBP-009 |
| NB08 | `meas.deflate` | the bar reaches 0, then `timer.nibpResult` | `nextFailure` null; systolic and diastolic not null | `meas.lockout` | result = snapshot; MAP; stars; `Last:`; field; trend row; `send:nibpMeasured`; `log:NIBP result: <sys>/<dia> (<MAP>) mmHg`; initial pressure adapts; `start:timer.nibpLockout` | C3-NBP-010, C3-NBP-013, C3-NBP-021 |
| NB09 | `meas.deflate` | the bar reaches 0, then `timer.nibpResult` | `nextFailure` armed | `meas.lockout` | field and large view dashes; `msg+` the text of the kind (`nibpWeakSignal`, `nibpNoisySignal`, `nibpMeasurementFailed`, `nibpCuffOverpressure`, `nibpInflatingImpossible`), plus `msg+nibpAutoFailed` if `measureKind = auto`; `start:timer.nibpText`; `send:nibpFailed { kind }`; `set:nextFailure = null`; `start:timer.nibpLockout` | C3-NBP-022, OQ-623 |
| NB10 | `meas.inflate`, `meas.deflate` | `server.nibpFailNow { kind }` | - | `meas.lockout` | the bar drops to 0 at once; as NB09 with the given kind; `nextFailure` unchanged | C3-NBP-022; L15-NBP-006 |
| NB11 | `meas.deflate` | the bar reaches 0, then `timer.nibpResult` | `nextFailure` null; systolic or diastolic null | `meas.lockout` | dashes; `msg+nibpNoSignal`; `start:timer.nibpText`; no device action; `start:timer.nibpLockout` | C3-NBP-025, OQ-626 |
| NB12 | `meas.inflate`, `meas.deflate`, `meas.noCuff` | `press.soft6` (`Stop`) | - | `meas.idle` | the bar drops to 0 at once; no value; no device action; no lockout | C3-NBP-012 |
| NB13 | `meas.inflate`, `meas.deflate` | `patient.cuffOff` | - | `meas.idle` | the bar drops to 0; no value, no text, no device action; `nextFailure` unchanged | C3-NBP-028, OQ-631 |
| NB14 | `meas.lockout` | `timer.nibpLockout` | - | `meas.idle` | measurement softkeys active again | C3-NBP-011 |
| NB15 | `meas.idle` | `press.soft1` (`Mode`) | - | same | next mode; initial pressure = setup value of the mode | C3-NBP-005 |
| NB16 | `meas.idle` | `press.soft2` (`Initial`) | - | `meas.initialEdit` | initial pressure boxed | C3-NBP-006, OQ-628 |
| NB17 | `meas.initialEdit` | `dial.rotate { delta }` | - | same | +-10 mmHg; stops at the range of the mode | C3-NBP-006 |
| NB18 | `meas.initialEdit` | `dial.press`, `press.soft2` | - | `meas.idle` | box removed; value kept | C3-NBP-006, OQ-628 |
| NB19 | `interval.off` | `press.soft4` (`Auto`) | not `meas.lockout` | `interval.armed` | `Auto` inverted; interval `MM:SS` and `--:--` in the bottom row; `Interv.` active; field countdown `--:--` and clock alternation (`timer.nibpClock`) | C3-NBP-014, C3-NBP-016 |
| NB20 | `interval.armed` | `press.soft6` (`Start`) | `meas.idle` | `interval.running` | NB04 or NB05 with `set:measureKind = auto`; `set:lastAutoStartAt = now` | C3-NBP-014 |
| NB21 | `interval.running` | NB06, NB08, NB09, NB10, NB11 | - | `interval.counting` | countdown = interval - (now - `lastAutoStartAt`) in the bottom row and the field; `start:timer.nibpSecond` | C3-NBP-014, C3-NBP-016 |
| NB22 | `interval.counting` | `timer.nibpSecond` | countdown above `00:00` | same | countdown decremented and redrawn | C3-NBP-014 |
| NB23 | `interval.counting` | countdown reaches `00:00` | `meas.idle` | `interval.running` | automatic start (NB04 or NB05 path, `measureKind = auto`); `set:lastAutoStartAt = now`; area above `Auto` `--:--` | C3-NBP-014, OQ-629 |
| NB24 | `interval.counting` | countdown reaches `00:00` | a manual measurement or the lockout runs | same | countdown stays `00:00`; NB23 runs when `meas.idle` is reached | C3-NBP-014, OQ-629 |
| NB25 | `interval.armed`, `interval.running`, `interval.counting` | `press.soft4` (`Auto`) | not `meas.lockout` | `interval.off` | `Auto` normal; interval, countdown and clock removed; a running measurement continues | C3-NBP-014, OQ-629 |
| NB26 | `interval.armed`, `interval.running`, `interval.counting` | `press.soft3` (`Interv.`) | not `meas.lockout` | same | next interval (`60:00` to `01:00`); counting: countdown recalculated start to start, not below `00:00` | C3-NBP-014, OQ-618 |
| NB27 | `interval.running`, `interval.counting` | NB12 (`Stop`) | - | `interval.armed` | area above `Auto` and field countdown `--:--`; no automatic start until `Start` | C3-NBP-012 |
| NB28 | `*` | `server.nibpFailNext { kind }` (kind or `null`) | - | same | `set:nextFailure = kind`; nothing shown | C3-NBP-022; L15 NB15 |
| NB29 | `*` | `timer.nibpText` | - | same | `msg-` the NIBP failure or no-signal texts | C3-NBP-022, OQ-624 |

## Timings

| Item | Value | Source |
| --- | --- | --- |
| Electrode or cable off to no-signal line and text | 1 s | C3-ECG-019, OQ-587 |
| Valid ECG to first HR value | 5 s | C3-ECG-018, OQ-586 |
| No QRS to HR no-value bars | 3.3 s (rate below 18/min) | C3-ECG-017 |
| HR follows an abrupt rate change | within 5 s (rise), 4 s (fall) | C3-ECG-017 |
| Lead confirmed to new trace | 1 s | C3-ECG-015 |
| Heart symbol per beat | 200 ms | C3-ECG-007, OQ-580 |
| QRS softkey context menu | closes 3 s after the last press | C3-ECG-024 |
| Context menus of this file | close 30 s after the last input | C3-SCR-072; 02 |
| SpO2 sensor on to first values | 10 s (hourglass, `Oxi: Calibrating`) | C3-SPO-004, OQ-601 |
| SpO2 and PR redraw; averaging window | 1 s; `oximetry.averaging` (factory 8 s) | C3-SPO-002, C3-SPO-006 |
| CO2 sensor on to ready | 5 s | C3-CO2-002, OQ-608 |
| CO2 value update | end of each exhalation, at least every 10 s | C3-CO2-003, OQ-608 |
| NIBP `Start` to inflation | 0.1 s | C3-NBP-007 |
| NIBP realistic profile | 32 mmHg/s up, 6 mmHg/s down, result 1.0 s after 0 (36.7 s at 180 mmHg) | C3-NBP-009, OQ-616 |
| NIBP demo profile | 4.9 s up, 4.8 s down, result 1.0 s after 0 (10.8 s) | C3-NBP-009 |
| NIBP lockout | 5 s after a result or failure | C3-NBP-011 |
| NIBP start without cuff to text | 3 s | C3-NBP-023, OQ-625 |
| NIBP failure and no-signal texts | until the next start, at most 60 s | C3-NBP-022, OQ-624 |
| NIBP clock and alarm-off symbol alternation | 1 s each | C3-NBP-016, OQ-619 |
| NIBP interval countdown | 1 s steps, start to start | C3-NBP-014 |

## Sounds

| Sound | Definition | When | Source |
| --- | --- | --- | --- |
| `tone-qrs` (QRS tone) | about 431 Hz, about 0.16 s including the decay (factory `Tone 2`); variants and loudness per volume step OQ-588 | each QRS that drives the HR while the volume is not `Off` and the metronome does not run | C3-ECG-022 |
| `tone-qrs` (pulse tone) | as the QRS tone; `Dynamic` pitch OQ-588 | each pleth pulse while no valid ECG drives the HR | C3-SPO-010, C3-ECG-022 |
| NIBP pump | not modelled | - | C3-NBP-030, OQ-632 |
| Alarm tones, reminder signal | deferred | never in v1 | C3-ALM-001; 05 |

No voice prompt belongs to this file.

## Configuration

Setup profile fields used by this file (schema names of 03; applied at every switch-on unless stated).

| Setup field | On-screen setting | Choices | Factory | Effect |
| --- | --- | --- | --- | --- |
| `ecg.speedMmPerS` | `ECG` `Display` `Speed` | 12.5, 25, 50 mm/s | 25 mm/s | ECG sweep (C3-ECG-012) |
| `ecg.amplitude` | `Amplitude` | `Auto`, x0.25, x0.5, x1, x2 | x1 | ECG gain (C3-ECG-010) |
| `ecg.qrsMarker` | `QRS marker` | on, off | on | QRS markers (C3-ECG-008) |
| `ecg.autoCurve` | `Auto curve` | on, off | off | no visible effect in the fixed view |
| `qrsPulseTone.enabled` | `QRS/Pulse tone` `Enabled` | on, off | on | enables softkey 1 (C3-ECG-025) |
| `qrsPulseTone.dynamic` | `Dynamic` | on, off | off | pitch follows SpO2 (C3-ECG-022) |
| `qrsPulseTone.volume` | `Volume` | 3-10 | 4 | not used (C3-ECG-025) |
| `qrsPulseTone.qrsTone` | `QRS tone` | `Tone 1`..`Tone 4` | `Tone 2` | no audible effect: every variant sounds at about 431 Hz (C3-ECG-022, OQ-588) |
| `ecg.filter20Hz` | `20 Hz filter` `Enabled` | on, off | off | 20 Hz filter at switch-on (C3-ECG-016) |
| - (C3-SET-049, not modelled) | `Monitoring` `Low pass`, `High pass` | 25, 40, 150 Hz; 0.05, 0.25, 0.5, 0.67 Hz | 25 Hz; 0.5 Hz | no visible effect (C3-ECG-016) |
| `ecg.electrodeCode` | colour code of the cables | `code1`, `code2` | `code1` | electrode letters (C3-ECG-031) |
| `oximetry.speedMmPerS` | `Oximetry` `Curve` `Speed` | 12.5, 25, 50 mm/s | 25 mm/s | pleth sweep (C3-SPO-005) |
| `oximetry.autoCurve` | `Auto curve` | on, off | on | no visible effect in the fixed view |
| `qrsPulseTone.pulseTone` | `Pulse tone` | `Tone 1`..`Tone 4` | `Tone 4` | no audible effect: every variant sounds at about 431 Hz (C3-ECG-022, OQ-588) |
| `oximetry.averaging` | `Mode` `Averaging` | 2-4 s, 4-6 s, 8-16 s in 2 s steps | 8 s | averaging window (C3-SPO-006) |
| `co2.speedMmPerS` | `CO2` `Curve` `Speed` | 3.13, 6.25, 12.5, 25 mm/s | 6.25 mm/s | capnogram sweep (C3-CO2-005) |
| `co2.scaleMaxMmHg` | `Scale` | 60, 80, 100 mmHg (8.0, 10.7, 13.3 kPa) | 60 | capnogram scale (C3-CO2-005) |
| `co2.autoCurve` | `Auto curve` | on, off | on | no visible effect in the fixed view |
| `co2.unit` | `Current unit` `Unit` | mmHg, kPa | mmHg | CO2 unit (C3-CO2-008) |
| `nibp.autoIntervalMin` | `NIBP` `Automatic` `Interval` | 1, 2, 3, 5, 10, 15, 30, 60 min | 5 min | interval (C3-NBP-014) |
| `nibp.autoEnabled` | `Automatic` `Enabled` | on, off | off | `Auto` preselected (C3-NBP-015) |
| `nibp.initialPatient` | `Initial mode` `Patient` | `Adult`, `Child`, `Neonate` | `Adult` | patient mode at switch-on (C3-NBP-029) |
| `nibp.initialPressureAdultMmHg`, `nibp.initialPressureChildMmHg`, `nibp.initialPressureNeonateMmHg` | `Initial pressure` | 120-280, 80-170, 60-140 mmHg in 10 mmHg steps | 180, 120, 90 mmHg | initial pressure per mode (C3-NBP-005) |
| `nibp.rWaveGating` | R-wave gating group `Enabled` | on, off | on | indicator only (C3-NBP-024) |
| `alarms.hrLimitsPerMin`, `alarms.spo2LimitsPercent`, `alarms.prLimitsPerMin`, `alarms.co2LimitsMmHg` | `Alarms` `Limits` | - | - | printed limits (C3-ALM-003) |
| - (not modelled) | `VT/VF` `Alarm` | on, off | on | no effect in v1 (C3-ECG-029) |
| `simulation.nibpDurationProfile` | simulation group, no device setting | `realistic`, `demo` | `realistic` | NIBP duration, applies from the next start (C3-NBP-009) |

## Server interface

- Device actions: `nibpMeasured { systolic, diastolic, mean }` at every manual and automatic result, with mean = the displayed MAP (C3-NBP-021); `nibpFailed { kind }` for instructor failures only, with the unchanged kinds `weakPulse`, `motion`, `timeOut`, `overpressure`, `airLeak` (C3-NBP-022). Nothing else in this file.
- Patient facts read: rhythm waveform and QRS events (`patient.qrs`), pleth pulse events (`patient.pulseBeat`); vitals `hr`, `spo2`, `perfusionIndex`, `systolic`, `diastolic`, `etco2`, `rr`; attachments `pads` (lead DE), `ecgLeads { set, off }`, `spo2Probe`, `nibpCuff`, `co2Line` (the mainstream CO2 sensor on the airway); flags `cprInProgress`, `motion`, `ecgNoise`, `pulsePresent`. The server `mean` is not used (C3-NBP-010).
- Lead-set mapping: C3-ECG-030.
- Instructor conditions: the existing per-device `setNextNibpFailure` and `failNibpNow` (C3-NBP-022). No new condition is needed for this file.

## Not implemented entry points of this file

Each shows the Not Implemented notice (11) and does not close an open menu: the first row of every context menu of this file (C3-ECG-033), the SpO2 rows `Fast averaging on` and `Sens. Normal` (C3-SPO-007). Softkeys `Views`, `Trend`, `LT-ECG` and the main-menu leaves `ECG`, `Oximetry`, `CO2`, `NIBP` ► `Settings` are owned by 11; the softkey `D-ECG` by 10. RR from the pleth, extended oximetry, the PI field and the RR field are not offered (C3-SPO-011, C3-SPO-012, C3-SPO-002, C3-CO2-004).
