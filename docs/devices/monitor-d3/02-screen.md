# 02 Screen

Conventions: positions are logical px of the 800 x 480 screen (MD-3), origin top left, written `x a..b, y c..d` with both ends inclusive. "Block left", "row top" and similar name the first pixel of the element they belong to; `+n` is an offset from it. Colours are tokens of [Palettes](#palettes). Exact screen texts are in backticks with their casing (MD-1). "The knob" is the navigation knob `navKnob` of 01; "the cursor" is the focus of the main screen. Region names are those of the README ("Screen regions"). This chapter owns the geometry, the looks, the palettes, the fonts, the main-screen cursor and the menu and dialog framework; the contents belong to the owners named in the README ("Who owns what"): values, waveforms and parameter menus to 04, alarm logic and texts of the alarm areas to 05, the therapy window contents to 06, 07 and 08, the pacer window to 09, the main-menu tree and the Not Implemented notice to 11, the message catalogue and the prompt-area precedence to 12, power, start-up and switch-off screens to 03.

## Display geometry

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-SCR-001 | The screen is a logical surface of 800 x 480 px, the resolution of the 7-inch panel. Every position, size and font size in this specification is in these px. | MD-3 |
| D3-SCR-002 | Pixels per mm: `pxPerMm` = 800 / 152.4 = 5.25 (panel width 152.4 mm). Sweep speeds: 50 mm/s = 262.5 px/s, 25 mm/s = 131.25 px/s, 12.5 mm/s = 65.6 px/s, 6.25 mm/s = 32.8 px/s; 10 mm/mV = 52.5 px per mV. The speeds and sizes in use belong to 04. | MD-3; OQ-2069 |
| D3-SCR-003 | The surface is drawn into the `screen` element of the device art (01: 545 x 309 units, aspect 1.764 : 1) with one scale per axis and no letterbox (`SubStage` with `fit: "fill"`, `SCREEN_FIT` in `src/screen/layout.ts`); a logical px is 1.058 times as wide as it is high on the stage. Every position in this chapter stays in logical px. | MD-3; OQ-2011 |
| D3-SCR-004 | All screen layout is in logical px inside the fixed device stage: no viewport units, percentages or media queries. Waveforms are drawn on canvases sized exactly to their row; speeds derive from `pxPerMm`, never from the browser width. | `docs/standards/css-ui.md`; `docs/architecture/ui-rendering.md` |
| D3-SCR-005 | Screen rendering is a pure function of the device state, the patient snapshot and the time of the injected `Clock`; the same inputs give the same pixels. | C3-SCR-098 analogy |

## Screen regions

```
x:   0          228   272                520          744   799
y:   0 +- patientInfo -+ alarmStatus + physAlarmArea + techAlarmArea + battery +   top row y 0..44
    45 +========================= separator y 45..46 ==================================+
    47 | waveArea x 0..533 (rows per mode)             |534| paramColumn x 535..799     |   main area
       |                                               |   | (blocks per mode)          |   y 47..424
       |   therapyWindow / pacerWindow: full width, rows per mode                       |
   425 +-------------- separator y 425 (per mode) ---------------------------------------+
   426 | runtime x 0..114 | promptArea x 115..458 |  soft1  |  soft2  |  soft3  |          bottom row
   479 +--------------------------------------------------------------------------------+ y 426..479
```

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-SCR-006 | Structure, top to bottom: the top row, the main area and the bottom row. The main area holds the waveform area at the left and the parameter column at the right; in Manual Defib and AED mode the therapy window and in Pacer mode the pacer window cross the main area at full width. | - |
| D3-SCR-007 | Top row y 0..44 across the full width, followed by a 2 px separator in `separator` at y 45..46 across the full width in every mode. | - |
| D3-SCR-008 | Main area y 47..424: waveform area x 0..533, a 1 px vertical separator at x 534, parameter column x 535..799. The vertical separator runs beside every parameter block and stops at a therapy or pacer window. | OQ-2060 |
| D3-SCR-009 | Bottom row y 426..479. The separator at y 425 is 1 px: across the full width in Monitor mode; across the parameter column only (x 534..799) where an auxiliary row is shown; absent below a therapy or pacer window that reaches y 424. | - |
| D3-SCR-010 | Inside the parameter column every block ends with a 1 px horizontal separator across x 535..799; `spo2Block` and `prBlock` are separated by a 1 px vertical line at x 689. The waveform area has no lines between its rows. | - |
| D3-SCR-011 | The background of every region is `background`. Only the alarm boxes, the alarm status symbol, the therapy and pacer windows, the soft-key labels, the menu panels and dialogs are filled. | - |
| D3-SCR-012 | Each waveform row has the trace band x 12..524: traces, dashed lines and markers are drawn only there; labels and the calibration bar lie in the row outside or over it (D3-SCR-031, D3-SCR-032). | - |

## Layouts per mode

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-SCR-013 | Monitor mode: waveform rows `wave1` y 47..175, `wave2` y 176..305, `wave3` y 306..424; parameter blocks `ecgBlock` y 47..139, separator y 140, `spo2Block` x 535..688 and `prBlock` x 690..799 y 141..234, separator y 235, `co2Block` y 236..328, separator y 329, `nibpBlock` y 330..424. The row split and the block split are independent of each other. | OQ-2062 |
| D3-SCR-014 | Which waveform each Monitor row shows and that all four blocks are always drawn belong to 04 (D3-ECG-240, D3-ECG-244); the rows are fixed by the lead set and the setup profile (the `Waves >>` menu shows the Not Implemented notice, 11 D3-OPT-054); a row that 04 leaves empty (D3-ECG-242) draws nothing, not even a label. | 04; 11 |
| D3-SCR-015 | Manual Defib and AED mode with an auxiliary parameter: `wave1` x 0..533 y 47..161 beside `ecgBlock` y 47..161, separator y 162 across the parameter column; `therapyWindow` x 0..799 y 163..328; separator y 329 across the parameter column; auxiliary row y 330..424 with `auxWave` x 0..533 and the auxiliary blocks in x 535..799. | - |
| D3-SCR-016 | Auxiliary row contents by `Monitor Para.` (`manual.monitorPara`, 07 D3-SET-453; content 04 D3-ECG-246): `SpO2` the pleth in `auxWave`, `spo2Block` x 535..688 and `prBlock` x 690..799; `CO2` the capnogram and `co2Block` x 535..799; `NIBP` an empty `auxWave` and `nibpBlock` x 535..799. | 04; 07 |
| D3-SCR-017 | With `Monitor Para.` `Off` there is no auxiliary row: `wave1` y 47..257 beside `ecgBlock` y 47..257, separator y 258 across the parameter column, `therapyWindow` y 259..424 directly above the bottom row. | - |
| D3-SCR-018 | Pacer mode: `wave1` y 47..175 and `wave2` y 176..305 as in Monitor mode; `ecgBlock` y 47..190, separator y 191, the block of wave 2's parameter (04 D3-ECG-245; `spo2Block` x 535..688 with `prBlock` x 690..799 for the pleth) y 192..305, separator y 306; `pacerWindow` x 0..799 y 307..424. | 04; OQ-2062 |
| D3-SCR-019 | While a menu panel or a dialog is open (D3-SCR-071) the panel covers x 0..799 y 191..424. Monitor and Pacer mode keep their layout above it. In Manual Defib mode the therapy window and the auxiliary row are not drawn while a panel or dialog is open: `wave1` and `ecgBlock` take y 47..190 as in Pacer mode, and the layout of D3-SCR-015 or D3-SCR-017 returns when the panel closes. | OQ-2064 |
| D3-SCR-020 | When a waveform row changes its height or position (mode change, D3-SCR-019), its old trace is cleared in that frame and the row is drawn at the new size from then on; its write position keeps running (D3-SCR-118), so the new trace starts at the current write position. | OQ-2065 |

## Top row

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-SCR-021 | `patientInfo` x 0..227: the patient category (`Adu` or `Ped`, 03) in `text`, type class `topLabel`, centred on x 37 with its cap at y 6..17. The category is drawn as plain text; its focus box (D3-SCR-063) is the only outline it ever gets. | - |
| D3-SCR-022 | Paced symbol (04 D3-ECG-080, `Paced` `Yes`): a small pacemaker can with a red heart, about 20 x 18 px, at x 82..101 y 2..19, right of the category; nothing is drawn there with `Paced` `No`. | OQ-2066 |
| D3-SCR-023 | Date and time on one line below the category, left-aligned at x 3, digits at y 27..40, in `text`, type class `dateTime`: the date in the order of `general.dateFormat` (03: `yyyy-mm-dd`, `mm-dd-yyyy` or `dd-mm-yyyy`, factory `yyyy-mm-dd`), one space, the time `hh:mm:ss` in 24 h with leading zeros (`2020-08-14 16:08:45`). The value is the local date and time of the host (D3-SET-060); the text changes when the whole second changes. | OQ-2067 |
| D3-SCR-024 | `alarmStatus` x 228..271: at most one alarm status symbol (05 D3-ALM-100..102) at x 235..268 y 6..39 (34 x 34 px): a square with corners rounded by 4 px in `alarmSymbolFill` with a white line glyph in `alarmSymbolGlyph`: alarm off = an alarm triangle crossed by a large X; alarm pause = an alarm triangle with sound arcs, crossed by a dashed diagonal; audio off = a bell crossed by a large X; alarm reset = an alarm triangle with a return arrow. | - |
| D3-SCR-025 | `physAlarmArea` x 272..519. An alarm message (05) is a box x 272..518 y 3..41 in the fill of its level (D3-SCR-027) with the message in `alarmText`, type class `topMessage`, left-aligned at x 280 and centred vertically (cap at y 15..28). A status text of 05 (`Alarm Off`, `Alarm Pause 2 min`) is drawn without a box in `text` at the same text position, starting at x 272. | OQ-2061 |
| D3-SCR-026 | `techAlarmArea` x 520..743. A technical alarm message is a box x 520..743 y 1..44 in the fill of its level with the message in `alarmText`, type class `topMessage`, left-aligned at x 528, cap at y 15..28. A prompt message of 05 (D3-ALM-094) is the same text in `text` without a box. | - |
| D3-SCR-027 | Box fills (05 D3-ALM-093): physiological high `alarmHighFill`, physiological medium and low `alarmMediumFill`; technical high `alarmHighFill`, medium `alarmMediumFill`, low `alarmTechLowFill`. The text is `alarmText` on every fill. A text wider than its box is cut at the box's right edge minus 4 px. | - |
| D3-SCR-028 | `battery` x 744..799: the battery symbol of 03 (D3-PWR-043): a 2 px outline in `batteryOutline`, body x 747..792 y 13..32, terminal x 793..797 y 18..27; inside, up to five segments x 751..788 y 17..28, each 6 px wide with 2 px gaps, filled in `batteryFill` from the left; `absent` adds two diagonals of the body in `batteryOutline`. | 03 |
| D3-SCR-029 | Nothing else is drawn in the top row: no network symbol, no patient name or bed number (patient demographics are not implemented, MD-27), no recorder or charging symbol. | MD-2; MD-27 |

## Waveform rows

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-SCR-030 | Each row has a label line with the cap top at row top + 9 (in the auxiliary row + 8), type class `waveLabel`, in the colour of its waveform (`ecg`, `spo2`, `co2`). | - |
| D3-SCR-031 | ECG row labels (texts 04 D3-ECG-020): the lead centred in the lead slot x 2..73, the gain centred in the gain slot x 85..144, the filter centred in the filter slot x 180..259, the notch text left-aligned at x 305. An ECG2 row has only the lead and gain slots. A pleth or CO2 row has its name left-aligned at x 8. | 04 |
| D3-SCR-032 | Calibration bar of an ECG row (04 D3-ECG-025): a vertical bar 2 px wide at x 79..80, centred on the row's baseline, as high as the shown voltage at the row's gain (52.5 px for 1 mV at `X 1`), with its label (`1mV`, `0.5mV`) left-aligned at x 83 with its baseline at the bar's foot, both in `ecgDim`, type class `waveLabel`. The trace is drawn over them. | 04 |
| D3-SCR-033 | The baseline of an ECG or pleth row is its vertical centre; the CO2 zero line and scale line positions belong to 04. 04 owns the amplitude and the clipping at the row edges. | 04 |
| D3-SCR-034 | CO2 row scale: two dotted lines in `co2Dim` (1 px high, 2 px on, 2 px off) across the trace band: the scale-top line at row top + 16 from x 38 to x 524, with the scale number (04, for example `50` or `7.0`) left-aligned at x 44, its cap top 3 px below the line (hanging under it); the zero line at row bottom - 13 from x 12 to x 524, with `0` left-aligned at x 44 and its baseline 2 px above the line. Type class `waveLabel`. | - |
| D3-SCR-035 | Trace look: a polyline 2 px wide in the waveform's colour, written from left to right by the sweep of D3-SCR-117; labels, the calibration bar and the scale lines stay in place and are not erased. | OQ-2069 |
| D3-SCR-036 | A row without a valid signal keeps its labels and keeps sweeping: an ECG row writes the dashed line (13 px dash, 13 px gap, 2 px, in `ecg`) at its baseline; a pleth row writes a flat line at its baseline; a CO2 row writes a flat line at its zero line. When the signal returns the trace continues at the write position. When a row is invalid is 04's (D3-ECG-027, D3-SPO-005). | OQ-2070 |
| D3-SCR-037 | Pace markers (09) and R-wave markers (08) are drawn in `marker` over the trace of `wave1` at the write position of their time and are erased by the sweep like the trace. | - |
| D3-SCR-038 | Every waveform keeps running while a panel, a dialog or the notice is shown; the parts under a panel are not drawn. | - |

## Parameter blocks

The shell of a block is defined here; what it shows (values, secondary fields, the perfusion bar, `PVCs`, the NIBP mode and time) belongs to 04, its alarm look to 05.

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-SCR-039 | Label (`ECG`, `SpO2`, `PR`, `CO2`, `NIBP`) left-aligned at block left + 7 with its cap top at block top + 8; unit (`bpm`, `%`, `kPa` or `mmHg`) right-aligned at block right - 7 on the same line, except the `%` of `spo2Block`, right-aligned at x 660; the perfusion meter (D3-SCR-122) stands directly under it. Both in the parameter colour, type class `blockLabel`. | - |
| D3-SCR-040 | Alarm limits: the high limit above the low limit, right-aligned at block left + 35, 25 px apart, the pair centred vertically on the value, in the dim parameter colour (`ecgDim`, `spo2Dim`, `co2Dim`, `nibpDim`), type class `blockLabel`. In `nibpBlock` the high limit's cap top is at block top + 34 and the low limit's at block top + 59 (the pair is not centred on the value there). The values come from 05. | - |
| D3-SCR-041 | Main value: left-aligned at block left + 44, its digits centred vertically in the block below the label line (block top + 20 to block bottom), in the parameter colour. The HR of an `ecgBlock` below 110 px (Monitor mode) is the exception: its value area starts at block top + 10, so its digits are centred at block top + 51 (y 73..123 in the block y 47..139), and its limits, no-value bars and alarm-off mark follow that centre. Size: type class `valueXL` in an `ecgBlock` of 110 px or more (Manual Defib, AED, Pacer); `valueL` for the HR in Monitor mode, SpO2, the CO2 value and the NIBP cuff pressure; `valueM` for PR and NIBP systolic and diastolic. Secondary values use `valueS` and `valueXS` (D3-SCR-092, D3-SCR-093; positions 04). | OQ-2071 |
| D3-SCR-042 | No value (`---` of 04): three bars in the value's colour, each 0.41 h wide and 0.14 h high with 0.06 h gaps (h = digit height of the value's type class), from block left + 40, centred 3 px below the value's vertical centre: `valueL` bars 20.5 x 7 px with 3 px gaps (x 575..642 in the SpO2 and CO2 block), `valueM` bars 16.8 x 5.7 px at a pitch of 19.3 px. The NIBP mean placeholder (one 30 x 4 px bar, D3-SCR-125) and the `awRR` and `Fi` dashes (D3-SCR-123) have their own sizes. | OQ-2071 |
| D3-SCR-043 | Alarm off for a parameter (05): the limits are not drawn and the alarm-off mark is drawn in their place: an 18 x 18 px triangle outline 1.5 px wide in `alarmOffCross` (red; black in high contrast) with two crossing strokes 3 px wide in `text` (white; black in high contrast), centred at block left + 24 on the value's vertical centre. | OQ-2072 |
| D3-SCR-044 | Flashing numerics (05 D3-ALM-105): in the off phase the flashing value or limit is not drawn; everything else of the block stays. | - |
| D3-SCR-045 | Heart symbol (04 D3-ECG-045): a filled heart about 23 x 18 px in `heart` at block left + 164, block top + 24. | - |
| D3-SCR-046 | Blocks do not move, appear or disappear within a layout; a focused block shows the cursor outline on its edge, inset 1 px from the separators (D3-SCR-062). | - |
| D3-SCR-122 | Perfusion meter of `spo2Block`: segments 11 px wide at x 653..663, 2 px high on a 4 px pitch, the lowest ending at block bottom - 3, as many as fit with the top one not above block top + 24 (17 in the blocks 94 and 95 px high, 22 in the block 114 px high); the lowest round(N x fill) segments are drawn in `spo2`, the others not at all (no outline, no track; OQ-2485). The widest value `100` does not touch the meter. | OQ-2423, OQ-2485 |
| D3-SCR-123 | `awRR` and `Fi` lines of `co2Block`: the labels `blockLabel` in `co2`, right-aligned at block left + 194, their cap tops at block top + 41 (`awRR`) and block top + 71 (`Fi`); the values `valueS` in `co2`, left-aligned at block left + 199 with their baseline on the label's; without a value three dashes 11 x 4 px at a 15 px pitch from block left + 199, centred on the label's cap centre (cap top + 6). | OQ-2423 |
| D3-SCR-124 | `PVCs` line of `ecgBlock`: the label `blockLabel` in `ecg`, left-aligned at block left + 193 with its cap top at block top + 59; the value `valueXS` in `ecg`, left-aligned at block left + 213 with its digits centred at block top + 81 (so the digits of the 93 px Monitor block end above the rows of the cursor, OQ-2487); without a value the bars of D3-SCR-042 for `valueXS` from block left + 213. | OQ-2423 |
| D3-SCR-125 | `nibpBlock` geometry, in every state: the time `topLabel` left-aligned at block left + 7 with its cap top at block top + 78 (y 408); the prompt `blockLabel` on the same cap line, 6 px right of the time and fitted to end at x 733; `<sys> /<dia>` `valueM` from block left + 44, centred 11 px above the centre of the value area; the mean `valueXS` right-aligned at block right - 17 (x 782) with its baseline at y 413; the mean placeholder one bar x 740..769, y 402..405; while a measurement runs the previous pair `valueS` in `nibpDim` from block left + 44 with its digits at y 355..381 (a Cyrillic descender of the mode text stays clear of the widest pair) (the no-value bars of `valueS` in `nibpDim` and the slash without a previous result), the live pressure `valueL` right-aligned at block right - 20 (x 779) with its baseline at y 416 and `Cuff` `blockLabel` right-aligned 6 px left of the pressure with its baseline at y 411. | OQ-2436 |

