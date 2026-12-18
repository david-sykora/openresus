# 02 Screen

Conventions: positions are in the 640x480 logical grid, origin top left, written `x a..b, y c..d` (end exclusive). Colours are hex values for full-colour mode unless stated. Exact texts are in backticks with their exact casing.

## Display geometry

| ID | Property | Value |
| --- | --- | --- |
| L15-SCR-001 | Logical resolution | 640 x 480 px. Every screen layout, font size and position in this specification is in these pixels. |
| L15-SCR-002 | Physical active area | 171 mm x 128 mm, so 3.743 px/mm. |
| L15-SCR-003 | Waveform channels | Three stacked channels right of the vital column; at least 4 s of ECG visible in channel 1. |
| L15-SCR-004 | Sweep speed | 25 mm/s for ECG, SpO2 pleth and invasive pressure (93.6 px/s); 12.5 mm/s for CO2 (46.8 px/s). |
| L15-SCR-005 | Sweep style | Erase bar: each trace is written left to right; a gap of 8-10 px moves ahead of the write point and erases the previous sweep. |
| L15-SCR-006 | Display modes | Full colour (default) and high contrast; the display mode button toggles them at any time with no other effect. Palettes in L15-SCR-110/111. |

The screen sub-stage is positioned by the `display_area` element of the layout SVG and scaled uniformly into it (see `docs/architecture/ui-rendering.md`).

## Home screen regions

```
x: 0      124 126                      432  484  536  588    640
y:0 +--HR header--+------- status bar (time centred) [BT][B1][B2][EN]
    | HR area     |  channel 1 (ECG)                  tiles to y 48
 75 +-SpO2 header-+                               `II x1.0` (y 52..66)
    | SpO2 area   |
133 +-CO2 header--+  channel 2                     (y about 165..280)
    | CO2 area    |
191 +-P1 header---+
    | P1 area     |  channel 3                     (y about 285..415)
288 +-P2 header---+
    | P2/TEMP     |
384 +-NIBP header-+--------------------------------------------------
    | NIBP area   |      message row 1                y 421..449
    |             |      message row 2                y 451..478
480 +-------------+--------------------------------------------------
```

| ID | Region | Content and rules |
| --- | --- | --- |
| L15-SCR-010 | Heart symbol | Filled heart, 17 x 13 px at x 101..118, y 2..15, inside the status bar above the HR value, HR green. Flashes for 150 ms on each detected QRS. |
| L15-SCR-011 | Time | `HH:MM:SS`, real time (the local time of day in the time zone of the browser, OQ-242) or elapsed time since power on per setup profile; centred at x 323 in the status bar, y 3..13, time yellow. |
| L15-SCR-012 | Wireless tile | Status tile at x 432..482 (L15-SCR-070). Left: round indicator 12 px at x 440..452, y 20..32: lit `#9BDFEC` with a dark ring when connected, black when not connected. Right: blue rounded square 24 x 30 px at x 454..478, y 10..40 (`#395BA9`, darkest `#19236C`) with a white radio-wave glyph (dot with three arcs, 3 px stroke). Wireless disabled: a red `#E02020` 4 px X from corner to corner over the tile. |
| L15-SCR-013 | Battery tiles | Two tiles, well 1 at x 484..534, well 2 at x 536..586 (L15-SCR-070, L15-SCR-071). The battery in use shows its well number white on a black box; the other shows a black number with no box. On auxiliary power no well number is boxed. Battery state is simulated (setup profile + instructor). |
| L15-SCR-014 | Energy tile | Tile at x 588..638 (L15-SCR-072): bolt symbol in the upper half, the selected energy below it (`200J`). During charging and when charged the tile keeps showing the selected energy; charge progress is shown in the therapy panels (07-manual-therapy). The tile is not drawn while the therapy cable is not connected or is faulty (L15-MAN-018, OQ-135); the area stays empty. |
| L15-SCR-015 | Lead / size label | Right aligned at x 631, y 52..66 (just under the tiles), 15 px font, trace colour: lead and size, for example `II x1.0`, `Paddles x1.0`. |
| L15-SCR-016 | Channel 1 | x 126..640, y 17..160. Primary ECG; always visible, also while a menu or panel is open. |
| L15-SCR-017 | Channel 2 | x 126..640, y about 165..280. Additional waveform, continuation of channel 1 (cascade), trend graph, or none. |
| L15-SCR-018 | Channel 3 | x 126..640, y about 285..415. Additional waveform, trend graph, or none. |
| L15-SCR-019 | Vital column | x 0..124, divider 1 px at x 124 (`#2E2C2C`). Areas stacked top to bottom: HR, SpO2, CO2, P1, P2 or TEMP, NIBP. Reference heights with all six areas: 75, 58, 58, 97, 96, 96 px (tops at y 0, 75, 133, 191, 288, 384). Internals in L15-SCR-080..086. |
| L15-SCR-020 | Message area | Two rows over the lower waveform area, x 163..640: row 1 y 421..449, row 2 y 451..478 (28 px each). A single message uses the lower row. With two messages the lower row holds the more urgent one (alarm or warning: `Alarm Apnea 0:39`, a lead-off message) and the upper row the status (`Sync Mode`, the pacer status line); full precedence OQ-110. Text mixed case, centred, L15-SCR-104 font, time yellow on the message bar colour (L15-SCR-110). The vital column is never covered. Message catalogue in 12-messages-and-sounds. |
| L15-SCR-021 | Alarm indicator | Bell 14 x 14 px at x 6..21 in the first value line of each active area. Alarms off (the factory state, and the only state while the alarm system is deferred): the bell is drawn with a red cross. Bell states for enabled and silenced alarms belong to 05-alarms. |
| L15-SCR-022 | Alarm limits | Small numbers right aligned at x 154 next to an area, area colour. Behaviour belongs to 05-alarms (deferred). |

