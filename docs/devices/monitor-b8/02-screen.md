# 02 Screen

Conventions: positions are logical px of the 1280 x 1024 screen (MD-11), origin top left, written `x a..b, y c..d` with both ends inclusive. Offsets `+n` are relative to the top-left pixel of the element they belong to. Colours are tokens of [Palette](#palette). Exact screen texts are in backticks; a `/` inside a key or button label in the tables below marks the line break (`Alarms`/`Setup`), except in `Freeze/ Snapshot` and `Admit/ Discharge`, whose slash is part of the label. "The knob" is the rotary knob of 01; "touch" follows MD-10 (acts on release). The parameter contents of the windows and the menus (values, fields, ranges) belong to 04, the alarm behaviour (which message, when a window flashes, what the audio pause key does) to 05, the Not Implemented notice and the menu tree to 11, the message texts and tones to 12.

## Display geometry

| ID | Property | Value | Source |
| --- | --- | --- | --- |
| B8-SCR-001 | Logical resolution | 1280 x 1024 px, the native resolution of the 19" panel. Every position, size and font size in this specification is in these px. | MD-11 |
| B8-SCR-002 | Pixels per mm | The panel pixel is 0.294 mm square, so the visible width is 1280 x 0.294 = 376.3 mm and `pxPerMm = 1 / 0.294 = 3.401`. 25 mm/s = 85.0 px/s; 12.5 mm/s = 42.5 px/s; 6.25 mm/s = 21.3 px/s; 1 mV at 10 mm/mV = 34.0 px. The selectable speeds and sizes belong to 04. | - |
| B8-SCR-003 | Fit into the art | The screen fills the glass rectangle of the device art (01) with one uniform scale and no letterbox; the 5:4 aspect of the surface equals the aspect of the glass. | MD-11; 01; `docs/architecture/ui-rendering.md` |
| B8-SCR-004 | Rendering | All screen layout is in logical px inside the fixed device stage: no viewport units, percentages or media queries. Waveforms are drawn on canvases sized exactly to their waveform field; speeds derive from `pxPerMm` (B8-SCR-002), never from the browser width. | `docs/standards/css-ui.md`; `docs/architecture/ui-rendering.md` |
| B8-SCR-005 | Determinism | Screen rendering is a pure function of device state, patient data and time from the injected `Clock`; the same inputs give the same pixels. | C3-SCR-098 analogy |

## Screen regions

```
x:   0  6                                            958 960 961                     1277 1279
y:   0 +--------- alarm area (icon slot, 5 message boxes) ---+-- information area ------+
     106                                                      | patient box | time box   |
     107                                                      ########## H1 ############   y 107..108
         | ECG 1 waveform field            y 108..213        ## HR window      y 108..320
         | ECG 2 waveform field            y 214..320        ##                (V1 x 960..961,
     320                                                      ########## H2 ############    y 107..955)
         | Pleth waveform field            y 321..532        ## SpO2 window    y 321..532
     532                                                      ########## H3 ############
         | CO2 waveform field              y 533..745        ## CO2 window     y 533..745
     745 ####### H4 y 745..746, x 6..1277 ######################################################
         ## (empty) ## (empty) ## temperature ## NIBP window ##  lower row y 747..955
         V4        V2         V3            V1                     (x 6..7, 324..325, 642..643)
     958 +-- main menu bar: Home, 10 keys, audio pause key ------------------------------+  y 958..1019
    1023 +--------------------------------------------------------------------------------+
```

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-SCR-006 | Structure, top to bottom: the top strip with the alarm area (left) and the information area (right); the middle band with the waveform area (left) and the upper parameter windows (right column); the row of lower parameter windows; the main menu bar. The optional split-screen area left of the waveforms is not modelled (MD-8). | - |
| B8-SCR-007 | Region geometry: top strip y 0..106; alarm area x 0..958; information area x 960..1279; waveform area x 0..958, y 108..745; upper parameter windows x 961..1277, y 108..745; lower parameter windows y 747..955 across the full width; main menu bar y 958..1019; y 1020..1023 is background. Without lower parameter windows the waveform area and the right column reach y 952 (not used by the factory page). | - |
| B8-SCR-008 | The right column is divided into units of 105.6 px (8 units from y 108 to y 952; 6 units down to y 745 when the lower row is shown). An upper parameter window is 1 unit (small) or 2 units (big) high; the borders are y 108, 214, 320, 426, 532, 638, 745 (rounded). | - |
| B8-SCR-009 | The parameter windows and the lower slots are separated by one grid of single 2 px lines in `windowFrame`, not by an outline per window. Horizontal lines: H1 x 960..1277, y 107..108; H2 x 960..1277, y 320..321; H3 x 960..1277, y 532..533; H4 x 6..1277, y 745..746. Vertical lines: V1 x 960..961, y 107..955; V2 x 324..325, V3 x 642..643 and V4 x 6..7, each y 745..955. There is no line at the right edge of the column (x 1276..1277), none over the waveform area and none above the menu bar (y 954..955, OQ-1367); a window and an empty slot draw no outline of their own. While a menu panel is open (it covers x 6..639, B8-SCR-052) the lines V2 and V4 are not drawn and H4 starts at x 642. The grid lies under the windows, so the focus outline (B8-SCR-079) and the alarm boxes (B8-SCR-045) stay on top of it. The patient box and the time box keep a 2 px outline in `windowFrame` on their outer edge (B8-SCR-021). The waveform area has no outline. | - |
| B8-SCR-010 | The background of every region is `background` (black). Only message boxes, keys, the menu panel and alarm fills (05) are filled. | - |
| B8-SCR-011 | Factory page (the normal screen of the factory profile, the only page, MD-8): waveform fields ECG 1 (y 108..213) and ECG 2 (y 214..320) beside the HR window (2 units, y 108..320); pleth field and SpO2 window (2 units, y 321..532); CO2 field and CO2 window (2 units, y 533..745); lower row with two empty slots, the temperature window in slot 3 and the NIBP window in slot 4 (OQ-1041). The leads of ECG 1 and ECG 2 belong to 04. | OQ-1041 |
| B8-SCR-012 | The factory windows are always drawn, whether a sensor is attached or not, because the acquisition modules are always present (MD-2); a window without a valid value shows its label, unit and limits with dashes (B8-SCR-095). Windows never appear, disappear or move during monitoring. | MD-2; OQ-1042 |
| B8-SCR-013 | Screen setup, other pages, the split screen and the minitrends are not modelled; their entry points show the Not Implemented notice (11). | MD-8 |

## Alarm area

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-SCR-014 | The alarm area (x 0..958, y 0..106) holds the alarm-state icon slot at x 0..162 and up to five message boxes to its right. Nothing else is drawn in it. | - |
| B8-SCR-015 | Message box geometry: 152 x 97 px, y 8..104; box n (n = 1..5, left to right) at x 165 + 155 (n - 1) .. +151, so box 5 ends at x 936. Neighbouring boxes are separated by a 3 px background gap (OQ-1043). | - |
| B8-SCR-016 | Message box text: the message text of 12, centred horizontally and vertically in the box, at most three lines with a line pitch of 28 px, cap height 13 px (type class `message`), in the text token of the box's priority. Line breaks: the explicit breaks of the catalogue entry of 12 (`Not`/`Implemented`) win; a text of one word is one line; any other text is two lines, broken at the space that makes the wider of the two lines narrowest (on a tie the earlier space); if the wider line of that split does not fit the box width, the text is broken at the last space that fits, greedily, into at most three lines (OQ-1044). | - |
| B8-SCR-017 | Box colours by priority: high `alarmHighFill` with `alarmHighText`; medium `alarmMediumFill` with `alarmMediumText`; low `alarmLowFill` with `alarmLowText`; informational `alarmInfoFill` with `alarmInfoText`, slate blue (OQ-1045). Which messages exist and their priority belong to 05 and 12; message boxes never flash (05, B8-ALM-083). | - |
| B8-SCR-018 | Order: the boxes are filled from box 1 (left) to box 5 in the order 05 defines (newest highest priority first, oldest lowest priority last); a sixth message is not shown until a box is free. The Not Implemented notice is an informational message in this order (11). | 05; 11 |
| B8-SCR-019 | Icon slot: while 05 shows an audio state (audio paused with countdown, audio off), its icon is drawn at x 8..47, y 8..47 (40 x 40 px) and, for the paused state, the remaining time `m:ss` (white, type class `infoText`) left-aligned at x 8, y 56..68 below it. Otherwise the slot is empty. Which icon and when: 05 (OQ-1046). | - |
| B8-SCR-020 | A touch on a message box or on an empty part of the alarm area has no effect (OQ-1049); a touch on the icon slot opens the `Alarms Setup` menu at its `Audible & Visual` tab (05, B8-ALM-087). | OQ-1049 |

## Information area

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-SCR-021 | Two boxes with the outline of B8-SCR-009: the patient box x 961..1132, y 7..103 and the time box x 1136..1276, y 7..103. | - |
| B8-SCR-022 | Patient box: a white person icon (head and shoulders, about 16 x 18 px) at x 1110..1125, y 12..30, and four text lines, left-aligned at x 965, white, type class `infoText`, line tops at y 15, 37, 59, 81. Without patient data (MD-9) lines 1 to 3 (name, first name, bed name) are empty and line 4 shows the profile name of the setup profile in force (03) (OQ-1047). | MD-9 |
| B8-SCR-023 | Time box: the time of day `H:MM` (24 h, no leading zero: `8:42`, `13:49`), white, type class `time`, right-aligned at x 1270, digits y 17..37. The time is the local time of day of the wall clock of the host in the time zone of the browser (B8-PWR-051). | - |
| B8-SCR-024 | The colon of the time blinks: 0.5 s shown, 0.5 s hidden, in phase with the full seconds of the session clock (shown from :00.0 to :00.5) (OQ-1048). The digits do not move when the colon is hidden. | - |
| B8-SCR-025 | No battery gauge, patient-module label, network symbol, bed or unit name and no other icon are drawn in the information area (mains only, no network). | MD-2; MD-9 |
| B8-SCR-026 | A touch on the patient box or on the time box shows the Not Implemented notice (11); the box takes the focus outline (B8-SCR-079). | MD-9; 11 |

## Waveform area

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-SCR-027 | Waveform fields span the full width of the waveform area and are stacked in the rows of the factory page (B8-SCR-011); each field is aligned with the parameter window it belongs to (ECG 1 and ECG 2 beside the HR window, pleth beside SpO2, CO2 beside CO2) (OQ-1052). Fields have no outline. | - |
| B8-SCR-028 | Field label: the waveform name with its left ink edge at +10 and its capitals at +15 (type class `waveLabel`, colour `waveLabel`), for example `II`, `Pleth`, `CO2`; an optional second line with its left ink edge at +10 and its capitals at +41 (type class `waveSub`, colour `waveLabel`), for example the ECG filter `Monit. filter`. Names and second lines belong to 04. | - |
| B8-SCR-029 | ECG size marker: a calibration bar 10 px wide at +110..+119 whose height is 1 mV at the current ECG size (34 px at 10 mm/mV), vertically centred on the trace baseline, in `calBar`. The text `1 mV` (type class `waveSub`, `calBar`) stands on the trace baseline: its baseline is 1 px above the baseline row of the trace, so its capitals occupy the rows `baselineY - 11 .. baselineY - 2`, and its left ink edge is at +127, 8 px after the last bar column, in every ECG size. The trace is drawn over the text. The sizes belong to 04. | - |
| B8-SCR-030 | Pleth scale marker: a bracket of 3 px at +90..+92 with three ticks of 6 x 2 px pointing right (top, middle, foot), in `waveLabel`. At size `1x` it is 0.49 of the field height high, rounded up (104 px in the 212 px pleth field, 53 px in a field of 107 px), centred on the row `floor(height / 2) - 3` (rows +51..+154 in the pleth field). The size number (`waveSub`, `waveLabel`) has its capitals at +5 and its left edge at +90. At the sizes `2x`, `4x` and `8x` the bracket rises from the same foot by the pulse height of the size, and its top is not above +18, 3 px below the bottom of the number (B8-SPO-006, OQ-1426). The CO2 scale (top value and grid lines) belongs to 04, drawn in `waveLabel` with dotted grid lines. | - |
| B8-SCR-031 | Sweep: every trace is written from left to right; a gap of 21 px (`eraseGapPx`) moves ahead of the write position and erases the previous sweep; at the right edge of the area the write position wraps to the left edge. The size markers and labels stay in place and are not erased; the trace passes over them. The trace stroke is 2 px (OQ-1050). | - |
| B8-SCR-032 | Sweep speed = speed in mm/s x `pxPerMm`; the speed of each waveform belongs to 04. All waveform fields keep running while menus, drop-down lists and notices are shown. | B8-SCR-002 |
| B8-SCR-033 | When the width of the waveform area changes (a menu panel opens or closes, B8-SCR-052), every field is redrawn in the new width: labels and markers move with the left edge, the previous traces are cleared and every sweep restarts at the left edge of the new area (OQ-1051). | - |
| B8-SCR-034 | Waveform field messages (texts that 04 or 05 place into a field, for example a leads-off text) are centred in the field in type class `infoText` and colour `waveLabel`. | - |
| B8-SCR-035 | The ECG field shows no impedance-respiration text at its top right (impedance respiration is out of scope, MD-12). | MD-12 |
| B8-SCR-036 | A touch on a waveform field has no effect (OQ-1049). | OQ-1049 |

## Upper parameter windows

The window shell is defined here; what each window shows (values, secondary fields, which value is big) belongs to 04, the alarm look of a window to 05.

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-SCR-037 | Order of the factory upper windows from the top: HR, SpO2, CO2, each 2 units high (B8-SCR-011). The window spans x 961..1277, right of the grid line V1 (x 960..961); it has no outline of its own and no line at its right edge (B8-SCR-009). | OQ-1041 |
| B8-SCR-038 | Header, left: the parameter label at +4, +6 and the unit centred on x +90 with its capitals at +6, both in the parameter colour, type class `winLabel` (`HR` `/min`, `SpO2` `%`, `NIBP` `mmHg`). The units of a column start at x +72 (`/min`, `mmHg`) and x +81 (`%`, `mm`), so one centre fits all within 4 px. Further header items (for example the NIBP cuff size after the unit, 12 px right of it) belong to 04. | - |
| B8-SCR-039 | Header, right: the alarm limits at +6, in the parameter colour, type class `winLabel` with proportional figures: the low limit, the limit separator glyph, the high limit (`50`, glyph, `150`). The high limit ends at the window width - 8 (x +309, screen x 1270, last ink column 1269, in the column windows and the NIBP window; x +307, screen x 951, in the temperature window). A limit that is off reads `OFF` (`90`, glyph, `OFF`). A limited sub-value has its prefix before the limits (`SYS 80`, glyph, `180`, 04). | - |
| B8-SCR-040 | Limit separator glyph: a rising step drawn as three rectangles on whole pixels, not a font character: a low stroke 3 px long at the bottom, a vertical stroke 2 px wide over the cap height and a high stroke 3 px long at the top, each 2 px thick, so the glyph is 8 px wide and as high as the digits (cap height). There is 1 px of space before it (after the low limit) and 5 px after it (before the high limit). | - |
| B8-SCR-041 | While the alarms of the parameter are off (05), the alarm-off symbol (crossed bell, 14 x 14 px, in the parameter colour) is drawn at the upper right corner, left of the limits with 6 px space. When and which symbol: 05. | - |
| B8-SCR-042 | The value area is the window below the header, from +26 to 2 px above the bottom of the window. The main value is drawn in the parameter colour with a value type class of [Typography](#typography) and its position in the value area; the class and position of every field of the factory windows are fixed in B8-SCR-119; what each field shows (PR, the SpO2 quality stars, the NIBP mode text, time of the last measurement, cuff pressure and interval bar) belongs to 04. | 04 |
| B8-SCR-043 | Window messages of 04 (status texts without a priority of their own, for example `Probe off`) replace the limits in the header: drawn at the place of the limits, right-aligned, in the parameter colour, type class `winLabel`; the limits are hidden while the message is shown. | - |
| B8-SCR-044 | A touch on a parameter window opens the menu of that parameter (04) in the menu panel (B8-SCR-052) and moves the focus outline to the window. A touch on an empty lower slot has no effect. | - |
| B8-SCR-045 | Alarm look of a window (05 decides when and which numeric, B8-ALM-090, B8-ALM-093): the alarmed numeric is drawn inside a box of the priority fill (`alarmHighFill`, `alarmMediumFill`, `alarmLowFill`) that encloses its digits with 4 px padding, and its digits are drawn in `alarmWindowText`; flashing and its rate belong to 05. | - |

## Lower parameter windows

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-SCR-046 | The lower row (y 747..955) has four slots of single height: slot 1 x 4..323, slot 2 x 325..642, slot 3 x 644..958, slot 4 x 961..1277; slot 4 lies under the right column. The slots are bounded by the grid lines V4 (x 6..7), V2 (x 324..325), V3 (x 642..643) and V1 (x 960..961) with H4 (y 745..746) above the row (B8-SCR-009). | - |
| B8-SCR-047 | Factory slots: 1 and 2 empty, 3 temperature, 4 NIBP (OQ-1041). An empty slot draws nothing: it is bounded by the grid lines only (OQ-1071). | OQ-1041 |
| B8-SCR-048 | A lower window has the header layout of B8-SCR-038 and B8-SCR-039 relative to its own top-left corner; its main value uses a value class chosen by 04 and the rows of B8-SCR-119: the temperature in `valueS`; the NIBP window of the 210 px slot shows sys/dia at 66 px in `valueL`. | - |

## Factory window layout

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-SCR-119 | Value classes and positions of the factory windows (04 decides what each field shows); every position is an offset from the top-left pixel of the window and the table below lists all of them. Main values (HR, SpO2, EtCO2, temperature) are centred on a fixed x of the window: +173 in the HR and CO2 windows, +182 in the SpO2 window and +263 in the temperature window; `---` and a three-digit value use the same centre (OQ-1368). The digits start at +69 (HR, CO2), +60 (SpO2) and +97 (temperature), and are centred vertically in the value area (B8-SCR-042) except in the SpO2 window. HR window: the HR value in `valueXL`; the source label (`ECG`, `Pleth`, `winLabel`) at +23 with its baseline 3 px above the baseline of the digits; the beat heart (12 x 10 px, `beatHeart`) under the right end of the limits (OQ-1369). SpO2 window: the SpO2 value in `valueXL`; the signal-strength indicator (three asterisks stacked vertically, each a vector of 8 x 8 px, filled from the bottom) at +51; the beat heart of the pleth at +8 level with the top of the digits (OQ-1438); the PR line `PR <n> /min` in three parts, the prefix and the unit in `winLabel` and the number in `valueSecondary`, centred on the window with its baseline 14 px above the bottom. CO2 window: EtCO2 in `valueXL` with the label `Et` (`winLabel`) left of it, its capitals on the top of the digits; `Fi <n>` (left-aligned at +8) and `RR <n> /min` (as the PR line), `Fi` one line pitch of 31 px above `RR`. NIBP window (lower slot 4, 210 px high): the larger value line of the display format in `valueL` from +8 and the smaller one in `valueXS` from +34, each with its small labels (`SYS`, `DIA`, `M`, `winLabel`) centred over its parts; the mode word at +166 and the time of the result ending at +293 in white `winLabel` at the bottom; `Cuff <p>`, `STAT` and the interval bar keep the places of OQ-1450. Temperature window (lower slot 3): the value in `valueS` on +263. | OQ-1074 |

Geometry of the factory windows (B8-SCR-119). Offsets are px from the top-left pixel of the window (`w` its width, `h` its height; capitals and digits are given by their first row, a baseline is the edge below the last row); "parts" are the pieces of one text line. The colour of every element is the parameter colour of its window unless the table says otherwise.

| Window | Element | Class | x rule | y rule |
| --- | --- | --- | --- | --- |
| HR, CO2 | main value | `valueXL` | centre +173 | digits +69 |
| SpO2 | main value | `valueXL` | centre +182 | digits +60 |
| Temperature | main value | `valueS` | centre +263 | digits +97 |
| HR | source label `ECG`, `Pleth` | `winLabel` | left +23 | baseline +166 (3 px above the digit baseline) |
| HR | beat heart, 12 x 10 px, `beatHeart` | vector | x +297..+308 | y +26..+35 |
| SpO2 | beat heart (pleth beats), 12 x 10 px, `beatHeart` | vector | x +8..+19 | y +60 (the top of the digits) |
| SpO2 | signal asterisks, 8 x 8 px, 2 px strokes: a vertical and two diagonals through the centre | vector | x +51..+58 | tops +108, +126, +143 (digit top + 48, + 66, + 83) |
| SpO2 | `PR` | `winLabel` | start of the group | baseline h - 14 |
| SpO2 | PR value | `valueSecondary` | 18 px after the prefix | baseline h - 14 |
| SpO2 | `/min` | `winLabel` | 18 px after the value | baseline h - 14 |
| CO2 | `Et` | `winLabel` | right edge +173 - width(`00`, `valueXL`) / 2 - 8 (+99.3) | capitals on the top of the digits (+69) |
| CO2 | `RR`, value, `/min` | as the PR line | group centred on w / 2 | baseline h - 14 |
| CO2 | `Fi`, value | `winLabel`, `valueSecondary` | left +8, 18 px between the parts | baseline h - 14 - 31 |
| NIBP | larger line (`126/ 81`, `---/---` or `(100)`) | `valueL` | left +8 | digits +57 |
| NIBP | labels of the larger line (`SYS` and `DIA`, or `M`) | `winLabel` | each centred over its part of the line | capitals +26 |
| NIBP | smaller line (`(96)` or `100/ 80`) | `valueXS` | left +34 | digits +158 |
| NIBP | labels of the smaller line | `winLabel` | each centred over its part of the line | capitals +136 |
| NIBP | mode word (`Manual`, `Auto`, `STAT`), `infoText` colour | `winLabel` | left +166 | capitals +184 |
| NIBP | time of the result, `infoText` colour | `winLabel` | right edge +293 | capitals +184 |
| NIBP | `Cuff <p>`, `STAT`, bar (OQ-1450) | `winLabel` | right edge +307 | baselines +201 and +181 |

The window message of B8-SCR-043, the limits of B8-SCR-039 and the alarm-off symbol of B8-SCR-041 stand at the places of the upper right corner given there. A group of parts stands on one baseline; the gap between two parts is 18 px between their advance boxes. The mode word and the time of the NIBP bottom field are two texts; before the first result only the word is shown.

## Main menu bar

| ID | Key | x | Label (line break `/`) | Fill | Function (owner) | Source |
| --- | --- | --- | --- | --- | --- | --- |
| B8-SCR-049 | Home | 10..100 | house icon: a filled house of 24 x 22 px with a separate roof chevron (2 px stroke, as wide as the roof, its apex 3 px above the apex of the house), both `keyIconDark`; the group of about 24 x 27 px is centred in the key | `homeKey` | closes every menu (B8-SCR-077) | - |
| B8-SCR-050 | Alarms Setup | 107..210 | `Alarms`/`Setup` | `setupKey` | opens the alarm setup menu (05) | - |
| B8-SCR-051 | Monitor Setup | 217..319 | `Monitor`/`Setup` | `setupKey` | opens the Monitor Setup menu (11) | - |
| B8-SCR-053 | Procedures | 329..429 | `Procedures` | `navKey` | opens the Procedures menu (11; 12-lead entry 10) | - |
| B8-SCR-054 | Data & Pages | 434..533 | `Data &`/`Pages` | `navKey` | Not Implemented notice (11) | - |
| B8-SCR-055 | Trends | 540..640 | `Trends` | `navKey` | Not Implemented notice (11) | - |
| B8-SCR-056 | Print Waveforms | 648..751 | `Print`/`Waveforms` | `quickKey` | Not Implemented notice (11) | - |
| B8-SCR-057 | Freeze/ Snapshot | 754..857 | `Freeze/`/`Snapshot` | `quickKey` | Not Implemented notice (11) | - |
| B8-SCR-058 | NIBP Start | 863..966 | `NIBP`/`Start`, while measuring `NIBP`/`Cancel` | `quickKey`, while measuring `quickKeyActive` | starts or cancels a measurement (04) | - |
| B8-SCR-059 | NIBP Auto Start | 969..1071 | `NIBP Auto`/`Start`, while cycling `NIBP Auto`/`Stop` | `quickKey`, while cycling `quickKeyActive` | starts or stops cycling (04) | - |
| B8-SCR-060 | Zero All Pressures | 1074..1177 | `Zero All`/`Pressures` | `quickKey` | Not Implemented notice (11) | - |
| B8-SCR-061 | Audio pause | 1182..1273 | audio pause icon: an outline bell of about 20 x 22 px (2 px stroke, `keyIconDark`, no fill) with a small clapper and two short rays above its shoulders, one at each side, no side arcs; centred in the key | `audioKeyIdle`, with an active alarm `audioKeyAlarm` | pauses audio (05) | - |

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-SCR-062 | All keys span y 958..1019 with square corners and no outline; the gaps between them show the background. Key widths: Home and audio pause 91-92 px, the other keys 100-104 px. | - |
| B8-SCR-063 | Key labels: white (`keyText`), type class `key`, centred in the key; a two-line label has a line pitch of 25 px with its block centred (capitals at y 971 and 996, key top +13 and +38); a one-line label is centred vertically (capitals at y 983, 1 px more or less). Icons centred. | - |
| B8-SCR-064 | Fill groups: Home `homeKey` (mint green); the two setup keys `setupKey` (mid slate blue); Procedures, Data & Pages and Trends `navKey` (dark navy); the five quick keys `quickKey` (light periwinkle); a quick key whose function is running (NIBP measuring or cycling) `quickKeyActive` (bright blue); the audio pause key `audioKeyIdle` (off-white) or `audioKeyAlarm` (yellow). | - |
| B8-SCR-065 | The NIBP Start key reads `NIBP`/`Cancel` with `quickKeyActive` exactly while an NIBP measurement runs (04); the NIBP Auto key reads `NIBP Auto`/`Stop` with `quickKeyActive` exactly while cycling is on (04); the labels switch in the frame in which the state changes. | - |
| B8-SCR-066 | The audio pause key uses `audioKeyAlarm` while at least one alarm that 05 counts as active is present, otherwise `audioKeyIdle`; its function and any other state look belong to 05. | - |
| B8-SCR-067 | A key acts on release (MD-10). On the press the focus outline moves to the key (B8-SCR-079); no other pressed look is drawn (OQ-1053). | - |

## Menu panel

The menu panel is the one frame for every menu (Alarms Setup, Monitor Setup, Procedures, the parameter menus). The owning chapter lists its tabs and its controls in the grid below; the geometry, the controls and the interaction are defined here once.

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-SCR-052 | Geometry: the panel covers x 6..639, y 108..955 (from below the top strip down to the menu bar), filled `panelFill`. While it is open the waveform area is x 642..958 (B8-SCR-033); the alarm area, the information area, all parameter windows (upper and lower slots right of x 642) and the menu bar stay visible and live. Lower slots 1 and 2 are covered by the panel. | - |
| B8-SCR-068 | Title bar y 108..143 in `panelTitleFill`: the menu title (for example `Non-Invasive Blood Pressure`, `Monitor Setup`, `Procedures`) left-aligned at x 20, white, type class `menuTitle`; a 2 px line in `panelLine` at y 144..145. | - |
| B8-SCR-069 | Tab row y 147..201: tabs of 158 px width side by side from x 6, the label white, type class `tab`, centred, up to two lines (`Main`/`Setup`, `Defaults`/`& Service`); the selected tab is filled `tabSelected`, the others have no fill and no outline; a 2 px line in `panelLine` at y 202..203. Between two neighbouring tabs of which neither is selected a 1 px vertical separator in `panelLine` is drawn, 35 px high and centred in the row (y 157..191), on the first column of the right-hand tab; no separator touches the selected tab. A menu without tabs has no tab row (its content starts at y 146). | - |
| B8-SCR-070 | A menu that has submenu tabs and tabs (for example `ECG`, `ST`, `QT`, `Arrhythmia` above `Setup`, `Alarms`) draws the submenu tabs in the tab row and the tabs in an inset group below it: the group box starts at x 20, y 222 and is 59 px high (y 222..280) and `n x w` px wide, with a 1 px `panelLine` outline and no full-width line under it. The tabs fill the group side by side; `w` is 151 px for one or two tabs and 121 px for three or more (OQ-1372), so the four tabs of the ECG menu are x 20..503. The selected tab is filled `tabSelected` (the outline is drawn over the fill), the label is white, type class `tab`, centred, up to two lines 20 px apart, and the separators of B8-SCR-069 stand between two unselected tabs (y 234..268). Its content starts at y 303 (B8-SCR-071; OQ-1060 keeps the knob order). | OQ-1060 |
| B8-SCR-071 | Content area: from the last line below the tabs to y 871. Controls are 158 x 58 px (the selection key of B8-SCR-073 is 158 x 137 px) on rows with a pitch of 77.5 px: row tops y 222, 300, 377, 455, 532, 610, 687, 765 with a tab row, y 238 + 77.5 r without tabs; with two tab rows (B8-SCR-070) the row tops are `round(222 + 77.5 r) + 81`: y 303, 381, 458, 536, 613, 691, 768, and every control of such a page ends at or above y 871. Columns: x 72 and x 372 (Monitor Setup), x 72 and x 442 (Procedures), x 143 and x 443 with labels on their left (NIBP). The owning chapter places each control by column and row. | - |
| B8-SCR-072 | Field labels: white, type class `field`, right-aligned to 6 px left of their control, up to two lines. A two-line label has a line pitch of 28 px (`FIELD_LABEL_PITCH_PX`) and its block is centred on the 58 px control (capitals at control top +9 and +37, `Cycle`/`Time`); a one-line label is centred (capitals at +23). A unit may be the second line (`Init. Pressure`/`mmHg`). The English labels carry the device line breaks (B8-ECG-051, B8-SPO-021, B8-NBP-070); the other languages keep their own breaks. A small white icon may stand left of a control (person icon, clock icon); icons belong to the owning chapter. | - |
| B8-SCR-073 | Controls, look: **button** `buttonFill`, label white type class `button`, up to two lines 25 px apart (`BUTTON_LABEL_PITCH_PX`; the block is centred: capitals at +11 and +36, one line at +23); a button that opens a submenu or a further menu (`Screen Setup`) has a chevron `>` of 7 x 12 px, its right edge 8 px from the right edge of the button, and its label is centred on `left + (width - 18) / 2` (+70 for 158 px); a button that acts at once (`Start STAT`) has no chevron and its label is centred on the button; a label wraps inside 128 px with a chevron, and 142 px without (OQ-1373); **selection key** 137 px high: the label in the upper half (two lines 25 px apart), a 2 px white line at 70 px that is inset 15 px from both sides (x +15..+142), below it the current state (`ON`, a progress bar) defined by the owner; its field label (the owner's, `NIBP`/`Auto`) is centred on the top 58 px of the key, not on its 137 px, with the owner's icon left of the label; **drop-down list** `buttonFill`, the value left-aligned at +8 px, white, in two lines when wider than 112 px (OQ-1373), a down-pointing triangle 12 x 7 px at 20 px from the right edge; **spinner** (enabled) a field filled `buttonFill` without an outline, a down triangle at the left, the value centred and an up triangle at the right, all white (`menuText`); **volume spinner** the same with a small speaker icon left and a large one right, the small one in `textDisabled` at the minimum volume; **check box** a 14 x 14 px white-framed square at +8 inside a button with the label right of it, a tick when checked; **radio button** a 14 px white circle at +8 inside a button, a dot when selected; a check-box or radio label with an explicit break is drawn in two lines 25 px apart, left-aligned after the mark, its block centred vertically (`Show`/`Pulse Rate`). | - |
| B8-SCR-074 | Active state: a button or selection key whose function is running (for example `Stop Cycling` while cycling, `Cancel NIBP` while measuring) is filled `buttonActive`; the owner decides when. | - |
| B8-SCR-075 | Disabled control: no fill, a 1 px outline in `buttonFill`, label, chevron and value in `textDisabled`; a disabled spinner is the only outline-only spinner (an enabled one is filled, B8-SCR-073); a touch or a knob press on it has no effect, and the knob skips it (OQ-1068). | - |
| B8-SCR-076 | Footer: a 2 px line in `panelLine` at y 872..873; the help text area x 20..450, y 880..950 (white, type class `field`, left-aligned; empty unless the owning chapter defines a text, OQ-1061); the exit key x 467..624, y 885..945 (a button without chevron): `Close` in a top-level menu, `Previous Menu` in a submenu (OQ-1062). | - |
| B8-SCR-077 | Closing: `Close`, the Home key and opening a different main-screen function close the panel at once; the waveform area returns to x 0..958 (B8-SCR-033). `Previous Menu` returns to the parent menu page with the same tab that was selected there. Settings already changed stay changed. | - |
| B8-SCR-078 | Settings apply at once: a value chosen in a drop-down list, a spinner step, a check box or a radio button takes effect when it is set; there is no OK or Cancel. | - |

## Focus and input

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-SCR-079 | Focus outline: the focused element (a control, tab or exit key in the panel, a parameter window, an information-area box or a menu-bar key) has a 3 px outline in `focus` drawn on its outer edge. At most one element is focused. | - |
| B8-SCR-080 | Touch: the press moves the focus to the touched element at once; the element's function runs on the release if the release is on the same element (MD-10); a release elsewhere does nothing. | MD-10 |
| B8-SCR-081 | Opening a panel moves the focus to its first enabled content control (top row, left column first; for a tabbed menu on the first tab). | - |
| B8-SCR-082 | Knob in a panel: each clockwise detent moves the focus to the next enabled element in the order tabs left to right, content controls column by column (left column top to bottom, then the next column), exit key; after the exit key it wraps to the first tab; counter-clockwise reverses the order (OQ-1055). | MD-10; OQ-1055 |
| B8-SCR-083 | Knob press on the focused element: a button, selection key or exit key acts; a tab is selected; a check box toggles; a radio button is selected; a drop-down list opens (B8-SCR-086); a spinner enters the edit state (B8-SCR-085). | - |
| B8-SCR-084 | Selecting a tab (touch or knob) shows its page in the content area and moves the focus to the first enabled control of the page; the tab keeps the `tabSelected` fill. | - |
| B8-SCR-085 | Spinner: a touch on the down or up triangle changes the value by one step of the owner's list per release; at the end of the range it stays (no wrap). With the knob, a press puts the spinner into the edit state: it is filled `editFill` with the value in `editText`; each detent changes the value by one step (clockwise up); a press or a touch anywhere leaves the edit state (OQ-1057). | OQ-1057 |
| B8-SCR-086 | Drop-down list open: a list appears directly below the field, as wide as the field, rows of 58 px with the values left-aligned at +12 (type class `list`, `listText` on `listFill`), at most 5 rows visible; the list opens with the current value as its first visible row (the last five rows when fewer than four values follow it); the current value row is filled `listSelected` with white text; the field itself turns `listFill`, shows no value text and no focus outline while the list is open, and its arrow box (45 px wide, `LIST_ARROW_BOX_WIDTH`) is `tabSelected`; with more values a 44 px scroll bar at the right shows two 44 x 44 px arrow buttons in `buttonFill` with white triangles of 12 x 7 px, a track in `listTrack` and a `buttonFill` thumb with three horizontal 1 px grips in `listFill`. | - |
| B8-SCR-087 | Drop-down list use: a touch on a row applies that value and closes the list; a touch on the scroll arrows scrolls one row; a touch outside the list closes it without change. With the knob each detent moves the row highlight (scrolling as needed) and a press applies the highlighted value and closes the list. While a list is open the panel's other controls do not take input (OQ-1056). | OQ-1056 |
| B8-SCR-088 | Main screen without a panel: the knob moves the focus in the order patient box, upper parameter windows top to bottom, lower windows left to right (not the empty slots), menu-bar keys left to right, then wraps; a press acts like a touch on the focused element. At switch-on nothing is focused; the first detent focuses the patient box (OQ-1054). | MD-10; OQ-1054 |
| B8-SCR-089 | After a panel closes (by any route) the focus moves to the patient box (OQ-1070). The focus outline stays until another element takes the focus; it has no timeout (OQ-1069). | - |
| B8-SCR-090 | Touches outside an open panel: a parameter window opens its own menu in place of the open one; Alarms Setup, Monitor Setup and Procedures open their menu in place of the open one (the key of the open menu leaves it open unchanged); Home closes it; the other menu-bar keys and the information area act as without a panel (NIBP keys, audio pause, Not Implemented notice) and the panel stays open; a touch on a message box or on the waveform area has no effect and the icon slot of the alarm area acts as without a panel (OQ-1058). | OQ-1058 |
| B8-SCR-091 | Menu timeout: none; a panel stays open until it is closed (OQ-1059). | OQ-1059 |
| B8-SCR-092 | Only one panel is open at a time; an open drop-down list or edit state belongs to the open panel and ends when the panel closes or is replaced (the value already applied stays). | B8-SCR-078 |

## UI state transitions

States: MAIN (no panel), PANEL (a menu panel open, no list, no edit), LIST (drop-down list open), EDIT (spinner in the edit state). The NIBP, alarm and power states run in parallel (04, 05, 03).

| ID | From | Event | To | Effect |
| --- | --- | --- | --- | --- |
| UI01 | MAIN | release on Alarms Setup, Monitor Setup, Procedures | PANEL | open that menu, focus first control (B8-SCR-081), waveform area narrows |
| UI02 | MAIN | release on a parameter window | PANEL | open its menu (04) |
| UI03 | PANEL | release on `Close` or Home | MAIN | close, waveform area widens, focus patient box (B8-SCR-089) |
| UI04 | PANEL | release on another menu key or another parameter window | PANEL | replace the panel content (B8-SCR-090) |
| UI05 | PANEL | release or knob press on a closed drop-down list | LIST | open the list (B8-SCR-086) |
| UI06 | LIST | release on a row, knob press | PANEL | apply the value, close the list |
| UI07 | LIST | release outside the list | PANEL | close without change |
| UI08 | PANEL | knob press on a spinner | EDIT | `editFill` (B8-SCR-085) |
| UI09 | EDIT | knob detent | EDIT | value one step |
| UI10 | EDIT | knob press or any touch | PANEL | leave the edit state; a touch then acts normally |
| UI11 | LIST, EDIT | Home | MAIN | close everything; values already applied stay |
| UI12 | PANEL, LIST, EDIT | standby or switch-off (03) | - | the panel is closed; at the next switch-on MAIN without focus |
| UI13 | any | release on Data & Pages, Trends, Print Waveforms, Freeze/ Snapshot, Zero All Pressures, the information area | same | Not Implemented notice (11); the state is kept |

## Palette

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-SCR-093 | There is one palette, the dark palette below (black background, dark menu panels). Colour selection (`Colors`) is not modelled (11); the parameter colours are fixed to the factory colours of the table. | MD-1; OQ-1063; OQ-1072 |
| B8-SCR-094 | SpO2 and its pleth are yellow (OQ-1064). CO2 is white (OQ-1065). | OQ-1064; OQ-1065 |

| Token | Used for | Value | Source |
| --- | --- | --- | --- |
| `background` | screen background, window and waveform fields | `#000000` | - |
| `windowFrame` | outlines of windows, lower slots and information boxes | `#4A62A8` | OQ-1063 |
| `infoText` | information-area texts, person icon, time, countdown | `#FFFFFF` | - |
| `beatHeart` | beat-source heart of the HR and SpO2 windows | `#E0605A` | - |
| `ecg` | HR window texts and values, ECG traces | `#84F0B8` | OQ-1063 |
| `spo2` | SpO2 window texts and values, pleth trace, quality stars | `#F2E8A6` | OQ-1064 |
| `nibp` | NIBP window texts and values | `#F06450` | - |
| `co2` | CO2 window texts and values, capnogram | `#FFFFFF` | OQ-1065 |
| `temp` | temperature window texts and values | `#FFFFFF` | - |
| `waveLabel` | waveform labels, second lines, scale markers, waveform field messages | `#6A92EC` | - |
| `calBar` | ECG 1 mV bar and its text | `#8AB0F8` | - |
| `alarmHighFill` | high-priority message box, window fill | `#EE2634` | - |
| `alarmHighText` | text on a high-priority message box | `#FFFFFF` | - |
| `alarmMediumFill` | medium-priority message box, window fill | `#EFED0D` | - |
| `alarmMediumText` | text on a medium-priority message box | `#000000` | - |
| `alarmLowFill` | low-priority message box, window fill | `#5B9EDB` | - |
| `alarmLowText` | text on a low-priority message box | `#000000` | - |
| `alarmInfoFill` | informational message box, Not Implemented notice | `#DCE2F4` | OQ-1045 |
| `alarmInfoText` | text on an informational message box | `#3C5F8C` | - |
| `alarmWindowText` | values in a window in alarm | `#000000` | - |
| `homeKey` | Home key | `#A8DEE2` | - |
| `setupKey` | Alarms Setup, Monitor Setup keys | `#4866A1` | - |
| `navKey` | Procedures, Data & Pages, Trends keys | `#263B67` | - |
| `quickKey` | Print Waveforms, Freeze/ Snapshot, NIBP and Zero All Pressures keys | `#7895D3` | - |
| `quickKeyActive` | NIBP key while its function runs | `#4D9BF8` | - |
| `audioKeyIdle` | audio pause key without an active alarm | `#F0EEEB` | - |
| `audioKeyAlarm` | audio pause key with an active alarm | `#FFE771` | - |
| `keyText` | key labels | `#FFFFFF` | - |
| `keyIconDark` | Home and audio pause icons | `#1A2A3A` | - |
| `panelFill` | menu panel body and footer | `#2F4B82` | OQ-1072 |
| `panelTitleFill` | menu panel title bar | `#355188` | - |
| `panelLine` | lines under title, tabs and above the footer | `#7A94CE` | - |
| `tabSelected` | selected tab, the arrow box of an open drop-down list | `#4D9BF8` | - |
| `buttonFill` | buttons, lists, spinners, scroll arrows, disabled outlines | `#7B9AD8` | - |
| `buttonActive` | a button or selection key whose function runs | `#4D9BF8` | - |
| `menuText` | titles, tabs, labels, button texts | `#FFFFFF` | - |
| `textDisabled` | texts of disabled controls | `#5C7BBC` | - |
| `menuAsterisk` | asterisk of `Cuff Size` (NIBP menu) | `#F0E8B0` | - |
| `listFill` | open drop-down list rows, the open field | `#F4F6FA` | - |
| `listText` | text on `listFill` | `#6E7FA6` | - |
| `listTrack` | track of the scroll bar of an open list | `#DCE8FC` | - |
| `listSelected` | current row of an open list | `#4D9BF8` | - |
| `focus` | focus outline | `#F5D34A` | - |
| `editFill` | spinner or field in the edit state | `#F8E05A` | - |
| `editText` | value on `editFill` | `#000000` | OQ-1057 |

## Typography

The screen uses open-licence faces of the Noto Sans family, release v2.015, SIL Open Font License 1.1, as the other two devices do (`docs/assets.md`). Heights are cap heights (digit height for values); em = height / 0.714. The value classes are set in Noto Sans Condensed Bold with tabular figures and a negative letter spacing of 0.05 em (written in px); the pair `60` is about 124 px wide. Every other class has no letter spacing, except `menuTitle` and `key`. All classes use stylistic set 4 of the faces (plain capital `I` and `J`) and never the slashed zero; the text and message classes use proportional figures, so the `1` of `150` is narrow.

| ID | Type class | Used for | Font | Height (px) | em (px) | Letter spacing (px) | Source |
| --- | --- | --- | --- | --- | --- | --- | --- |
| B8-SCR-096 | `valueXL` | single main value of a 2-unit window (HR alone, SpO2) | Noto Sans Condensed Bold | 100 | 140 | -7.0 | - |
| B8-SCR-097 | `valueL` | main value sharing a 2-unit window (HR with PR), NIBP sys/dia | Noto Sans Condensed Bold | 66 | 92 | -4.6 | - |
| B8-SCR-098 | `valueM` | main value of a 1-unit window | Noto Sans Condensed Bold | 52 | 73 | -3.7 | - |
| B8-SCR-099 | `valueS` | main value of a lower window | Noto Sans Condensed Bold | 39 | 55 | -2.8 | - |
| B8-SCR-100 | `valueXS` | NIBP mean in parentheses, small secondary values | Noto Sans Condensed Bold | 28 | 39 | -2.0 | - |
| B8-SCR-101 | `valueSecondary` | secondary numeric fields (PR) | Noto Sans Condensed Bold | 22 | 31 | -1.6 | - |
| B8-SCR-102 | `time` | time of day | Noto Sans Condensed Bold | 20 | 28 | 0 | - |
| B8-SCR-103 | `menuTitle` | menu panel title | Noto Sans Condensed Bold | 14 | 20 | -0.75 | - |
| B8-SCR-104 | `waveLabel` | waveform name | Noto Sans Condensed Bold | 13 | 18 | 0 | - |
| B8-SCR-105 | `winLabel` | window label, unit, limits, small window texts | Noto Sans Condensed Bold | 12 | 17 | 0 | - |
| B8-SCR-106 | `infoText` | information-area texts, countdown, waveform field messages | Noto Sans Condensed Bold | 12 | 17 | 0 | - |
| B8-SCR-107 | `key` | menu-bar key labels | Noto Sans Condensed Bold | 12 | 17 | -1.0 | - |
| B8-SCR-108 | `tab` | tab labels | Noto Sans Condensed Bold | 12 | 17 | 0 | - |
| B8-SCR-109 | `field` | field labels, help text | Noto Sans Condensed Bold | 12 | 17 | 0 | - |
| B8-SCR-110 | `button` | button, drop-down, spinner, check-box, radio, exit texts | Noto Sans Condensed Bold | 12 | 17 | 0 | - |
| B8-SCR-111 | `waveSub` | waveform second line, `1 mV`, scale numbers | Noto Sans Condensed Bold | 10 | 14 | 0 | - |
| B8-SCR-112 | `message` | message boxes of the alarm area | Noto Sans Condensed Medium | 13 | 18 | 0 | - |
| B8-SCR-113 | `list` | rows of an open drop-down list | Noto Sans Condensed Medium | 11 | 15 | 0 | - |

| ID | Rule | Source |
| --- | --- | --- |
| B8-SCR-114 | Fonts and glyph forms (OQ-1066): two bundled faces, Noto Sans Condensed Bold (values and texts) and Noto Sans Condensed Medium (message boxes and lists); no other font. Every zero is plain (no slashed zero); capital `I` and `J` are the plain sans-serif forms (stylistic set 4 of the faces); the value classes have tabular figures, every other class proportional figures. Glyphs that the faces lack (the limit separator, the icons) are vector drawings. | `docs/assets.md`; OQ-1066 |

## Value display rules

| ID | Rule | Source |
| --- | --- | --- |
| B8-SCR-095 | No valid value: the value position shows `---` (three dashes) in the value's colour and type class, centred where the value would be; a combined value shows dashes per part (`---/---`, `(---)`); a secondary field shows `---` in its own class. Labels, units and limits stay. Which values are invalid when (sensor off, no measurement yet) belongs to 04. | - |
| B8-SCR-115 | Rounding: values are rounded half up to their resolution: whole numbers for every value except temperature, which has one decimal that is always shown (`37.0`, not `37`). No leading zeros, no plus sign. | - |
| B8-SCR-116 | Decimal separator: a point in every language catalogue (MD-15 catalogues follow the English screen). | OQ-1073 |
| B8-SCR-117 | A value outside the display range that 04 defines for its parameter is shown as `---` (B8-SCR-095), unless 04 defines another display for it (OQ-1067). | OQ-1067 |
| B8-SCR-118 | Alarm limits are shown with the resolution of their value (integers; temperature with one decimal); a limit set off shows `OFF` (B8-SCR-039). | - |

## Timings

| What                   | Value                       | Requirement            |
| ---------------------- | --------------------------- | ---------------------- |
| Sweep at 25 mm/s       | 85.0 px/s (`pxPerMm` 3.401) | B8-SCR-002, B8-SCR-032 |
| Erase gap              | 21 px                       | B8-SCR-031             |
| Colon of the time      | 0.5 s on, 0.5 s off, 1 Hz   | B8-SCR-024             |
| Not Implemented notice | 3.0 s (11)                  | 11                     |
| Menu panel timeout     | none                        | B8-SCR-091             |

## Sounds

The screen plays no tone of its own. A touch may play `tone-touch` (12 decides for which touches); the notice of 11 plays none.

## Server interface

The screen reads no patient field itself: the values, waveforms and attachments it shows come through 04 from the server snapshot; the time of day comes from the injected wall clock (B8-PWR-051). It sends no device action.

## Not implemented entry points

The main-menu-bar keys Data & Pages, Trends, Print Waveforms, Freeze/ Snapshot and Zero All Pressures, the information area, every leaf of the Monitor Setup menu and the Procedures entries other than the 12-lead analysis show the Not Implemented notice: see [11-not-implemented](11-not-implemented.md).
