# 01 Controls, indicators and layout

Conventions. The art is a vector drawing of the front face of the modelled variant (MD-2, MD-3): from the top edge with the alarm lamp down to the base with the shell crease, the base skirt and the speaker grille, without handle, paddle tray, side connectors, therapy port, recorder and battery. Positions on the art are SVG user units ("units") of its view box (0, 0, 1000 x 830 units); screen positions are logical px of the 800 x 480 screen (MD-3). Control and indicator IDs are those of the README ("Shared vocabulary"); each is also the element ID in `layout.svg`. Statechart events: `press.<id>` and `release.<id>` for every key and soft key (`press.charge`, `release.soft2`), `navKnob.rotateCw`, `navKnob.rotateCcw`, `navKnob.press`, and `modeKnob.turn { position }` with `position` one of `manual`, `monitor`, `off`, `pacer`, `aed`. Power states (`off`, `noPower`, `starting`, `on`, `shuttingDown`) and the manual therapy access dialogs belong to [03](03-power-and-setup.md); the focus order, the focus highlight, menus and dialogs to [02](02-screen.md); the alarm lamp colours and the Alarm Pause key behaviour to [05](05-alarms.md); the Shock key light timing to [07](07-manual-therapy.md); tones to [12](12-messages-and-sounds.md). "NI" is the Not Implemented notice (MD-18, [11](11-not-implemented.md)). Screen texts are in backticks with their exact casing.