## Value display rules

| ID | Rule |
| --- | --- |
| L15-SCR-030 | A vital area is drawn only while its sensor is attached to the patient (server attachment state; NIBP once the cuff is attached); without a sensor the area is not drawn at all (L15-SCR-087). The HR area is always drawn. A drawn area without a valid value shows dashes (L15-SCR-091). |
| L15-SCR-031 | Each vital area uses the colour of its waveform when that waveform is shown in a channel (or its trend graph is shown); otherwise the area is grey. The colour applies to the header label, the value or its dashes and the unit. The HR area is always green, also while channel 1 shows the dashed ECG baseline, because channel 1 always shows ECG. Colours in L15-SCR-110. |
| L15-SCR-032 | HR is displayed for 20-300 bpm. Outside that range, or while pacing is active, HR shows dashes. |
| L15-SCR-033 | If ECG is not active, the HR area shows pulse rate from SpO2 labelled `PR (SpO2)`, else from NIBP labelled `PR (NIBP)`. |
| L15-SCR-034 | SpO2 shows 50-100 %; values below 50 show `<50`. |
| L15-SCR-035 | EtCO2 shows in the unit of the setup profile (mmHg default, kPa or Vol %). RR in breaths/min (average of the last eight breaths). The EtCO2 value shown is the maximum over the last 20 s; no value while CO2 is 3.5 mmHg or less. |
| L15-SCR-036 | NIBP shows systolic over diastolic and MAP; MAP = diastolic + (systolic - diastolic) / 3, rounded. |
| L15-SCR-037 | A disconnected waveform source draws a dashed baseline in its channel (L15-SCR-090). Channel 1 shows the dashed baseline until ECG electrodes or pads are attached. |
| L15-SCR-038 | Alarm inverse video belongs to 05-alarms (deferred). |
| L15-SCR-039 | Heart rate updates on every beat or every 2 s, whichever is shorter, from an 8 s weighted average; step changes settle within 10 s. |

## Navigation highlight

| ID | Rule |
| --- | --- |
| L15-SCR-050 | Rotating the speed dial on the home screen moves an outline through the selectable areas in this order: channel 1, channel 2, channel 3, HR, SpO2, EtCO2, P1, P2/TEMP, NIBP, time, battery, wireless. Pressing opens that area's menu. In 1.0 the P1, P2/TEMP and wireless areas open the `Not Implemented` panel instead (L15-OPT-008): their menus are not in 1.0 (docs/ideas.md). |
| L15-SCR-051 | Menus open as a panel (L15-SCR-120) over channels 2-3; channel 1 and the vital column stay visible. The menu title shows the path (`Options / Patient`). The selected row is drawn white with a black frame. |
| L15-SCR-052 | A menu without user input closes after the setup-profile timeout (5, 10 or 30 s; factory default 30 s). Pacing, 12-lead age and transmit menus always use 30 s. |
| L15-SCR-053 | HOME SCREEN closes any menu or panel immediately. |
| L15-SCR-054 | Outline style: 2 px rectangle with square corners in time yellow along the area edge, no fill. |

## Rendering rules (implementation constraints)

