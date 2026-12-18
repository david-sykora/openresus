# 01 Controls, indicators and layout

Conventions. The modelled hardware is the 19-inch touch display without hard keys (MD-2): a touch screen, a rotary knob, an on/standby button with two power indicators and the alarm light on top. The processing unit, the module frame and the patient module are not drawn and have no controls in the simulator. The display's rotary control is called the "rotary knob". The art (`docs/assets.md`) follows the shapes, proportions, colours and positions described here. Positions of the art are in SVG user units ("units") of its view box (0, 0, 1000 x 936 units); screen positions are logical px of the 1280 x 1024 screen (MD-11). Statechart events are `touch.press { x, y }`, `touch.release { x, y }`, `knob.rotate { delta: -1 | 1 }`, `knob.press` and `press.power`. "NI" means the Not Implemented notice of [11](11-not-implemented.md) (MD-3). Power states (`noPower`, `standby`, `starting`, `on`, `poweringDown`, `powerFail`) are those of [03](03-power-and-setup.md); the screen regions, the focus order and the look of the focus highlight belong to [02](02-screen.md); alarm colours, flashing rates and the audio pause belong to [05](05-alarms.md); tones to [12](12-messages-and-sounds.md).

## Display unit as drawn

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-CTL-001 | The art shows only the front of the display unit: the housing and seven element groups, in drawing order `housing`, `alarm-light` (1), `badge` (2), `glass` (3), `manual-sticker` (7), `power-button` (4, with the power indicator 5), `mains-indicator` (5), `knob` (6, only the rotary knob). There is no display-adjustment knob, no other key, no connector and no label text on the front. View box `0 0 1000 936`. | MD-2 |
| B8-CTL-002 | Housing: one piece in off-white, very light warm grey plastic (working colour `#E8E6E1`, softly shaded), 1000 x 936 units. The top edge is a dome: y 0 at x 500, the parabola `y = 36 x ((x - 500) / 481.25)^2` down to y 36 at x 18.75 and x 981.25, joined without a kink to the corner arcs of radius 22; all four outer corners have radius 22; the sides are straight at x 0 and x 1000 and the bottom is straight at y 936. Bands: sides 50 units, top 84 at the centre, bottom 132, so the housing is 1.068 times as wide as high. A white inner rim line (opacity 0.45, 1.2 units wide) follows the outline 6 units inside it. | OQ-1001 |
| B8-CTL-003 | Glass: a dark rectangle x 50..950, y 84..804 (900 x 720 units, aspect 5:4) with a thin darker inner frame line. There is no grey frame round it: the housing meets the glass at a 1-unit light hairline (`#C9C7C1`, x 49..951, y 83..805). It holds the 1280 x 1024 logical screen placed by a uniform fit without letterbox, so 1 logical px = 0.703125 units. While the screen is dark (B8-PWR states `noPower`, `standby`, `powerFail`) the glass is drawn black. | MD-11 |
| B8-CTL-004 | Alarm light strip: a crescent lens set into the top edge, centred, x 360..640 (280 units). Its upper edge is the housing dome (y 3.05 at x 360 and x 640, y 0 at x 500); its lower edge is a parabola from (360, 3.05) down to y 25 at x 500 and back up to (640, 3.05): `M360,3.05 Q500,-3.05 640,3.05 Q500,46.95 360,3.05 Z`. It has no outline and no divider; a 0.5-unit shadow line (`#D8D8DA`) runs along the lower edge. Unlit the fill is a vertical gradient from `#F4F5F8` to `#ECEEF2`. The logical parts split at x 445: the left part x 360..445 (audio paused/off area), the right part x 445..640 (alarm light area). The pictograms are grey lines (`#7E8287`, 1.1 units wide), 10 to 11 units tall, centred at y 10: a bell with rays at x 436 in the left part, and a triangle (outline, no exclamation mark) with one sound-wave arc at x 462 in the right part. | OQ-1001 |
| B8-CTL-005 | Under the lens, centred at x 500, y 55 (29 units above the glass top), a plain round badge of radius 16.5. The face is a vertical gradient from `#8A9098` to `#767C84`, with a lighter rim ring (`#C4C7CA`, 1.2 units wide) just inside the edge (radius 15.5) and an outline of `#5E6369` (0.8 units). | `docs/standards/naming-and-legal.md` |
| B8-CTL-006 | Bottom band. The left group stands on the line y 859 (55 units below the glass; OQ-1366): the round blue manual-symbol sticker (centre x 48, the glass left edge line, radius 15, navy gradient `#1E4A9A` to `#173C80`, a white pictogram of a person reading a book, decorative); the on/standby button, a rounded square key of 31 units centred at x 117 (x 101.5..132.5, y 843.5..874.5, corner radius 7) with a fill from `#ECEAE6` to `#E2E0DB` and an edge of `#D3D0C9` (0.8 units), carrying the power symbol that is itself the power indicator (an open ring of radius 5.5 centred at x 117, y 860, with a stem from y 852.5 to y 858.5, a grey `#7C8084` line of 1.6 units; the glyph is centred at x 117, y 859); the mains indicator, a small `~` glyph 13 x 6 units (line 1.6 units, `#7C8084`) centred at x 155, y 859. At the right the rotary knob, centre x 896, y 864 (60 units below the glass), radius 42, wholly inside the glass right edge (its right edge is x 938): a slate disc with a gradient from `#363E44` to `#3A4246`, a faint lighter edge line (`#56606A`, 1 unit, radius 41.5) and a concentric lighter hub of radius 18 (gradient `#6A7380` to `#5A6168`, outline `#4A5258`, 0.8 units); no bright rim ring and no dish. Nothing stands right of the knob. | - |
| B8-CTL-007 | The display has no hard keys: every function is reached by touch or by the rotary knob. The rear of the housing, connectors and external input devices are not modelled and have no hotspot. | MD-2 |
| B8-CTL-008 | The sticker, the badge, the dash under the lens (B8-CTL-009) and the ambient light detector behind the lens are decorative: no hotspot, no behaviour; the screen brightness is constant (03). The front has no display-adjustment knob (B8-CTL-007). | - |
| B8-CTL-009 | Under the lowest point of the lens a small dark-grey dash (`#8E9195`), 15 x 1.5 units (x 492.5..507.5, y 26.25..27.75, rounded ends), decorative, in the `alarm-light` group. | - |

