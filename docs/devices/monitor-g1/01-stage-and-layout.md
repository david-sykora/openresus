# 01 Stages and layout

See also: [ADR 0029](../../adr/0029-device-without-art-landscape-and-portrait-stages.md).

MonitorG1 has no housing, no front drawing and no hotspots. Its whole stage is its screen. This
chapter gives two fixed layouts in stage px, one for each orientation; every coordinate of the
screen comes from here (UI-03).
Conventions: a stage has its origin at the top left; a region is `x`, `y`, `w`, `h` in whole stage
px; text regions are the box of one line (or the stated lines) of text, which is vertically
centred in the box and aligned as `02-screen.md` says. Screen texts are in
[`02-screen.md`](02-screen.md), colours and sizes too.

## Stages and the orientation rule

| ID         | Behaviour                                                                                                                                                                                                                                                                                                                                                                           | Source                                 |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| G1-STG-001 | The device has no front art: no `layout.config.json`, no layout SVG, no front drawing, no hotspots and no entry on the layout developer page. Its whole stage is its screen, drawn by its own components in stage `px`. The device CSS has no `%`, `em`, `rem`, `vw`, `vh`, `clamp()`, media query or container query (UI-01, UI-02); only `FixedStage` reads the viewport (UI-04). | ADR 0029 points 1 and 4; MD-6; OQ-2506 |
| G1-STG-002 | The device declares two stages in its manifest: landscape 1280 x 720 (the `stage`) and portrait 390 x 844 (the `portraitStage`).                                                                                                                                                                                                                                                    | ADR 0029 point 2                       |
| G1-STG-003 | The portrait stage is chosen exactly when the measured host is taller than it is wide (height greater than width); a square host, and a host of size 0 x 0, use the landscape stage. `FixedStage` decides; the device only receives the orientation and renders the layout of that stage.                                                                                           | ADR 0029 point 3; MD-5; OQ-2505        |
| G1-STG-004 | The chosen stage is scaled uniformly with `s = min(host width / stage width, host height / stage height)`, centred and letterboxed in the stage background, as for every other stage. A resize or rotation across the square switches the layout at once; the device state does not change and the components are not remounted: only the drawing changes.                          | ADR 0029 points 3 and 6                |
| G1-STG-005 | Each stage states a constant `pxPerMm` from which the sweep speeds follow: landscape 6.4 px per mm (25 mm/s is 160 px/s, 10 mm/mV is 64 px per mV), portrait 2.3 px per mm (25 mm/s is 57.5 px/s, 10 mm/mV is 23 px per mV). Sweep speed in px/s is the speed in mm/s times `pxPerMm`; it never follows the window size or the scale of the stage.                                  | ADR 0029 point 5; MD-4; OQ-2504        |
| G1-STG-006 | One trace width is about 4 s for the ECG and the pleth (25 mm/s) and about 8 s for the capnogram (12.5 mm/s): the trace band is 638 px wide in landscape (99.7 mm, 3.99 s and 7.98 s) and 228 px in portrait (99.1 mm, 3.97 s and 7.93 s). The capnogram runs at half the speed of the two other traces in both stages.                                                             | MD-4; OQ-2504                          |

## Rules for both layouts