| ID | Rule |
| --- | --- |
| L15-SCR-060 | All screen layout is in 640x480 logical px. No viewport units, no percentages, no media queries. |
| L15-SCR-061 | Waveforms are drawn on canvas at sweep speeds derived from px/mm (L15-SCR-002/004), never from the browser width. Trace stroke 2 px. |
| L15-SCR-062 | Fonts: two OFL fonts bundled with the app, a condensed bold face for values and labels and a condensed medium face for menus, dialogs and messages (L15-SCR-100..105). No other font is used on the screen. |
| L15-SCR-063 | Screen rendering is a pure function of (device state, patient parameters, time). Same inputs give the same pixels (screenshot-tested with a fake clock and seeded RNG). |

## Status bar and tiles

| ID | Component | Rule |
| --- | --- | --- |
| L15-SCR-069 | Status bar | Full width, y 0..16, fill `#2E2C2C`. Holds the HR header (label `HR` at x 6, y 4..13), the heart symbol, the time and the top of the four tiles. |
| L15-SCR-070 | Status tile | Rounded rectangle 50 x 45 px at y 3..48, corner radius 3 px, vertical gradient `#CCCAC9` (top) to `#999996` (bottom), 1 px lighter top edge, 2 px gap between tiles showing the status bar colour. Tile x positions: wireless 432, well 1 484, well 2 536, energy 588. |
| L15-SCR-071 | Battery tile contents | Well number 13 px at x +6..+18, y 14..34. Battery outline 17 x 26 px at x +27..+44, y 14..42 with a 2 px terminal stub, black body, four bar slots (unused slots `#6B6B6B`). States: charged = up to four green bars `#2CAD42` (one bar per about 25 %); low = one pale yellow bar `#D7E30D` (5-15 %); very low = one red bar `#EA1C25` flashing (0-5 %); unrecognised = red body with a white `?`; absent or fault = flat grey silhouette `#707374`. While a battery charges on auxiliary power a red bottom bar flashes at 1 Hz in step with the charging LED. A newly inserted battery appears as outline, then bars, then (if in use) the boxed number. |
| L15-SCR-072 | Energy tile contents | Black bolt symbol, outlined, in the upper half; under it the selected energy in 18 px bold dark text, `<n>J` (`J` dropped when it does not fit). Not drawn when the therapy cable is not connected or is faulty (L15-SCR-014). |

## Vital areas

Each area has a header band 15-16 px high (fill `#2E2C2C`; the HR header is the status bar) and a value body on the screen background. Positions below are relative to the area top (`+y`) and in absolute x.

| ID | Area | Contents and positions |
| --- | --- | --- |
| L15-SCR-080 | Header band | Label left at x 6 (`HR`, `SpO2`, `CO2`, `P1`, `P2`, `TEMP`, `NIBP`, user labels such as `ART`, `CVP`), unit right aligned at x 117 (`%`, `mmHg`); header font L15-SCR-101, header colour of the area. |
| L15-SCR-081 | HR area | Bell at x 6..20, +20..+35; value right aligned at x 117, digits 37 px high at +27..+64 (L15-SCR-100 HR size). |
| L15-SCR-082 | SpO2 area | Bell x 6..21, +20..+35; pulse strength bar 10 x 34 px at x 23..33, +21..+55 (outline and fill in the area colour); value right aligned at x 118, +21..+55. |
| L15-SCR-083 | CO2 area | Bell x 6..21, +19..+33; RR small value at x 7..28, +38..+55; EtCO2 value right aligned at x 118, +19..+53. |
| L15-SCR-084 | Pressure areas | Systolic right aligned at x 118, +19..+53; diastolic under it at +57..+91; mean small value at x 7..39, +75..+92. Labels showing mean only (`CVP`, `ICP`, `LAP`) show a single large mean value in the systolic position. |
| L15-SCR-085 | NIBP area | Systolic right aligned at x 118, +19..+53; diastolic at +57..+91; MAP small value at x 4..36, +73..+91; with an interval set, the countdown `MM:SS` (13 px) at x 4..39, +41..+54. |
| L15-SCR-086 | TEMP area | In the P2 position. Label `TEMP` or the site label (`T-esoph`, `T-naso`, `T-bladder`, `T-rectal`, `T-skin`); value with one decimal right aligned at x 118; blank until a valid temperature exists. |
| L15-SCR-087 | Dynamic stacking | Areas without an attached sensor are not drawn (header and body hidden); while the speed dial outline rests on a hidden area it is drawn with dashes. The placement of the remaining areas: OQ-173. |

## Waveform area components