## Layout and stage fit

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-CTL-010 | Element IDs of `layout.svg` and their geometry in art units (view box `0 0 1000 936`): `display_area` rect x 50, y 84, w 900, h 720 (the screen); `power_button` rect x 101.5, y 843.5, w 31, h 31 (on/standby button); `power_led` ellipse cx 117, cy 859, rx 6, ry 7 (power symbol on the button); `mains_led` rect x 148, y 855, w 14, h 8 (`~` glyph); `knob` ellipse cx 896, cy 864, rx 42, ry 42 (rotary knob, rotate and press); `alarm_light_left` rect x 360, y 0, w 85, h 25; `alarm_light_right` rect x 445, y 0, w 195, h 25. The art draws every control and indicator centred in its element (within 0.5 units). | OQ-1001 |
| B8-CTL-011 | Stage fit: the view box of `layout.svg` is the whole art (0, 0, 1000 x 936 units). The view box is the stage: `layout.config.json` maps it onto `"stage": { "x": 0, "y": 0, "width": 1153.85 }` with `"centredInWidth": 1920` (height 1080 from the view box, 1.15385 stage px per unit) and `manifest.stage` is that 1153.85 x 1080 (ADR 0026). The screen then measures 1038.46 x 830.77 stage px at x 57.77 (the art starts 0.08 px inside the stage box), y 96.92 (0.811301 stage px per logical px). B8-CTL-003, B8-CTL-012 and B8-SCR-003 stay true; OQ-1002 keeps its answer. | `docs/architecture/device-sdk.md` "Worked example"; OQ-1002 |
| B8-CTL-012 | `devices/monitor-b8/layout.config.json` declares exactly the IDs of B8-CTL-010; the screen element of `devLayoutEntries` is `display_area` with the logical `screenSurface` 1280 x 1024; `pnpm layout:check` passes; every element lies inside the stage. | `docs/architecture/device-sdk.md` layout codegen |
| B8-CTL-013 | Indicator elements (`power_led`, `mains_led`, `alarm_light_left`, `alarm_light_right`) never take pointer input; a pointer on `power_led` reaches `power_button`. | C3-CTL-055 analogy |