| ID         | Behaviour                                                                                                                                                                                                                                                                                                                                                                       | Source        |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| G1-STG-010 | The tables of this chapter are the contract of the layout: every region of the screen is a row of the table of its stage, with its rectangle in whole stage px, and the components take their coordinates from a layout module built from these tables (UI-03), never from a literal in a component.                                                                            | UI-03         |
| G1-STG-011 | In each stage no two regions overlap unless one contains the other: a column contains its cards and blocks, a card or block contains its regions. Every region lies inside its stage.                                                                                                                                                                                           | UI-34         |
| G1-STG-012 | Every touch target is at least 44 x 44 px in both stages: the buttons `Pads`, `II`, `Measure BP` / `Cancel`, `SYNC off` / `SYNC on`, the four stepper buttons of the energy and pacing wells, `Charge` / `Disarm`, `SHOCK` and `Start pacing` / `Stop pacing`.                                                                                                                  | -             |
| G1-STG-013 | Every font size on the screen is at least 13 px in both stages.                                                                                                                                                                                                                                                                                                                 | -             |
| G1-STG-014 | The layout never changes between actions or states: every rectangle of the tables is the same in every state of the device (idle, charging, charged, after a shock, SYNC on and off, pads detached, pacing off and running, every NIBP phase, every missing source); only the text, colour, fill and enabled state inside the rectangles change. Nothing appears or disappears. | -             |
| G1-STG-015 | All four vitals are always visible, in the order ECG, SpO₂, CO₂, NIBP. The value block of a row is at the right of its trace band in both stages, never below it.                                                                                                                                                                                                               | -             |
| G1-STG-016 | Every text of every locale (`cs`, `en`, `uk`) fits its region: it is neither cut nor does it overlap another region, at the font size and weight of `02-screen.md` and with the bundled face. A text that does not fit its box is shortened in the catalogue, never made smaller or wrapped into another region.                                                                | MD-3; OQ-2503 |
| G1-STG-017 | Vertical order of the portrait screen: the four vital rows (ECG, SpO₂, CO₂, NIBP), then the `Defibrillation` block, then the `Pacing` block. The landscape screen has the vital rows in the left column in the same order and the two blocks in the right column, `Defibrillation` above `Pacing`.                                                                              | -             |
| G1-STG-018 | The part of the controls column of the landscape stage below the `Pacing` block (y 530 to 708) is empty and shows the page background; it is not a region. The portrait stage has no free area: the last block ends 8 px above the bottom edge.                                                                                                                                 | -             |

## Landscape stage, 1280 x 720

How the landscape rectangles add up:

- **Page.** Padding 12 px and a gap of 10 px between the columns give a content area of 1256 x 696
  at (12, 12): the vitals column is 886 px wide (x 12 to 898) and the controls column 360 px
  (x 908 to 1268).
- **Vitals column.** Four cards with gaps of 10 px fill the 696 px. The ECG card is the highest
  (206 px), the three others are 153 or 154 px high: y 12, 218, 228, 381, 391, 545, 555, 708.
- **Inside a card.** Border 1 px and padding, so the content starts 15 px from the left and the
  right edge and 11 px from the top and the bottom edge. The value block is 206 px wide; left of it,
  after a gap of 12 px, the trace band is 638 px wide. The number sizes are 70 px (ECG), 58 px (SpO₂
  and CO₂) and 51 px (NIBP). The value block is centred vertically.
- **ECG card.** First line: the name, then the two lead buttons (44 px high), then a gap of 6 px;
  the trace band takes the rest (134 px). **SpO₂ and CO₂ cards:** the name line (19 px), a gap of
  6 px, the trace band. **NIBP card:** name (19), gap 8, button row (48), gap 8, bar (6), centred
  vertically; the status text sits right of the button (164 + 12 + 462).
- **Controls column.** `Defibrillation`: border 1 and padding 14 (30 px of frame), header row 44,
  gap 12, well 74, gap 12, button row 88, gap 12, status line 22, together 264 px of content and
  30 px of frame, so 294 px. `Pacing` 10 px below it: header 22, gap 12, well 82, gap 12, button 56,
  together 184 px of content and 30 px of frame, so 214 px. The two wells of the `Pacing` block are
  160 px wide with a gap of 10 px.
- **Text line boxes** are 16 px high for a 13 px text, 17 for 14, 18 for 15, 19 for 16 and 22 for
  18 px; the box of a number is as high as its font, except the portrait NIBP number (27 px in a
  30 px box), which is centred vertically in its box (line height 30). The line height of a text
  region is its box height in the tables, never the `normal` line height of the bundled face (which
  is taller: 18, 19, 20, 22 and 24 px for these sizes).
- **Fixed widths** (MD-3, OQ-2503): no control follows the width of its text (`Pads` 64, `II` 48,
  NIBP button 164, `SYNC` button 120). The four stepper buttons of the `Pacing` wells are
  44 x 44 px, the wells have 6 px of side padding and there is no gap between a stepper button and its
  value (44 + 60 + 44 = 148 px, the inside of the well), so that three controls fit a 160 px well and
  every touch target stays at least 44 px.