| ID | Component | Rule |
| --- | --- | --- |
| L15-SCR-089 | Channel label | Right aligned at x 631 near the top of each channel, 15 px label font, trace colour: `II x1.0` (channel 1), `SpO2`, `P1`. A CO2 channel has no label at the top: the `CO2` between the scale numbers (L15-SCR-092) is its label. |
| L15-SCR-090 | Dashed baseline | Disconnected channel: 1 px horizontal dashed line at the channel rest line, 13 px dash, 13 px gap, channel colour. The CO2 zero line is solid (L15-SCR-092). High contrast: grey `#B0B0B0`. |
| L15-SCR-091 | Value dashes | Three bars about 9 x 4 px with 6 px gaps at the digit mid height, right aligned at x 117. SpO2 without a sensor also shows the empty pulse bar outline. |
| L15-SCR-092 | CO2 scale | Right edge: ticks x 628..639 every 10 mmHg; scale numbers (`50`, `0`) and the label `CO2` between them right aligned at x 639; a thin dim solid zero line across the channel (colour OQ-274). 0..50 mmHg spans 130 px in the channel. |
| L15-SCR-093 | Trend graph | Time axis 16 px per minute, 30 min over 480 px, axis line at the channel bottom minus 23 px; right value axis at x 607; dotted grid at 25 % steps (`#C0C0BF`); bars 8.5 px wide, 10 px pitch, min-max of each sample, parameter colour; labels `#D7D6D6`; label box in the parameter colour with dark text (`CO2`, `P1`, `(1.0/1.0)  ΔSTJ:II`). Contents in 04-monitoring. |

## Typography

Fonts (all SIL OFL): **Noto Sans ExtraCondensed Bold** for values, labels and headers; **Noto Sans Condensed Medium** for menus, dialogs, panels and messages. Digits are tabular and the zero is slashed in every number (`200J`, `x1.0`, `36.0`); use the font's slashed-zero feature or a bundled glyph variant. Fallback: Roboto Condensed. Sizes are em sizes in px; cap heights are the reference.

| ID | Text class | Font | em (px) | Cap / digit height | Letter spacing |
| --- | --- | --- | --- | --- | --- |
| L15-SCR-100 | HR value; other large values (SpO2, CO2, pressures, NIBP, TEMP) | ExtraCondensed Bold | 52; 46 | 37; 33 | +0.04 em |
| L15-SCR-101 | Header label and unit; time | ExtraCondensed Bold | 13; 14 | 9; 10 | +0.05 em |
| L15-SCR-102 | Small values (RR, MAP, countdown); limits | ExtraCondensed Bold | 18 | 13 | +0.03 em |
| L15-SCR-103 | Channel labels, scale and trend labels | ExtraCondensed Bold | 15 | 11 | +0.04 em |
| L15-SCR-104 | Menu items, values, dialog and panel text; message text | Condensed Medium | 25; 20 | 18; 14 | -0.007 em |
| L15-SCR-105 | Menu and panel title | Condensed Medium | 26 | 19 | -0.007 em |

## Palettes

| ID | Palette |
| --- | --- |
| L15-SCR-110 | Full colour. Background `#11100E`. Bars and header bands `#2E2C2C`. Time `#E8EB08`. HR/ECG: value, trace, heart, bell `#74C62C`; header text and limits `#53BD36`. SpO2: value, bell, pulse bar `#95C0E8`; header `#92DBEB`; trace, label, limits `#77ABDF`. CO2: value `#F69B39`; header `#F5A03C`; trace, label, ticks `#F69C3A`. P1 `#E8EB08`. P2: OQ-119. Grey areas: values, bell, limits `#BEBCBA`; header `#D1D2D2`. Message bar `#2E2C2C` (same tone as the header bands), message text time yellow `#E8EB08`. |
| L15-SCR-111 | High contrast. Background `#FFFFFF`. Header bands and status bar `#30335E`, their text white. Message bar `#2A2F56`, message text white. Values, traces and dashes `#000000`. Channel labels `#707070`. Baseline dashes `#B0B0B0`. Divider `#E0E0E0`. Status tiles, battery bars and the wireless square keep their full-colour look. Menus and panels keep their full-colour look. |
| L15-SCR-112 | Menus and dialogs (both modes). Frame `#100F0E`. Title bar `#2F2D2E`, title text `#ECEE27`. Body `#A7A7A6`. Row lines `#100F0E`. Text `#100F0D`. Selected row `#FFFFFF`. List highlight and character cursor `#2A3686` with white text. Confirmation body `#A5A6A4`. Therapy panel body `#555658` with white text (AED panels; the manual panels use the confirmation body `#A5A6A4` with text `#100F0D`, OQ-144). Charge bar fill `#F46A17`, top line `#FCCF9A`, track `#100F0D` (OQ-165). |

## Panels and dialogs

