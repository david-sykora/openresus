# 09 Pacing

Conventions: as in the other chapters of this device (README "Requirement format"). Screen texts are
in backticks with their exact casing; soft keys are written without brackets (`Start Pacing`).
`PA01`... are rows of the [transition table](#transitions). Soft keys are `soft1`..`soft3` from left
to right (README "Controls"). **Pacer mode** is the mode of the mode knob position `pacer` (status
`mode.name` `pacer`, `TherapyMode` `pacer`). **Pacing** means that the pacer delivers pulses or is
ready to deliver them (Demand Mode may inhibit them); **stopped** means Pacer mode without pacing.
The **pacer mode** (lower case) is `Demand Mode` or `Fixed Mode`. The **escape interval** is 60 /
set rate s, four times that while `4:1` is held. **Valid cable ECG** means that an ECG cable is
connected (`ecgLeads.set` not `none`) and no electrode of the lead shown in `wave1` is off (04 owns
the lead-off rule). The **start conditions** are: the pads cable plugged in (the instructor
condition `therapyCable`, MD-9), the pads on the patient (attachment `pads`) and, in `Demand Mode`
only, a valid cable ECG. Geometry is in logical px of the 800 x 480 screen (MD-3); 02 owns the exact
numbers of every region, this chapter gives the content and the positions.

## Entering and leaving Pacer mode

| ID         | Behaviour                                                                                                                                                                                                                                                                                                                                                                                                                             | Source                  |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| D3-PAC-001 | Turning the mode knob to `pacer` from `monitor`, `manual` or `aed` enters Pacer mode; from `off` it switches the device on into Pacer mode (start-up of 03). Either way Pacer mode opens only when the manual therapy access of 03 grants it: at once with `Direct`, after the confirmation dialog with `Confirmed`, after the password with `Password`; 03 owns the dialogs and what the device shows when access is refused (PA01). | MD-4                    |
| D3-PAC-002 | Every entry into Pacer mode starts with pacing stopped, the pacer mode from `pacer.defaultMode`, the rate from `pacer.rate` and the output from `pacer.output` of the setup profile in force (D3-SET-500..503); values changed during an earlier visit to Pacer mode are not kept (PA01).                                                                                                                                             | OQ-2321                 |
| D3-PAC-003 | On entry the navigation-knob focus is on the `Pacer Rate` field (D3-PAC-018); no field is in edit.                                                                                                                                                                                                                                                                                                                                    | -                       |
| D3-PAC-004 | Screen in Pacer mode: `wave1` (ECG) and `wave2` with their parameter blocks above the pacer window (`pacerWindow`, x 0..799, y 307..424, 02 D3-SCR-049); the therapy window and the auxiliary row are not shown. 02 owns the waveform and block layout of this mode (`Pleth` in `wave2` and the `ecgBlock`, `spo2Block` and `prBlock`).                                                                                               | README "Screen regions" |
| D3-PAC-005 | On entry `wave1` shows lead II of the ECG cable, also when it showed `Pads` or another lead before; with no cable or with lead II off it shows lead II as a lead-off trace (04). In Pacer mode `Pads` is not a choice of the Lead Select key or of any ECG source menu; the key cycles through the leads of the connected cable only (04 owns the lead list). Leaving Pacer mode gives `wave1` back the lead it had before the entry. | OQ-2337                 |
| D3-PAC-006 | Entering Pacer mode switches the alarm system on when it was off (for example `Alarm Off` from Manual Defib); switching the device on into Pacer mode starts with the alarm system active. 05 owns the alarm states, 03 the start-up.                                                                                                                                                                                                 | MD-5, MD-17             |
| D3-PAC-007 | Turning the mode knob away from `pacer` (to `monitor`, `manual`, `aed` or `off`) stops pacing at once as `Stop Pacing` does (D3-PAC-030), removes the pacer window and ends every pacer alarm (D3-PAC-049); the new position then acts as 01 and 03 define (for `off` the switch-off delay of MD-4). Nothing of the pacer continues in another mode; a later entry is a new entry (D3-PAC-002) (PA19).                                | OQ-2328                 |
| D3-PAC-008 | Defibrillation while pacing: Pacer mode has no shock path. The operator turns the mode knob to `manual` (or `aed`), which stops pacing (D3-PAC-007); the energy keys, `charge` and `shock` give no therapy in Pacer mode (01 key matrix). Returning to `pacer` after the shock finds pacing stopped; it must be started again with `Start Pacing`.                                                                                    | MD-11; OQ-2328          |

## Pacer window

| ID         | Behaviour                                                                                                                                                                                                                                                                                                                                                                                 | Source  |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| D3-PAC-009 | The pacer window shows four fields: `pacerMode` with `Demand Mode` or `Fixed Mode` at the top left; `pacerStatus` with the status text of D3-PAC-010..015 in the lower half; `pacerRate` with the label `Pacer Rate`, the set rate as large digits and the unit `ppm`; `pacerOutput` with the label `Pacer Output`, the set output as large digits and the unit `mA` ([Panels](#panels)). | -       |
| D3-PAC-010 | Status `Connect Pads Cable` while the pads cable is not plugged in, whatever the pacer mode and the other conditions (highest precedence).                                                                                                                                                                                                                                                | -       |
| D3-PAC-011 | Status `Apply Pads` while the pads cable is plugged in and the pads are not on the patient.                                                                                                                                                                                                                                                                                               | OQ-2324 |
| D3-PAC-012 | Status `Apply ECG Electrodes` in `Demand Mode` while the pads cable is plugged in, the pads are on the patient and there is no valid cable ECG. In `Fixed Mode` the cable ECG is not a start condition and this text is not shown.                                                                                                                                                        | -       |
| D3-PAC-013 | Status empty while pacing is stopped and all start conditions are met.                                                                                                                                                                                                                                                                                                                    | -       |
| D3-PAC-014 | Status `Pacing` while pacing at the set rate.                                                                                                                                                                                                                                                                                                                                             | -       |
| D3-PAC-015 | Status `4:1 Pacing` while pacing with `4:1` held (D3-PAC-033); it returns to `Pacing` at the release.                                                                                                                                                                                                                                                                                     | OQ-2333 |
| D3-PAC-016 | Look: the pacer window is light blue (the therapy window colour); the labels `Demand Mode`, `Fixed Mode`, `Pacer Rate`, `Pacer Output`, `ppm` and `mA` are small dark text; the status is larger dark grey text; the rate and output digits are large and orange (the colour of the energy number in Manual Defib). 02 owns the tokens and the high-contrast variant (MD-23).             | MD-1    |
| D3-PAC-017 | The pacer window and its values stay unchanged while a menu, the `Mark Event` menu or a dialog is open over the lower screen; pacing is not affected by opening or closing them (02 owns what covers the window and the soft keys during a menu).                                                                                                                                         | OQ-2322 |

## Rate, output and pacer mode

| ID         | Behaviour                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Source           |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------- |
| D3-PAC-018 | The fields `pacerMode`, `pacerRate` and `pacerOutput` take part in the navigation-knob focus of the main screen (02 owns the focus ring and the other focusable elements); within the window the clockwise order is mode, rate, output. With no field in edit, a knob detent moves the focus.                                                                                                                                                                                                          | OQ-2322          |
| D3-PAC-019 | The focused pacer field is drawn as a filled box in the focus colour with a 1 px light outline (token `pacerFocusEdge`, `#F0C8D0`) and white text or digits (red with white digits); the boxes are `pacerRate` x 532 to 620 and `pacerOutput` x 666 to 754, both y 351 to 412 (89 x 62 px), `pacerMode` unchanged (x 31 to 232, y 313 to 338); the output digits are right-aligned at x 733 (the rate digits stay at x 597), in the window and in the box; the edit state looks the same as the focus. | OQ-2323; OQ-2489 |
| D3-PAC-020 | A press of the navigation knob on the focused `Pacer Rate` or `Pacer Output` puts the field into edit; each clockwise detent then raises, each counter-clockwise detent lowers the value by one step; the new value applies at once, also while pacing; the next press ends the edit.                                                                                                                                                                                                                  | OQ-2322          |
| D3-PAC-021 | Rate: 30 to 210 ppm in steps of 5 ppm; a detent beyond a limit leaves the value at the limit (no wrap).                                                                                                                                                                                                                                                                                                                                                                                                | MD-14; OQ-2322   |
| D3-PAC-022 | Output: 0 to 200 mA; each detent changes it by `pacer.outputStep` (1, 2 or 5 mA, D3-SET-502); a step that would pass a limit gives the limit (no wrap).                                                                                                                                                                                                                                                                                                                                                | MD-14; OQ-2322   |
| D3-PAC-023 | A press on the focused `pacerMode` field puts it into edit; a detent in either direction switches the shown text between `Demand Mode` and `Fixed Mode`; the next press confirms and the shown mode becomes the pacer mode. Pressing a soft key, another key or turning the mode knob during this edit discards the shown choice.                                                                                                                                                                      | OQ-2322          |
| D3-PAC-024 | Any key press other than the navigation knob, and any soft key, ends an edit of `Pacer Rate` or `Pacer Output`; the value reached stays. The key then acts normally.                                                                                                                                                                                                                                                                                                                                   | OQ-2322          |
| D3-PAC-025 | Rate, output and pacer mode can be changed while pacing is stopped and while pacing; a change while pacing applies to the next pulse and pacing continues (for the change to `Demand Mode` without a valid cable ECG see D3-PAC-045).                                                                                                                                                                                                                                                                  | -                |

## Start and stop

| ID         | Behaviour                                                                                                                                                                                                                                 | Source  |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| D3-PAC-026 | Soft keys while pacing is stopped and all start conditions are met: `soft1` `Start Pacing`, `soft2` blank, `soft3` `Alarm Reset` while the alarm state of 05 is `normal` or `audioOff` (05 D3-ALM-160), else blank.                       | -       |
| D3-PAC-027 | Soft keys while pacing is stopped and a start condition is missing: `soft1` blank, `soft2` blank, `soft3` as D3-PAC-026; pacing cannot be started. `Start Pacing` appears as soon as the last missing condition is met (PA02, PA03).      | -       |
| D3-PAC-028 | `Start Pacing` starts pacing at once with the shown mode, rate and output: status `Pacing`, soft keys `Stop Pacing`, `4:1` and `soft3` as D3-PAC-026; the first pulse follows D3-PAC-031 or D3-PAC-032 (PA04).                            | -       |
| D3-PAC-029 | Pacing can be started with the output at 0 mA: the device paces and draws its pace markers, and the server receives `currentMa: 0`.                                                                                                       | OQ-2338 |
| D3-PAC-030 | `Stop Pacing` stops pacing at once: no further pulse, the status becomes empty (or the text of a missing condition), the soft keys become those of D3-PAC-026; rate, output and pacer mode stay. `Start Pacing` resumes with them (PA05). | -       |

## Pulses

| ID         | Behaviour                                                                                                                                                                                                                                                                                                                                                                                                   | Source                                                       |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| D3-PAC-031 | `Fixed Mode`: while pacing, a pulse is delivered at every escape interval regardless of the patient's rhythm; the first pulse is delivered at the start.                                                                                                                                                                                                                                                    | OQ-2329                                                      |
| D3-PAC-032 | `Demand Mode`: while pacing, a pulse is delivered when no QRS has been sensed for one escape interval since the later of the last sensed QRS and the last pulse; a sensed QRS restarts the interval, so no pulse is delivered while the sensed rate is above the set rate. At the start the first pulse is due one escape interval after the last sensed QRS, or at once when that time has already passed. | OQ-2329                                                      |
| D3-PAC-033 | `4:1` held while pacing: the escape interval becomes four times as long (a quarter of the set rate) in both pacer modes, the status shows `4:1 Pacing`; releasing `4:1` returns at once to the set rate and `Pacing`. The set rate shown does not change.                                                                                                                                                   | -                                                            |
| D3-PAC-034 | `soft2` is blank and has no effect while pacing is stopped. A `4:1` hold ends when pacing stops for any reason; a later start paces at the set rate even if `soft2` is still held.                                                                                                                                                                                                                          | OQ-2333                                                      |
| D3-PAC-035 | Sensing uses the shared sensing function of the waveform engine (`sensedQrsBetween`) on the ECG of `wave1` with the device's own pacing overlay: an intrinsic QRS whose onset falls in the refractory period after a pulse is not sensed, a captured paced complex does not restart the escape interval (its pulse already did).                                                                            | docs/architecture/waveforms.md "Sensing"; MD-14              |
| D3-PAC-036 | Refractory period after a pulse: 300 ms at an effective rate of 30 ppm or less, 200 ms at 210 ppm, linear in between and rounded to whole ms (the effective rate is the set rate, or a quarter of it with `4:1` held); the device gives it as `refractoryMs` of the pacing overlay.                                                                                                                         | OQ-2330                                                      |
| D3-PAC-037 | The device passes the times of its pulses to the waveform engine as the pacing overlay with `spikes: false` (the device draws its own marker, D3-PAC-038) and records at each pulse whether the snapshot flag `flags.pacingCaptured` is true (`capturedPulseTimesMs`). A captured pulse is followed by the wide paced QRS of the engine; an uncaptured pulse leaves the intrinsic rhythm unchanged.         | docs/architecture/waveforms.md "Device-side coupling"; MD-14 |

## Markers

| ID         | Behaviour                                                                                                                                                                                                                                                                                                                                      | Source  |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| D3-PAC-038 | Pace marker: at each delivered pulse a white vertical bar about 4 px wide and 54 px high, centred on the trace baseline and independent of the ECG gain, is drawn at the sweep position of the pulse in every waveform row that shows a lead of the ECG cable, whether or not the pulse captures. It scrolls away with the trace like the ECG. | OQ-2331 |
| D3-PAC-039 | No pace marker is drawn in a row whose lead is off (lead-off trace of 04), in a `Pleth` or CO2 row, or on any screen other than Pacer mode.                                                                                                                                                                                                    | OQ-2331 |
| D3-PAC-040 | R-wave marker in Pacer mode: from the entry, and in both pacer modes, a small white marker stands above each intrinsic QRS sensed on `wave1` (D3-PAC-035), in the form of the R-wave marker of synchronised cardioversion (08); a captured paced complex gets no R-wave marker.                                                                | OQ-2332 |

## Monitoring and alarms while pacing

| ID         | Behaviour                                                                                                                                                                                                                                                                       | Source |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| D3-PAC-041 | In Pacer mode, also while pacing, SpO2 with PR, NIBP and CO2 with EtCO2, FiCO2 and `awRR` continue as in 04. The device has no impedance respiration (MD-16), so nothing changes.                                                                                               | MD-16  |
| D3-PAC-042 | The HR block keeps showing the heart rate of 04 while pacing; it counts the QRS complexes on the ECG, captured paced complexes included, so with capture it follows the server's paced rate and without capture the intrinsic rate. Pace markers are not counted.               | -      |
| D3-PAC-043 | Parameter alarms stay active in Pacer mode, also while pacing (for example `** HR Too Low` stays while pacing); in Pacer mode the arrhythmia alarms are limited to asystole and the ventricular fibrillation and tachycardia alarms. 05 owns the alarms and their presentation. | -      |
| D3-PAC-044 | In Pacer mode the `Paced` setting of the ECG menu cannot be changed (04 shows the item not selectable).                                                                                                                                                                         | -      |

## Interruptions and pacer alarms

| ID         | Behaviour                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Source           |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| D3-PAC-045 | `Demand Mode` while pacing and the valid cable ECG is lost (the lead of `wave1` goes off or the cable is removed), or `Demand Mode` confirmed while pacing without a valid cable ECG: pacing stops (no fallback to `Fixed Mode`); the technical alarm `ECG Lead Off` of the pacer group is raised; the status shows `Apply ECG Electrodes`; soft keys per D3-PAC-027 (PA10, PA13).                                                                                   | OQ-2326, OQ-2327 |
| D3-PAC-046 | `Fixed Mode` while pacing and the cable ECG is lost: pacing continues unchanged; no pacer alarm is raised (the ECG lead-off alarm of 04 and 05 applies as in every mode) (PA11).                                                                                                                                                                                                                                                                                     | OQ-2326          |
| D3-PAC-047 | Pads cable unplugged while pacing (`therapyCable` becomes `false`): pacing stops; the technical alarm `Pads Cable Off` is raised; the status shows `Connect Pads Cable`; soft keys per D3-PAC-027 (PA08).                                                                                                                                                                                                                                                            | OQ-2325          |
| D3-PAC-048 | Pads off the patient while pacing (attachment `pads` becomes `false`, cable still plugged in): pacing stops; the technical alarms `Pads Off` and `Pacer Stopped Abnormally` are raised; the status shows `Apply Pads`; soft keys per D3-PAC-027 (PA09).                                                                                                                                                                                                              | OQ-2324, OQ-2325 |
| D3-PAC-049 | The four pacer alarms (`Pads Cable Off`, `Pads Off`, `ECG Lead Off` of the pacer group, `Pacer Stopped Abnormally`) are high-priority technical alarms of clearing class C: Alarm Pause and `Alarm Reset` silence their tone only, the lamp and the message stay (05 presents them). Each ends when its cause ends (cable plugged in, pads on, valid cable ECG back), `Pacer Stopped Abnormally` when pacing is started again; all four end when Pacer mode is left. | OQ-2325          |
| D3-PAC-050 | The pacer alarms are raised only when they interrupt running pacing; a start condition that is missing while pacing is stopped shows only as the status text (D3-PAC-010..012) and adds no pacer alarm.                                                                                                                                                                                                                                                              | OQ-2325          |
| D3-PAC-051 | Pacing never resumes by itself: when the cause of an interruption ends, the status becomes empty and `Start Pacing` appears (D3-PAC-026); pacing stays stopped until `Start Pacing` is pressed (PA20, PA21).                                                                                                                                                                                                                                                         | -                |
| D3-PAC-052 | No text about a fault of the pacer or of the defibrillator ever appears: the platform has no such fault condition.                                                                                                                                                                                                                                                                                                                                                   | MD-27            |

## Device action and server facts

| ID         | Behaviour                                                                                                                                                                                                                                                                                                                                                                                                                  | Source                                          |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| D3-PAC-053 | The device sends `pacingChanged` when pacing starts (`on: true`), at every change of the rate, the output or the pacer mode while pacing (each detent, each confirmed mode), at each press and release of `4:1` while pacing, and once when pacing stops for any reason (`on: false`: `Stop Pacing`, an interruption, leaving Pacer mode). Changes while pacing is stopped are not sent; the next `on: true` carries them. | MD-14; OQ-2336                                  |
| D3-PAC-054 | Payload: `on` = pacing; `rateBpm` = the set rate, also while `4:1` is held; `currentMa` = the set output; `mode` = `demand` for `Demand Mode`, `nonDemand` for `Fixed Mode`; `paused: true` with `pauseKind: "quarterRate"` while `4:1` is held, otherwise `paused: false` without `pauseKind`; `overdrive` is never sent; `at` as the protocol defines.                                                                   | MD-14; `PacingChangedPayloadSchema`             |
| D3-PAC-055 | Order: when the mode knob leaves `pacer` while pacing, `pacingChanged { on: false }` is sent before any action of the new position (for example `analysisStarted` in AED mode, or `powerChanged { on: false }` at the end of the switch-off delay).                                                                                                                                                                        | MD-14; OQ-2328                                  |
| D3-PAC-056 | Protocol and status requirements: `DEVICE_ACTION_LIMITS` of `monitor-d3` has `pacingRateBpm` 30..210 and `pacingCurrentMa` 0..200; `pacingChanged` is an allowed action of the model; the status view `pacer` reports `on` (pacing), `rateBpm`, `currentMa`, `demand` (`Demand Mode`), `paused` (`4:1` held) and `pauseKind` (`quarterRate` while paused).                                                                 | MD-14; README "Platform interface"              |
| D3-PAC-057 | The device never reads the capture threshold: capture is decided by the server (pads on the patient, pacing on, the output at or above the threshold the instructor set, the effective rate above the intrinsic rate). The device reads only `flags.pacingCaptured` (D3-PAC-037); the paced SpO2 and blood pressure of a mechanical capture reach the screen through 04.                                                   | docs/architecture/physiology.md "Pacing"; MD-14 |

## Sounds

| ID         | Behaviour                                                                                                                                                                                                                                                                | Source |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| D3-PAC-058 | Pacing has no tone of its own: no pulse click and no tone at start, stop, `4:1` or a value change. `tone-key` sounds for each soft-key press and knob detent or press with an effect (MD-21); the pacer alarms sound `tone-alarm-high` (05); the QRS tone of 04 goes on. | MD-21  |

## Panels

Pacer window; positions are about ±5 px. 02 owns the final numbers.

| Element         | Content                                         | Position (x, y)                                                                                                           | Look                                                                                        |
| --------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| window          | background                                      | 0..799, 307..424 (02 D3-SCR-049)                                                                                          | light blue                                                                                  |
| `pacerMode`     | `Demand Mode` / `Fixed Mode`                    | left-aligned at x 37, y 318-334                                                                                           | small dark text; focused: filled box with white text                                        |
| `pacerStatus`   | status text (D3-PAC-010..015)                   | centred at x 266 (centre of `waveArea`), y 392-412                                                                        | dark grey, about 20 px high                                                                 |
| `pacerRate`     | `Pacer Rate`, value, `ppm`                      | label x 530-610, y 320-336; box x 532-620, y 351-412; digits right-aligned at x 597, y 352-410; unit x 627-658, y 400-414 | orange digits; focused: filled red box with a 1 px light outline, white digits              |
| `pacerOutput`   | `Pacer Output`, value, `mA`                     | label x 662-758, y 320-336; box x 666-754, y 351-412; digits right-aligned at x 733; unit x 765-788, y 400-414            | orange digits; focused: filled red box (≈ 221,0,24) with a 1 px light outline, white digits |
| soft-key labels | per [Soft keys per state](#soft-keys-per-state) | `softLabel1..3`                                                                                                           | as 02                                                                                       |

The status text is centred on x 266 in the `pacerStatus` slot x 0..532 of 02 (D3-SCR-049); 02 owns
the region numbers.

### Soft keys per state

`soft3` reads `Alarm Reset` only while the alarm state of 05 is `normal` or `audioOff` and is blank
while the alarms are paused or off (05 D3-ALM-160); the table shows the label where it applies.

| State                              | `soft1`        | `soft2` | `soft3`       | Source |
| ---------------------------------- | -------------- | ------- | ------------- | ------ |
| stopped, a start condition missing | blank          | blank   | `Alarm Reset` | -      |
| stopped, ready                     | `Start Pacing` | blank   | `Alarm Reset` | -      |
| pacing (also with `4:1` held)      | `Stop Pacing`  | `4:1`   | `Alarm Reset` | -      |

## States

```mermaid
stateDiagram-v2
  [*] --> stopped: knob to pacer, access granted (PA01)
  state stopped {
    blocked --> ready: last start condition met (PA02)
    ready --> blocked: start condition lost (PA03)
  }
  stopped --> pacing: Start Pacing (PA04)
  state pacing {
    full --> quarter: 4:1 pressed (PA06)
    quarter --> full: 4:1 released (PA07)
  }
  pacing --> stopped: Stop Pacing (PA05) or interruption (PA08, PA09, PA10, PA13)
  stopped --> [*]: knob leaves pacer (PA19)
  pacing --> [*]: knob leaves pacer (PA19)
```

`blocked` carries the cause shown in the status (`cable`, `pads`, `ecg`, in this precedence). The
edit of a pacer field (D3-PAC-018..024) is orthogonal to these states.

## Transitions

| ID   | From                                    | Event                                    | Guard                                                          | To                    | Actions                                                                                                                                    | Source                                 |
| ---- | --------------------------------------- | ---------------------------------------- | -------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------- |
| PA01 | another mode, or off                    | mode knob to `pacer`                     | access granted (03)                                            | `stopped`             | setup values, focus `Pacer Rate`, `wave1` lead II, alarms active, status and soft keys of the conditions                                   | see D3-PAC-001..006                    |
| PA02 | `stopped.blocked`                       | cable plugged in / pads on / ECG valid   | all start conditions met                                       | `stopped.ready`       | status empty, `soft1` `Start Pacing`; a pacer alarm of that cause ends                                                                     | see D3-PAC-013, D3-PAC-049             |
| PA03 | `stopped.ready`                         | cable out / pads off / ECG lost (Demand) | -                                                              | `stopped.blocked`     | status text by precedence, `soft1` blank; no alarm                                                                                         | see D3-PAC-010..012, D3-PAC-050        |
| PA04 | `stopped.ready`                         | `soft1` `Start Pacing`                   | -                                                              | `pacing.full`         | status `Pacing`, soft keys `Stop Pacing`, `4:1`, `Alarm Reset`; `pacingChanged { on: true }`; first pulse; `Pacer Stopped Abnormally` ends | see D3-PAC-028, D3-PAC-031, D3-PAC-032 |
| PA05 | `pacing`                                | `soft1` `Stop Pacing`                    | -                                                              | `stopped.ready`       | no further pulse; status empty; `pacingChanged { on: false }`                                                                              | see D3-PAC-030                         |
| PA06 | `pacing.full`                           | `soft2` `4:1` pressed                    | -                                                              | `pacing.quarter`      | escape interval x4; status `4:1 Pacing`; `pacingChanged { paused: true, pauseKind: "quarterRate" }`                                        | see D3-PAC-033                         |
| PA07 | `pacing.quarter`                        | `soft2` released                         | -                                                              | `pacing.full`         | set rate; status `Pacing`; `pacingChanged { paused: false }`                                                                               | see D3-PAC-033                         |
| PA08 | `pacing`                                | `therapyCable` false                     | -                                                              | `stopped.blocked`     | `Pads Cable Off`; status `Connect Pads Cable`; `pacingChanged { on: false }`                                                               | see D3-PAC-047                         |
| PA09 | `pacing`                                | `pads` false                             | cable plugged in                                               | `stopped.blocked`     | `Pads Off`, `Pacer Stopped Abnormally`; status `Apply Pads`; `pacingChanged { on: false }`                                                 | see D3-PAC-048                         |
| PA10 | `pacing`                                | valid cable ECG lost                     | `Demand Mode`                                                  | `stopped.blocked`     | `ECG Lead Off` (pacer); status `Apply ECG Electrodes`; `pacingChanged { on: false }`                                                       | see D3-PAC-045                         |
| PA11 | `pacing`                                | valid cable ECG lost                     | `Fixed Mode`                                                   | unchanged             | none from this chapter                                                                                                                     | see D3-PAC-046                         |
| PA12 | `pacing`                                | mode confirmed                           | new mode `Fixed Mode`, or `Demand Mode` with a valid cable ECG | unchanged             | `pacingChanged` with the new `mode`                                                                                                        | see D3-PAC-025, D3-PAC-053             |
| PA13 | `pacing`                                | `Demand Mode` confirmed                  | no valid cable ECG                                             | `stopped.blocked`     | as PA10                                                                                                                                    | see D3-PAC-045                         |
| PA14 | `pacing`                                | rate or output detent in edit            | -                                                              | unchanged             | value applies to the next pulse; `pacingChanged`                                                                                           | see D3-PAC-020, D3-PAC-053             |
| PA15 | `stopped`                               | rate, output or mode changed             | -                                                              | unchanged             | no action                                                                                                                                  | see D3-PAC-025, D3-PAC-053             |
| PA16 | `stopped.blocked` (cause ECG)           | `Fixed Mode` confirmed                   | cable plugged in, pads on                                      | `stopped.ready`       | status empty, `soft1` `Start Pacing`                                                                                                       | see D3-PAC-012                         |
| PA17 | `stopped.ready` (`Fixed Mode`)          | `Demand Mode` confirmed                  | no valid cable ECG                                             | `stopped.blocked`     | status `Apply ECG Electrodes`, `soft1` blank                                                                                               | see D3-PAC-012                         |
| PA18 | `stopped`                               | `soft2` pressed                          | -                                                              | unchanged             | none                                                                                                                                       | see D3-PAC-034                         |
| PA19 | `stopped` or `pacing`                   | mode knob leaves `pacer`                 | -                                                              | new position (01, 03) | if pacing: `pacingChanged { on: false }` first; pacer alarms end; pacer window removed; `wave1` lead restored                              | see D3-PAC-007, D3-PAC-055             |
| PA20 | `stopped.blocked` after an interruption | cause ends                               | all start conditions met                                       | `stopped.ready`       | as PA02; pacing stays stopped; `Pacer Stopped Abnormally` stays                                                                            | see D3-PAC-049, D3-PAC-051             |
| PA21 | `stopped.ready` after an interruption   | `soft1` `Start Pacing`                   | -                                                              | `pacing.full`         | as PA04                                                                                                                                    | see D3-PAC-051                         |

## Timings

| Item                                            | Value                                                                    | Source  |
| ----------------------------------------------- | ------------------------------------------------------------------------ | ------- |
| status and soft keys after `Start Pacing`       | same frame as the press                                                  | -       |
| first pulse after `Start Pacing`, `Fixed Mode`  | at the press                                                             | OQ-2329 |
| first pulse after `Start Pacing`, `Demand Mode` | one escape interval after the last sensed QRS, at once if already passed | OQ-2329 |
| escape interval                                 | 60 / rate s (30 ppm: 2 s; 70 ppm: 0.857 s; 210 ppm: 0.286 s)             | -       |
| escape interval with `4:1` held                 | 240 / rate s                                                             | -       |
| refractory period after a pulse                 | 300 ms (30 ppm) to 200 ms (210 ppm), linear on the effective rate        | OQ-2330 |
| pulse width                                     | 20 ms or 40 ms (`pacer.pulseWidth`); not drawn                           | OQ-2334 |
| stop, interruption, pacer alarm after the cause | same frame as the snapshot change                                        | OQ-2325 |

## Sounds

| Tone              | When                                                                   | Source         |
| ----------------- | ---------------------------------------------------------------------- | -------------- |
| `tone-key`        | soft-key press, knob detent or knob press with an effect in Pacer mode | MD-21          |
| `tone-alarm-high` | the pacer alarms of D3-PAC-049 (05 owns the pattern)                   | -              |
| none              | pulses, start, stop, `4:1`, value changes                              | see D3-PAC-058 |

No voice prompt is used in Pacer mode.

## Configuration

| ID         | Setup field         | On-screen setting    | Choices                                  | Factory       | Source  |
| ---------- | ------------------- | -------------------- | ---------------------------------------- | ------------- | ------- |
| D3-SET-500 | `pacer.rate`        | `Pacer Rate`         | 30-210 ppm in steps of 5                 | 70 ppm        | -       |
| D3-SET-501 | `pacer.output`      | `Pacer Output`       | 0-200 mA in whole mA                     | 30 mA         | -       |
| D3-SET-502 | `pacer.outputStep`  | `Pacer Output Step`  | 1 mA, 2 mA, 5 mA                         | 5 mA          | -       |
| D3-SET-503 | `pacer.defaultMode` | `Default Pacer Mode` | `Demand Mode`, `Fixed Mode`              | `Demand Mode` | -       |
| D3-SET-504 | `pacer.pulseWidth`  | `Pacer Pulse`        | 20 ms, 40 ms (stored, no visible effect) | 20 ms         | OQ-2334 |

The fields are edited in the setup profile of the control panel; the device's own `[Pacer Setup]`
configuration menu is out of scope (MD-27, 11). The built-in profiles carry the factory values
unless 03 sets others. The manual therapy access that guards Pacer mode is a field of 03
(`manual.therapyAccess`).

## Server interface

- Patient facts read: attachments `pads` and `ecgLeads { set, off }` (start conditions,
  interruptions, lead of `wave1`); the beat events of the server rhythm through the shared sensing
  function (Demand inhibition, R-wave markers); `flags.pacingCaptured` at each pulse (captured pulse
  times); the heart rate and the paced vitals through 04.
- Instructor conditions read: `therapyCable` (pads cable plugged in), with the setup profile's
  `simulation.therapyCable` when the instructor never set it (MD-9).
- Device action sent: `pacingChanged` (D3-PAC-053..055). Pacing itself sends no other action.
- Status view: `mode.name` `pacer`; `pacer { on, rateBpm, currentMa, demand, paused, pauseKind }`
  (D3-PAC-056).
- Protocol: `DEVICE_ACTION_LIMITS["monitor-d3"]` pacing rate 30..210 ppm and current 0..200 mA;
  `pacingChanged` in the model's allowed actions; no `overdrive`.

## Not implemented entry points

None of these is a requirement of this chapter; 11 lists them.

- The `Screen Unlock` / `Screen Lock` soft key and its dialog (not shown, OQ-2320).
- The `[Pacer Setup]` menu of the configuration mode (MD-27); the setup profile replaces it.
- The pacing test of the user test and the pacer items of the routine test (MD-27).
- Texts about a fault of the pacer or of the defibrillator (no fault condition, D3-PAC-052).
- Recording of pacer events (no recorder function, MD-2).