## Touch screen

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-CTL-020 | In the simulator a pointer press and release inside `display_area` are a touch; the device host maps the pointer position to logical px of the screen and delivers separate `touch.press` and `touch.release` events. | MD-10; MD-11 |
| B8-CTL-021 | At `touch.press` on a focusable screen element (02) the focus highlight moves to that element at once; nothing else happens yet. | - |
| B8-CTL-022 | At `touch.release` on the same element that took the press, its function runs (a key acts, a list opens, a parameter window opens its menu). The function never runs at the press. | MD-10 |
| B8-CTL-023 | A release outside the element that took the press runs no function; the focus stays where the press put it. | OQ-1003 |
| B8-CTL-024 | A touch on a part of the screen that is not focusable (waveform traces, empty background, the alarm area) has no effect, except the elements 02, 04, 05 and 11 make touchable (the information area shows the Not Implemented notice, MD-9; the icon slot of the alarm area opens `Alarms Setup`, B8-ALM-087). | MD-9; OQ-1003 |
| B8-CTL-025 | Only one touch at a time: while a pointer is down, a second pointer has no effect until the first is released. | OQ-1005 |
| B8-CTL-026 | A `touch.press` on a focusable element while the monitor is `on` or `poweringDown` plays `tone-touch` once at `sounds.touchVolume` (B8-SET-300 of 12; factory 0, so the factory profile is silent); a touch that has no effect plays nothing. | OQ-1004 |
| B8-CTL-027 | Touch has no effect in `noPower`, `standby`, `starting` and `powerFail` (the screen is dark or shows the welcome screen). | 03; OQ-1106 |
| B8-CTL-028 | `Touchscreen Off` (`Monitor Setup`, touch disabled 30 s for cleaning) is not simulated: the key shows the Not Implemented notice (11). | MD-3 |

## Rotary knob

### Knob on a pointer device

| Gesture | Meaning | Req |
| --- | --- | --- |
| Mouse wheel over `knob` (one detent per wheel event, wheel down = clockwise `+1`), or drag around the knob centre (one detent per 30 degrees, clockwise `+1`) | `knob.rotate` | B8-CTL-030 |
| Click or tap on `knob` | `knob.press` | B8-CTL-031 |
| Keyboard while the device stage has focus: Arrow Down or Right `+1`, Arrow Up or Left `-1`, Enter or Space = knob press, Escape = the `Home` key of the main menu bar (OQ-1008) | Accessibility and testing | B8-CTL-032 |

### Knob by context

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-CTL-033 | The knob turns both ways in detents and can be pressed. One detent moves the focus highlight to the next focusable element of the current context (clockwise, `delta: 1`) or to the previous one (counter-clockwise, `delta: -1`), in the focus order of 02. Clockwise = next is the working default. | MD-10; OQ-1006 |
| B8-CTL-034 | A knob press selects the focused element: it runs the same function as a touch released on that element (B8-CTL-022) and plays `tone-touch` as B8-CTL-026 does. | MD-10; OQ-1004 |
| B8-CTL-035 | No menu open (main screen): the focus moves over the focusable elements of the main screen, the parameter windows and the keys of the main menu bar (02); a press opens the menu of the focused parameter window or acts as the focused key. | - |
| B8-CTL-036 | A menu panel or the 12-lead view open: the focus moves only over the elements of that panel and of the main menu bar (02); in a list, spinner or other control in edit, a detent changes the value and a press confirms it (02). | 02 |
| B8-CTL-037 | At the last element of the order a clockwise detent moves to the first and at the first a counter-clockwise detent moves to the last (wrapping). | OQ-1007 |
| B8-CTL-038 | Every detent is processed in order; there is no acceleration. | C3-CTL-041 analogy |
| B8-CTL-039 | The knob has no effect in `noPower`, `standby` and `starting`. In `powerFail` a knob press (not a rotation) silences the power-fail alarm (03). | OQ-1012 |

## On/standby button

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-CTL-040 | `power_button` acts at the press (`press.power`, key down); holding it has no further effect and the release does nothing. | OQ-1009 |
| B8-CTL-041 | `noPower`: no effect. `standby`: switches the monitor on (03, B8-PWR-003). `starting`: no effect. `on`: opens the `Powering Down` window (B8-PWR-020). `poweringDown`: switches the monitor off (B8-PWR-022). `powerFail`: silences the power-fail alarm (B8-PWR-043). | 03 |

