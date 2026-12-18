# 01 Controls, LEDs and connectors

The device front ("the art") is `devices/monitor-c3/assets/device-front.svg` (`docs/assets.md`). Its view box (0, 0, 679.77 x 474.13 SVG user units, "units") is the rectangle of the `<image>` element of `devices/monitor-c3/assets/layout.svg` (the image layer is translated so that the art starts at 0,0), so the drawing and the layout share one coordinate frame. Every interactive element and every LED is a named element in `layout.svg`; the codegen turns the element names into `layout.generated.ts`; the element ID is the contract between art and code. Positions are given in units.

Conventions: the simulated device is the compact variant with keys: all three modules (display module, patient module, therapy module) are mechanically connected, there is no touchscreen and no patient-module screen. Exact screen texts are in backticks. "NI" means that the control shows the Not Implemented notice (11) and does nothing else. Statechart events are `press.<key>`, `release.<key>`, `dial.rotate { delta: -1 | 1 }` and `dial.press`. Power-on, the start-up sequence, switch-off and batteries are owned by the power and setup file (C3-PWR-\*); the per-mode control matrices are in the monitoring, AED, manual, sync and pacing files, and the summary in [Control matrix](#control-matrix) points to them. Screen components (menus, highlight, palettes) are in 02-screen. The alarm system is deferred (MD-2): no alarm tones, no jog-dial alarm light, no alarm history.

## Front panel inventory

| ID | Behaviour |
| --- | --- |
| C3-CTL-001 | The display module front carries 12 element groups: (1) Alarm key (bell symbol), (2) Event key (flag symbol), (3) On/Off key (green, power symbol), (4) power supply / state of charge LED, (5) operating status LED, (6) defibrillation keys `AED`, `Manual`, `Analyse`, `Charge` and the Shock key, (7) card reader, (8) jog dial with integrated alarm light, (9) Back and Home keys, (10) Print key, (11) operating mode keys `Monitor`, `Pacer`, `Browser`, (12) seven softkeys under the screen. Key caps carry the texts `AED`, `Manual`, `Analyse`, `Charge`, `Monitor`, `Pacer`, `Browser` and the step numbers `1` (between `AED` and `Manual`) and `2` (between `Analyse` and `Charge`); all other keys carry symbols only. The art shows every group except the Print key (C3-CTL-006); the card reader is not modelled. (art) |
| C3-CTL-002 | Hotspot IDs and their controls: `button_on` On/Off, `button_aed` AED, `button_manual` Manual, `button_analyse` Analyse, `button_charge` Charge, `button_shock` Shock (red round key with heart and bolt), `button_enter` jog dial (rotate and press), `button_monitor` Monitor, `button_pacer` Pacer, `button_browser` Browser, `button_back` Back, `button_home` Home, `button_bell` Alarm key, `button_event` Event key, `button_a1`..`button_a7` softkeys left to right (`button_a5`: C3-CTL-003). The art draws every key centred in its hotspot. (art; `layout.svg`) |
| C3-CTL-008 | No key of the display module has an LED (Shock, AED, Analyse, Charge, Monitor, Pacer, Browser, Back, Home, Alarm, Event, softkeys); the only light sources on the front are the two status LEDs and the jog-dial light. LEDs of the patient module and of the therapy module are not on the art and are not modelled. |
| C3-CTL-015 | Device off: every control other than On/Off, AED and Manual has no effect, including all softkeys and the jog dial (C3-PWR-003). During the start-up sequence only the 8 s hold of On/Off acts (C3-PWR-012, C3-PWR-013). |
| C3-CTL-032 | A control without a function in the current state does nothing at all: no tone, no message, no LED change, no change of the open menu or highlight. There is no key click tone in v1 (messages and sounds file). (L15-CTL-061 analogy) |
| C3-CTL-033 | Every control marked NI in this file shows the Not Implemented notice (11) in the states where file 11 allows it and runs none of its real action; the short and the held action of one key each show it once per press. Form, duration and availability of the notice: file 11. |

## Front panel controls

### Area 1: power (top right)

| Control | Layout ID | Behaviour | Req |
| --- | --- | --- | --- |
| On/Off, device off | `button_on` | Switches all three modules on; the device starts in monitoring mode after the start-up sequence (C3-PWR-001, C3-PWR-010). | C3-CTL-010 |
| On/Off, device on, press | `button_on` | Opens the prompt `Power off?` in the message line at the press (key down, C3-PWR-022, OQ-577), softkeys `OK` (slot 4) and `Cancel` (slot 7); while the pacer is active the prompt reads `Switch off pacer? - Power off?` (C3-PWR-028). An open menu closes and the highlight is removed (OQ-510). Prompt answers, its timeout of about 10 s and the controls during the prompt: C3-PWR-022..C3-PWR-029. | C3-CTL-011 |
| On/Off, held 8 s | `button_on` | Switches the device off without a prompt in every powered state, the start-up included; the prompt opened at key down is discarded (C3-PWR-013, C3-PWR-030). | C3-CTL-012 |

### Area 2: defibrillation keys (right column, upper block)

| Control | Layout ID | Behaviour | Req |
| --- | --- | --- | --- |
| AED, device off | `button_aed` | Switches the device on directly in AED mode with the shortened start-up (C3-PWR-002). | C3-CTL-013 |
| Manual, device off | `button_manual` | Switches the device on directly in manual mode with the shortened start-up (C3-PWR-002); the manual-access authorisation of C3-PWR-021 applies. | C3-CTL-014 |
| AED, device on | `button_aed` | Selects AED mode from monitoring, manual or pacer mode; guards, refusals and the behaviour inside AED mode: AED file. | C3-CTL-016 |
| Analyse | `button_analyse` | Device on: selects AED mode, or in AED mode starts the shock advisory analysis (AED file). Device off: no effect. | C3-CTL-047 |
| Manual, device on | `button_manual` | Selects manual mode from monitoring, AED or pacer mode; in manual mode it assigns the jog dial to the energy again (C3-MAN-023). Guards: manual file. | C3-CTL-048 |
| Charge | `button_charge` | Manual mode: charges the selected energy (manual file). Monitoring, AED and pacer mode: selects manual mode only, without charging, observing the manual-access authorisation and the pacer prompt (manual file). Device off: no effect. | C3-CTL-049 |
| Shock | `button_shock` | Delivers the shock in AED or manual mode while charged (AED, manual and sync files); no effect in every other state. | C3-CTL-050 |

### Area 3: operating mode and navigation keys (right column, lower block)

| Control | Layout ID | Behaviour | Req |
| --- | --- | --- | --- |
| Monitor, short press | `button_monitor` | Runs on release when the key was down for less than 3 s (C3-CTL-054). From AED, manual or pacer mode: selects monitoring mode (guards in the mode files) and the monitoring view returns (C3-SCR-077). In monitoring mode: closes any open menu and removes the field highlight; with nothing open it has no effect. | C3-CTL-017 |
| Monitor, held 3 s | `button_monitor` | When the key has been down for 3 s: toggles between the dark palette (setup value `inverted`) and the light palette (setup value `default`) (C3-SCR-081). Acts in every powered state except the start-up and the shutdown image; mode, menus, highlight and values stay; the release that follows does nothing. During the `Power off?` prompt C3-PWR-029 applies. | C3-CTL-018 |
| Pacer | `button_pacer` | Selects pacer mode; behaviour in pacer mode: pacing file. Device off: no effect. | C3-CTL-019 |
| Browser, short press | `button_browser` | NI. Function: prints the event log. | C3-CTL-020 |
| Browser, held 3 s | `button_browser` | NI. Function: opens the event log browser. | C3-CTL-021 |
| Back | `button_back` | One menu level up or undo of the last selection; meaning per context in C3-SCR-070. In AED, manual and pacer mode with no menu open the mode files define it; where they define nothing it has no effect. | C3-CTL-022 |
| Home, short press | `button_home` | Runs on release when the key was down for less than 3 s (C3-CTL-054). Leaves all menus at once, discards an unconfirmed value, removes the highlight and shows the basic status of the current mode; the mode is kept (C3-SCR-071). | C3-CTL-023 |
| Home, held 3 s | `button_home` | NI (hold time OQ-509). Function: asks to lock the keys; while they are locked any key only shows how to unlock them. | C3-CTL-024 |

### Area 4: alarm and event keys (top left)

| Control | Layout ID | Behaviour | Req |
| --- | --- | --- | --- |
| Alarm key, short press | `button_bell` | NI (alarm system deferred). Function: opens the alarm history; each further press confirms the newest alarm. | C3-CTL-025 |
| Alarm key, held about 3 s | `button_bell` | NI. Function: suspends physiological alarms for the configured time (factory 120 s). | C3-CTL-026 |
| Event key, short press | `button_event` | NI. Function: stores a time stamp and confirms it in the message line. | C3-CTL-027 |
| Event key, held 3 s | `button_event` | NI. Function: opens the list of pre-configured events. | C3-CTL-028 |

### Area 5: softkeys (under the screen)

| Control | Layout ID | Behaviour | Req |
| --- | --- | --- | --- |
| Softkeys 1-7 | `button_a1`..`button_a7` | Each softkey runs the function labelled above it in the softkey line (C3-SCR-040..C3-SCR-044); an empty label has no effect. Labels per state: mode files; monitoring mode: C3-SCR-044; prompts: the owning files. | C3-CTL-031 |

## Jog dial

### Jog dial interaction on a pointer device

| Gesture | Meaning | Req |
| --- | --- | --- |
| Mouse wheel over the dial (one detent per wheel event, wheel down = clockwise `+1`), or drag around the dial (one detent per 30 degrees, clockwise `+1`) | `dial.rotate` | C3-CTL-040 |
| Click or tap on the dial centre | `dial.press` | C3-CTL-051 |
| Keyboard while the device stage has focus: Arrow Down `+1`, Arrow Up `-1`, Enter = press, Escape = Home short press, Backspace = Back (OQ-511) | Accessibility and testing | C3-CTL-052 |

### Jog dial by context

| ID | Behaviour |
| --- | --- |
| C3-CTL-034 | The jog dial turns in detents and can be pressed. It moves the field highlight on the display, opens parameter and curve context menus and the main menu, moves and selects rows in menus, and changes numerical values in AED, manual and pacer mode. Configuration dialogues are not reachable in v1 (C3-SCR-066). |
| C3-CTL-035 | Monitoring mode, no field highlighted, no menu open and the NIBP user interface closed: a detent highlights a field (C3-SCR-046); a press opens the main menu (C3-SCR-061). While the NIBP user interface is open the jog dial acts only in its initial-pressure edit (04, C3-NBP-006, OQ-628). |
| C3-CTL-036 | Monitoring mode, a field highlighted: a detent moves the highlight one field; a press opens the parameter or curve context menu of that field with its first row highlighted (C3-SCR-049). |
| C3-CTL-037 | In a context menu, the main menu, a submenu or a softkey context menu: a detent moves the row highlight; a press selects. In a row being edited a detent changes the value and a press confirms (C3-SCR-051, C3-SCR-058, C3-SCR-063, C3-SCR-064). |
| C3-CTL-038 | AED, manual and pacer mode (OQ-508; per mode OQ-665 AED and OQ-749 pacer): while the jog dial is assigned to a value (AED energy unlocked, C3-AED-065; manual energy before the jog confirmation, C3-MAN-021, C3-MAN-022; a selected pacer field, C3-PAC-019, C3-PAC-025) rotation and press belong to that value as the mode file defines. Otherwise (AED energy locked, manual energy confirmed, no pacer field selected) a detent highlights parameter fields and curve fields 1-2 as in monitoring mode (C3-SCR-100) and a press on a highlighted field opens its context menu; a press with no field highlighted has no effect (the main menu opens only in monitoring mode). |
| C3-CTL-039 | Direction: clockwise (`delta: 1`) = next field, next row down, larger value; counter-clockwise (`delta: -1`) the reverse. Exception: in the QRS softkey context menu clockwise moves the highlight one row up, to the larger volume (04, C3-ECG-024, MO04; OQ-518, OQ-589). (L15 statechart convention) |
| C3-CTL-041 | Every detent is processed; there is no acceleration. |

## Press-and-hold controls

| ID | Behaviour |
| --- | --- |
| C3-CTL-053 | On/Off (8 s), Monitor, Home, Browser, Event and the Alarm key (3 s each) have a held action, and the Shock key in sync mode must be held (sync file). The device host must therefore deliver separate `press.<key>` and `release.<key>` events for every key and softkey, never only a click. (L15-CTL-060 analogy) |
| C3-CTL-054 | Hold timing for Monitor, Home, Browser, Event and the Alarm key: `press.<key>` starts a 3 s hold timer (`timer.hold.<key>`). If `release.<key>` comes first, the short-press action runs at the release. If the timer fires while the key is still down, the held action runs once at that moment and the later release does nothing. On/Off differs: its short-press action (the prompt) runs at key down and the 8 s hold switches off regardless (C3-PWR-022, C3-PWR-030). Keys without a held action act on `press.<key>`. |

## Connectors and card reader

| ID | Behaviour |
| --- | --- |
| C3-CTL-009 | The side connectors, the printer at the top and the card reader slot are decorative wherever the art shows them: no hotspots, no behaviour. Attaching sensors, cables and therapy electrodes is done by the instructor (server patient state and instructor conditions), not by clicking the art. (L15-CTL-070 analogy) |

## LEDs and the jog-dial light

The art draws every LED dark; the lit colours are given below (OQ-523). Timings of the start-up sequence come from the power file.

| LED | Layout ID | Dark | Lit | Req |
| --- | --- | --- | --- | --- |
| Operating status LED (item 5) | `led_operating` | device off | green `#DDEE3C` while the device is on, including the start-up pattern of C3-PWR-010 (flash, dark, steady) and the shutdown image (C3-PWR-026, C3-PWR-061). | C3-CTL-042 |
| Power supply / state of charge LED (item 4) | `led_power` | mains off (battery operation) | mains on: green `#DDEE3C` when every inserted battery is at 100 %, orange `#FFA030` while an inserted battery is below 100 % (OQ-573); also while the device is off; follows the mains condition at once (C3-PWR-057, C3-PWR-060). | C3-CTL-043 |
| Jog-dial light, start-up | `led_jogdial` | at all other times | the whole dial cap lit red once during the start-up sequence, at the time and for the duration given in C3-PWR-010 (C3-PWR-063). | C3-CTL-044 |
| Jog-dial light, alarms (deferred) | `led_jogdial` | always after the start-up, because the alarm system is deferred | not used in v1. Function: the highest-priority alarm lights the cap blue, yellow or red, flashing faster for higher priority; a high-priority alarm flashes red 0.25 s on / 0.25 s off. | C3-CTL-045 |

| ID | Behaviour |
| --- | --- |
| C3-CTL-046 | LED changes follow the state in the same frame, except the timed patterns of the start-up sequence. (L15-CTL-092 analogy) |
| C3-CTL-055 | The art draws both status LEDs dark (`#67686D`). The device view draws both LED elements in both states: dark = fill `#67686D` (the art's dark LED), lit = the colour of C3-CTL-042 or C3-CTL-043. The jog-dial light is drawn only while lit, as a red tint over the whole cap (`#FF2A1A`, 70 % opacity, OQ-523). LED elements never take pointer input; the dial gestures reach `button_enter` through `led_jogdial`. (art) |
| C3-CTL-056 | During the start-up sequence the LED pattern of C3-CTL-042 and C3-CTL-044 overrides every other LED rule; the power LED keeps following the mains condition. A start with the AED or Manual key uses the shortened start-up of C3-PWR-002 with the same LED order. (power file) |

## Layout elements

Elements of `devices/monitor-c3/assets/layout.svg` with rules of their own; the codegen reads this file.

| ID | Behaviour |
| --- | --- |
| C3-CTL-003 | The fifth softkey has the element ID `button_a5` (rect x 322.14, y 423.40, w 46.39, h 27.50 units). (`layout.svg`) |
| C3-CTL-004 | Two LED elements are `ellipse` elements (OQ-501): `led_power` (item 4, right of the plug symbol above the On/Off key) = cx 620.86, cy 51.99, rx 4.50, ry 4.2 units; `led_operating` (item 5, right of the On/Off key) = cx 620.72, cy 72.63, rx 4.50, ry 4.2 units. (art) |
| C3-CTL-005 | The jog-dial light element `led_jogdial` is an `ellipse` with the geometry of `button_enter` (cx 599.51, cy 263.35, rx 46.83, ry 45.84 units): the whole cap lights up, there is no separate ring (OQ-501). |
| C3-CTL-006 | No Print key is added: the art has none, so the print functions (press: real-time printout of the curves, a second press stops every print job; held 3 s: screenshot) have no entry point in v1 (OQ-502). |
| C3-CTL-007 | Screen fit (OQ-503): the 4:3 display (171 x 128 mm) fills the glass top to bottom. `monitor_area` is the full glass of the art: x 88.2637, y 108.2220, w 402.7984, h 302.0988 units, aspect 4:3, so 1 logical px = 0.629373 units = 1.6339 stage px (1080 / 416 stage px per unit, C3-CTL-058) and the uniform fit of `docs/architecture/ui-rendering.md` leaves no letterbox and no glass band. The art draws the glass at exactly this rectangle. The softkey slot centres (C3-SCR-041) keep their offsets to the drawn softkeys, and the softkey line ends at the bottom of the glass right above the bezel tick marks. (art) |
| C3-CTL-058 | `devices/monitor-c3/layout.config.json` declares exactly these element IDs: `button_on`, `button_aed`, `button_manual`, `button_analyse`, `button_charge`, `button_shock`, `button_enter`, `button_monitor`, `button_pacer`, `button_browser`, `button_back`, `button_home`, `button_bell`, `button_event`, `button_a1`..`button_a7`, `monitor_area`, `led_power`, `led_operating`, `led_jogdial`; `pnpm layout:check` passes with them. The view box of `layout.svg` (74, 44, 586 x 416 units) is the stage: `layout.config.json` maps it onto `{ "x": 0, "y": 0, "width": 1521.35 }` with `"centredInWidth": 1920` (height 1080 from the view box, 1080 / 416 stage px per unit), `manifest.stage` is that 1521.35 x 1080 (`deviceLayout.stage`, ADR 0026), the image rectangle (the whole art) covers the whole stage, the art clips itself to the view box, every element lies inside the stage, and the fixed stage scales this rectangle uniformly into the viewport. (`docs/architecture/device-sdk.md` layout codegen) |

## Control matrix

One row per control, one column per state. "AED file" etc. means the per-state matrix of that file. "Menu open" covers a field highlight, a parameter or curve context menu, the main menu, a submenu and a softkey context menu in monitoring mode (transitions UI01-UI36 in 02-screen). NI = the Not Implemented notice (11); an open menu stays open under it. During the `Power off?` prompt C3-PWR-029 applies to every control except On/Off and the prompt softkeys.

| Control | Off | Start-up | Monitoring, nothing open | Monitoring, menu open | AED mode | Manual mode | Pacer mode |
| --- | --- | --- | --- | --- | --- | --- | --- |
| On/Off press | on, monitoring (C3-PWR-001) | no effect (C3-PWR-013) | `Power off?` (C3-PWR-022) | menu closes, `Power off?` | `Power off?` | `Power off?` | `Switch off pacer? - Power off?` while the pacer is active (C3-PWR-028), else `Power off?` |
| On/Off held 8 s | - | off | off | off | off | off | off |
| AED | on in AED mode | no effect | AED mode (AED file) | menu closes, AED mode | AED file | AED mode (AED file) | pacing file |
| Analyse | no effect | no effect | AED mode (AED file) | menu closes, AED mode | analysis (AED file) | AED mode (AED file) | pacing file |
| Manual | on in manual mode | no effect | manual mode (manual file) | menu closes, manual mode | manual mode (AED file) | jog dial to the energy (C3-MAN-023) | pacing file |
| Charge | no effect | no effect | manual mode, no charge (manual file) | menu closes, manual mode, no charge | manual mode, no charge (AED and manual files) | charge (manual file) | pacing file |
| Shock | no effect | no effect | no effect | no effect | shock while charged (AED file) | shock while charged (manual and sync files) | no effect |
| Monitor short | no effect | no effect | no effect | closes the menu, removes the highlight | monitoring mode (AED file) | monitoring mode (manual file) | monitoring mode (pacing file) |
| Monitor held 3 s | no effect | no effect | palette toggle | palette toggle, menu stays | palette toggle | palette toggle | palette toggle |
| Pacer | no effect | no effect | pacer mode (pacing file) | menu closes, pacer mode | pacing file | pacing file | pacing file |
| Browser, Event, Alarm (short and held), Home held | no effect | no effect | NI | NI | NI | NI | NI |
| Back | no effect | no effect | no effect | one level up (C3-SCR-070) | closes a menu, else AED file | closes a menu, else manual file | closes a menu, else pacing file (ends a field selection, C3-PAC-023) |
| Home short | no effect | no effect | no effect | closes everything (C3-SCR-071) | closes menus, basic status (AED file) | closes menus, basic status (manual file) | closes menus, basic status (pacing file) |
| Softkeys | no effect | no effect | per label (C3-SCR-044) | menu closes, then per label; an open softkey context menu follows C3-SCR-058 | AED file | manual and sync files | pacing file |
| Jog rotate | no effect | no effect | highlights a field (C3-SCR-046); NIBP user interface open: only its initial edit (OQ-628) | moves the highlight, the row or the edited value | energy unlocked: energy (AED file); else field navigation (C3-CTL-038) | energy assigned: energy (C3-MAN-021); else field navigation (C3-CTL-038) | field selected: its value (pacing file); else field navigation (C3-CTL-038) |
| Jog press | no effect | no effect | main menu (C3-SCR-061); NIBP user interface open: only its initial edit (OQ-628) | opens, selects or confirms (C3-CTL-037) | energy unlocked: confirm (AED file); field highlighted: context menu; else no effect | energy assigned: confirm (C3-MAN-022); field highlighted: context menu; else no effect | field selected: pacing file; field highlighted: context menu; else no effect |

| ID | Behaviour |
| --- | --- |
| C3-CTL-057 | The per-state matrices of the monitoring, AED, manual, sync and pacing files and the transition table UI01-UI36 of 02-screen are normative; the summary above must not contradict them, and where a cell of the summary differs, the per-state matrix wins. In therapy modes a menu or highlight that is open when a therapy key or a softkey acts closes first (C3-SCR-073); a softkey context menu follows C3-SCR-058. |