- **Pacing state.** The box of the state text is 180 px wide, the rest of the header beside the
  title, so that `Attach the pads` fits in every language.

| ID         | Behaviour                                                                                                    | Source        |
| ---------- | ------------------------------------------------------------------------------------------------------------ | ------------- |
| G1-STG-020 | The landscape page has the regions of table L0 with exactly these rectangles.                                | MD-1; OQ-2501 |
| G1-STG-021 | The ECG row of the landscape stage has the regions of table L1 with exactly these rectangles.                | MD-1; OQ-2501 |
| G1-STG-022 | The SpO₂ row of the landscape stage has the regions of table L2 with exactly these rectangles.               | MD-1; OQ-2501 |
| G1-STG-023 | The CO₂ row of the landscape stage has the regions of table L3 with exactly these rectangles.                | MD-1; OQ-2501 |
| G1-STG-024 | The NIBP row of the landscape stage has the regions of table L4 with exactly these rectangles.               | MD-1; OQ-2501 |
| G1-STG-025 | The `Defibrillation` block of the landscape stage has the regions of table L5 with exactly these rectangles. | MD-1; OQ-2501 |
| G1-STG-026 | The `Pacing` block of the landscape stage has the regions of table L6 with exactly these rectangles.         | MD-1; OQ-2501 |

Table L0, page and columns:

| Region           | x   | y   | w    | h   | Content                                               |
| ---------------- | --- | --- | ---- | --- | ----------------------------------------------------- |
| `stage`          | 0   | 0   | 1280 | 720 | the whole stage; page background                      |
| `vitalsColumn`   | 12  | 12  | 886  | 696 | left column                                           |
| `controlsColumn` | 908 | 12  | 360  | 696 | right column; the blocks inside keep their own height |

Table L1, ECG row:

| Region         | x   | y   | w   | h   | Content                                  |
| -------------- | --- | --- | --- | --- | ---------------------------------------- |
| `ecg.row`      | 12  | 12  | 886 | 206 | card of the ECG row, border 1, radius 14 |
| `ecg.name`     | 27  | 36  | 36  | 19  | text `ECG`                               |
| `ecg.leadPads` | 75  | 23  | 64  | 44  | button `Pads`                            |
| `ecg.leadII`   | 143 | 23  | 48  | 44  | button `II`                              |
| `ecg.trace`    | 27  | 73  | 638 | 134 | trace band of the ECG (sweep canvas)     |
| `ecg.label`    | 677 | 69  | 206 | 17  | text `HR /min`                           |
| `ecg.number`   | 677 | 90  | 206 | 70  | heart rate number                        |

Table L2, SpO₂ row:

| Region        | x   | y   | w   | h   | Content                 |
| ------------- | --- | --- | --- | --- | ----------------------- |
| `spo2.row`    | 12  | 228 | 886 | 153 | card of the SpO₂ row    |
| `spo2.name`   | 27  | 239 | 56  | 19  | text `SpO₂`             |
| `spo2.trace`  | 27  | 264 | 638 | 106 | trace band of the pleth |
| `spo2.label`  | 677 | 254 | 206 | 17  | text `SpO₂ %`           |
| `spo2.number` | 677 | 275 | 206 | 58  | SpO₂ number             |
| `spo2.pulse`  | 677 | 337 | 206 | 18  | line `PR N /min`        |

Table L3, CO₂ row:

| Region       | x   | y   | w   | h   | Content                     |
| ------------ | --- | --- | --- | --- | --------------------------- |
| `co2.row`    | 12  | 391 | 886 | 154 | card of the CO₂ row         |
| `co2.name`   | 27  | 402 | 48  | 19  | text `CO₂`                  |
| `co2.trace`  | 27  | 427 | 638 | 107 | trace band of the capnogram |
| `co2.label`  | 677 | 417 | 206 | 17  | text `EtCO₂ mmHg`           |
| `co2.number` | 677 | 438 | 206 | 58  | EtCO₂ number                |
| `co2.resp`   | 677 | 500 | 206 | 18  | line `RR N /min`            |