## Indicators and alarm light

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-CTL-050 | `power_led` (power symbol on the button) is lit green (`#A8D936`) while the monitor is `starting`, `on` or `poweringDown`, and dark (the grey line symbol of the art) in `standby`, `noPower` and `powerFail`. | OQ-1010 |
| B8-CTL-051 | `mains_led` (`~`) is lit green (`#A8D936`) whenever mains is present, in every power state including `standby`, and dark while mains is off. | OQ-1010 |
| B8-CTL-052 | `alarm_light_right` mirrors the alarm state of the monitor while it is `on`: colour and flashing of the highest-priority active alarm as 05 defines them (red, yellow, blue); unlit when no alarm lights it. | 05 |
| B8-CTL-053 | `alarm_light_left` is lit solid blue (`#4F8FE8`) while the audio of the alarms is paused or off as 05 defines it, and unlit otherwise. | 05 |
| B8-CTL-054 | In `powerFail` the alarm light area (`alarm_light_right`) flashes yellow with the medium-priority flashing of 05 (period 1.6 s, lit 0.8 s, B8-ALM-101) until the power-fail alarm ends (B8-PWR-043); `alarm_light_left` stays unlit. | OQ-1012 |
| B8-CTL-055 | Both alarm light parts are unlit in `noPower`, `standby` and `starting`. | OQ-1011 |
| B8-CTL-056 | The art draws every indicator unlit. A lit power or mains indicator is the glyph of the art (the same path) stroked in `indicatorLit` (`#A8D936`) 1.6 units wide, over a glow of the same path 3.6 units wide at 30 % opacity; the key face and the housing stay as drawn. A lit alarm light part is a soft glow clipped to the crescent of B8-CTL-004 with a horizontal opacity profile: left part 0 at x 360, peak from x 375 to 440, 0 at x 450; right part 0 at x 440, peak from x 450 to 625, 0 at x 640; the peak opacity is `ALARM_LIGHT_OPACITY` (0.7) x `Alarm Light %` / 100 (B8-ALM-103); the colours are as before; the pictograms stay visible. Indicator changes follow the state in the same frame; the colours are tokens of the device theme. | C3-CTL-046, C3-CTL-055 analogy; OQ-1013 |

## Control matrix

One row per input, one column per state. "Menu open" covers every menu panel, the 12-lead view and the `Saved Reports` and `Settings` panels of [10](10-twelve-lead.md). An NI notice (11) leaves an open menu open. The per-state rows of 03 (power), 02 (menus) and 10 (12-lead view) are normative; where a cell here differs, they win.

| Input | noPower | standby | starting | on, nothing open | on, menu open | poweringDown | powerFail |
| --- | --- | --- | --- | --- | --- | --- | --- |
| On/standby button | no effect | switch on (B8-PWR-003) | no effect (B8-PWR-013) | `Powering Down` window (B8-PWR-020) | `Powering Down` window, menu stays | switch off (B8-PWR-022) | silence alarm (B8-PWR-043) |
| Touch on focusable element | no effect | no effect | no effect | focus at press, function at release (B8-CTL-021, -022) | focus at press, function at release | as `on`; the window stays (B8-PWR-024) | no effect |
| Touch elsewhere | no effect | no effect | no effect | no effect (B8-CTL-024) | no effect | no effect | no effect |
| Knob rotate | no effect | no effect | no effect | focus over the main screen (B8-CTL-035) | focus in the panel, or value in edit (B8-CTL-036) | as `on`; the window stays | no effect |
| Knob press | no effect | no effect | no effect | acts on the focused element (B8-CTL-034) | selects or confirms (B8-CTL-036) | as `on`; the window stays | silence alarm (B8-CTL-039) |
| Instructor mains off | - | `noPower` (B8-PWR-041) | `powerFail` (B8-PWR-042) | `powerFail` | `powerFail` | `powerFail` | - |
| Instructor mains on | `standby` or restart (B8-PWR-044, -046) | - | - | - | - | - | restart (B8-PWR-044) |

| ID | Behaviour | Source |
| --- | --- | --- |
| B8-CTL-060 | An input without a function in the current state does nothing at all: no tone, no message, no indicator change, no change of the open menu or of the focus. | C3-CTL-032 analogy |
| B8-CTL-061 | The device host delivers `press.power`, `touch.press`, `touch.release`, `knob.rotate` and `knob.press` as separate events; a click on the screen is never delivered as a single event. | MD-10 |

## Not implemented entry points

| Entry point | Function | Simulator |
| --- | --- | --- |
| `Monitor Setup` ► `Touchscreen Off` | touch disabled for 30 s with a countdown | Not Implemented notice (B8-CTL-028, 11) |
| on-screen-display knob (rear housing) | display settings of the display unit | not modelled (B8-CTL-007) |
| remote control, keyboard, mouse, barcode reader | further input devices on USB | not modelled (B8-CTL-007) |