| ID | Component | Rule |
| --- | --- | --- |
| L15-SCR-120 | Menu panel | 477 x 269 px at x 163..640, y 155..424. Frame 2 px. Title bar 34 px, title centred (path segments joined by `/`), then a 2 px dark rule and a 1 px `#414141` rule. Rows 30 px pitch from panel-local y 48, 1 px row lines. Two columns: x 13..238 and x 240..465 panel-local. |
| L15-SCR-121 | Command list | Two-column list of commands (for example `Options`): fills the left column top to bottom, then the right. Text 12 px inside the row (left) or 24 px (right). Entries that open a further menu end in `...`. |
| L15-SCR-122 | Label / value list | Left column labels, right column values; 1 px divider at x 237; value text at x 265. Selected row white with a black 2 px frame. An editable selected value gets a black `▶` 10 x 12 px at x 238..250. Action rows (`Start`, `Quick Set`, `Send`, `Print`) use the left column only. |
| L15-SCR-123 | Drop-down list | Opens over the value column (x 241..465) from the selected row: white, 2 px black frame, entry pitch 28 px, highlighted entry navy with white text and a white `▶` at x 244. Lists stop at the first and last entry (no wrap). At most 7 entries visible; a black down triangle at the bottom right shows that more follow (up triangle when scrolled). |
| L15-SCR-124 | Value bar | Volume rows: 11 ascending steps about 26 px wide, 11 to 40 px high; filled steps navy with a black outline, empty steps white with a black outline. |
| L15-SCR-125 | Character entry | Field line `Last Name:` then underscores with a navy block cursor; alphabet row `A`..`Z`; side buttons `End`, `Space`, `Backspace` (left) and `End`, `Space`, `Clear` (right); digit row `0`..`9`, `-`. Rows 35 px, white with black lines. |
| L15-SCR-126 | Passcode entry | Prompt text centred; white box 120 x 49 px centred under it with four digits (38 px bold, cap height 5.8 % of the panel width, each underlined); the active digit white on navy. Rotate changes the digit, press moves to the next. |
| L15-SCR-127 | Confirmation dialog | Menu frame and title; body `#A5A6A4`; centred white text lines (25 px); two buttons side by side, panel-local x 14..239 and 241..465, y 154..189: `Yes` (grey, 1 px border) and `No` (selected by default: white, 2 px frame); footer `Push Speed Dial to confirm` centred near the bottom. |
| L15-SCR-128 | Therapy panel | Menu frame, title (for example `AED Mode`), dark body `#555658`, white centred text at panel-local y about 139; variants with a picture, a large timer (68 px bold; `Start CPR` centred at 0.25 and the timer at 0.48 of the body height), a charge bar (frame panel-local x 67..359, 26 px high including the frame, `<n>J` label at its right; fill left to right, OQ-165) and a shock symbol box. The `AED Mode` panel has the dark body; the `Manual Mode` panels of 07-manual-therapy use a medium grey body `#707173` with regular condensed text `#100F0D` (L15-MAN-019, OQ-144). Every therapy panel ends at the top of message row 1. Manual geometry as shares of the panel width: shock symbol box 88 % wide, white; energy value box white, 51 % wide and 13 % high, with the `#2A3686` highlight 56 % of its width behind the bold value; picture field 87 % wide and 26 % high; line centres as shares of the body height are in `therapy-layout.ts` (OQ-282). Contents in 06-aed and 07-manual-therapy. |
| L15-SCR-129 | Pacing panel | Panel at x 164..632, y 157..425 (L15-PAC-026); title bar (y 157..187) with three fields: mode left (`Demand` / `Non-Demand`), rate centre (`60 PPM`), current right (`0 mA`); body with a label (`Rate` / `Current`) and a white value box with a blue inner border showing the value being changed (`60 PPM`). Colours and timing: 09-pacing. |
| L15-SCR-130 | Full-screen panels | Archives and setup screens fill 640 x 480: title bar y 0..34, body grey, list columns x 30..320 and 321..611, rows from y 64 with 35 px pitch. Archives shows the footer `Turn power off to exit Archives Mode`. |
| L15-SCR-131 | Splash screen | Black background; grey panel `#4A4A4A` at x 59..581, y 42..333 with a red square (x 259..379, y 77..196, white 3 px border), the product name (67 px bold, centred, y 222..270) and the subtitle `MONITOR/DEFIBRILLATOR` (28 px, y 276..296). Under the panel at x 60: `Self Test in progress...` (yellow, y 366..386) and the version lines (white). Product name: OQ-120. Boot sequence in L15-PWR-001. |