Table L4, NIBP row:

| Region        | x   | y   | w   | h   | Content                                                            |
| ------------- | --- | --- | --- | --- | ------------------------------------------------------------------ |
| `nibp.row`    | 12  | 555 | 886 | 153 | card of the NIBP row                                               |
| `nibp.name`   | 27  | 587 | 120 | 19  | text `BP (NIBP)`                                                   |
| `nibp.button` | 27  | 614 | 164 | 48  | button `Measure BP` / `Cancel`                                     |
| `nibp.status` | 203 | 629 | 462 | 17  | NIBP status text                                                   |
| `nibp.bar`    | 27  | 670 | 480 | 6   | cuff pressure bar (track; the fill is pressure / 180 of its width) |
| `nibp.label`  | 677 | 584 | 206 | 17  | text `mmHg` / `Cuff mmHg`                                          |
| `nibp.number` | 677 | 605 | 206 | 51  | NIBP value `sys/dia` or cuff pressure                              |
| `nibp.mean`   | 677 | 660 | 206 | 18  | line `Mean (N)`, empty when there is no result                     |

Table L5, `Defibrillation` block:

| Region             | x    | y   | w   | h   | Content                                                                                               |
| ------------------ | ---- | --- | --- | --- | ----------------------------------------------------------------------------------------------------- |
| `defi.block`       | 908  | 12  | 360 | 294 | section `Defibrillation`, border 1, radius 14                                                         |
| `defi.title`       | 923  | 38  | 140 | 22  | text `Defibrillation`                                                                                 |
| `defi.sync`        | 1133 | 27  | 120 | 44  | toggle `SYNC off` / `SYNC on`                                                                         |
| `defi.well`        | 923  | 83  | 330 | 74  | energy well, radius 12                                                                                |
| `defi.energyDown`  | 931  | 92  | 56  | 56  | button `−` (`Decrease energy`)                                                                        |
| `defi.energyLabel` | 1038 | 91  | 100 | 16  | text `Energy`                                                                                         |
| `defi.energyValue` | 1028 | 109 | 120 | 40  | text `N J`                                                                                            |
| `defi.energyUp`    | 1189 | 92  | 56  | 56  | button `+` (`Increase energy`)                                                                        |
| `defi.charge`      | 923  | 169 | 160 | 88  | button `Charge` / `Disarm`                                                                            |
| `defi.chargeBar`   | 925  | 247 | 156 | 8   | charge bar at 100 % (inside the border of the button; the fill is the charge in percent of its width) |
| `defi.shock`       | 1093 | 169 | 160 | 88  | button `SHOCK`                                                                                        |
| `defi.status`      | 923  | 269 | 330 | 22  | status line (reserved height)                                                                         |

Table L6, `Pacing` block:

| Region           | x    | y   | w   | h   | Content                                                     |
| ---------------- | ---- | --- | --- | --- | ----------------------------------------------------------- |
| `pace.block`     | 908  | 316 | 360 | 214 | section `Pacing`, border 1, radius 14                       |
| `pace.title`     | 923  | 331 | 140 | 22  | text `Pacing`                                               |
| `pace.state`     | 1073 | 331 | 180 | 22  | text `Off` / `● Running` / `Attach the pads`, right aligned |
| `pace.rateWell`  | 923  | 365 | 160 | 82  | rate well, radius 12                                        |
| `pace.rateLabel` | 929  | 373 | 148 | 16  | text `Rate /min`                                            |
| `pace.rateDown`  | 929  | 395 | 44  | 44  | button `−` (`Decrease rate`)                                |
| `pace.rateValue` | 973  | 395 | 60  | 44  | rate number                                                 |
| `pace.rateUp`    | 1033 | 395 | 44  | 44  | button `+` (`Increase rate`)                                |
| `pace.curWell`   | 1093 | 365 | 160 | 82  | current well, radius 12                                     |
| `pace.curLabel`  | 1099 | 373 | 148 | 16  | text `Current mA`                                           |
| `pace.curDown`   | 1099 | 395 | 44  | 44  | button `−` (`Decrease current`)                             |
| `pace.curValue`  | 1143 | 395 | 60  | 44  | current number                                              |
| `pace.curUp`     | 1203 | 395 | 44  | 44  | button `+` (`Increase current`)                             |
| `pace.button`    | 923  | 459 | 330 | 56  | button `Start pacing` / `Stop pacing`                       |

