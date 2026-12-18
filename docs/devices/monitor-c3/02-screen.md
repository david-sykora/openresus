# 02 Screen

Conventions: positions are in the 640 x 480 logical grid, origin top left, written `x a..b, y c..d` with both ends inclusive. Offsets `+n` are relative to the top-left pixel of a field inside its separators (the HR field starts at x 1, y 25). Colours are palette tokens of [Palettes](#palettes). "Dark palette" = black background, setup value `inverted`, the default of every built-in profile; "light palette" = white background, setup value `default`. Exact texts are in backticks. The Not Implemented notice belongs to file 11; parameter and curve contents (values, ranges, menu rows) belong to the monitoring file (C3-ECG-\*, C3-SPO-\*, C3-CO2-\*, C3-NBP-\*); therapy panels to the AED, manual and pacing files; technical alarm texts to the alarms file (C3-ALM-\*); the status-line values to the power and setup file (C3-PWR-\*).

## Display geometry

| ID | Property | Value |
| --- | --- | --- |
| C3-SCR-001 | Logical resolution | 640 x 480 px (VGA). Every position, size and font size in this specification is in these px. |
| C3-SCR-002 | Physical visible area | 171 mm x 128 mm, so `pxPerMm = 640 / 171 = 3.743`. Factory sweep speeds: ECG 25 mm/s = 93.6 px/s, pleth 25 mm/s = 93.6 px/s, CO2 6.25 mm/s = 23.4 px/s; the selectable speeds belong to the monitoring file. |
| C3-SCR-030 | Sweep style | Erase bar: each trace is written left to right over the trace area x 31..638 of its curve field (right of the calibration mark); a gap of 20 px moves ahead of the write position and shows the field fill (background, or `fieldHighlight` while the field is highlighted) (OQ-514). |
| C3-SCR-099 | Fit into the art | The screen fills `monitor_area` (C3-CTL-007) with one uniform scale: 1 logical px = 0.629373 SVG units = 1.6339 stage px (1080 / 416 stage px per unit on the full-height stage, C3-CTL-058), no letterbox. (art; `docs/architecture/ui-rendering.md`) |

## Screen regions

```
x:    0 1         126 129       254 257       382 385       510 513       638 639
y:  0  +-------------------- status/alarm line  y 0..24 ---------------------------+
   25  | HR          | SpO2        | PR          | NIBP        | CO2         |  parameter row y 25..70
   71  +======================== separator y 71..72 ===============================+
   73  | curve field 1 (ECG auto lead)                                y 73..166     |
  169  | curve field 2 (III)                       therapy modes: panel y 264..479  |
  265  | curve field 3 (Pleth)                                        y 265..358    |
  361  | curve field 4 (CO2)        message line (when shown) y 407..454, line y 406 |
  455  +======================== separator y 455 ==================================+
  456  | softkey line                                                 y 456..479    |
  480  +----------------------------------------------------------------------------+
```

| ID | Region | Content and rules |
| --- | --- | --- |
| C3-SCR-003 | Structure | Top to bottom: status/alarm line, parameter area, curve area, message line, softkey line. The message line is drawn only while a prompt, an entry or a message needs it; otherwise the curve area reaches the softkey line. |
| C3-SCR-004 | Region geometry | Status/alarm line x 0..639, y 0..24 (25 px); parameter row y 25..70 (46 px); separator y 71..72; curve area y 73..454; separator y 455 (1 px); softkey line y 456..479 (24 px). The message line, when shown, covers y 407..454 (48 px) over the bottom of the curve area, with a 1 px line in `separator` at y 406. |
| C3-SCR-005 | Field grid | Fields are separated by 2 px lines in `separator` (vertical x 127..128, 255..256, 383..384, 511..512; horizontal y 71..72, 167..168, 263..264, 359..360), and the screen has a 1 px frame in `separator` at x 0 and x 639 from y 25 to y 455. |
| C3-SCR-006 | Therapy modes | In AED, manual and pacer mode the status/alarm line, the parameter row and curve fields 1 and 2 (y 73..166, 169..262) stay; a 1 px line in `separator` at y 263 follows, and the lower half x 0..639, y 264..479 (softkey row included) is the therapy panel (AED and manual mode, `defibFill`) or the pacer panel (`pacerFill`). Inside the panel a 1 px line at y 406 separates the instruction line y 407..454 (the rows of the message line), and the softkey labels lie at y 456..479 on the panel colour without a separator. Panel contents: AED, manual and pacing files. |

## Monitoring view

| ID | Behaviour |
| --- | --- |
| C3-SCR-074 | There is one monitoring view: the factory `View 1`, independent of the setup profile. `View 2`..`View 6`, named views, the parameter arrangements other than horizontal and the line counts 3, 5 and 6 are not modelled (OQ-525). |
| C3-SCR-075 | Factory views used: monitoring = `View 1`: curves `II/DE`, `III`, `Pleth`, `CO2`; parameters `HR`, `SpO2`, `PR`, `NIBP`, `CO2` in the horizontal arrangement; 4 lines. Defibrillator view (AED and manual mode): curves `II/DE`, `III`; parameters as `View 1`. Pacer view: curves `II/DE`, `CO2`; parameters as `View 1`. |
| C3-SCR-076 | The monitoring view is drawn on the grid of the table below: status/alarm line, five parameter fields in one row, four curve fields stacked full width, softkey line. |
| C3-SCR-016 | The five parameter fields are always drawn, whether or not a sensor is attached; a field without a valid value shows its label, unit, alarm-off symbol and limits with value dashes (C3-SCR-032). This differs from the first device, which hides areas without a sensor. |
| C3-SCR-017 | Parameter arrangement: horizontal only (factory `horizontal`); `none`, `vertical`, `horizontal and vertical`, `big 4`, `big 6` and `big 8` are not offered (OQ-525). |
| C3-SCR-018 | Horizontal row: five fields of 126 x 46 px at x 1..126, 129..254, 257..382, 385..510, 513..638, y 25..70. |
| C3-SCR-025 | The curve area holds four curve fields stacked full width (x 1..638) in the monitoring view and two (curve fields 1 and 2) in AED, manual and pacer mode. |
| C3-SCR-026 | Curve fields are 94 px high with 2 px separators: y 73..166, 169..262, 265..358, 361..454. |
| C3-SCR-077 | The `Views` softkey (monitoring mode, slot 2) shows the Not Implemented notice (11). Entering AED or manual mode switches curve fields 1-2 to the defibrillator view, entering pacer mode to the pacer view; returning to monitoring mode restores the monitoring view as it was, including changes of C3-SCR-079. |
| C3-SCR-079 | When a context-menu row assigns another parameter or curve to a field (monitoring file), the change lasts until switch-off; at the next switch-on `View 1` applies again (C3-PWR-006). |

Monitoring view grid (C3-SCR-076):

| Field | Position | Label | Unit | Colour token |
| --- | --- | --- | --- | --- |
| Parameter field 1 | x 1..126, y 25..70 | `HR` | `1/min` | `ecg` |
| Parameter field 2 | x 129..254, y 25..70 | `SpO2` | `%` | `spo2` |
| Parameter field 3 | x 257..382, y 25..70 | `PR` | `1/min` | `spo2` |
| Parameter field 4 | x 385..510, y 25..70 | `NIBP` | `mmHg` | `nibp` |
| Parameter field 5 | x 513..638, y 25..70 | `CO2` | `mmHg` | `co2` |
| Curve field 1 | x 1..638, y 73..166 | `DEauto` or `IIauto` | - | `ecg` |
| Curve field 2 | x 1..638, y 169..262 | `III` | - | `ecg` |
| Curve field 3 | x 1..638, y 265..358 | `Pleth` | - | `spo2` |
| Curve field 4 | x 1..638, y 361..454 | `CO2` | `mmHg` (second line) | `co2` |

## Status/alarm line

| ID | Behaviour |
| --- | --- |
| C3-SCR-007 | The status/alarm line (fill `statusFill`, text and symbols `statusText`) shows from left to right: the patient label, the time block, an empty telemetry area, the energy block and the connection icon. Technical alarm texts cover its left part while active (C3-SCR-015). |
| C3-SCR-008 | Patient label at x 6, cap 11 px at y 6..16, regular weight: `Pat.ID n/a` (the simulator has no patient data; patient data entry is out of scope). A patient name and a demonstration mode are not modelled. |
| C3-SCR-009 | Time block: a 14 x 14 px symbol at x 224..237, y 5..18, then the text from x 247 (cap 11 px, y 6..16). Every 5 s it switches between the clock symbol (circle with one hand) with the time of day `HH:MM:SS` and the hourglass symbol with the deployment time since switch-on, `m:ss` below one hour and `h:mm:ss` from one hour (examples `0:21`, `12:03`, `1:20:16`). The time of day is the local time of the host (C3-PWR-072, OQ-513); the time of day is shown first after switch-on (OQ-512). |
| C3-SCR-010 | The telemetry area is empty except for the symbol of a 12-lead ECG transmission (C3-TX-008); no other telemetry symbol is drawn. |
| C3-SCR-011 | Energy block: on battery operation the battery symbol (9 x 16 px at x 448..456, y 4..19; fill segments per C3-PWR-042) followed by the remaining running time `<n> min` (text from x 467, cap 11 px at y 7..17; `475 min` ends at x 527); on mains operation the plug symbol in place of the battery symbol, with a small flash while a battery is being charged and without it when all batteries are full, followed by the state of charge `<n> %`. Values: minutes C3-PWR-043, percent C3-PWR-056. |
| C3-SCR-012 | The energy block switches between the battery form and the mains form with the delays of C3-PWR-057 (about 4.5 s after mains is connected, about 4.3 s after it is removed); the switch is drawn in one frame. |
| C3-SCR-013 | The energy block shows only values the power model supplies (C3-PWR-042, C3-PWR-043, C3-PWR-056); battery alarm texts such as `Battery low` are technical alarm texts of C3-SCR-015. |
| C3-SCR-014 | Connection icon at the right end, 84 x 20 px at x 545..628, y 2..21, in `statusText`: patient module symbol (head and shoulders) left, display module symbol (eye) centre, therapy module symbol (heart with bolt) right, joined by two thick solid bars (all three modules mechanically connected, infrared link). It is static: the radio, ad-hoc, no-connection, module-off and connecting states never appear. |
| C3-SCR-015 | Physiological alarm texts never appear. Technical alarm texts (alarms file) are drawn in the left part of the line over the patient label and the time block while their cause lasts; the energy block and the connection icon stay visible. Extent, text and colours of that part belong to the alarms file (C3-ALM-005). |

## Parameter fields

| ID | Behaviour |
| --- | --- |
| C3-SCR-021 | Field anatomy (offsets from the field's top-left pixel): label at x +3, cap 9 px at y +6..+14, bold; alarm symbol 13 x 11 px at x +109..+121, y +4..+14 (the legs of the crossed-out bell reach y +16); value digits 28 px high at y +9..+36, centred on x +71 (HR `60` at x +54..+87); unit at x +4, cap 7 px at y +35..+41; upper limit right-aligned to x +121 at y +22..+28; lower limit right-aligned to x +121 at y +35..+41. Label, value, unit, limits and symbol use the parameter colour of C3-SCR-076. |
| C3-SCR-024 | Alarm-off look, the only look while the alarm system is deferred: every parameter field shows the "physiological alarm disabled" symbol (bell crossed out) in the symbol position and keeps its limits printed; no field is ever drawn in alarm inversion. Limit values: setup profile (alarms file). |
| C3-SCR-023 | Parameter-specific contents (SpO2 pulse bar, NIBP systolic/diastolic, MAP and quality stars, interval countdown, sensor texts) and their behaviour belong to the monitoring file; they stay inside the field rectangle and use the text classes of C3-SCR-086..C3-SCR-092. Geometry: SpO2 pulse bar 24 x 11 px at x +20..+43, y +32..+42 with a 1 px outline in `pulseBarOutline`; NIBP systolic/diastolic 14 px digits at x +50..+96, y +6..+19; MAP in parentheses 18 px high at x +48..+73, y +24..+41; three stars of 11 px at x +84..+122, y +27..+37. |

## Curve fields

| ID | Behaviour |
| --- | --- |
| C3-SCR-027 | Curve label at x 3, cap 9 px at y +4..+12, bold, curve colour (`DEauto`, `IIauto`, `III`, `Pleth`, `CO2`; texts per curve: monitoring file). The CO2 curve has a second small line with its unit (`mmHg`) at y +19..+27. The label carries no gain. |
| C3-SCR-028 | ECG calibration mark (1 mV bar) at the left of every ECG curve field: a rectangular pulse drawn as a 1 px line from x 5 to x 25, rising at x 10 and falling at x 20, baseline at y +82, top at y +46 (37 px = 1 mV at gain `x1`, 10 mm/mV), label `1mV` (cap 7 px) at x 6..25, y +85..+91, all in the ECG colour. Height at other gains and the 0.5 mV variant: monitoring file. |
| C3-SCR-029 | Extras of curve field 1 (heart symbol flashing with each QRS, lozenge for pacer pulses, `20Hz` box, `STIM` in pacer mode) and the QRS marks belong to the monitoring and pacing files; the extras lie in the label row of curve field 1 (y +4..+21) right of the label, the QRS marks at the bottom of the ECG curve field. |
| C3-SCR-031 | The CO2 curve scale (axis line with tick labels at the left) and the filled capnogram belong to the monitoring file. |
| C3-SCR-033 | A curve without a signal (sensor, cable, electrode or pads missing) draws the dashed baseline: a 1 px line of 2 px dots and 2 px gaps across the trace area (C3-SCR-030) at y +47 (the vertical centre of the field; the CO2 curve draws it on the zero line of its scale instead, 04, C3-CO2-001), in the curve colour, swept with the erase gap. |

## Value display rules

| ID | Rule |
| --- | --- |
| C3-SCR-032 | No valid value: the value position shows two bars of 9 x 4 px with a 2 px gap (20 px in total), centred on the value centre (PR field x +62..+81), at y +25..+28. NIBP shows `--/--` and `(--)`. A limit that is off shows `--`. |
| C3-SCR-034 | Decimal separator: a point in the English user interface (`5.2`); another language catalogue may use a comma (OQ-515). |
| C3-SCR-035 | Displayed ranges, averaging and update rates belong to the monitoring file (for example HR 18-300 /min). |

## Message line

| ID | Behaviour |
| --- | --- |
| C3-SCR-036 | The message line (geometry C3-SCR-004) shows interactions with the user: confirmation prompts (`Power off?`, `Switch off pacer? - Power off?`), entries (`Enter code: _ _ _ _`), notifications of monitoring mode (messages file) and the Not Implemented notice (11). In AED, manual and pacer mode the texts of the mode use the instruction line of the panel on the same rows (C3-SCR-006). |
| C3-SCR-037 | Text: bold, cap 15 px at y 423..437, centred on x 320. Variant with side texts: regular weight, cap 11 px, one text left at x 8 and one right-aligned to x 623 around the centred bold text. |
| C3-SCR-038 | Colours: questions in `messageQuestionFill` with `messageQuestionText`; information and entries in `messageInfoFill` with `messageInfoText` (OQ-516). |
| C3-SCR-039 | While a prompt is shown, the softkey line shows that prompt's softkeys and nothing else (`Power off?`: slot 4 `OK`, slot 7 `Cancel`, the other slots empty). Durations and answers belong to the owning file (`Power off?`: C3-PWR-022..C3-PWR-025). |

## Softkey line

| ID | Behaviour |
| --- | --- |
| C3-SCR-040 | The softkey line y 456..479 shows the current function of each of the seven softkeys; in AED, manual and pacer mode it is part of the panel (C3-SCR-006). |
| C3-SCR-041 | Seven equal slots of 640 / 7 = 91.43 px: slot n spans x round((n - 1) x 91.43)..round(n x 91.43) - 1; each label is centred in its slot (centres 45.7, 137.1, 228.6, 320, 411.4, 502.9, 594.3). |
| C3-SCR-042 | Labels: regular weight, cap 11 px at y 462..472, in the text colour of the line (greyed labels `softkeyTextGreyed` in monitoring mode, greyed panel labels: mode files); no separators between the slots on the screen (the slot marks are tick lines on the bezel). A label may carry a symbol after its text (`QRS/PT` with the speaker symbol: monitoring file). (art) |
| C3-SCR-043 | Line colours: monitoring mode `softkeyFill` with `softkeyText`; AED and manual mode `defibFill` with `defibText`; pacer mode `pacerFill` with the plain and greyed label colours of 09 (OQ-822). |
| C3-SCR-044 | Monitoring mode labels: slot 1 `QRS/PT` with the speaker symbol (QRS softkey context menu, monitoring file), slot 2 `Views` (Not Implemented notice, C3-SCR-077), slot 3 `Trend` and slot 4 `LT-ECG` (each the Not Implemented notice, 11), slot 5 `D-ECG` (the diagnostic ECG preview, 10, C3-L12-004), slot 6 `NIBP` (monitoring file), slot 7 empty, or `Metr. off` while the CPR metronome runs (C3-CPR-023). |
| C3-SCR-045 | Not reachable in v1: a configuration dialogue puts its tab labels into slots 1-2 (tab shape; active tab in the dialogue body colour with black text, inactive tab `#C5C2C5` with white text) and `Cancel` (slot 5) and `OK` (slot 6). |

## Highlight and navigation

| ID | Behaviour |
| --- | --- |
| C3-SCR-046 | In monitoring mode, while the NIBP user interface is closed (04, OQ-628), each jog detent highlights one field (OQ-505): the first detent in either direction highlights curve field 1; clockwise the order is curve fields 1-4 top to bottom, then parameter fields 1-5 left to right, then curve field 1 again; counter-clockwise the reverse. |
| C3-SCR-100 | In AED, manual and pacer mode, while the jog dial navigates (C3-CTL-038), the order is curve fields 1-2, then parameter fields 1-5, with the same start and wrap as C3-SCR-046; the panel is never highlighted (OQ-508). |
| C3-SCR-047 | Highlight look: the whole field rectangle inside the separators is filled with `fieldHighlight`; the content keeps its colours and the trace keeps running over the fill; no outline. |
| C3-SCR-048 | The highlight stays while the context menu of its field is open and after an action row closes the menu. It is removed 10 s after the last jog input while no menu is open (OQ-507), by Back, by a Home or Monitor short press, when a menu times out, and when a softkey or a therapy key acts (UI03, UI04, UI22, UI23, UI30-UI32, UI36). |

## Parameter and curve context menu

| ID | Behaviour |
| --- | --- |
| C3-SCR-049 | Opened by a jog press on a highlighted field; it contains only rows for that field (rows per field: monitoring file), opens over the field and has its first row highlighted. |
| C3-SCR-050 | Geometry: 1 px frame and 1 px row dividers in `menuFrame`, rows 23 px high (pitch 24 px), so a menu of n rows is 24 x n + 1 px high; text centred in the row, regular, cap 11 px. The width fits the longest row including the jog-dial symbol (`PR` menu, 3 rows, x 296..438 = 143 px, y 34..106; ECG curve menu, 5 rows, x 40..216 = 177 px, y 81..201). |
| C3-SCR-051 | The first row is the name of the parameter or curve (`PR`, `ECG`, `NIBP`, `HR`). Rows that hold one of several values show the jog-dial symbol (circle with a centre dot, 13 px, right edge 5 px inside the frame) at the right; a press on such a row starts editing: the row turns `menuEdit`, the symbol is drawn filled, rotation changes the value shown in the row and a press confirms. Rows without the symbol are action rows that act on a press. What each row does: monitoring file. |
| C3-SCR-052 | Examples of exact row texts (contents owned by the monitoring file): ECG curve menu `ECG`, `Auto II/DE`, `25 mm/s`, `x1`, `20 Hz filter on`; PR menu `PR`, `Alarm OFF`, `Autolimits` (with the alarm on; under the alarm-off look of v1 the toggle row reads `Alarm ON`, C3-ALM-007). |
| C3-SCR-053 | Position: the top-left frame pixel lies at field left + 39 and at field top + 9 for a parameter field or field top + 8 for a curve field (PR field x 257, y 25: menu at x 296, y 34; curve field 1 x 1, y 73: menu at x 40, y 81). A menu that would cross x 639 opens to the left of the field with its right frame 8 px left of the field's left edge; a menu that would cross y 454 moves up until its bottom frame is at y 454 (OQ-517). |
| C3-SCR-054 | After a confirmed value the menu stays open, except for rows the monitoring file marks as closing (ECG lead, gain and sweep speed), after which the menu closes and the field stays highlighted. After an action row the menu closes and the field stays highlighted. Rotation stops at the first and the last row (OQ-522). |
| C3-SCR-055 | Colours: rows `menuRow` with `menuText`, frame and dividers `menuFrame`, highlighted row `menuHighlight` with `menuHighlightText`, edited row `menuEdit` with `menuEditText`, the jog-dial symbol in the text colour of its row. |
| C3-SCR-101 | Rows of the deferred alarm system (`Alarm ON`, `Autolimits`, `VT/VF alarm ON`; texts per C3-ALM-007) are drawn in `menuTextGreyed`; the row highlight can rest on them like on any other row, and a press on them has no effect (OQ-635; alarms file). |

## Softkey context menu

| ID | Behaviour |
| --- | --- |
| C3-SCR-056 | Softkey context menus in v1: the QRS menu (monitoring mode, slot 1; C3-ECG-\*), the metronome menu (AED and manual mode; C3-CPR-\*) and the sync menu (manual mode; C3-SYN-\*). The softkeys of the `Views` and `Trend` menus show the Not Implemented notice instead. |
| C3-SCR-057 | Look: a vertical list standing on the softkey line above its softkey, bottom frame at y 455; entries stacked bottom-up in the owning file's order; rows 23 px with 1 px dividers (pitch 24) and a 1 px frame, text centred, cap 11 px, colours of C3-SCR-055. QRS menu: x 18..103, five rows y 335..455 (24 x 5 + 1 px, C3-SCR-050; bottom row `Off`). The metronome and sync menus have the positions of C3-CPR-001 and C3-SYN-001; a menu without a given position is centred on its softkey slot and kept inside x 1..638 (OQ-518). |
| C3-SCR-058 | The first press of the softkey opens its menu with the initial highlight of the owning file; each further press of the same softkey moves the highlight one entry up (wrap: owning file); a jog detent moves the highlight and a jog press applies the highlighted entry at once and closes (OQ-518). The owning file may define exceptions: the QRS menu applies every entry at once when it is highlighted, `Off` already at the opening press, so its timeout, a jog press, Back and Home only close it (C3-ECG-024); a jog press on the metronome row `Volume <n>` starts editing that row (C3-CPR-006). The softkey of another softkey context menu applies the open menu and opens its own. Any other softkey or key acts as in the underlying state and the menu stays open with its timer running, also for Charge and Shock, which change at most the label at position 7 (07, C3-MAN-028). Exceptions, each closing the menu without applying before the input acts: a softkey whose function changes the softkey labels (UI35), a key which changes the mode (UI36), and On/Off, whose prompt replaces the softkey labels (C3-CTL-011) (OQ-699). |
| C3-SCR-059 | The menu closes 3 s after the last softkey press or jog detent and the highlighted entry applies (OQ-519); Back and Home close it without applying (the QRS menu has already applied its entry, C3-SCR-058). |
| C3-SCR-060 | An applied entry takes effect in the next frame; there is no redraw animation (OQ-520). |

## Main menu and submenus

| ID | Behaviour |
| --- | --- |
| C3-SCR-061 | The main menu opens with a jog press in monitoring mode while no field is highlighted, no menu is open and no panel or prompt is shown (full conditions C3-OPT-026). It is a column at the right edge, x 487..639, y 44..434: 1 px frame, 13 rows of 29 px with 1 px dividers (pitch 30) from y 45. |
| C3-SCR-062 | Item texts and their order: C3-OPT-027 (file 11). Each row has a left-pointing triangle of 8 x 8 px at x 496..503 in `menuArrow` and its text centred on x 563, regular, cap 14 px. |
| C3-SCR-063 | Navigation of the main menu (opens with `Alarms` highlighted, one item per detent, wrap at both ends, OQ-770) and its submenus: C3-OPT-026, C3-OPT-029, C3-OPT-032 (file 11). |
| C3-SCR-064 | Submenu component: a column of rows with the main-menu metrics (29 px rows, 1 px dividers, pitch 30, 1 px frame), centred text without triangles, colours of C3-SCR-055, first entry highlighted on opening; the main menu stays visible with its item in `menuHighlight`. Placement and width: C3-OPT-030 (file 11). |
| C3-SCR-065 | Submenu entries and their order: the main-menu tree of file 11 (C3-OPT-031). |
| C3-SCR-066 | A press on any submenu entry shows the Not Implemented notice (11); the submenu stays open with the entry highlighted. Device settings come only from the setup profile. |
| C3-SCR-067 | Colours: as C3-SCR-055; the triangles in `menuArrow`. |

## Configuration dialogue (not reachable in v1)

| ID | Behaviour |
| --- | --- |
| C3-SCR-068 | Reference only, not reachable in v1 (C3-SCR-066): window 458 x 366 px at x 91..548, y 114..479; title bar y 114..137 in `configTitle` with the bold title `<menu> - <submenu>` (for example `Alarms - Limits`) at x 93, cap 11 px; body `#DEDBDE`; groups with a black header bar of about 20 px and a white bold group name; white rows of 20 px with black text, values right-aligned, checkboxes; selected field `#FFA600`; greyed fields `#C5C2C5` with a lock symbol where an authorisation is needed; tabs and `Cancel`/`OK` in the softkey line (C3-SCR-045). |
| C3-SCR-069 | Reference only: rotation highlights a field, a press selects it, rotation and press set the value (only highlighted bold lines can change), the tab softkeys switch pages, `OK` saves and closes, `Cancel` closes and keeps the previous settings. |

## Back, Home and timeouts

| ID | Behaviour |
| --- | --- |
| C3-SCR-070 | Back (OQ-510): in a row being edited it leaves editing and the value stays as before the edit; in a context menu it closes the menu and the field stays highlighted; in a submenu it returns to the main menu with its item highlighted; in the main menu it closes it; in a softkey context menu it closes it without applying; with a field highlighted and no menu it removes the highlight; with nothing open it has no effect (therapy modes: the mode file). |
| C3-SCR-071 | Home short press (OQ-510): closes every menu at once, discards an unconfirmed value, removes the highlight and shows the basic status of the current mode (monitoring mode: the monitoring view; AED, manual and pacer mode: the basic panel as the mode file defines it; the mode is kept). During a power-off prompt and the code entry the rules of 03 apply (C3-PWR-029, C3-PWR-088), during a pacer prompt C3-PAC-095. |
| C3-SCR-072 | Timeouts (OQ-519): parameter and curve context menus, the main menu and submenus close 30 s after the last input (jog detent, jog press or key), discarding an unconfirmed value and removing the highlight; softkey context menus close 3 s after the last softkey press or jog detent and apply the highlighted entry; a field highlight without a menu disappears after 10 s (C3-SCR-048); the Not Implemented notice: file 11. (L15-SCR-052) |
| C3-SCR-073 | Only one menu is open at a time (OQ-510): a softkey, a therapy key, a mode key or On/Off that acts first closes an open parameter, curve, main or submenu, discarding an unconfirmed value, and removes the highlight. An open softkey context menu follows C3-SCR-058 instead. The Not Implemented notice opens over an open menu without closing it (11). |

## UI region transitions

Region `ui` runs in every powered mode outside the start-up and the shutdown image. States: `ui.idle` (no field highlighted, no menu), `ui.highlight` (a field highlighted), `ui.contextMenu` (parameter or curve context menu), `ui.contextEdit` (a context-menu row in edit), `ui.mainMenu`, `ui.subMenu`, `ui.softkeyMenu` (a softkey context menu: the QRS menu of 04, the metronome menu of 07 with its substate `ui.softkeyMenu.volumeEdit`, the sync menu of 08; their rows MO01-MO06, CP01-CP12 and SY01-SY08 refine UI24-UI29, UI35 and UI36; the main-menu rows NI20-NI31 of 11 point to the rows below). Region `display` holds the palette (`display.dark`, `display.light`). Guard `navigates`: monitoring mode with the NIBP user interface closed (04, OQ-628), or a therapy mode in which C3-CTL-038 gives the jog dial to field navigation. Timers: `timer.highlight` 10 s, `timer.menu` 30 s, `timer.softkeyMenu` 3 s, `timer.hold.monitor` and `timer.hold.home` 3 s, `timer.statusPhase` 5 s.

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| UI01 | `ui.idle` | `dial.rotate` | `navigates` | `ui.highlight` | highlight curve field 1; start `timer.highlight` | C3-SCR-046, OQ-505, OQ-628 |
| UI02 | `ui.highlight` | `dial.rotate { delta }` | - | `ui.highlight` | move the highlight by `delta` in the order of C3-SCR-046 or C3-SCR-100, wrapping; restart `timer.highlight` | C3-SCR-046 |
| UI03 | `ui.highlight` | `timer.highlight` | - | `ui.idle` | remove the highlight | C3-SCR-048, OQ-507 |
| UI04 | `ui.highlight` | `press.back` | - | `ui.idle` | remove the highlight | C3-SCR-070 |
| UI05 | `ui.idle` | `dial.press` | monitoring mode, conditions of C3-OPT-026 | `ui.mainMenu` | open the main menu with `Alarms` highlighted; start `timer.menu` | C3-SCR-061, C3-SCR-063 |
| UI06 | `ui.idle` | `dial.press` | therapy mode, `navigates` | `ui.idle` | none | C3-CTL-038, OQ-508 |
| UI07 | `ui.highlight` | `dial.press` | - | `ui.contextMenu` | open the field's context menu with the first row highlighted; stop `timer.highlight`; start `timer.menu` | C3-SCR-049 |
| UI08 | `ui.contextMenu` | `dial.rotate { delta }` | - | `ui.contextMenu` | move the row highlight (greyed rows included), stopping at the ends; restart `timer.menu` | C3-SCR-054, C3-SCR-101 |
| UI09 | `ui.contextMenu` | `dial.press` | row with the jog-dial symbol | `ui.contextEdit` | draw the row in `menuEdit` with the filled symbol; restart `timer.menu` | C3-SCR-051 |
| UI10 | `ui.contextMenu` | `dial.press` | action row, not greyed (a greyed row has no effect, C3-SCR-101) | `ui.highlight` | run the row's action (monitoring file); close the menu; start `timer.highlight` | C3-SCR-051, C3-SCR-054 |
| UI11 | `ui.contextEdit` | `dial.rotate { delta }` | - | `ui.contextEdit` | show the next or previous value in the row; restart `timer.menu` | C3-SCR-051 |
| UI12 | `ui.contextEdit` | `dial.press` | closing row (monitoring file) | `ui.highlight` | apply the value; close the menu; start `timer.highlight` | C3-SCR-054 |
| UI13 | `ui.contextEdit` | `dial.press` | other row | `ui.contextMenu` | apply the value; leave editing; restart `timer.menu` | C3-SCR-054 |
| UI14 | `ui.contextEdit` | `press.back` | - | `ui.contextMenu` | discard the candidate value; restart `timer.menu` | C3-SCR-070, OQ-510 |
| UI15 | `ui.contextMenu` | `press.back` | - | `ui.highlight` | close the menu; start `timer.highlight` | C3-SCR-070, OQ-510 |
| UI16 | `ui.mainMenu` | `dial.rotate { delta }` | - | `ui.mainMenu` | move the highlight, wrapping; restart `timer.menu` | C3-SCR-063 |
| UI17 | `ui.mainMenu` | `dial.press` | - | `ui.subMenu` | open the item's submenu with its first entry highlighted; restart `timer.menu` | C3-SCR-064 |
| UI18 | `ui.mainMenu` | `press.back` | - | `ui.idle` | close the main menu | C3-SCR-070, OQ-510 |
| UI19 | `ui.subMenu` | `dial.rotate { delta }` | - | `ui.subMenu` | move the highlight, wrapping; restart `timer.menu` | C3-OPT-032, OQ-770 |
| UI20 | `ui.subMenu` | `dial.press` | - | `ui.subMenu` | show the Not Implemented notice (11); restart `timer.menu` | C3-SCR-066 |
| UI21 | `ui.subMenu` | `press.back` | - | `ui.mainMenu` | close the submenu; the parent item stays highlighted; restart `timer.menu` | C3-SCR-070, OQ-510 |
| UI22 | `ui.contextMenu`, `ui.contextEdit`, `ui.mainMenu`, `ui.subMenu` | `timer.menu` | - | `ui.idle` | close the menu; discard an unconfirmed value; remove the highlight | C3-SCR-072, OQ-519 |
| UI23 | every state except `ui.idle` | `release.home` | held less than 3 s | `ui.idle` | close every menu (a softkey context menu without applying); discard an unconfirmed value; remove the highlight; the mode file shows the basic status | C3-SCR-071 |
| UI24 | `ui.idle`, `ui.highlight` | `press.soft<n>` | the label opens a softkey context menu | `ui.softkeyMenu` | remove the highlight; open the menu above slot n with the owning file's initial highlight (the QRS menu applies `Off` at once, C3-ECG-024); start `timer.softkeyMenu` | C3-SCR-058 |
| UI25 | `ui.softkeyMenu` | `press.soft<n>` | the softkey that opened the menu | `ui.softkeyMenu` | move the highlight one entry up (owning file; the QRS menu applies it at once); restart `timer.softkeyMenu` | C3-SCR-058 |
| UI26 | `ui.softkeyMenu` | `dial.rotate { delta }` | - | `ui.softkeyMenu` | move the highlight; restart `timer.softkeyMenu` | C3-SCR-058, OQ-518 |
| UI27 | `ui.softkeyMenu` | `timer.softkeyMenu`, `dial.press` | - | `ui.idle` | apply the highlighted entry (owning file; the QRS menu has already applied it); close the menu | C3-SCR-059 |
| UI28 | `ui.softkeyMenu` | `press.back`, `release.home` held less than 3 s | - | `ui.idle` | close the menu without applying (QRS menu: the applied volume stays) | C3-SCR-059, OQ-510 |
| UI29 | `ui.softkeyMenu` | `press.soft<m>` | another softkey whose label does not open a softkey context menu and does not change the softkey labels | `ui.softkeyMenu` | run softkey m's function; the menu stays open, its timer keeps running | C3-SCR-058, OQ-699 |
| UI30 | `ui.highlight`, `ui.contextMenu`, `ui.contextEdit`, `ui.mainMenu`, `ui.subMenu` | `press.soft<n>` | label not empty | `ui.idle` (then UI24 where it applies) | close the menu; discard an unconfirmed value; remove the highlight; then run softkey n's function | C3-SCR-073, OQ-510 |
| UI31 | `ui.highlight`, `ui.contextMenu`, `ui.contextEdit`, `ui.mainMenu`, `ui.subMenu` | `press.on`, `press.aed`, `press.analyse`, `press.manual`, `press.charge`, `press.shock`, `press.pacer` | the key has a function in the current state | `ui.idle` | close the menu; discard an unconfirmed value; remove the highlight; then the key's function (mode or power file) | C3-SCR-073, OQ-510 |
| UI32 | every state except `ui.idle` | `release.monitor` | held less than 3 s, monitoring mode | `ui.idle` | close every menu (a softkey context menu without applying); discard an unconfirmed value; remove the highlight | C3-CTL-017 |
| UI33 | `display.dark`, `display.light` | `timer.hold.monitor` | key still down; not in the start-up or the shutdown image | the other palette | draw every element in the other palette from the next frame; mode, menus and highlight stay; the following `release.monitor` does nothing | C3-CTL-018, C3-SCR-081 |
| UI34 | every `ui` state | `timer.statusPhase` | - | unchanged | switch the time block between the time of day and the deployment time | C3-SCR-009 |
| UI35 | `ui.softkeyMenu` | `press.soft<m>` | another softkey whose label opens a softkey context menu, or a softkey whose function changes the softkey labels | `ui.softkeyMenu` or `ui.idle` | apply the open menu's highlighted entry and open softkey m's menu; a label change closes the open menu without applying, then softkey m acts | C3-SCR-058, OQ-699 |
| UI36 | `ui.softkeyMenu` | `press.on`, `press.aed`, `press.analyse`, `press.manual`, `press.charge`, `press.shock`, `press.pacer`; `release.monitor` held less than 3 s in a therapy mode | the key has a function in the current state | `ui.idle` if the key changes the mode or is `press.on`, else `ui.softkeyMenu` | a key that changes the mode closes the menu without applying, then acts; `press.on` closes the menu without applying, then opens its prompt, which replaces the softkey labels (C3-CTL-011); any other key acts and the menu stays open with its timer running (Charge and Shock included, C3-MAN-028) | C3-SCR-058, C3-CTL-011, OQ-699 |

## Palettes

| ID | Behaviour |
| --- | --- |
| C3-SCR-080 | Two palettes exist: the dark palette (black background, setup value `inverted`) and the light palette (white background, setup value `default`). At every switch-on the device uses the palette of the setup field `Colours`; every built-in profile sets `inverted`, so the dark palette is the default. The `night` palette is not simulated. |
| C3-SCR-081 | Holding Monitor for 3 s (C3-CTL-018) toggles between the two palettes at any time without changing anything else; the toggle is not stored, and the next switch-on uses the setup value again (C3-PWR-006). |
| C3-SCR-082 | The light palette is the "Light" column of the table below. |
| C3-SCR-083 | The dark palette is the "Dark" column of the table below (OQ-504, OQ-506). |
| C3-SCR-084 | A palette change takes effect in the next frame; there is no repaint animation (OQ-520). |
| C3-SCR-085 | Brightness, dim level and AutoDim are not simulated: the screen is always at full brightness (OQ-557). |

| Token | Used for | Dark (setup `inverted`, default) | Light (setup `default`) | Source |
| --- | --- | --- | --- | --- |
| `background` | screen background; parameter and curve field fill | `#000000` | `#FFFFFF` | - |
| `statusFill` | status/alarm line | `#3C5F78` | `#DEDBDE` | - |
| `statusText` | status-line texts and symbols, connection icon | `#FFFFFF` | `#000000` | - |
| `separator` | field separators, screen frame, message-line top line | `#3A5060` | `#DEDBDE` | - |
| `softkeyFill` | softkey line in monitoring mode | `#40B0E8` | `#0000A5` | - |
| `softkeyText` | softkey labels in monitoring mode | `#002850` | `#FFFFFF` | - |
| `softkeyTextGreyed` | greyed softkey labels in monitoring mode | `#D8F0FA` | `#C5C2C5` | OQ-504 |
| `messageInfoFill` | message line, information and entries | `#40B0E8` | `#0000A5` | - |
| `messageInfoText` | text on `messageInfoFill` | `#002850` | `#FFFFFF` | - |
| `messageQuestionFill` | message line, questions (`Power off?`) | `#FFFFFF` | `#000000` | OQ-516 |
| `messageQuestionText` | text on `messageQuestionFill` | `#000000` | `#FFFFFF` | OQ-516 |
| `ecg` | HR field, ECG curves and labels, heart symbol, 1 mV mark | `#7BFF7B` | `#000000` | - |
| `spo2` | SpO2 and PR fields, pleth curve, SpO2 pulse bar fill | `#38B8F8` | `#0000A5` | - |
| `nibp` | NIBP field | `#F87C78` | `#C50000` | - |
| `co2` | CO2 field, CO2 curve, label and fill | `#CE7DFF` | `#7B00A5` | - |
| `pulseBarOutline` | SpO2 pulse bar outline | `#3A3D3A` | `#3A3D3A` | - |
| `fieldHighlight` | fill of the highlighted parameter or curve field | `#7A4010` | `#FFDB3A` | - |
| `menuRow` | rows of context menus, softkey context menus, main menu and submenus | `#3A5870` | `#DEDBDE` | - |
| `menuText` | text on `menuRow` | `#FFFFFF` | `#000000` | - |
| `menuFrame` | 1 px menu frame and row dividers | `#C0C8D0` | `#C5C2C5` | - |
| `menuHighlight` | highlighted menu row | `#FFA600` | `#FFA600` | - |
| `menuHighlightText` | text on `menuHighlight` | `#000000` | `#000000` | - |
| `menuEdit` | context-menu row being edited | `#FFDB3A` | `#FFDB3A` | - |
| `menuEditText` | text on `menuEdit` | `#000000` | `#000000` | - |
| `menuTextGreyed` | greyed rows (deferred alarm rows) | `#8094A4` | `#848284` | OQ-504 |
| `menuArrow` | main-menu triangles | `#FFFFFF` | `#000000` | - |
| `defibFill` | therapy panel and its softkey row in AED and manual mode | `#E87B6E` | `#C50000` | C3-AED-025 |
| `defibText` | text and outlines on `defibFill` | `#000000` | `#FFFFFF` | C3-AED-025 |
| `pacerFill` | pacer panel and its softkey row | `#B3DD9B` | `#00A200` | - |
| `pacerText` | text and outlines on `pacerFill` | `#002000` | `#FFFFFF` | - |
| `configTitle` | configuration dialogue title bar and its white text | `#0000A5` | `#0000A5` | - |

## Typography

Sizes are em sizes in logical px; the Noto Sans cap height is 0.714 em.

| ID | Text class | Font | em (px) | Cap or digit height (px) | Source |
| --- | --- | --- | --- | --- | --- |
| C3-SCR-086 | Status-line texts and time; softkey labels; context-menu and softkey-menu rows; message side texts | Noto Sans Regular | 15 | 11 | - |
| C3-SCR-087 | Main-menu and submenu items | Noto Sans Regular | 20 | 14 | - |
| C3-SCR-088 | Message-line main text | Noto Sans Bold | 21 | 15 | - |
| C3-SCR-089 | Parameter label; curve label | Noto Sans Bold | 13 | 9 | - |
| C3-SCR-090 | Units, limits, `1mV`, the second line of a curve label | Noto Sans Regular | 10 | 7 | - |
| C3-SCR-091 | Value in a parameter field | Noto Sans ExtraCondensed Bold | 39 | 28 (`60` = 33 x 28 px) | - |
| C3-SCR-092 | NIBP systolic/diastolic and MAP | Noto Sans ExtraCondensed Bold | 19 | 14 (MAP parentheses 18) | - |

| ID | Rule |
| --- | --- |
| C3-SCR-094 | Fonts (OQ-521): Noto Sans Regular and Noto Sans Bold, new files from the same Noto Sans release (v2.015) and licence (SIL OFL 1.1) as the faces bundled for the first device (`docs/assets.md`), and the bundled Noto Sans ExtraCondensed Bold, reused for values (at em 39 the digits `60` measure 33 x 28 px). No other font is used on the screen. (L15-SCR-062 analogy) |

## Rendering rules

| ID | Rule |
| --- | --- |
| C3-SCR-096 | All screen layout is in 640 x 480 logical px inside the fixed device stage: no viewport units, percentages or media queries. (L15-SCR-060 analogy; `docs/architecture/ui-rendering.md`; `docs/standards/css-ui.md`) |
| C3-SCR-097 | Curves are drawn on canvases sized exactly to the trace area of their curve field (C3-SCR-030, OQ-538); sweep speeds derive from `pxPerMm = 640 / 171` (C3-SCR-002), never from the browser width; the trace stroke is 1 logical px (OQ-514). |
| C3-SCR-098 | Screen rendering is a pure function of device state, patient data and time (injected `Clock`); the same inputs give the same pixels. (L15-SCR-063 analogy) |

## Not modelled screens

The trend view and trend table, the long-term ECG screen, the alarm history, the event log browser, configuration dialogues, big parameter views, `View 2`..`View 6`, patient data entry, telemetry symbols and the key-lock messages are not drawn. Their entry points show the Not Implemented notice or have no entry point (file 11, 01-controls). The diagnostic ECG screens (12-lead preview, the small patient dialog with sex and age, the measured state) are drawn by 10 (C3-L12-008..C3-L12-017, C3-L12-027); the 12-lead ECG band replaces the message line and the softkey line while it is open.