## Therapy and pacer windows

The frames are defined here; 06 (AED), 07 (Manual Defib), 08 (sync) and 09 (pacer) own what is drawn inside them.

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-SCR-047 | Therapy window: x 0..799 at the y range of the layout (D3-SCR-015, D3-SCR-017), filled `therapyBg`, its bottom 2 px in `therapyEdge`; no separator crosses it. Slots: `therapyMode` x 0..199, `therapyPrompt` x 200..589, the right column x 590..799 (`impedance` at the top, `syncLabel` of 08 below it, `energyLine` and `shockLine` at the bottom). | - |
| D3-SCR-048 | Text looks in the therapy window (positions are the owners'): the mode label (`Manual`, `AED`) in `therapyLabel`, type class `therapyMode`, centred on x 86 (text-anchor middle) with its cap top at window top + 10; prompts in `therapyText`, `therapyPrompt` (the second line `Charging to <E> J` of the AED charging display in `therapySubPrompt`, D3-SCR-127); the large energy number in `energy`, `energyLarge`; the CPR countdown in `energy`, `cprCountdown` (D3-SCR-126); `Energy:` and `Shocks:` in `therapyLabel`, `therapyInfo`, with their values in `therapyInfoValue`. | - |
| D3-SCR-049 | Pacer window: x 0..799 y 307..424, filled `therapyBg`, its bottom 2 px in `therapyEdge`. Slots: `pacerMode` x 0..259 (text left-aligned at x 37), `pacerStatus` x 0..532 (text centred on x 266), `pacerRate` x 520..659, `pacerOutput` x 660..799. Labels and units in `therapyLabel`, `windowLabel`; the status in `therapyText`, `windowStatus`; the rate and output digits in `energy`, `pacerValue`. | 09 |
| D3-SCR-050 | A focused or edited pacer field is a filled box in `pacerFocusFill` with a 1 px outline in `pacerFocusEdge` on its inner edge (the box keeps its extent) and its digits or text in `pacerFocusText` (09 D3-PAC-019); this replaces the cursor outline for these three fields. | 09; OQ-2489 |

## Bottom row

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-SCR-051 | Runtime: the time since switch-on (03 D3-PWR-090) as `mm:ss` with leading zeros, whole seconds cut off, in `text`, type class `runtime`, left-aligned at x 21 with the digits at y 434..470. It runs through mode changes and is not focusable. From 100 minutes on the minutes take three digits (`100:00`). | OQ-2068 |
| D3-SCR-052 | Prompt area x 115..458: one line in `text`, type class `prompt`, left-aligned at x 158 with its cap top at y 455; the text is cut at x 458. Which text shows is 12's (D3-MSG-004): prompts of 04, the event mark of 01, the Not Implemented notice of 11. | 12 |
| D3-SCR-053 | Soft-key labels: `softLabel1` x 464..565, `softLabel2` x 579..680, `softLabel3` x 694..795, all y 431..476, each a shape with its top corners rounded by 5 px and square bottom corners, above its soft key. | - |
| D3-SCR-054 | Label text centred in its slot, type class `softKey`; a two-line label (its catalogue text has a line break, 12) is drawn as two centred lines 23 px apart, as a block centred in the slot (cap tops 435.5 and 458.5; `Pause for` / `CPR`, `High` / `Contrast`, `Resume` / `Analyzing`). | OQ-2088 |
| D3-SCR-055 | Label styles: `default` fill `softKeyFill`, text `softKeyText`; `sync` (`Enter Sync`, `Exit Sync`, 08) fill `softKeySyncFill`, text `softKeySyncText`; `selected` (the focused answer of a dialog, D3-SCR-081) fill `softKeySelectedFill`, text `softKeySelectedText`, a 3 px outline in `softKeySelectedEdge` on its outer edge that follows the shape of D3-SCR-053 (rounded top corners, square bottom corners). A blank label draws nothing: the slot shows the background and the key is inactive (01 D3-CTL-022). | OQ-2088 |
| D3-SCR-056 | An icon label (the voice-volume key of 06) is drawn in the `default` style with its glyph in `softKeyText` instead of text; the glyph is 06's. | - |
| D3-SCR-057 | Monitor-mode labels: `softLabel1` `Freeze`, `softLabel2` `Trends` (both the Not Implemented notice, 11), `softLabel3` `Alarm Reset` while 05 shows it, else blank. Labels of the other modes and of dialogs are their owners' (06, 07, 08, 09, 03). | 05 |
| D3-SCR-058 | A label changes in the frame its owner's state changes; a press draws no pressed look. The labels stay drawn while a menu panel is open. | OQ-2088 |

## Main-screen cursor

The cursor marks the element of the main screen on which the knob acts (01 D3-CTL-053..056).

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-SCR-059 | At most one element has the cursor. It is drawn as a 2 px outline in `focus` on the edges of the element's focus box with a 1 px line in `focusInner` just inside it; the element's content is unchanged (pacer fields: D3-SCR-050). | OQ-2073 |
| D3-SCR-060 | Focusable elements and their focus boxes: patient category x 4..72 y 1..21; date and time x 1..156 y 23..44; an ECG row's lead slot x 2..73 and gain slot x 85..144 and (ECG1 only) filter slot x 180..259, each from row top + 2 to row top + 27; a parameter block on its edge inset 1 px; the pacer fields per 09. | OQ-2074 |
| D3-SCR-061 | Focus order (clockwise; counter-clockwise reverses it; wrap per 01 D3-CTL-056), only over elements that are shown: Monitor: category, date and time, ECG1 lead, ECG1 gain, ECG1 filter, ECG2 lead and gain (when a row shows ECG2), `ecgBlock`, `spo2Block`, `prBlock`, `co2Block`, `nibpBlock`. Manual Defib: category, date and time, ECG1 lead, gain, filter, `ecgBlock`, the auxiliary blocks. AED: category, ECG1 gain. Pacer: category, date and time, ECG1 lead, gain, filter, `pacerMode`, `pacerRate`, `pacerOutput`, `ecgBlock`, the blocks of wave 2. | 04 D3-ECG-105; 09 D3-PAC-018; OQ-2074 |
| D3-SCR-062 | Cursor home, taken at every switch-on and every mode entry: Monitor the patient category; Manual Defib the ECG1 lead slot; AED the ECG1 gain slot; Pacer `pacerRate` (09 D3-PAC-003). | 09; OQ-2075 |
| D3-SCR-063 | A knob press on a focused editable element (category 03, lead, gain and filter 04, pacer fields 09) puts it in edit: its focus box is filled `focusEditFill` with its text in `focusEditText`, the outline stays. In edit each detent shows the next or previous value of the owner's list in place; a press applies the shown value and ends the edit (01 D3-CTL-054). | OQ-2076 |
| D3-SCR-064 | An edit ends without applying when any key, soft key or the mode knob acts, or a panel or dialog opens; that input then acts as without the edit (09 D3-PAC-023 for the pacer mode field). | OQ-2076 |
| D3-SCR-065 | A knob press on a focused parameter block opens its setup menu (04); on the focused date and time it shows the Not Implemented notice (11) and the cursor stays. | 11 |
| D3-SCR-066 | The cursor is not drawn while a panel or dialog is open; when the last one closes it returns to the element it was on, or to the cursor home when that element is no longer shown. The `lead` and `gain` keys do not move it. It has no timeout. | OQ-2077 |

## Menu panel

The menu panel is the one frame of every menu (the main menu and its submenus of 11, the parameter menus of 04, the alarm menus of 05, `Mark Event` of 01). The owner lists its items, their kinds and their order; geometry, looks and navigation are defined here once.

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-SCR-067 | Panel x 0..799 y 191..424 with a 1 px frame in `menuFrame`; title bar y 192..226 filled `menuTitleFill` with the title centred on x 400 in `menuTitleText`, type class `menuTitle`; body y 228..423 filled `menuBody`. | - |
| D3-SCR-068 | Item grid: a left column x 61..360 and a right column x 421..720 (one-column menus use the left one). With n rows in the taller column the row pitch is floor(146 / n) px, the first row starts at y 236 and an item is pitch - 8 px high. A table (05) is laid out by its owner inside the body above the footer. | OQ-2078 |
| D3-SCR-069 | Item kinds. **Button**: a 1 px outline in `menuItemEdge`, label left-aligned at item left + 11 in `menuText`, type class `menuItem`; an item that opens a submenu ends its label with ` >>` (part of the catalogue text). **Field**: its label left-aligned at column left + 6 and its control at column left + 165 to column right; a drop-down control shows its value left-aligned at + 6 and a 17 px box at its right with a down chevron; a numeric control shows its value and an up and a down chevron stacked at its right. **Disabled**: texts in `menuDisabledText`, skipped by the focus, a press does nothing. | - |
| D3-SCR-070 | Footer: a rule across x 13..788 at y 382 in `menuRule` with a 1 px white line below it; then either `Exit` alone as a button x 51..750 y 388..419, or `Previous Menu` x 32..385 and `Exit` x 416..771, y 388..419, labels centred. | - |
| D3-SCR-071 | Focus in a panel: the focused item is filled `menuFocusFill` with its texts in `menuFocusText` and a 2 px outline in `menuFocusEdge`; a field shows this on its control. Opening a panel puts the focus on its first item unless the owner says otherwise; the order is row by row (left item, then right item of each row, top to bottom), then the footer left to right. | 11 D3-OPT-030, D3-OPT-031; OQ-2079 |
| D3-SCR-072 | A knob press on the focused item: a button runs its owner's function; a ` >>` item replaces the panel by its submenu with the focus on the submenu's first item; a field enters edit (D3-SCR-073, D3-SCR-074); `Previous Menu` replaces the panel by its parent with the focus on the item that opened the submenu; `Exit` closes the panel. | OQ-2079 |
| D3-SCR-073 | Drop-down edit: a list opens directly below the control, as wide as the control, one row per choice as high as the control, filled `listFill` with texts in `listText`; the row of the current value is drawn like a focused item; detents move that highlight without wrapping; a press applies the highlighted choice and closes the list. At most 6 rows are shown (scrolling with the highlight); a list that would pass y 423 opens above the control. | OQ-2080 |
| D3-SCR-074 | Numeric edit: the control turns `menuEditFill` with its value in `menuEditText` and a 2 px outline in `menuFocusFill`; each detent changes the shown value by one step of the owner's range (no wrap); a press applies it and ends the edit. The owner decides whether a value applies at each detent instead. | OQ-2080 |
| D3-SCR-075 | One panel at a time: a panel that opens replaces the open one; a dialog replaces an open panel, which is not restored. A panel closes on `Exit`, on the `menu` key (01 D3-CTL-034), at a mode change and at the start of the switch-off delay (03); it has no timeout. Closing discards a list or numeric edit that was not applied. | 01; 03 D3-PWR-021; 11 D3-OPT-040; OQ-2081 |
| D3-SCR-076 | While a panel is open the keys, the soft keys and the therapy keys act as their chapters define and the panel stays open, unless that function opens a dialog (D3-SCR-075) or changes the mode. Nothing under the panel is focusable. | 08 D3-SYN-003; OQ-2081 |

## Main menu

The tree, the item texts, the item order and what each leaf does are 11's (D3-OPT-030..D3-OPT-057); the in-scope submenus are 05's and 04's. This section gives the screen side.

| Panel | Item | Kind | Simulator | Owner |
| --- | --- | --- | --- | --- |
| `Main Menu` | `Alarm Setup >>` | submenu | in scope: the `Alarm Setup` panel | 05 (D3-ALM-180) |
| `Main Menu` | `Patient Demographics >>` | submenu | Not Implemented | 11 (D3-OPT-043) |
| `Main Menu` | `Review >>` | submenu | the `Review` panel; its three leaves Not Implemented | 11 (D3-OPT-044..049) |
| `Main Menu` | `User Test >>` | submenu | Not Implemented | 11 (D3-OPT-042) |
| `Main Menu` | `Others >>` | submenu | the `Others` panel | 11 (D3-OPT-045) |
| `Main Menu` | `High Contrast` | button | in scope: palette switch (D3-SCR-078); reads `Full Color` in high contrast | 02, 11 (D3-OPT-046) |
| `Others` | `Configuration >>`, `Archives >>`, `Record Setup >>`, `Maintenance >>`, `Network Connection >>`, `Event Summary` | submenus, button | Not Implemented | 11 (D3-OPT-050..056) |
| `Others` | `Waves >>` | submenu | Not Implemented (the waveform rows are fixed, D3-SCR-014) | 11 (D3-OPT-054) |
| `Others` | `Brightness` | numeric field | in scope, 1..10 (D3-SCR-079) | 11 (D3-OPT-038), 02 |
| `Others` | `Key Volume` | numeric field | in scope, 0..10 | 11 (D3-OPT-039), 12 |

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-SCR-077 | `Main Menu` is drawn in the panel of D3-SCR-067 with the title `Main Menu`, its six items as buttons in three rows of the two columns (D3-SCR-068: pitch 48, items 40 px) and `Exit` alone in the footer. | - |
| D3-SCR-078 | A press on `High Contrast` switches to the high-contrast palette, a press on `Full Color` back (D3-SCR-085); the panel closes in the same frame and the cursor returns (D3-SCR-066). The item's label always names the palette it switches to. | MD-23 |
| D3-SCR-079 | `Brightness` level n (1..10, `display.brightness` of 03 at switch-on) draws the whole screen surface, splash and switch-off screens included, under a uniform black overlay of opacity max(0, 0.05 x (8 - n)): the factory level 8 and the levels 9 and 10 show the palette colours unchanged (opacity 0; a black overlay cannot brighten a colour), level 7 darkens by 0.05, level 1 by 0.35. | 11 D3-OPT-038; OQ-2085 |

## Dialogs

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-SCR-080 | A dialog uses the frame of D3-SCR-067 with its owner's title (`Prompt`, `Enter Password`, `Select Sync Mode`); its message is centred on x 400 in `menuText`, type class `dialogText`, one to three lines 34 px apart, centred as a block on y 290. Buttons inside a dialog (08 `Local`, `Remote`, `Exit`; 03 the password keys) are menu items of D3-SCR-069 placed by the owner. | 03; 08; OQ-2087 |
| D3-SCR-081 | Answers on soft keys (`Confirm`, `Cancel`, 03 and 08): the owner sets the labels of the slots; the focused answer is drawn in the `selected` style (D3-SCR-055), the others in `default`; a detent moves the focus to the next answer in slot order (wrapping), a knob press acts like that soft key. | 08 D3-SYN-002; 03 D3-PWR-071; OQ-2087 |
| D3-SCR-082 | A dialog without buttons and answers (03 D3-PWR-045) has no focus; the knob does nothing on it and the screen under it acts as its owner says. | 03 D3-PWR-046 |
| D3-SCR-083 | While a dialog is open the layout of D3-SCR-019 applies and the cursor is hidden (D3-SCR-066); the dialog closes as its owner defines and at every mode change. | OQ-2064 |

## Start-up and switch-off screens

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-SCR-084 | The splash (03 D3-PWR-011), the switch-off countdown (03 D3-PWR-020) and the closing screen (03 D3-PWR-023) cover the whole 800 x 480 surface; nothing of the main screen shows through. They use their fixed colours of 03 in both palettes (high contrast does not change them); their texts use the type classes `splashWordmark`, `shutdownText` and `shutdownCount`. | 03 |

## UI transitions

Region `ui` runs while the device is `on` (03); it is reset to `ui.main.browse` with the cursor home (D3-SCR-062) at every switch-on and every mode entry. States: `ui.main.browse` (no panel, no dialog, no edit), `ui.main.edit` (a main-screen field in edit), `ui.panel.browse` (a panel open, no edit), `ui.panel.list` (a drop-down list open), `ui.panel.number` (a numeric field in edit), `ui.dialog` (a dialog open). Region `palette` holds `palette.fullColor` and `palette.highContrast`. Events are those of 01 (`navKnob.rotateCw`, `navKnob.rotateCcw`, `navKnob.press`, `press.<id>`); the mode knob is `modeKnob.turn`.

| ID | From | Event | Guard | To | Effect |
| --- | --- | --- | --- | --- | --- |
| MN01 | `ui.main.browse` | `navKnob.rotateCw`, `navKnob.rotateCcw` | - | `ui.main.browse` | cursor to the next or previous element (D3-SCR-061) |
| MN02 | `ui.main.browse` | `navKnob.press` | cursor on an editable field | `ui.main.edit` | edit look (D3-SCR-063) |
| MN03 | `ui.main.edit` | `navKnob.rotateCw`, `navKnob.rotateCcw` | - | `ui.main.edit` | show the next or previous value of the owner's list |
| MN04 | `ui.main.edit` | `navKnob.press` | - | `ui.main.browse` | apply the shown value (owner) |
| MN05 | `ui.main.edit` | any key, soft key or `modeKnob.turn` | - | `ui.main.browse` | discard the shown value, then the input acts (D3-SCR-064) |
| MN06 | `ui.main.browse` | `navKnob.press` | cursor on a parameter block, not AED | `ui.panel.browse` | open the block's menu (04); hide the cursor |
| MN07 | `ui.main.browse` | `navKnob.press` | cursor on the date and time | `ui.main.browse` | Not Implemented notice (11) |
| MN08 | `ui.main.browse`, `ui.main.edit` | `press.menu` | Monitor, Manual Defib or Pacer mode | `ui.panel.browse` | discard an edit; open `Main Menu` with the focus on `Alarm Setup >>`; hide the cursor |
| MN09 | `ui.main.browse`, `ui.main.edit` | `press.event` | Monitor, Manual Defib or Pacer mode | `ui.panel.browse` | discard an edit; open `Mark Event` (01) |
| MN10 | `ui.panel.browse` | `navKnob.rotateCw`, `navKnob.rotateCcw` | - | `ui.panel.browse` | focus to the next or previous enabled item (D3-SCR-071) |
| MN11 | `ui.panel.browse` | `navKnob.press` | focus on a button | as its owner says | run the button's function |
| MN12 | `ui.panel.browse` | `navKnob.press` | focus on a ` >>` item | `ui.panel.browse` | replace the panel by the submenu, focus on its first item |
| MN13 | `ui.panel.browse` | `navKnob.press` | focus on `Previous Menu` | `ui.panel.browse` | replace the panel by its parent, focus on the opening item |
| MN14 | `ui.panel.browse` | `navKnob.press` | focus on a drop-down field | `ui.panel.list` | open the list (D3-SCR-073) |
| MN15 | `ui.panel.list` | `navKnob.rotateCw`, `navKnob.rotateCcw` | - | `ui.panel.list` | move the highlight, no wrap |
| MN16 | `ui.panel.list` | `navKnob.press` | - | `ui.panel.browse` | apply the highlighted choice, close the list |
| MN17 | `ui.panel.browse` | `navKnob.press` | focus on a numeric field | `ui.panel.number` | edit look (D3-SCR-074) |
| MN18 | `ui.panel.number` | `navKnob.rotateCw`, `navKnob.rotateCcw` | - | `ui.panel.number` | value one step, no wrap |
| MN19 | `ui.panel.number` | `navKnob.press` | - | `ui.panel.browse` | apply the value, end the edit |
| MN20 | `ui.panel.browse` | `navKnob.press` | focus on `Exit` | `ui.main.browse` | close the panel; the cursor returns (D3-SCR-066) |
| MN21 | `ui.panel.browse`, `ui.panel.list`, `ui.panel.number` | `press.menu` | - | `ui.main.browse` | close the panel, discarding an edit not applied; the cursor returns |
| MN22 | `ui.panel.browse` | `navKnob.press` | focus on `High Contrast` or `Full Color` | `ui.main.browse` | toggle `palette` (MN27); close the panel |
| MN23 | any `ui` state | an owner opens a dialog | - | `ui.dialog` | close a panel or edit without applying; hide the cursor |
| MN24 | `ui.dialog` | `navKnob.rotateCw`, `navKnob.rotateCcw` | the dialog has answers or buttons | `ui.dialog` | focus to the next answer or button (D3-SCR-081) |
| MN25 | `ui.dialog` | the owner closes the dialog | - | `ui.main.browse` | the cursor returns (D3-SCR-066) |
| MN26 | any `ui` state | mode entry, start of the switch-off delay | - | `ui.main.browse` | close every panel, list, edit and dialog without applying; cursor home of the new mode |
| MN27 | `palette.fullColor`, `palette.highContrast` | `High Contrast` or `Full Color` (MN22, 06 soft key) | - | the other palette | draw every element in the other palette from the next frame |
| MN28 | `palette.*` | switch-on | - | as `display.highContrast` (03) | - |

## Palettes

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-SCR-085 | Two palettes: full colour (the "Full colour" column of the table) and high contrast (the "High contrast" column). Switching (MN27) redraws every element of the main screen, the panels and dialogs from the next frame; mode, menus, cursor, values and traces stay. The palette stays through mode changes; every switch-on uses `display.highContrast` of 03 (D3-PWR-092). | MD-23 |
| D3-SCR-086 | Full colour: black background, parameter colours and the window, soft-key and menu colours of the table; the colour of each parameter is fixed at the factory colour of its parameter (the per-parameter colour setting of the configuration mode is not modelled, MD-27). NIBP is white, its factory colour. | MD-1; OQ-2084 |
| D3-SCR-087 | High contrast: white background; every text, trace, label, value, limit, separator, symbol outline and battery segment black; soft-key labels black with white text; the therapy and pacer windows white with their texts and digits black. The menu panels and dialogs, the alarm boxes and their text, the alarm status symbol and the impedance dots keep their full-colour tokens. | OQ-2082 |
| D3-SCR-088 | The brightness overlay (D3-SCR-079) applies in both palettes; at the factory level 8 the colours on the screen equal the tokens of D3-SCR-086 and D3-SCR-087. | OQ-2085 |

| Token | Used for | Full colour | High contrast | Source |
| --- | --- | --- | --- | --- |
| `background` | screen, waveform area, blocks, top and bottom rows | `#000000` | `#FFFFFF` | - |
| `separator` | separators of the regions and blocks | `#1C3A66` | `#404040` | - |
| `text` | category, date and time, status texts, prompt messages, runtime, prompt area | `#FFFFFF` | `#000000` | - |
| `focus` | cursor outline | `#FFFFFF` | `#000000` | - |
| `focusInner` | 1 px line inside the cursor outline | `#000A78` | `#FFFFFF` | - |
| `focusEditFill` | main-screen field in edit | `#0049A0` | `#000000` | OQ-2076 |
| `focusEditText` | text of a field in edit | `#FFFFFF` | `#FFFFFF` | - |
| `ecg` | ECG traces, labels, HR, dashed line | `#55E850` | `#000000` | - |
| `ecgDim` | HR limits, calibration bar and its label | `#2F842E` | `#000000` | - |
| `spo2` | pleth, SpO2 and PR | `#10E0F0` | `#000000` | - |
| `spo2Dim` | SpO2 and PR limits | `#09808A` | `#000000` | - |
| `co2` | capnogram, CO2 block | `#E2F050` | `#000000` | - |
| `co2Dim` | CO2 limits, scale lines and numbers | `#81892E` | `#000000` | - |
| `nibp` | NIBP block | `#FFFFFF` | `#000000` | - |
| `nibpDim` | NIBP limits | `#919191` | `#000000` | - |
| `heart` | heart symbol | `#D00018` | `#000000` | - |
| `marker` | pace markers, R-wave markers | `#FFFFFF` | `#000000` | - |
| `alarmOffCross` | outline of the alarm-off triangle of a block (its two strokes are `text`) | `#FF1020` | `#000000` | - |
| `alarmHighFill` | high alarm boxes | `#D2000D` | `#D2000D` | - |
| `alarmMediumFill` | medium alarm boxes, low physiological boxes | `#DDEB51` | `#DDEB51` | - |
| `alarmTechLowFill` | low technical alarm boxes | `#52A2FF` | `#52A2FF` | - |
| `alarmText` | text on alarm boxes | `#000000` | `#000000` | - |
| `alarmSymbolFill` | alarm status symbol | `#E8001A` | `#E8001A` | - |
| `alarmSymbolGlyph` | glyph of the alarm status symbol | `#FFFFFF` | `#FFFFFF` | - |
| `batteryOutline` | battery outline | `#FFFFFF` | `#000000` | - |
| `batteryFill` | battery segments | `#35C64D` | `#000000` | 03 D3-PWR-043 |
| `therapyBg` | therapy and pacer windows | `#AEE4FD` | `#FFFFFF` | - |
| `therapyEdge` | bottom edge of the windows | `#2448C8` | `#000000` | - |
| `therapyText` | prompts, pacer status | `#000000` | `#000000` | - |
| `therapyLabel` | mode label, `Energy:`, `Shocks:`, pacer labels and units | `#0F3471` | `#000000` | - |
| `energy` | energy number, CPR countdown, pacer digits | `#E17C40` | `#000000` | - |
| `energyCharged` | the energy of `energyLine` while charged (07 D3-MAN-014, 06 D3-AED-016) | `#DC505A` | `#000000` | OQ-2301 |
| `chargeBar` | fill of the charge bar (07 D3-MAN-027) | `#F08C3C` | `#000000` | - |
| `chargeTrack` | track of the charge bar | `#282830` | `#FFFFFF` | - |
| `pacerFocusFill` | focused or edited pacer field | `#DD0018` | `#000000` | 09 |
| `pacerFocusEdge` | 1 px outline on the inner edge of the focused or edited pacer field | `#F0C8D0` | `#FFFFFF` | high contrast OQ-2489 |
| `pacerFocusText` | text and digits of that field | `#FFFFFF` | `#FFFFFF` | - |
| `softKeyFill` | `default` soft-key label | `#00B3FA` | `#000000` | - |
| `softKeyText` | its text | `#03348A` | `#FFFFFF` | - |
| `softKeySyncFill` | `sync` soft-key label | `#DCF4E5` | `#000000` | - |
| `softKeySyncText` | its text | `#1E2E3A` | `#FFFFFF` | - |
| `softKeySelectedFill` | `selected` soft-key label | `#004994` | `#000000` | - |
| `softKeySelectedText` | its text | `#FFFFFF` | `#FFFFFF` | - |
| `softKeySelectedEdge` | its outline | `#FFFFFF` | `#000000` | - |
| `menuFrame` | panel frame | `#003B9B` | `#003B9B` | - |
| `menuTitleFill` | title bar | `#003B9B` | `#003B9B` | - |
| `menuTitleText` | title | `#FFFFFF` | `#FFFFFF` | - |
| `menuBody` | panel and dialog body | `#93D2F9` | `#93D2F9` | - |
| `menuItemEdge` | item outlines | `#3F6A94` | `#3F6A94` | - |
| `menuText` | item labels, values, dialog text | `#000000` | `#000000` | - |
| `menuDisabledText` | disabled items | `#6E8DA6` | `#6E8DA6` | - |
| `menuFocusFill` | focused item, highlighted list row | `#003FCE` | `#003FCE` | - |
| `menuFocusText` | its texts | `#FFFFFF` | `#FFFFFF` | - |
| `menuFocusEdge` | outline of the focused item | `#00205E` | `#00205E` | - |
| `menuEditFill` | numeric field in edit | `#FFFFFF` | `#FFFFFF` | OQ-2080 |
| `menuEditText` | its value | `#000000` | `#000000` | OQ-2080 |
| `menuRule` | rule above the footer | `#79C1ED` | `#79C1ED` | - |
| `listFill` | open drop-down list | `#FFFFFF` | `#FFFFFF` | - |
| `listText` | its rows | `#000000` | `#000000` | - |

## Typography

The device uses one condensed sans family (bold for values and therapy prompts). The simulator uses the open-licence faces bundled for MonitorB8 (Noto Sans ExtraCondensed Bold, Noto Sans Condensed Bold, Noto Sans Condensed Medium, release v2.015, SIL Open Font License 1.1, `docs/assets.md`); no new font file. Heights are cap heights (digit heights for values); em = height / 0.714, rounded. Every class is drawn with the horizontal scale of its face (column "Width scale", D3-SCR-121); the heights and ems do not change.

| ID | Type class | Used for | Font | Height (px) | em (px) | Width scale | Width | Source |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D3-SCR-089 | `valueXL` | HR in an `ecgBlock` of 110 px or more | Noto Sans ExtraCondensed Bold | 70 | 98 | 0.78 | `60`: digit advance 35 px at h 70 | - |
| D3-SCR-090 | `valueL` | HR in Monitor mode, SpO2, CO2 value, NIBP cuff pressure | Noto Sans ExtraCondensed Bold | 50 | 70 | 0.78 | HR two digits about 47 px of ink from x 579 | - |
| D3-SCR-091 | `valueM` | PR, NIBP systolic and diastolic | Noto Sans ExtraCondensed Bold | 41 | 57 | 0.78 | `120 /60` x 579 to 702 (123 px) | - |
| D3-SCR-092 | `valueS` | `awRR` and FiCO2 values, the previous NIBP values while a measurement runs | Noto Sans ExtraCondensed Bold | 26 | 36 | 0.78 |  | - |
| D3-SCR-093 | `valueXS` | NIBP mean in parentheses, `PVCs` value | Noto Sans ExtraCondensed Bold | 16 | 22 | 0.78 |  | - |
| D3-SCR-094 | `runtime` | runtime | Noto Sans ExtraCondensed Bold | 37 | 52 | 0.78 | `00:42` x 21 to 104 (84 px) | - |
| D3-SCR-095 | `energyLarge` | selected energy | Noto Sans ExtraCondensed Bold | 69 | 97 | 0.78 | `200`: digits 30 px wide, pitch 34.5, x 343 to 441 | D3-SCR-126 |
| D3-SCR-096 | `pacerValue` | pacer rate and output digits | Noto Sans ExtraCondensed Bold | 56 | 78 | 0.78 |  | - |
| D3-SCR-097 | `therapyPrompt` | therapy prompts (`Select Energy: (J)`, `Analyzing,`) | Noto Sans Condensed Bold | 27 | 38 | 1.0 |  | - |
| D3-SCR-098 | `therapyMode` | `Manual`, `AED` | Noto Sans Condensed Medium | 24 | 34 | 0.94 |  | - |
| D3-SCR-099 | `therapyInfo` | `Energy:`, `Shocks:` | Noto Sans Condensed Medium | 18 | 25 | 0.94 |  | - |
| D3-SCR-100 | `therapyInfoValue` | `200J`, shock count | Noto Sans Condensed Medium | 24 | 34 | 0.94 |  | - |
| D3-SCR-101 | `windowLabel` | `Demand Mode`, `Fixed Mode`, `Pacer Rate`, `Pacer Output`, `ppm`, `mA` | Noto Sans Condensed Medium | 14 | 20 | 0.94 |  | - |
| D3-SCR-102 | `windowStatus` | pacer status (`Pacing`) | Noto Sans Condensed Medium | 17 | 24 | 0.94 |  | - |
| D3-SCR-103 | `topLabel` | patient category, NIBP result time | Noto Sans Condensed Bold | 12 | 17 | 1.0 |  | - |
| D3-SCR-104 | `dateTime` | date and time | Noto Sans Condensed Medium | 14 | 20 | 0.94 | date and time 149 px | - |
| D3-SCR-105 | `topMessage` | alarm messages, status texts, prompt messages of the top row | Noto Sans Condensed Medium | 14 | 20 | 0.94 | `Alarm Off` 70 px | - |
| D3-SCR-106 | `waveLabel` | row labels, calibration label, CO2 scale numbers | Noto Sans Condensed Medium | 12 | 17 | 0.94 |  | - |
| D3-SCR-107 | `blockLabel` | block labels, units, limits, secondary labels (`awRR`, `Fi`, `Cuff`) | Noto Sans Condensed Medium | 12 | 17 | 0.94 |  | - |
| D3-SCR-108 | `prompt` | prompt area | Noto Sans Condensed Medium | 12 | 17 | 0.94 |  | - |
| D3-SCR-109 | `softKey` | soft-key labels | Noto Sans Condensed Medium | 14 | 20 | 0.94 | `Alarm Reset` 90 px | - |
| D3-SCR-110 | `menuTitle` | panel and dialog titles | Noto Sans Condensed Bold | 13 | 18 | 1.0 |  | - |
| D3-SCR-111 | `menuItem` | item labels, field values, footer buttons, list rows | Noto Sans Condensed Medium | 14 | 20 | 0.94 | `Contrast` 60 px | - |
| D3-SCR-112 | `dialogText` | dialog messages | Noto Sans Condensed Bold | 22 | 31 | 1.0 |  | OQ-2087 |
| D3-SCR-113 | `splashWordmark` | wordmark of the splash | Noto Sans Condensed Bold | 29 | 40 | 1.0 |  | 03 D3-PWR-011 |
| D3-SCR-114 | `shutdownText` | `System will shut down`, `Shutting down...` | Noto Sans Condensed Bold | 17 | 24 | 1.0 |  | 03 D3-PWR-020, D3-PWR-023 |
| D3-SCR-115 | `shutdownCount` | the count `10 s` | Noto Sans Condensed Bold | 26 | 36 | 1.0 |  | 03 D3-PWR-020 |
| D3-SCR-126 | `cprCountdown` | the CPR countdown `m:ss` of the AED window (06 D3-AED-018) | Noto Sans ExtraCondensed Bold | 60 | 84 | 0.73 | `1:59` about 96 px wide | OQ-2488 |
| D3-SCR-127 | `therapySubPrompt` | the second line `Charging to <E> J` of the AED charging display (06 D3-AED-017) | Noto Sans Condensed Medium | 22 | 31 | 1.08 | `Charging to 200 J` about 222 px wide | OQ-2488 |

| ID | Rule | Source |
| --- | --- | --- |
| D3-SCR-116 | Fonts (OQ-2086): only the three faces above are used on the screen; glyphs that the faces lack (the alarm symbols, the heart, the paced symbol, the alarm-off cross, chevrons, the battery) are vector drawings. All texts come from the catalogue through `t()`. The faces are drawn with the width rule of D3-SCR-121; no new font file. | `docs/assets.md`; OQ-2086 |
| D3-SCR-121 | Width rule: every text is drawn with the horizontal scale of its face about its anchor `x`: `value` 0.78, `message` 0.94, `text` 1.0; heights, baselines and anchors do not change (a left-aligned text keeps its left edge, a centred one its centre, a right-aligned one its right edge). The digit advance of the value face is 0.461 em x 0.78 = 0.36 em (about 0.50 h; digit ink about 0.42 to 0.44 h). Two classes have a scale of their own, because the bundled face is too wide or too narrow at their size: `cprCountdown` 0.73 and `therapySubPrompt` 1.08 (D3-SCR-126, D3-SCR-127, OQ-2488). A text fitted to a width is measured at its drawn width, and a clip path (D3-SCR-027, D3-SCR-052) stays unscaled. | `docs/assets.md`; OQ-2086 |

## Rendering rules

| ID | Rule | Source |
| --- | --- | --- |
| D3-SCR-117 | Sweep: in each row the write position moves from x 12 to x 524 at the row's speed and wraps to x 12; an erase gap of 8 px (`eraseGapPx`) ahead of the write position shows the background and removes the previous sweep. The sweeps of all rows are independent. | OQ-2069 |
| D3-SCR-118 | The write position is a function of the `Clock` time only: x = 12 + ((t - t0) x v) modulo 513, with v the speed in px/s and t0 the time the row was created (switch-on or the mode entry that showed it); the trace drawn up to a moment does not depend on the frame rate or on dropped frames. | OQ-2069 |
| D3-SCR-119 | A change of the screen (a label, a value, a palette, a panel) appears in the frame of the state change; no fade, slide or repaint animation is drawn. | C3-SCR-084 analogy |
| D3-SCR-120 | Device px map to stage px with the two scales of D3-SCR-003: 0.88644 stage px per logical px horizontally and 0.83765 vertically (01 D3-CTL-011). Lines, text and canvases are stretched with the surface and drawn with anti-aliasing; a canvas sizes its backing store with the larger scale, so it is sharp on both axes; nothing is snapped to physical pixels. D3-SCR-002 (px per mm, sweep speeds in px/s) is unchanged. | `docs/architecture/ui-rendering.md` |

## Timings

| What | Value | Requirement |
| --- | --- | --- |
| Sweep at 25 mm/s | 131.25 px/s (5.25 px per mm) | D3-SCR-002, D3-SCR-118 |
| Erase gap | 8 px | D3-SCR-117 |
| Date and time | changes at each whole second of the time of day | D3-SCR-023 |
| Runtime | changes at each whole second since switch-on | D3-SCR-051 |
| Flashing numerics | 05 (500 ms drawn, 500 ms not drawn) | D3-SCR-044 |
| Menu panel, dialog, cursor | no timeout | D3-SCR-066, D3-SCR-075 |
| Not Implemented notice | 3.0 s (11) | D3-SCR-052 |

## Sounds

The screen plays no tone of its own. Each knob detent or press and each key press with an effect plays `tone-key` (01 D3-CTL-025, 12), a press that shows the notice included (11 D3-OPT-008); the notice itself adds no sound.

## Configuration

This chapter has no SET rows. It reads these setup fields, defined by their owners:

| Field | Owner | Use here |
| --- | --- | --- |
| `display.highContrast` | 03 (D3-PWR-092) | palette at switch-on (D3-SCR-085, MN28) |
| `display.brightness` | 03 (D3-SET-021), 11 | brightness at switch-on (D3-SCR-079) |
| `general.dateFormat` | 03 | order of the date (D3-SCR-023) |
| `manual.monitorPara` | 07 (D3-SET-453) | auxiliary row (D3-SCR-016, D3-SCR-017) |
| `display.wave2ThreeLead` and the other wave fields | 04 (D3-SET-160..D3-SET-163) | contents of the Monitor rows (D3-SCR-014) |
| `sounds.keyVolume` | 12 (D3-SET-300) | `Key Volume` field of `Others` |

## Server interface

The screen reads no patient fact itself: values, waveforms and attachments come through 04 from the server snapshot; the date and time are the local ones of the host (D3-SET-060); every timing comes from the injected session `Clock`. It sends no device action and uses no instructor condition.

## Not implemented entry points

The soft keys `Freeze` and `Trends` of Monitor mode, a knob press on the focused date and time, and the leaves of the main menu marked Not Implemented in the table of [Main menu](#main-menu) show the Not Implemented notice: see [11-not-implemented](11-not-implemented.md).

## Names defined here

- Regions and parts in addition to the README: `trace band` (x 12..524 of a row), focus slots `leadSlot`, `gainSlot`, `filterSlot`, footer buttons `previousMenu` and `exit`.
- Palette tokens and type classes: the tables of [Palettes](#palettes) and [Typography](#typography); 06, 07, 08 and 09 use `therapyBg`, `therapyEdge`, `therapyText`, `therapyLabel`, `energy`, `energyCharged`, `chargeBar`, `chargeTrack`, `pacerFocusFill`, `pacerFocusEdge`, `pacerFocusText` and the classes `therapyPrompt`, `therapyMode`, `therapyInfo`, `therapyInfoValue`, `energyLarge`, `windowLabel`, `windowStatus`, `pacerValue`, `cprCountdown`, `therapySubPrompt`.
- Soft-key label styles `default`, `sync`, `selected`; panel item kinds button, field (drop-down, numeric), disabled.
- UI states `ui.main.browse`, `ui.main.edit`, `ui.panel.browse`, `ui.panel.list`, `ui.panel.number`, `ui.dialog`; palette states `palette.fullColor`, `palette.highContrast`; transition prefix `MN`.
- Catalogue keys: `menu.common.exit` (`Exit`), `menu.common.previousMenu` (`Previous Menu`), `softkey.freeze` (`Freeze`), `softkey.trends` (`Trends`), `menu.main.title` (`Main Menu`), `menu.main.highContrast` (`High Contrast`), `menu.main.fullColor` (`Full Color`).