## Portrait stage, 390 x 844

The portrait screen has the same controls, texts and order as the landscape screen. The value block
stands right of the trace band on every row, every touch target is at least 44 x 44 px and every font
at least 13 px. The vertical sizes, the margins and some font sizes are smaller so that the whole
screen fits 844 px without scrolling (OQ-2502):

| Part                     | Landscape stage                                                      | Portrait stage                                                                            |
| ------------------------ | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Page margin and gaps     | padding 12, gaps 10                                                  | padding 8, gaps 6 (the side padding of the cards stays 14)                                |
| Card padding (vitals)    | 10 top and bottom                                                    | 6 top and bottom                                                                          |
| ECG card                 | 206 high, gap 6 under the lead row; trace band 638 x 134             | 120 high, gap 4; trace band 228 x 58                                                      |
| SpO₂ and CO₂ cards       | 153 and 154 high, gap 6 under the name; trace band 638 x 106 and 107 | 94 high, gap 4; trace band 228 x 57; value block gaps 2                                   |
| NIBP card                | 153 high, button 48, gaps 8; status text right of the button         | 118 high, button 44, gaps 6; status text below the button                                 |
| Defibrillation block     | 294 high, padding 14, gaps 12, well 74, buttons 88                   | 204 high, padding 8 top and bottom, gaps 6, well 54, buttons 52                           |
| Energy well              | buttons 56, value 40 px                                              | buttons 44, value 30 px                                                                   |
| Pacing block             | 214 high, padding 14, gaps 12, wells 82, button 56                   | 168 high, padding 8 top and bottom, gaps 6, wells 68, button 48                           |
| Stepper buttons (pacing) | 44 x 44, no gap to the value                                         | 44 x 44, no gap to the value, vertical padding 3 and label gap 2 in the well              |
| Energy stepper glyphs    | 28 px                                                                | 24 px                                                                                     |
| Value labels             | 14 px                                                                | 13 px (at 14 px the Czech `Cuff mmHg` is wider than the 104 px value block)               |
| NIBP number              | 51 px                                                                | 27 px (`190/100` is 97 px; at 30 px it is 110 px and does not fit the 104 px value block) |
| Total                    | 720                                                                  | 8 + 444 + 6 + 204 + 6 + 168 + 8 = 844                                                     |

- **Widths.** Page margin 8 gives a column of 374 px (x 8 to 382); the card content width is
  344 px (x 23 to 367) and the trace band 228 px; the controls blocks use the same inner width.
  The two wells of `Pacing` are 167 px wide with a gap of 10 px; the two buttons of
  `Defibrillation` are 167 px wide with a gap of 10 px.
- **Text widths in the 104 px value block** (the Czech texts, measured in Chromium with the bundled
  Noto Sans, the sizes of `02-screen.md` and tabular figures with letter spacing −0.02 em): the label
  `Cuff mmHg` 13 px 94 px; `190/100` and `250/150` 27 px 97 px; `PR 180 /min` 15 px 95 px;
  `RR 100 /min` 15 px 102 px; `Mean (190)` 15 px 92 px. The texts of the other languages fit too
  (G1-STG-016); the portrait numbers of the other rows (`HR` 40 px, `SpO₂` and `EtCO₂` 36 px, at most
  three digits) are at most 67 px.