## Front face as drawn

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-CTL-001 | The art shows nine element groups, drawn in this order: (1) `housing`: the light shell, its crease, the base skirt, the speaker grille and the one dark field that encloses the glass, the controls under it and the therapy column (D3-CTL-008, D3-CTL-009); (2) the alarm lamp lens at the top centre of the bezel, flush with its top edge; (3) the screen module with the glass and its bevel (D3-CTL-016); (4) two small keys stacked at the left edge of the glass on a light tab of the housing (`lead` above `gain`, D3-CTL-015); (5) the status window under the glass at the left with four indicators; (6) three soft keys under the glass at the right, each with a thin tick line up to its label; (7) the key row `NIBP`, `Alarm Pause`, `Event`, `Menu` as pill keys in a recessed strip; (8) the navigation knob right of the key row in its round recess; (9) the therapy column at the right, inside the dark field, with three tiles: mode knob with its labels and the energy keys, `2 Charge`, `3 Shock`. | MD-2 |
| D3-CTL-002 | Not drawn: carry handle, paddle tray and external paddles, microphone, side connectors, therapy port, recorder, battery (the bezel at the top and the area between the field and the crease stay plain). The speaker grille, the shell crease and the base skirt are drawn (D3-CTL-009). The silhouette at the top is unchanged: no handle, no tray, view box 1000 x 830. | MD-3; MD-9; `docs/standards/naming-and-legal.md` |
| D3-CTL-003 | Colours of the art: housing off-white light grey `#D3D6D8`; recessed front panel dark slate blue-grey `#475769`; key strip and navigation knob recess `#46576A`; left keys `#A5BCCE` on a tab in the housing colour; key-row and soft-key caps `#99B4C6`; Alarm Pause cap `#BCC5CA` with a 2-unit rim `#D9BBA6` (no separate ring); navigation knob `#97B5C5` with its dial `#A9C2D0`; status window near-black `#1E2328`; tile 1 with a light zone and a light strip under the band (both `#DDE1E3`) and a blue band and block `#4B9AF6`; mode knob cap `#6F95A8` with a bar `#9DBFCC` and an orange dot `#F28C28` on a ring `#E8ECEE`; energy keys `#9DB6CA` in a `#E8ECEE` double pill; Charge face `#DCDB6E` in a `#E8ECEE` bezel; Shock face `#EE6C1B` in a `#E8ECEE` ring; soft-key ticks `#CFDBE6`; the therapy column framed in white with tiles 2 and 3 in the panel colour. | OQ-2030 |
| D3-CTL-004 | Labels of the art, as glyph outlines (regular weight: Noto Sans Condensed Medium, scaled horizontally, see "Art geometry" below): above the key row `NIBP`, `Alarm Pause`, `Event`, `Menu` (white, centred over their caps at y 557); on tile 1 `Monitor`, `Off`, `Pacer` dark `#26313C` on the light zone without pills, `AED` white at the right end of the blue band, a thin white `1` about 50 high and `Manual` over `Defib` (two horizontal lines, white, cap 12, left x 700, baselines 268 and 290) on the blue block at the left, five orange detent marks on the ring of the mode knob; under the knob `Energy Select` (white, cap 13, about 112 wide, centred at 848, 285) with the thin dark signs `-` and `+` (16 x 2.5 bars) on the energy keys; a thin white `2` and `3` (cap 45) with `Charge` and `Shock` (cap 14) left of their keys. | - |
| D3-CTL-005 | Key symbols of the art, line drawings: lead key a small `I II` glyph, gain key a square-pulse glyph, NIBP key a cuff glyph, Alarm Pause key a crossed bell in a triangle, Event key an arrow to a bar, Menu key a small rectangle, each soft key a `^` chevron 16 units wide (stroke 3), Shock key a black lightning bolt scaled to the 37-unit face (about 15 x 36, centred on 854, 574). Each symbol is centred on its cap within 1 unit. | - |
| D3-CTL-006 | The art draws every indicator unlit, the glass black and the mode knob at `off`: a white ring r 69 (`#E8ECEE`) with the five orange detent marks (r 62 to 70, stroke 5), a cap r 59 (`#6F95A8`, edge `#557A8C` 2) and a raised bar 22 wide across the whole cap (from -57 to +57 along the pointing axis, rx 11, `#9DBFCC`) with an orange dot r 4 (`#F28C28`) at 46 units from the centre on the pointing end (bar vertical, dot at 12 o'clock). The device view draws the cap, the bar and the dot (`data-part` `cap`, `bar`, `dot`) rotated about 810, 185 by the angle of the current position and every lit indicator over its element (D3-CTL-070 to D3-CTL-076); a change of the state shows in the same frame; colours are tokens of the device theme. | C3-CTL-055 analogy; OQ-2040 |
| D3-CTL-007 | The high-contrast mode (02) changes only the screen: the art, the knob and every indicator look the same in both palettes. | MD-23 |
| D3-CTL-008 | Front structure ("Art geometry" below): the dark field `#front-panel` (x 52, y 65, w 896, h 594, rx 15, `#475769`, edge `#39475A` 2) is one rectangle drawn under the therapy column; the bezels left and right of it are 52 units each (the field is centred on x 500 within 1 unit). The white `#therapy-frame` (x 689, y 88, w 245, h 557, rx 12) lies inside the field, 14 units from its right edge, 23 below its top and 14 above its bottom. The three tiles `#tile-mode` (h 286), `#tile-charge` (h 114) and `#tile-shock` (h 124) are 235 units wide at x 694, rx 10, in the field colour; tile 3 is taller than tile 2. The black glass `#glass-body` (x 114, y 104, w 555, h 309, rx 4) leaves 20 units of the field between its right edge (669) and the frame (689). Each value within 1 unit. | - |
| D3-CTL-009 | Lower housing: `#housing-body` is the upper shell, x 0..1000, y 0..745, top corners r 18, lower corners r 25 (OQ-2484); the crease `#housing-crease`, y 728..745 with the same lower corners, is shaded from the housing colour at its top to the darkest `#9C9DA2` at y 740 (one linear gradient, no filter); the `#base-skirt` (x 25..975, y 745..830, lower corners r 12, `#BBBCC1`) hangs below it; six horizontal slots `#grille-slot-1` to `#grille-slot-6` (`#55585D`), each 4 units high with fully rounded ends, centred on y 746.5, 753.5, 760.5, 767.5, 774.5 and 781.5, each as long as the chord of the stadium x 690..836, y 742..785 (end radius 21.5) at its centre y, form the speaker grille; the dark field ends at y 659. The group `housing` holds exactly the shell, the crease, the skirt, the six slots and the field. | OQ-2484 |

## Layout (`layout.svg`)

Element IDs and geometry in art units (view box 0, 0, 1000 x 830). The art draws every control centred in its element (D3-CTL-010 names the one exception).

| Element ID | Shape | Geometry (units) | What it is |
| --- | --- | --- | --- |
| `screen` | rect | x 119, y 104, w 545, h 309 | screen area of the glass, 800 x 480 px, 1.764 : 1 |
| `alarmLamp` | rect | x 428, y 0, w 144, h 29 | alarm lamp lens, indicator |
| `lead` | rect | x 24, y 111, w 56, h 44 | Lead Select key |
| `gain` | rect | x 24, y 181, w 56, h 44 | gain key |
| `ledAc` | rect | x 145, y 469, w 26, h 30 | AC power indicator |
| `ledBattery` | rect | x 188, y 469, w 26, h 30 | battery indicator |
| `ledService` | rect | x 225, y 469, w 26, h 30 | status indicator, red cross |
| `ledOk` | rect | x 266, y 469, w 26, h 30 | status indicator, green tick |
| `soft1` | ellipse | cx 470, cy 485, rx 23.5, ry 23.5 | soft key 1 (left) |
| `soft2` | ellipse | cx 550, cy 485, rx 23.5, ry 23.5 | soft key 2 |
| `soft3` | ellipse | cx 630, cy 485, rx 23.5, ry 23.5 | soft key 3 (right) |
| `nibp` | rect | x 133, y 569, w 70, h 34 | NIBP key |
| `alarmPause` | rect | x 235, y 569, w 70, h 34 | Alarm Pause key (with its backlight) |
| `event` | rect | x 335, y 569, w 70, h 34 | Event key |
| `menu` | rect | x 436, y 569, w 70, h 34 | Menu key |
| `navKnob` | ellipse | cx 590, cy 587, rx 46.5, ry 46.5 | navigation knob (rotate and press) |
| `modeKnob` | ellipse | cx 810, cy 185, rx 59, ry 59 | mode knob body (rotate gestures) |
| `modeKnobManual` | rect | x 694, y 173, w 57, h 129 | label `1 Manual Defib`, position `manual` |
| `modeKnobMonitor` | rect | x 697, y 103, w 70, h 26 | label `Monitor`, position `monitor` |
| `modeKnobOff` | rect | x 792, y 91, w 40, h 26 | label `Off`, position `off` |
| `modeKnobPacer` | rect | x 875, y 101, w 54, h 26 | label `Pacer`, position `pacer` |
| `modeKnobAed` | rect | x 885, y 177, w 44, h 28 | label `AED`, position `aed` |
| `energyDown` | rect | x 796, y 309, w 52, h 46 | energy key `-` |
| `energyUp` | rect | x 856, y 309, w 48, h 46 | energy key `+` |
| `charge` | rect | x 810, y 405, w 84, h 84 | Charge key |
| `shock` | ellipse | cx 854, cy 574, rx 46, ry 46 | Shock key (with its light) |

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-CTL-010 | `devices/monitor-d3/assets/layout.svg` contains exactly the elements of the table above with that geometry (each value within 0.5 unit); the art draws each control and indicator centred in its element within 2 units, except `modeKnobManual`: its hotspot is the part of the blue block that lies left of the knob cap, and the drawn block is wider (694 to 775). Each soft key lies within 4 units of the centre of its on-screen label slot (D3-SCR-053 mapped with the per-axis scale of D3-SCR-003). The four key-row caps and the navigation knob lie on one axis (cap centres y 586, knob centre y 587 within 1 unit). No position-label element contains a point of the knob cap disc (r 59 around 810, 185), so a click on the cap never turns to a label. The overlay geometry of the view (the knob cap centre and the Shock key centre) equals the centres of `modeKnob` and `shock`. | OQ-2030 |
| D3-CTL-011 | Stage fit: the view box of `layout.svg` is the whole art (0, 0, 1000 x 830 units). The view box is the stage: `layout.config.json` maps it onto `"stage": { "x": 0, "y": 0, "width": 1301.20 }` with `"centredInWidth": 1920` (height 1080 from the view box, 1.3012 stage px per unit) and `manifest.stage` is that 1301.20 x 1080 (ADR 0026). The `screen` element then measures 709.15 x 402.07 stage px at x 155.24, y 135.32, so 1 logical px = 0.88644 stage px horizontally (0.68125 units) and 0.83765 stage px vertically (0.64375 units), a ratio of 1.0583 (D3-SCR-003). | MD-3; `docs/architecture/device-sdk.md` "Layout codegen" |
| D3-CTL-012 | `devices/monitor-d3/layout.config.json` declares exactly the element IDs of the table (image element `image1`); the `devLayoutEntries` entry names `screen` as the screen element with the logical `screenSurface` 800 x 480 and `screenFit: "fill"`, so the layout developer page fills `screen` with the test pattern without a letterbox; `pnpm layout:check` passes and every element lies inside the stage. | `docs/architecture/device-sdk.md` layout codegen |
| D3-CTL-013 | The indicator elements `alarmLamp`, `ledAc`, `ledBattery`, `ledService` and `ledOk` never take pointer input. The lights `shockLight`, `alarmPauseLight` and `keyBacklight` have no element of their own: they are drawn on the elements of their keys, which keep taking pointer input. | C3-CTL-055 analogy |
| D3-CTL-014 | Every control element has an accessible name from the catalogue key `device.monitorD3.frontPanel.<element id>` (English: `Lead Select`, `Gain`, `NIBP`, `Alarm Pause`, `Event`, `Menu`, `Navigation knob`, `Mode Select knob`, `Manual Defib`, `Monitor`, `Off`, `Pacer`, `AED`, `Energy down`, `Energy up`, `Charge`, `Shock`, `Soft key 1` to `Soft key 3`). | README "Messages and catalogue keys" |
| D3-CTL-015 | Surrounds of the controls ("Art geometry" below): the key strip `#key-strip` (x 111, y 538, w 419, h 87, rx 10, darker 1.5-unit top edge `#39475A`) and the round recess `#nav-knob-recess` of the navigation knob (r 60 around 590, 587) join; the left-key tab `#left-key-tab` (x 0..90, y 105..229, right corners r 12) carries `lead` and `gain`; the energy surround `#energy-surround` (x 788, y 301, w 119, h 62, rx 31) holds the two energy keys; the Charge key sits in a bezel `#key-charge-bezel` (x 810, y 405, w 84, h 84, rx 10) with its face `#key-charge` inset by 5; the Shock key in a ring `#key-shock-ring` (r 46) with its face `#key-shock` (r 37) around 854, 574; the knob ring `#mode-knob-ring` (r 69 around 810, 185); tile 1 has the light zone `#tile-mode-light` (694..929 x 93..173, top corners r 10), the band `#tile-mode-band` (694..929 x 173..229), the blue block `#label-manual-block` (694..775 x 173..302, bottom right corner r 6) and the light strip `#tile-mode-strip` (775..929 x 229..244, `#DDE1E3` like the light zone). Each value within 1 unit. | - |
| D3-CTL-016 | Screen module and soft-key ticks: `#screen-module` (x 95, y 85, w 585, h 427, rx 12, no fill, edge `#39475A` 1) with a lighter lower edge `#screen-module-edge` (1.5 units, `#5E6E80`, along y 511); `#glass-bevel` (x 107, y 89, w 569, h 331, rx 8, `#39475A`) under the glass, 15 units above it and 7 at the sides and below; each soft-key tick `#softN-tick` is a vertical line at the key centre x from y 423 (10 below the glass) to y 453, stroke 3, round caps, `#CFDBE6`. Each value within 1 unit. | - |

## Art geometry (`device-front.svg`)

Parts of the art that D3-CTL-008, D3-CTL-009, D3-CTL-015 and D3-CTL-016 fix, in art units (view box 0, 0, 1000 x 830). The art of a part keeps its element ID; each value is within 1 unit (the crease and the skirt within 2).

| Part (art id) | Geometry (units) |
| --- | --- |
| field `#front-panel` | x 52, y 65, w 896, h 594, rx 15, fill `#475769`, edge `#39475A` 2; bezels 52 : 52 |
| `#therapy-frame` | x 689, y 88, w 245, h 557, rx 12, white |
| `#tile-mode` | x 694, y 93, w 235, h 286, rx 10 |
| `#tile-charge` | x 694, y 390, w 235, h 114, rx 10 |
| `#tile-shock` | x 694, y 516, w 235, h 124, rx 10 |
| `#glass-body` | x 114, y 104, w 555, h 309, rx 4, black, edge `#2A3541` 2 |
| gap glass to frame | 20 (669 to 689) |
| `#housing-body` (upper shell) | 0..1000 x 0..745, top corners r 18, lower corners r 25, `#D3D6D8` |
| `#housing-crease` | band y 728..745, gradient to `#9C9DA2` at y 740 |
| `#base-skirt` | x 25..975, y 745..830, lower corners r 12, `#BBBCC1` |
| `#grille-slot-1` to `#grille-slot-6` | h 4, round ends, centres y 746.5 + 7 n (n = 0..5), chords of the stadium 690..836 x 742..785 |
| `#alarm-lamp-lens`, `LAMP_LENS_PATH` | path `M428 0L572 0L572 23Q572 29 566 29L434 29Q428 29 428 23Z`, `#E6E8E9`, edge `#BFC5C9` 2 |
| `#screen-module`, `#screen-module-edge`, `#glass-bevel` | rect 95, 85, 585, 427, rx 12, no fill, edge `#39475A` 1; lower edge 1.5 units `#5E6E80` along y 511; bevel 107, 89, 569, 331, rx 8, `#39475A` |
| `#left-key-tab` | path 0..90 x 105..229, right corners r 12, `#D3D6D8`, edge `#B9BEC2` 1 |
| `#key-lead`, `#key-gain`, glyphs | rects as the layout rows, rx 9, `#A5BCCE`; `glyph-lead` and `glyph-gain` centred on 52, 133 and 52, 203 |
| `#status-window-body` and glyphs | x 136, y 465, w 167, h 39, rx 6, `#1E2328`; the four glyphs, left to right: `#glyph-ac` x 150..166 around y 484, `#glyph-battery` x 189..212, y 478..490, `#glyph-service` x 231..245, y 477..491, `#glyph-ok` x 271..288, y 478..490; stroke `#7C8791` 2.5 |
| `STATUS_BARS`, cross, tick (`geometry.ts`) | `ledAc` 148, 494, 20 x 4; `ledBattery` 189, 494, 24 x 4; cross `M231 477L245 491M245 477L231 491`; tick `M271 484L277 490L288 478` |
| `#key-soft1` .. `#key-soft3`, chevrons | r 23.5 at 470/550/630, 485, `#99B4C6`; chevrons 16 wide, stroke 3, centred |
| `#soft1-tick` .. `#soft3-tick` | x = key centre, y 423..453, stroke 3, round caps, `#CFDBE6` |
| `#key-strip`, `#key-strip-edge` | rect 111, 538, 419, 87, rx 10, `#46576A`; top edge line 1.5 units `#39475A` |
| `#key-nibp`, `#key-alarm-pause`, `#key-event`, `#key-menu`, `KEY_ROW` | pills as the layout rows, rx 17; symbols centred on the caps at 168/270/370/471, 586 |
| `label-nibp` .. `label-menu` | centred on the cap centre x, vertical centre y 557 |
| `#key-alarm-pause` (no `#alarm-pause-ring`) | cap `#BCC5CA`, rim stroke `#D9BBA6` 2 |
| `#nav-knob-recess`, `#nav-knob-body`, `#nav-knob-dial` | recess r 60, `#46576A`; body r 46.5, `#97B5C5`, edge `#6F8D9E` 2; dial r 28, `#A9C2D0`; all around 590, 587 |
| tile 1 zones | `#tile-mode-light`, `#tile-mode-band`, `#label-manual-block`, `#tile-mode-strip` as in D3-CTL-015 |
| `label-monitor`, `label-off`, `label-pacer` | `#26313C`, Medium, cap 13, centred on 731, 115 / 811, 103 / 902, 113 |
| `label-aed`, `label-1` | `AED` white, cap 13, centred on 907, 191; `1` white, cap 50, centred on 714, 205 |
| `label-manual-defib` (one path, `data-text` `Manual Defib`) | white, cap 12, two lines, left edge x 700, baselines 268 and 290 |
| `#mode-knob-ring`, detents | disc r 69, `#E8ECEE`, around 810, 185 under the cap; detents r 62..70 at 270/315/0/45/90 degrees, stroke 5, `#F28C28`; no detent touches a label |
| `#mode-knob-cap`, `#mode-knob-bar`, `#mode-knob-dot` | cap r 59 `#6F95A8` edge `#557A8C` 2; bar x 799, y 128, w 22, h 114, rx 11, `#9DBFCC`; dot r 4 at 810, 139, `#F28C28` |
| `MODE_KNOB`, `KnobCap.tsx`, `FRONT_THEME` | cap, bar, dot as in the art, rotated by the angle of the position; tokens `knobCap`, `knobCapEdge`, `knobBar`, `knobDot` |
| `#energy-surround`, `#key-energy-down`, `#key-energy-up` | surround rect 788, 301, 119, 62, rx 31, `#E8ECEE`; keys as their elements, outer ends rounded r 23, inner corners r 4, `#9DB6CA` |
| `label-minus`, `label-plus`, `label-energy-select` | bars 16 x 2.5 and two crossed bars 16 x 2.5, `#26313C`, centred on 822, 332 and 880, 332; `Energy Select` white, cap 13, width 112, centred 848, 285 |
| `#key-charge-bezel`, `#key-charge` | bezel 810, 405, 84, 84, rx 10, `#E8ECEE`; face 815, 410, 74, 74, rx 7, `#DCDB6E`, edge `#BCBA52` 1 |
| `label-2`, `label-charge` | white; `2` cap 45, x 704..725, baseline 471; `Charge` cap 14, left x 739, width 58, baseline 467 |
| `#key-shock-ring`, `#key-shock`, `#glyph-shock` | ring r 46 `#E8ECEE`; face r 37 `#EE6C1B`, edge `#C45812` 2; bolt about 15 x 36, black, centred on 854, 574 |
| `label-3`, `label-shock` | white; `3` cap 45, x 704..725, baseline 600; `Shock` cap 14, left x 740, width 47, baseline 598 |
| `SHOCK_KEY` (`geometry.ts`) | cap 854, 574, r 37, edge 2; ring r 48, width 4; the bolt path of the art |

The labels of the regular weight are Noto Sans Condensed Medium laid out at the cap height and scaled horizontally (factor 1.0 to 1.25); the art has no new font.

## Keys and soft keys

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-CTL-020 | The device host delivers `press.<id>` and `release.<id>` as separate events for every key and soft key; a click is never delivered as one event, because the Shock key is held in synchronised cardioversion (08) and the `4:1` soft key is held while pacing (09). | C3-CTL-053 analogy |
| D3-CTL-021 | A key acts at the press (key down). The release has no effect, except where a chapter defines a held key (Shock in sync, 08; `4:1`, 09). No key of the device has a function of its own for a long press. | OQ-2031 |
| D3-CTL-022 | Each soft key `soft1`, `soft2`, `soft3` runs the function of the label shown above it in the soft-key label slot of the same number (02); the label set depends on the mode and the state (02, 05, 06, 07, 08, 09). A soft key whose label is blank is inactive. | - |
| D3-CTL-023 | An input that is inactive in the current mode or state does nothing at all: no tone, no notice, no indicator change, no change of the open menu or of the focus. | MD-18 |
| D3-CTL-024 | In the power states `off`, `noPower`, `starting` and `shuttingDown` every key, every soft key and the navigation knob have no effect; only the mode knob acts (03). From the moment the main screen appears at switch-on (03) the controls act as this chapter and the mode chapters define, also during the lamp test. | OQ-2031 |
| D3-CTL-025 | Key tone: each press of a key or a soft key that has an effect, and each detent or press of the navigation knob that has an effect, plays `tone-key` once at the key volume (`sounds.keyVolume`, 12; factory value 2 of 0-10). Volume 0 plays nothing. | MD-21 |
| D3-CTL-026 | Exceptions to the key tone: a press of the Shock key plays no key tone (the delivered shock has no tone of its own; the charge-done tone stops, 07) and a turn of the mode knob plays no key tone. A press that only shows the NI notice is a press with an effect and plays `tone-key` once (11 D3-OPT-008, 12 D3-SND-004); the notice itself adds no sound. | MD-21; OQ-2032; OQ-2350 |

### Left keys and key row

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-CTL-030 | `lead` selects the next lead of the first ECG waveform (sequence and labels in 04) in Monitor, Manual Defib and Pacer mode; it is inactive in AED mode. | - |
| D3-CTL-031 | `gain` changes the size of the first ECG waveform (steps in 04) in every mode, AED included. | - |
| D3-CTL-032 | `nibp` starts a NIBP measurement when none runs and stops the running one (04, MD-25) in Monitor, Manual Defib and Pacer mode; it is inactive in AED mode. | - |
| D3-CTL-033 | `alarmPause` pauses, reactivates or switches off the alarms as 05 defines, in Monitor, Manual Defib and Pacer mode; it is inactive in AED mode. | - |
| D3-CTL-034 | `menu` with no menu and no dialog open opens the main menu (02); with a menu open it closes that menu; in Monitor, Manual Defib and Pacer mode. It is inactive in AED mode. | - |
| D3-CTL-035 | `event` marks events as the section "Event key and event marking" defines, in every mode. | - |
| D3-CTL-036 | With a dialog open (manual therapy access 03, sync confirmation 08, others of 02), the dialog's chapter defines what `menu` and `event` do; where it defines nothing, each closes the dialog as its `Cancel` would. | OQ-2038 |

### Therapy keys

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-CTL-040 | `energyDown` and `energyUp` step the selected energy through the list of MD-10 in Manual Defib mode (07); in Monitor, AED and Pacer mode they are inactive. | MD-10 |
| D3-CTL-041 | `charge` charges the defibrillator to the selected energy in Manual Defib mode (07). It is inactive in Monitor, Pacer and AED mode; in AED mode the device charges by itself (06 D3-AED-098). | OQ-2039; OQ-2270 |
| D3-CTL-042 | `shock` delivers the stored charge in Manual Defib mode (07; held in sync, 08) and in AED mode (06) while the device is charged; in every other state it is inactive. | - |

## Navigation knob

### Knob on a pointer device

| Gesture | Meaning | Req |
| --- | --- | --- |
| Mouse wheel over `navKnob` (one detent per wheel event, wheel down = clockwise) or a drag around its centre (one detent per 30 degrees, clockwise = `Cw`) | `navKnob.rotateCw`, `navKnob.rotateCcw` | D3-CTL-050 |
| Click or tap on `navKnob` | `navKnob.press` | D3-CTL-051 |
| Keyboard while the device stage has focus: Arrow Down or Right = clockwise, Arrow Up or Left = counter-clockwise, Enter or Space = knob press | accessibility and testing | D3-CTL-052 |

### Focus and confirm model

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-CTL-053 | The navigation knob turns both ways in detents and can be pressed. With no field in edit, one detent moves the focus (the cursor) to the next focusable element of the current context (clockwise) or to the previous one (counter-clockwise), in the focus order of 02. | OQ-2033 |
| D3-CTL-054 | A knob press on the focused element selects it: a menu item opens its submenu or runs its function, a parameter block opens its setup menu, a field (patient category, lead label, list, value) enters edit. In edit a detent changes the value (clockwise = next value of the list or larger number) and a press confirms it and leaves edit. | OQ-2033 |
| D3-CTL-055 | Contexts: no menu and no dialog open = the focusable elements of the main screen of the current mode (02 and the mode chapters list them); a menu open = only the items of that menu; a dialog open = only the elements of that dialog. | 02 |
| D3-CTL-056 | At the last element of the focus order a clockwise detent moves to the first and at the first a counter-clockwise detent moves to the last. A value in edit stops at the ends of its range unless its chapter defines wrapping. | OQ-2033 |
| D3-CTL-057 | Every detent is processed in order; there is no acceleration. | C3-CTL-041 analogy |

## Mode knob

The mode knob is the only power control and the mode selector (MD-4). Its five positions in clockwise order, with the angle of the pointer (0 degrees = 12 o'clock): `manual` 270, `monitor` 315, `off` 0, `pacer` 45, `aed` 90.

| Gesture | Meaning | Req |
| --- | --- | --- |
| Click or tap on a position label (`modeKnobManual`, `modeKnobMonitor`, `modeKnobOff`, `modeKnobPacer`, `modeKnobAed`) | `modeKnob.turn` to that position | D3-CTL-060 |
| Mouse wheel over `modeKnob` (one detent per wheel event, wheel down = clockwise) or a drag around its centre (one detent per 45 degrees) | `modeKnob.turn` to the neighbouring position | D3-CTL-061 |
| Keyboard on the focused `modeKnob` hotspot: Arrow Right or Down = one detent clockwise, Arrow Left or Up = one detent counter-clockwise; Enter or Space on a focused label hotspot = turn to that position | accessibility and testing | D3-CTL-062 |

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-CTL-063 | A turn to a label moves the knob straight to that position: the positions in between are passed without effect (also `off`). A rotate gesture moves the knob one detent, and that position takes effect. A rotate beyond `manual` (counter-clockwise) or beyond `aed` (clockwise) does nothing: the other positions of the encoder are mechanically blocked. | MD-4; OQ-2002 |
| D3-CTL-064 | A click on the knob body has no effect (the knob cannot be pressed). A turn to the position the knob already has does nothing. | OQ-2034 |
| D3-CTL-065 | The knob acts in every power state, also without power: the position is a device-side fact that changes at once and is kept; what the new position does follows 03 (switch-on, switch-off delay, restart) and the mode chapters (mode change). | - |
| D3-CTL-066 | While the device is on, a turn from one mode position to another leaves the old mode and enters the new one as the mode chapters define (MD-11 for a stored charge; pacing stops with `pacingChanged { on: false }` sent before any action of the new mode, 09 D3-PAC-007 and D3-PAC-055; the manual therapy access of 03 for `manual` and `pacer`). An open menu, an open dialog and a field in edit close without confirming, and the cursor goes to the cursor home of the new mode (02 D3-SCR-062). | OQ-2035; OQ-2075 |
| D3-CTL-067 | The view draws the knob cap with its bar and dot at the angle of the current position at once (no animation), rotated about 810, 185. | OQ-2034 |

## Indicators and key lights

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-CTL-070 | `alarmLamp`: unlit, the lens is drawn off-white (`#E6E8E9`) as the path `LAMP_LENS_PATH` (x 428..572, y 0..29, square top corners flush with the housing top, bottom corners r 6, centred on x 500 within 1 unit). Lit, the lens is tinted over the same outline with the colour 05 or 03 gives (red or yellow, 70 % opacity) and follows their flashing; 05 decides the colour and the flashing from the alarms, 03 the lamp test at start-up. | - |
| D3-CTL-071 | Status window `#status-window-body` (x 136, y 465, w 167, h 39, rx 6; its centre y 484.5 equals the soft-key centre y within 1 unit): each indicator is a small grey line glyph on the near-black window (`~` for `ledAc`, a battery outline for `ledBattery`, a cross for `ledService`, a tick for `ledOk`). Lit: `ledAc` shows a green bar under its glyph (x 148, y 494, 20 x 4), `ledBattery` a green or amber bar under its glyph (x 189, y 494, 24 x 4), `ledService` its cross in red, `ledOk` its tick in green. When each one is lit: 03. | OQ-2040 |
| D3-CTL-072 | Lit colours (theme tokens): green `#3CD25A`, amber `#F0A020`, red `#E0201C`; a flashing `ledService` alternates red and unlit as 03 defines. | OQ-2040 |
| D3-CTL-073 | `shockLight`: while 07 (or 06, 08) says the Shock key flashes, the Shock key face (r 37 around 854, 574) is drawn brightened (`#FF9A4D`) with a light ring (`#FFB070`, r 48, width 4, just outside the white ring) in the lit phases of the flashing and in its art colour in the dark phases; otherwise in its art colour. The white ring is always visible. | OQ-2040 |
| D3-CTL-074 | `alarmPauseLight`: unlit, the Alarm Pause key cap is `#BCC5CA` with a 2-unit peach rim `#D9BBA6`; while 05 says alarms are paused or off the cap is drawn lit red (`#F0607A`) and the rim stays (OQ-2040). | - |
| D3-CTL-075 | `keyBacklight`: in Monitor, Manual Defib and Pacer mode the symbols of the keys `nibp`, `alarmPause`, `event` and `menu` are drawn backlit (white `#FFFFFF`); in AED mode and in the power states `off`, `noPower`, `starting` and `shuttingDown` they are drawn unlit (dark grey `#5A6670`). `alarmPauseLight` is drawn over the backlight. | OQ-2036 |
| D3-CTL-076 | `lead`, `gain`, the soft keys, the navigation knob, the energy keys and the Charge key have no light. | - |

## Event key and event marking

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-EVT-001 | In Monitor, Manual Defib and Pacer mode, with no menu and no dialog open, `event` opens the `Mark Event` menu (a menu panel of 02) with the focus on its first item. | - |
| D3-EVT-002 | With any menu open (the `Mark Event` menu included), `event` closes that menu and does not open the `Mark Event` menu. With a dialog open, D3-CTL-036 applies. | - |
| D3-EVT-003 | The `Mark Event` menu holds, in this order, one item per event `A Generic`, `B Adrenalin`, `C Lidocaine`, `D Atropine`, `E Nitroglycerin`, `F Morphine`, and `Exit`. The custom events G and H are not offered (MD-19). | MD-19; OQ-2009; OQ-2037 |
| D3-EVT-004 | Selecting an event item (knob press) marks that event: the menu closes, the device sends `eventMarked { eventKey, at }` with `at` = the session time of the press, and the prompt area shows the mark (D3-EVT-008). | MD-19; OQ-2037 |
| D3-EVT-005 | `Exit` closes the `Mark Event` menu without marking anything and without an action. | - |
| D3-EVT-006 | In AED mode `event` marks event A `Generic` at once, without a menu, with the effects of D3-EVT-004 (`eventKey` `generic`), in every state of the AED mode (analysing, charging, charged, CPR). | MD-19 |
| D3-EVT-007 | `eventKey` per event: A `generic`, B `adrenalin`, C `lidocaine`, D `atropine`, E `nitroglycerin`, F `morphine` (the lower-case English factory names). The key never depends on the screen language. | MD-19 |
| D3-EVT-008 | The prompt area (`promptArea`, 02) shows the event name and the time of the mark, `<name> <hh:mm:ss>` (for example `Generic 14:23:55`), the local time of day (D3-SET-060) in 24 h format; the name is translated with the screen language (`msg.eventGeneric`, `msg.eventAdrenalin`, `msg.eventLidocaine`, `msg.eventAtropine`, `msg.eventNitroglycerin`, `msg.eventMorphine`). | OQ-2037 |
| D3-EVT-009 | The mark text shows for 5 s from the mark and then disappears; a new mark replaces it and restarts the 5 s. Which text the prompt area shows when the mark, the NI notice and the prompts of 04 overlap is the precedence rule of 12 (D3-MSG-004): the notice above the mark, the mark above the prompts of 04. | MD-18; OQ-2037; OQ-2381 |
| D3-EVT-010 | Marking an event has no other effect: no tone besides the key tone, no alarm, no change of mode, therapy or settings; marks are not listed on the device (event review is NI, 11). | MD-27 |
| D3-EVT-011 | Every mark sends exactly one `eventMarked`; there is no limit on the number of marks in a mission. A switch-on starts a mission without marks (MD-6). | MD-6; MD-19 |
| D3-EVT-012 | `event` has no effect in the power states `off`, `noPower`, `starting` and `shuttingDown` (D3-CTL-024). | - |

### `Mark Event` menu

| Item              | Function               | Event key       |
| ----------------- | ---------------------- | --------------- |
| `A Generic`       | marks event A, closes  | `generic`       |
| `B Adrenalin`     | marks event B, closes  | `adrenalin`     |
| `C Lidocaine`     | marks event C, closes  | `lidocaine`     |
| `D Atropine`      | marks event D, closes  | `atropine`      |
| `E Nitroglycerin` | marks event E, closes  | `nitroglycerin` |
| `F Morphine`      | marks event F, closes  | `morphine`      |
| `Exit`            | closes, nothing marked | -               |

Title `Mark Event` (catalogue `menu.markEvent.title`); items `menu.markEvent.a` to `menu.markEvent.f` and `menu.markEvent.exit`.

## Control matrix

One row per input, one column per state. "Mode chapter" means the matrix or the requirements of that mode's chapter, which win where a cell here is shorter. "Menu" = a menu open in that mode; "dialog" = a dialog open (D3-CTL-036). NI = Not Implemented notice (11).

| Input | `off`, `noPower` | `starting` | Monitor | Manual Defib | AED | Pacer | `shuttingDown` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Mode knob turn | switch-on or position kept (03) | start mode or abort (03) | mode change or switch-off delay (03) | mode change or switch-off delay (03) | mode change or switch-off delay (03) | mode change or switch-off delay (03) | cancel into the new mode, or kept (03) |
| `navKnob` rotate | no effect | no effect | focus or value (D3-CTL-053, -054) | focus or value (mode chapter 07) | focus or value (mode chapter 06) | focus or value (mode chapter 09) | no effect |
| `navKnob` press | no effect | no effect | select or confirm (D3-CTL-054) | select or confirm | select or confirm (06) | select or confirm (09) | no effect |
| `lead` | no effect | no effect | next lead (04) | next lead (04) | inactive | next lead (04) | no effect |
| `gain` | no effect | no effect | next size (04) | next size (04) | next size (04) | next size (04) | no effect |
| `nibp` | no effect | no effect | start or stop NIBP (04) | start or stop NIBP (04) | inactive | start or stop NIBP (04) | no effect |
| `alarmPause` | no effect | no effect | pause, reactivate, alarm off (05) | pause, reactivate, alarm off (05) | inactive | pause, reactivate, alarm off (05) | no effect |
| `event` | no effect | no effect | `Mark Event` menu, or closes a menu | `Mark Event` menu, or closes a menu | marks `Generic` at once | `Mark Event` menu, or closes a menu | no effect |
| `menu` | no effect | no effect | main menu, or closes a menu | main menu, or closes a menu | inactive | main menu, or closes a menu | no effect |
| `soft1` to `soft3` | no effect | no effect | per label (02, 05, 11) | per label (07, 08, 05) | per label (06) | per label (09, 05) | no effect |
| `energyDown`, `energyUp` | no effect | no effect | inactive | energy step (07) | inactive | inactive | no effect |
| `charge` | no effect | no effect | inactive | charge (07) | inactive (06) | inactive | no effect |
| `shock` | no effect | no effect | inactive | shock while charged (07, 08) | shock while charged (06) | inactive | no effect |

## Transitions (controls)

Event names as in the Conventions. Guards on the mode come from the mode region; the power transitions of the mode knob are `PW..` rows of 03.

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| KN01 | any power state | `modeKnob.turn { position }` | position differs | same | `knob.position = position`; hand over to the power region (03 `PW..`) | D3-CTL-063, D3-CTL-065 |
| KN02 | `on`, Monitor, Manual Defib or Pacer | `press.event` | no menu, no dialog | `markEventMenu` | open `Mark Event`, focus `A Generic`; `tone:tone-key` | D3-EVT-001, D3-CTL-025 |
| KN03 | `on`, a menu open | `press.event` | - | menu closed | close the menu; `tone:tone-key` | D3-EVT-002, D3-CTL-025 |
| KN04 | `markEventMenu` | `navKnob.press` on an event item | - | menu closed | `send:eventMarked { eventKey, at }`; prompt `<name> <hh:mm:ss>` 5 s; `tone:tone-key` | D3-EVT-004, D3-EVT-008 |
| KN05 | `markEventMenu` | `navKnob.press` on `Exit` | - | menu closed | `tone:tone-key` | D3-EVT-005, D3-CTL-025 |
| KN06 | `on`, AED | `press.event` | - | same | `send:eventMarked { eventKey: "generic", at }`; prompt 5 s; `tone:tone-key` | D3-EVT-006, D3-EVT-008 |
| KN07 | `on`, Monitor, Manual Defib or Pacer | `press.menu` | no menu, no dialog | main menu (02) | open the main menu; `tone:tone-key` | D3-CTL-034, D3-CTL-025 |
| KN08 | `on`, a menu open | `press.menu` | - | menu closed | close the menu; `tone:tone-key` | D3-CTL-034, D3-CTL-025 |
| KN09 | `on` | `press.<id>`, `navKnob.*` | inactive in the mode or state | same | nothing | D3-CTL-023, D3-CTL-024 |
| KN10 | `on` | `modeKnob.turn` | from one mode position to another | new mode | close menu, dialog and edit; cursor home of the new mode (02); mode chapters run their exit and entry (pacing stops first, 09) | D3-CTL-066, D3-CTL-063 |
| KN11 | `on` | `timer.eventPrompt` (5 s) | - | same | remove the mark text from the prompt area | D3-EVT-009, D3-EVT-008 |

## Timings

| Item                                    | Value                     | Source                 |
| --------------------------------------- | ------------------------- | ---------------------- |
| mark text in the prompt area            | 5 s from the mark         | D3-EVT-009             |
| NI notice                               | 3 s from the last trigger | MD-18, 11              |
| detents per drag angle, navigation knob | 1 per 30 degrees          | D3-CTL-050 gesture row |
| detents per drag angle, mode knob       | 1 per 45 degrees          | D3-CTL-061 gesture row |

## Sounds

| Tone | When | Rows |
| --- | --- | --- |
| `tone-key` | each key, soft key or navigation knob input with an effect (a press that shows the NI notice included), at `sounds.keyVolume` | D3-CTL-025, D3-CTL-026 |

The definition (1012 Hz sine, about 90 ms) and the status of `tone-key` belong to [12](12-messages-and-sounds.md).

## Configuration

This chapter owns no setup field. It reads `sounds.keyVolume` (key volume 0-10, factory 2), a field of the `sounds` group that 12 defines in its SET range. The event names B to F are fixed (MD-19), so `Mark Event Setup` has no field (03, "Settings that are not profile fields").

## Server interface

| Kind                 | Item                                         | Rows                   |
| -------------------- | -------------------------------------------- | ---------------------- |
| device action sent   | `eventMarked { eventKey, at }`, one per mark | D3-EVT-004, D3-EVT-006 |
| patient fields read  | none in this chapter                         | -                      |
| instructor condition | none in this chapter (power conditions: 03)  | -                      |

## Not implemented entry points

Pointing to [11](11-not-implemented.md): the microphone (voice recording in AED mode), the recorder and its own key, a `Record` key (not on the modelled variant), the keys of the external paddles (not drawn, MD-9), the CPR sensor on the multifunctional connector, the battery's own fuel gauge button (not drawn), and the custom events G and H of the `Mark Event` menu (not offered).

## Names defined in this chapter

Statechart events `press.<id>`, `release.<id>`, `navKnob.rotateCw`, `navKnob.rotateCcw`, `navKnob.press`, `modeKnob.turn { position }`; layout elements `screen` and `modeKnobManual`, `modeKnobMonitor`, `modeKnobOff`, `modeKnobPacer`, `modeKnobAed` beside the README IDs; the state `markEventMenu`; timer `timer.eventPrompt`; catalogue keys `menu.markEvent.title`, `menu.markEvent.a` to `menu.markEvent.f`, `menu.markEvent.exit`, `msg.eventGeneric`, `msg.eventAdrenalin`, `msg.eventLidocaine`, `msg.eventAtropine`, `msg.eventNitroglycerin`, `msg.eventMorphine`.