| ID         | Behaviour                                                                                                                                                                         | Source        |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| G1-STG-030 | The portrait page has the regions of table P0 with exactly these rectangles, and the whole screen fits 390 x 844 px without scrolling: nothing is below y 844 and nothing is cut. | MD-2; OQ-2502 |
| G1-STG-031 | The ECG row of the portrait stage has the regions of table P1 with exactly these rectangles.                                                                                      | MD-2; OQ-2502 |
| G1-STG-032 | The SpO₂ row of the portrait stage has the regions of table P2 with exactly these rectangles.                                                                                     | MD-2; OQ-2502 |
| G1-STG-033 | The CO₂ row of the portrait stage has the regions of table P3 with exactly these rectangles.                                                                                      | MD-2; OQ-2502 |
| G1-STG-034 | The NIBP row of the portrait stage has the regions of table P4 with exactly these rectangles.                                                                                     | MD-2; OQ-2502 |
| G1-STG-035 | The `Defibrillation` block of the portrait stage has the regions of table P5 with exactly these rectangles.                                                                       | MD-2; OQ-2502 |
| G1-STG-036 | The `Pacing` block of the portrait stage has the regions of table P6 with exactly these rectangles.                                                                               | MD-2; OQ-2502 |

Table P0, page and columns:

| Region           | x   | y   | w   | h   | Content                                                  |
| ---------------- | --- | --- | --- | --- | -------------------------------------------------------- |
| `stage`          | 0   | 0   | 390 | 844 | the whole stage; page background                         |
| `vitalsColumn`   | 8   | 8   | 374 | 444 | vitals column: the four cards stacked at the top         |
| `controlsColumn` | 8   | 458 | 374 | 378 | controls column: the two blocks stacked below the vitals |

Table P1, ECG row:

| Region         | x   | y   | w   | h   | Content                                  |
| -------------- | --- | --- | --- | --- | ---------------------------------------- |
| `ecg.row`      | 8   | 8   | 374 | 120 | card of the ECG row, border 1, radius 14 |
| `ecg.name`     | 23  | 28  | 36  | 19  | text `ECG`                               |
| `ecg.leadPads` | 71  | 15  | 64  | 44  | button `Pads`                            |
| `ecg.leadII`   | 139 | 15  | 48  | 44  | button `II`                              |
| `ecg.trace`    | 23  | 63  | 228 | 58  | trace band of the ECG (sweep canvas)     |
| `ecg.label`    | 263 | 38  | 104 | 17  | text `HR /min`                           |
| `ecg.number`   | 263 | 59  | 104 | 40  | heart rate number                        |

Table P2, SpO₂ row:

| Region        | x   | y   | w   | h   | Content                 |
| ------------- | --- | --- | --- | --- | ----------------------- |
| `spo2.row`    | 8   | 134 | 374 | 94  | card of the SpO₂ row    |
| `spo2.name`   | 23  | 141 | 56  | 19  | text `SpO₂`             |
| `spo2.trace`  | 23  | 164 | 228 | 57  | trace band of the pleth |
| `spo2.label`  | 263 | 144 | 104 | 17  | text `SpO₂ %`           |
| `spo2.number` | 263 | 163 | 104 | 36  | SpO₂ number             |
| `spo2.pulse`  | 263 | 201 | 104 | 18  | line `PR N /min`        |

Table P3, CO₂ row:

| Region       | x   | y   | w   | h   | Content                     |
| ------------ | --- | --- | --- | --- | --------------------------- |
| `co2.row`    | 8   | 234 | 374 | 94  | card of the CO₂ row         |
| `co2.name`   | 23  | 241 | 48  | 19  | text `CO₂`                  |
| `co2.trace`  | 23  | 264 | 228 | 57  | trace band of the capnogram |
| `co2.label`  | 263 | 244 | 104 | 17  | text `EtCO₂ mmHg`           |
| `co2.number` | 263 | 263 | 104 | 36  | EtCO₂ number                |
| `co2.resp`   | 263 | 301 | 104 | 18  | line `RR N /min`            |

Table P4, NIBP row:

| Region        | x   | y   | w   | h   | Content                                                            |
| ------------- | --- | --- | --- | --- | ------------------------------------------------------------------ |
| `nibp.row`    | 8   | 334 | 374 | 118 | card of the NIBP row                                               |
| `nibp.name`   | 23  | 341 | 120 | 19  | text `BP (NIBP)`                                                   |
| `nibp.button` | 23  | 366 | 164 | 44  | button `Measure BP` / `Cancel`                                     |
| `nibp.status` | 23  | 416 | 228 | 17  | NIBP status text                                                   |
| `nibp.bar`    | 23  | 439 | 228 | 6   | cuff pressure bar (track; the fill is pressure / 180 of its width) |
| `nibp.label`  | 263 | 359 | 104 | 17  | text `mmHg` / `Cuff mmHg`                                          |
| `nibp.number` | 263 | 378 | 104 | 30  | NIBP value `sys/dia` or cuff pressure                              |
| `nibp.mean`   | 263 | 410 | 104 | 18  | line `Mean (N)`, empty when there is no result                     |

Table P5, `Defibrillation` block:

| Region             | x   | y   | w   | h   | Content                                                                                               |
| ------------------ | --- | --- | --- | --- | ----------------------------------------------------------------------------------------------------- |
| `defi.block`       | 8   | 458 | 374 | 204 | section `Defibrillation`, border 1, radius 14                                                         |
| `defi.title`       | 23  | 478 | 140 | 22  | text `Defibrillation`                                                                                 |
| `defi.sync`        | 247 | 467 | 120 | 44  | toggle `SYNC off` / `SYNC on`                                                                         |
| `defi.well`        | 23  | 517 | 344 | 54  | energy well, radius 12                                                                                |
| `defi.energyDown`  | 31  | 522 | 44  | 44  | button `−` (`Decrease energy`)                                                                        |
| `defi.energyLabel` | 145 | 521 | 100 | 16  | text `Energy`                                                                                         |
| `defi.energyValue` | 135 | 537 | 120 | 30  | text `N J`                                                                                            |
| `defi.energyUp`    | 315 | 522 | 44  | 44  | button `+` (`Increase energy`)                                                                        |
| `defi.charge`      | 23  | 577 | 167 | 52  | button `Charge` / `Disarm`                                                                            |
| `defi.chargeBar`   | 25  | 619 | 163 | 8   | charge bar at 100 % (inside the border of the button; the fill is the charge in percent of its width) |
| `defi.shock`       | 200 | 577 | 167 | 52  | button `SHOCK`                                                                                        |
| `defi.status`      | 23  | 635 | 344 | 18  | status line (reserved height)                                                                         |

Table P6, `Pacing` block:

| Region           | x   | y   | w   | h   | Content                                                     |
| ---------------- | --- | --- | --- | --- | ----------------------------------------------------------- |
| `pace.block`     | 8   | 668 | 374 | 168 | section `Pacing`, border 1, radius 14                       |
| `pace.title`     | 23  | 677 | 140 | 22  | text `Pacing`                                               |
| `pace.state`     | 187 | 677 | 180 | 22  | text `Off` / `● Running` / `Attach the pads`, right aligned |
| `pace.rateWell`  | 23  | 705 | 167 | 68  | rate well, radius 12                                        |
| `pace.rateLabel` | 29  | 708 | 155 | 16  | text `Rate /min`                                            |
| `pace.rateDown`  | 29  | 726 | 44  | 44  | button `−` (`Decrease rate`)                                |
| `pace.rateValue` | 73  | 726 | 67  | 44  | rate number                                                 |
| `pace.rateUp`    | 140 | 726 | 44  | 44  | button `+` (`Increase rate`)                                |
| `pace.curWell`   | 200 | 705 | 167 | 68  | current well, radius 12                                     |
| `pace.curLabel`  | 206 | 708 | 155 | 16  | text `Current mA`                                           |
| `pace.curDown`   | 206 | 726 | 44  | 44  | button `−` (`Decrease current`)                             |
| `pace.curValue`  | 250 | 726 | 67  | 44  | current number                                              |
| `pace.curUp`     | 317 | 726 | 44  | 44  | button `+` (`Increase current`)                             |
| `pace.button`    | 23  | 779 | 344 | 48  | button `Start pacing` / `Stop pacing`                       |

## Names added by this chapter

- Stage names `landscape` and `portrait`; stage sizes 1280 x 720 and 390 x 844.
- Region names of the tables (`ecg.row`, `ecg.trace`, `nibp.button`, `defi.charge`, `pace.button`
  and the others), which are also the names of the entries of the layout module.
