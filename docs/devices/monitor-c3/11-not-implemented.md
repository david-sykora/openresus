# 11 Not Implemented notice and out-of-scope entry points

MonitorC3 simulates the same scope as MonitorL15 ([README](README.md#scope)). Every control that leads to a function outside that scope shows the **Not Implemented notice** instead of running the function. This file owns the notice (area OPT), the complete list of its entry points with one line on the function it stands for, and the **main menu** component, whose every leaf is such an entry point. Other files refer to it as "the Not Implemented notice (11)". Texts in backticks are exact screen texts.

Conventions. Key and event names follow 01: `press.<key>` / `release.<key>` with the keys `event`, `alarm` (layout `button_bell`), `browser`, `home`, `monitor`, `soft1`..`soft7`, the jog dial `dial.rotate { delta }` / `dial.press`. A key with a hold function starts `timer.hold.<key>` (3 s) at `press.<key>`: a **short press** is a `release.<key>` before the timer fires and runs the short function on release; a **held** key runs the hold function once when the timer fires while the key is still down, and the later release does nothing (OQ-764). "Monitoring mode" means the monitoring screen without therapy panel. The dark palette is the setup value `inverted`, the light palette the setup value `default`.

## Not Implemented notice

| ID | Behaviour |
| --- | --- |
| C3-OPT-001 | Look: the message line (12, C3-MSG-002) appears in the **information style** and shows the single text `Not Implemented`, bold, centred at x 320, without symbol; the softkey line keeps its labels and colours; nothing else on the screen changes. It stays 3.0 s from its trigger (C3-OPT-019). It plays no tone, sends no device action, writes no Event Summary entry, does **not** run the real function of the key and does **not** close an open menu, context menu, softkey context menu or panel (MD-3; L15-OPT-008 analogy; OQ-788). Catalogue key `notImplemented` (12). |
| C3-OPT-016 | Availability: the notice can be shown in every powered-on state from the end of the start-up sequence (home screen complete, 03) until the shutdown image, including monitoring mode with or without a highlighted field or an open menu, the NIBP user interface and a running NIBP measurement, every AED state (analysis, charging, preShock CPR, `Deliver shock`, CPR phase), every manual state (idle, charging, ready), and pacer mode (idle, running, paused). During the start-up sequence, the shutdown image, a pacer prompt (`Switch off pacer?`, `Pause pacing?`, `Continue pacing?`, `Switch pacer to FIX mode?`) and the electrode placement picture `Recommended electrode placement` the entry points have no effect at all (no notice; 09, C3-PAC-094). During the power-off prompts (`Power off?`, `Switch off pacer? - Power off?`) and the code entry (`Enter code: _ _ _ _`, `Code invalid - Retry?`) the rules of 03 apply first: the press removes the prompt as `Cancel` (C3-PWR-029); Event, Alarm and Browser then show the notice; Home (short or held) has no further effect (L15-OPT-008 analogy; OQ-763). |
| C3-OPT-017 | The notice is non-modal. The underlying state runs on unchanged: timers, the SAA analysis, charging, the 30 s internal discharge, pacing, the metronome, NIBP, voice prompts, the ready tone and all other messages continue. Every input made while the notice is shown is handled by the underlying state exactly as without the notice (the notice never consumes a key, softkey or jog input), so Shock, Charge, Analyse and the mode keys always act (OQ-762). |
| C3-OPT-018 | A new trigger while the notice is shown restarts its 3.0 s from the new trigger; there is never more than one notice (OQ-762). |
| C3-OPT-019 | The notice ends after 3.0 s from its (last) trigger. It ends earlier only when a message-line item of a higher class takes the line (12, C3-MSG-017; it is not shown again afterwards) and at switch-off. Other inputs, key releases, hold timers of other keys and patient or server events do not end it; inputs act normally while it stays (C3-OPT-017; MD-3; OQ-762). |
| C3-OPT-020 | In AED, manual and pacer mode the message line with the notice covers the instruction line of the panel (same band, y 406..454); the panel content above it, the charge bar, the counters, the pie and the panel softkey labels stay visible, and the instruction of the current state (with its jog-dial symbol) returns unchanged when the notice ends. Voice prompts and tones of the mode are not affected (12, C3-MSG-018; OQ-775). |

## Out-of-scope entry points

Each row is one entry point. "Function" names in one line the function that is not simulated; "Simulator" is the required behaviour. A short press of Event, Alarm or Browser and a held Home key show the notice on release or at the hold threshold as defined in the conventions; softkeys act on `press.softN`; the jog dial on `dial.press`. Entry points that other files define (context-menu rows, the 12-lead ECG softkeys `Config.` and `22-lead`) are listed in C3-OPT-025 below the table.

| ID | Entry point | Trigger | Function | Simulator |
| --- | --- | --- | --- | --- |
| C3-OPT-002 | Event key (`button_event`), short press | `release.event` before `timer.hold.event` | saves a time stamp that marks the current ECG and parameter values for later review and confirms it in the message line | Not Implemented notice; no event is marked, no `eventMarked` action, no Event Summary entry |
| C3-OPT-003 | Event key, held 3 s | `timer.hold.event` | opens a list of up to 14 pre-configured events; a jog press logs the chosen event | Not Implemented notice once at the threshold; the release does nothing |
| C3-OPT-004 | Alarm key (`button_bell`), short press | `release.alarm` before `timer.hold.alarm` | first press opens the alarm history (last 8 alarms with time); each further press confirms the newest alarm and removes it from the status/alarm line | Not Implemented notice (alarm system deferred, MD-2 and MD-3); technical alarm texts stay in the status/alarm line |
| C3-OPT-005 | Alarm key, held 3 s | `timer.hold.alarm` | suspends the physiological alarms for the configured time (15-120 s or permanently, factory 120 s) with a message and a countdown in the status/alarm line; a second hold ends it | Not Implemented notice once at the threshold |
| C3-OPT-006 | Browser key (`button_browser`), short press | `release.browser` before `timer.hold.browser` | prints the event log on the integrated printer | Not Implemented notice |
| C3-OPT-007 | Browser key, held 3 s | `timer.hold.browser` | opens the event log browser with the stored missions and the softkeys `Protocol`, `Trend`, `Config.`, `D-ECG`, `LT-ECG`, `Send`, `Print` | Not Implemented notice once at the threshold |
| C3-OPT-008 | Print key | none | a press starts the real-time printout of the curves and a second press stops any print job; held 3 s prints a screenshot | no entry point: the device art and `layout.svg` have no print key, so nothing can be pressed (MD-16; OQ-502) |
| C3-OPT-009 | Home key (`button_home`), held 3 s | `timer.hold.home` | asks whether to lock the keys and softkeys; a key pressed while they are locked shows how to unlock them | Not Implemented notice once at the threshold; no lock; open menus stay open (C3-OPT-001). A short press (released before 3 s) keeps its in-scope function of 01 and runs on release (OQ-509) |
| C3-OPT-011 | Softkey `Trend` (monitoring mode, slot 3, `button_a3`) | `press.soft3` | opens a softkey context menu with the trend curves of up to 6 vital parameters since switch-on and the trend browser | Not Implemented notice; no softkey context menu opens |
| C3-OPT-021 | Softkey `LT-ECG` (monitoring mode, slot 4, `button_a4`) | `press.soft4` | shows the long-term ECG with monitoring function in place of parameter or curve fields; a second press ends it | Not Implemented notice; the softkey is not highlighted |
| C3-OPT-022 | Softkey `D-ECG` (monitoring mode, slot 5, `button_a5`) | `press.soft5` | shows the preview of all 12 ECG leads; `Start` acquires the diagnostic ECG; refused with `Pacer active - D-ECG not available` while the pacer stimulates | RETIRED: the 12-lead ECG is modelled in [10-twelve-lead](10-twelve-lead.md) (C3-L12-004, C3-L12-006); the softkey no longer shows the notice |
| C3-OPT-023 | Softkey `Views` (monitoring mode, slot 2, `button_a2`) | `press.soft2` | opens the softkey context menu `View 1`..`View 6` (or view names); the highlighted view applies 3 s after the last press | Not Implemented notice; the fixed factory monitoring view stays (MD-6) |
| C3-OPT-012 | Softkey `Connect` (AED and manual panel, slot 6, `button_a6`) | `press.soft6` while the label `Connect` is shown | starts the short-range radio connection to an external chest-compression device (not modelled); while connected, softkeys for that device are added | Not Implemented notice; the label stays as 06 and 07 define it; the softkeys of the external device never appear |
| C3-OPT-013 | Every submenu entry of the main menu | `dial.press` in `ui.subMenu` (C3-OPT-033) | opens the configuration dialogue of that entry (tabs by softkey, `OK`, `Cancel`) or runs the function | Not Implemented notice; the submenu stays open; in-scope settings come from the setup profile (03) (MD-4) |

| ID | Behaviour |
| --- | --- |
| C3-OPT-010 | The Monitor key held 3 s is **not** an entry point: it toggles between the dark and the light palette in every powered-on state (01, C3-CTL-018) and never shows the notice. |
| C3-OPT-014 | Parameter and curve context-menu entries of out-of-scope signals (CPR rate and CPR curve, `P1`..`P4`, `T1`, `T2`, extended oximetry values, values of an external chest-compression device) are not offered (04), so they are not entry points of the notice. |
| C3-OPT-024 | The alarm rows of the parameter context menus (`Alarm ON`, `Autolimits`, `VT/VF alarm ON`, 05, C3-ALM-007) are shown greyed and have no effect; a jog press on such a row shows **no** notice (MD-2). Their look and navigation belong to 04 and 05. |
| C3-OPT-015 | Telemetry, the short-range radio interface, remote text messages, the memory card, the insurance-card reader, mission upload, the CPR feedback sensor (not modelled) and the external chest-compression device (not modelled) have no other entry point: none of their status-line symbols, alarms or messages is ever shown, except those of the 12-lead ECG transmission (10, area `TX`, C3-TX-008, C3-TX-009) (for example no memory-card alarm) (02; 12, "Texts of functions outside the scope"). |
| C3-OPT-025 | A control that another file of this specification marks "Not Implemented notice (11)" shows the notice with the rules C3-OPT-001 and C3-OPT-016..C3-OPT-020, for example the first row of every parameter and curve context menu (field assignment, 04, C3-ECG-033), the SpO2 rows `Fast averaging on` and `Sens. Normal` (04, C3-SPO-007), and the 12-lead ECG softkeys `Config.` (slot 1) and the greyed `22-lead` (slot 6) of the measured state (10, C3-L12-036, DG19). No other control shows it: On/Off, AED, Analyse, Manual, Charge, Shock, Monitor (short and held), Pacer, Back, a short Home press, the jog dial outside a submenu and every softkey with an in-scope label keep the behaviour of their own files. |

## Main menu

The main menu is the configuration entry of the device. Its submenus open, and every submenu entry shows the Not Implemented notice (MD-4). Generic menu geometry and palette tokens are owned by 02 (C3-SCR-061..C3-SCR-067); the rows below fix the content, order, navigation and timing.

| ID | Behaviour |
| --- | --- |
| C3-OPT-026 | Opening: a jog press (`dial.press`) in monitoring mode while no parameter or curve field is highlighted, no menu, context menu or softkey context menu is open, the NIBP user interface is closed and no prompt is shown opens the main menu with `Alarms` highlighted. |
| C3-OPT-027 | Items, top to bottom (13 rows, exact): `Alarms`, `Signals`, `Printer`, `Telemetry`, `Short range`, `ECG`, `Oximetry`, `CO2`, `NIBP`, `IBP`, `Defib`, `Patient`, `System`. (OQ-527) Each row shows a left-pointing triangle (the submenu opens to the left) and the item text centred. |
| C3-OPT-028 | Geometry (02, C3-SCR-061 and C3-SCR-062): a column at the right edge of the curve area, x 487..639 with a 1 px frame, rows x 488..638, 13 rows of 29 px with a 1 px divider (pitch 30) from y 45 to y 434; triangle 8 x 8 px at x 496..503; item text regular, cap 14 px, centred at about x 563. The curves keep running behind the parts of the curve area that the menu does not cover. |
| C3-OPT-029 | `dial.rotate` moves the highlight by one item per detent, clockwise = down (MD-5), and wraps at both ends (`Alarms` -> counter-clockwise -> `System`). |
| C3-OPT-030 | `dial.press` on a main-menu item opens its submenu to the left of the main menu, with its first entry highlighted; the main menu stays visible with its item highlighted. Placement and width (owned here, C3-SCR-064): right frame at x 486, top row level with the selected item, moved up if it would cross y 454, width fitting the longest entry (`Telemetry` about 198 px); submenu rows have the main-menu row metrics of C3-SCR-064, centred text and no triangle (OQ-772). |
| C3-OPT-031 | The submenu entries are exactly those of the table "Main menu tree" below, in that order. Entries for the user OPERATOR are shown like all others (OQ-771). `Telemetry` shows `Connect`, never `Disconnect`, because no connection exists (OQ-772). |
| C3-OPT-032 | In a submenu `dial.rotate` moves the highlight by one entry per detent, clockwise = down, and wraps at both ends like the main menu (02, C3-SCR-064; OQ-770). |
| C3-OPT-033 | `dial.press` on a submenu entry shows the Not Implemented notice (C3-OPT-001); the submenu and the main menu stay open with the same highlight, and the menu timeout restarts (02, C3-SCR-066; MD-3; OQ-788). |
| C3-OPT-034 | Back (`press.back`): in a submenu it closes the submenu and returns to the main menu with the parent item highlighted; in the main menu it closes the main menu; nothing is highlighted afterwards (Back goes up one menu level; 02, C3-SCR-070). |
| C3-OPT-035 | A short Home press (`release.home` before `timer.hold.home`) closes the submenu and the main menu at once (Home leaves all menu levels at once; 02, C3-SCR-071). A held Home key shows the notice and keeps both open (C3-OPT-009). |
| C3-OPT-036 | Timeout: 30 s without any input (key press, softkey press, jog rotation or press) closes the submenu and the main menu; every input restarts it, including an input that shows the notice (MD-4; 02, C3-SCR-072; OQ-519). |
| C3-OPT-037 | Other controls while the main menu or a submenu is open: a short Monitor press closes the menus (01, C3-CTL-017); a softkey press closes the menus and then runs the softkey's function; AED, Analyse, Manual, Charge and Pacer close the menus and then act as in their files; an On/Off press closes the menus and opens `Power off?` at the press (03, C3-PWR-022); Shock acts as in monitoring mode (no effect); the Event, Alarm and Browser keys (short or held) and the held Home key show the notice and the menus stay open (MD-3); a held Monitor key toggles the palette and the menus stay open (02, C3-SCR-073; OQ-510). |
| C3-OPT-038 | Colours: light palette rows `#DEDBDE` with black text, highlighted row `#FFA600` with black text, frame and dividers `#C5C2C5`; dark palette per the menu tokens of 02 (steel-blue rows with white text and white triangles, yellow-orange highlight). The highlighted main-menu item keeps its highlight colour while its submenu is open. |
| C3-OPT-039 | The menus change no device state: no setting changes, no device action, no tone; monitoring values, curves, the status/alarm line, NIBP measurements and pacing in the background continue unchanged under and beside the menu; the softkey line keeps the monitoring labels. |
| C3-OPT-040 | The main menu exists only in monitoring mode. A change of mode (AED, Analyse, Manual, Charge, Pacer), switch-off or a prompt closes it; it is not restored afterwards. Only one menu is open at a time (02, C3-SCR-073). |

### Main menu tree

The submenu order is that of the table (C3-SCR-065; OQ-772). `(OP)` marks entries reserved for the user OPERATOR (information only, C3-OPT-031).

| Main item | Submenu entries in order | Function (one line) | In-scope values in the simulator come from | Source |
| --- | --- | --- | --- | --- |
| `Alarms` | `Settings`, `Limits`, `Autolimits` | alarm volume, suspension time, reminder signal, VT/VF surveillance alarm, covert and clinic mode; manual alarm limits; limits set from the current values | alarm system deferred; printed limits from the setup profile (03) | - |
| `Signals` | `Curves`, `Parameters`, `Views`, `Edit Views` (OP), `Record` (OP) | number and kind of curves; parameter field layout; choice of a preset view; view names; real-time data recording | fixed factory view (MD-6) | - |
| `Printer` | `Curves`, `Trend`, `Trend page`, `D-ECG`, `Settings`, `CPR summary`, `Text message` | printout content and printer settings; CPR quality summary printout (CPR feedback sensor, not modelled); inbox of remote text messages (OQ-527) | none (no printer) | - |
| `Telemetry` | `Connect`, `Abort Fax`, `Settings`, `Services`, `Networks`, `Connections`, `Mission upload`, `Offline mode` | mobile network and wireless LAN connection, fax transmission, services, mission upload, offline mode | none | - |
| `Short range` | `Discovery`, `Settings`, `Connections`, `Connect`, `Disconnect` | short-range radio data interface (OQ-527) | none | - |
| `ECG` | `Settings` | sweep speed, amplitude, QRS marker, automatic curve, QRS/pulse tone enable, dynamic pitch, volume and tone, 20 Hz filter; filters (OP) | setup profile ECG group (03) | - |
| `Oximetry` | `Settings` | sweep speed, automatic curve, pulse tone, respiration-rate source priority, averaging, sensitivity, haemoglobin unit | setup profile Oximetry group (03) | - |
| `CO2` | `Settings` | sweep speed, scale, automatic curve, unit | setup profile CO2 group (03) | - |
| `NIBP` | `Settings` (OP) | interval, automatic measurement, initial mode and pressure, motion tolerance | setup profile NIBP group (03) | - |
| `IBP` | `Settings`, `Calibr. P1`, `Calibr. P2`, `Calibr. P3`, `Calibr. P4` | invasive pressure settings and transducer calibration | none (IBP out of scope) | - |
| `Defib` | `Settings`, `CPR`, `CPR test` (OP) | auto energy, reminder, AED energy lock, preShock CPR, recording, shock protocol, charging tone; metronome rates, ventilation times, CPR interval, voice and metronome volumes, metronome autostart; self test of the CPR feedback module | setup profile Defibrillation and CPR metronome groups (03) | - |
| `Patient` | `Edit Data`, `Erase Data`, `Settings` (OP) | patient data entry and insurance-card data, erasing patient data, data protection settings | none (status line shows `Pat.ID n/a`, 02) | - |
| `System` | `Settings`, `Login`, `Info`, `Events` (OP), `Demo` (OP), `Start Pairing` | time and date, display and colours, language, configuration store/load, access codes and authorisations (OP); user level; system information with battery charge; event names; demo mode; module pairing | setup profile System, Display and Authorisation groups (03) | - |

## Control matrix

States: MON (monitoring mode, no menu), MENU (main menu or submenu open), CTX (parameter, curve or softkey context menu open, monitoring mode), NIBP (NIBP user interface), AED and MAN (every AED and manual state including analysis, charging and ready), PAC (pacer mode, idle, running or paused), PRM (any confirmation prompt, code entry or the electrode placement picture; C3-OPT-016), BOOT (start-up sequence and shutdown image). "notice" = show the Not Implemented notice (C3-OPT-001); "own" = the behaviour of the owning file.

| Control | MON | MENU | CTX | NIBP | AED, MAN | PAC | PRM | BOOT | Refs |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Event short / held 3 s | notice | notice, menus stay | notice, menu stays | notice | notice, charge and timers kept | notice | per C3-OPT-016 | no effect | C3-OPT-002, C3-OPT-003, C3-OPT-016 |
| Alarm short / held 3 s | notice | notice, menus stay | notice, menu stays | notice | notice | notice | per C3-OPT-016 | no effect | C3-OPT-004, C3-OPT-005, C3-OPT-016 |
| Browser short / held 3 s | notice | notice, menus stay | notice, menu stays | notice | notice | notice | per C3-OPT-016 | no effect | C3-OPT-006, C3-OPT-007, C3-OPT-016 |
| Home short | own (01) | closes all menus | own (02) | own (04) | own (06, 07) | own (09) | own | no effect | C3-OPT-009, C3-OPT-035 |
| Home held 3 s | notice | notice, menus stay | notice, menu stays | notice | notice | notice | per C3-OPT-016 | no effect | C3-OPT-009, C3-OPT-016 |
| Monitor held 3 s | palette toggle | palette toggle, menus stay | palette toggle | palette toggle | palette toggle | palette toggle | own (01) | no effect | C3-OPT-010, C3-CTL-018 |
| Softkey `Trend`, `LT-ECG`, `Views` | notice | closes the menus, then notice | own (02) | not shown | not shown | not shown | not shown | not shown | C3-OPT-011, C3-OPT-021, C3-OPT-023, C3-OPT-037 |
| Softkey `Connect` | not shown | not shown | not shown | not shown | notice | not shown | not shown | not shown | C3-OPT-012 |
| Jog press, nothing highlighted, no menu | opens the main menu | - | - | own (04) | own (06, 07) | own (09) | own | no effect | C3-OPT-026; MD-5 |
| Jog press on a submenu entry | - | notice, submenu stays | - | - | - | - | - | - | C3-OPT-013, C3-OPT-033 |
| Jog press on a greyed alarm row of a context menu | - | - | no effect, no notice | - | no effect, no notice | - | - | - | C3-OPT-024; MD-2 |
| Any other key, softkey or jog input while the notice is shown | acts normally; notice stays | acts on the menu; notice stays | acts normally; notice stays | acts normally; notice stays | acts normally; notice stays | acts normally; notice stays | - | - | C3-OPT-017, C3-OPT-019 |

In CTX the "notice" entries of the softkeys depend on 02: a softkey press closes a parameter or curve context menu first and then runs its function (02); for `Trend`, `LT-ECG` and `Views` that function is the notice. The softkey `D-ECG` opens the diagnostic ECG preview (10, C3-L12-004). A notice trigger itself (for example a second `Trend` press) restarts the notice, that is its 3.0 s start again (C3-OPT-018).

### Main menu control matrix

| Control | `ui.mainMenu` | `ui.subMenu` | Refs |
| --- | --- | --- | --- |
| `dial.rotate` | highlight moves one item, wraps | highlight moves one entry, wraps | C3-OPT-029, C3-OPT-032 |
| `dial.press` | opens the submenu of the highlighted item | Not Implemented notice; submenu stays | C3-OPT-030, C3-OPT-033 |
| Back | closes the main menu | back to `ui.mainMenu`, parent highlighted | C3-OPT-034 |
| Home short | closes the main menu | closes submenu and main menu | C3-OPT-035 |
| Home held 3 s | notice; stays | notice; stays | C3-OPT-009, C3-OPT-035 |
| Event, Alarm, Browser (short or held) | notice; stays | notice; stays | C3-OPT-037; MD-3 |
| Monitor short | closes | closes both | C3-OPT-037, C3-CTL-017 |
| Monitor held 3 s | palette toggle; stays | palette toggle; stays | C3-OPT-010, C3-OPT-037 |
| Softkey (any label) | closes, then the softkey's function | closes both, then the softkey's function | C3-OPT-037; OQ-510 |
| AED, Analyse, Manual, Charge, Pacer | closes, then the key's function | closes both, then the key's function | C3-OPT-037, C3-OPT-040 |
| Shock | no effect; stays | no effect; stays | C3-OPT-037; 07 |
| On/Off press | closes, then `Power off?` | closes both, then `Power off?` | C3-OPT-037; 03 |
| 30 s without input | closes | closes both | C3-OPT-036; MD-4 |
| Patient or server events | no effect on the menu | no effect on the menu | C3-OPT-039 |

## Transitions

Region `notice` (orthogonal, states `notice.none` and `notice.shown`) inside `on`. The main menu and its submenus are the states `ui.mainMenu` (item i) and `ui.subMenu` (item i, entry j) of the region `ui` of 02; their transitions are the rows UI05, UI16-UI23 and UI30-UI33 of 02, and the rows NI20-NI31 below only point to them. Guard `noticeAllowed` = the start-up sequence is complete, the shutdown image is not shown and no pacer prompt and no electrode placement picture is shown (C3-OPT-016); power-off prompts and the code entry follow NI19. Timers: `timer.notImplemented` 3.0 s, `timer.menu` 30 s (02), `timer.hold.<key>` 3 s. The rows marked "trigger" below are referred to as the notice triggers.

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| NI01 | `notice.*` | `release.event` (trigger) | `noticeAllowed`, `timer.hold.event` not fired | `notice.shown` | `start:timer.notImplemented`; cancel `timer.hold.event`; no `eventMarked` | C3-OPT-002 |
| NI02 | `notice.*` | `timer.hold.event` (trigger) | `noticeAllowed`, key still down | `notice.shown` | `start:timer.notImplemented`; the following `release.event` has no effect | C3-OPT-003 |
| NI03 | `notice.*` | `release.alarm` (trigger) | `noticeAllowed`, `timer.hold.alarm` not fired | `notice.shown` | `start:timer.notImplemented` | C3-OPT-004 |
| NI04 | `notice.*` | `timer.hold.alarm` (trigger) | `noticeAllowed`, key still down | `notice.shown` | `start:timer.notImplemented`; release ignored | C3-OPT-005 |
| NI05 | `notice.*` | `release.browser` (trigger) | `noticeAllowed`, `timer.hold.browser` not fired | `notice.shown` | `start:timer.notImplemented` | C3-OPT-006 |
| NI06 | `notice.*` | `timer.hold.browser` (trigger) | `noticeAllowed`, key still down | `notice.shown` | `start:timer.notImplemented`; release ignored | C3-OPT-007 |
| NI07 | `notice.*` | `timer.hold.home` (trigger) | `noticeAllowed`, key still down | `notice.shown` | `start:timer.notImplemented`; menus unchanged; release ignored (the short Home function does not run) | C3-OPT-009 |
| NI08 | `notice.*` | `press.soft3` (trigger) | `noticeAllowed`, monitoring mode, label `Trend` | `notice.shown` | close a main menu or context menu first (C3-OPT-037, 02); `start:timer.notImplemented` | C3-OPT-011 |
| NI09 | `notice.*` | `press.soft4` (trigger) | `noticeAllowed`, monitoring mode, label `LT-ECG` | `notice.shown` | as NI08 | C3-OPT-021 |
| NI10 | - | - | - | - | RETIRED: the softkey `D-ECG` opens the preview or shows the pacer refusal, rows DG01 and DG02 of 10 | C3-L12-004, C3-L12-006 |
| NI11 | `notice.*` | `press.soft2` (trigger) | `noticeAllowed`, monitoring mode, label `Views` | `notice.shown` | as NI08; the view is not changed | C3-OPT-023 |
| NI12 | `notice.*` | `press.soft6` (trigger) | `noticeAllowed`, AED or manual mode, label `Connect` | `notice.shown` | `start:timer.notImplemented`; charge, analysis and timers unchanged | C3-OPT-012 |
| NI13 | `notice.*` | `dial.press` (trigger) | `noticeAllowed`, `ui.subMenu` | `notice.shown` | `start:timer.notImplemented`; restart `timer.menu`; submenu unchanged | C3-OPT-013, C3-OPT-033; the `ui` side is UI20 (02) |
| NI14 | any | any trigger of NI01..NI13 | not `noticeAllowed` | same | no effect: no notice, no tone; the pacer prompt, the placement picture or the start-up sequence continues | C3-OPT-016; C3-PAC-094 |
| NI15 | `notice.shown` | `timer.notImplemented` | - | `notice.none` | remove the text; the message line shows the next item or disappears (12) | C3-OPT-001, C3-OPT-019 |
| NI16 | `notice.shown` | `press.<key>`, `press.softN`, `dial.rotate`, `dial.press` | not a notice trigger | same | the notice stays and `timer.notImplemented` runs on; the input is handled by the other regions as usual | C3-OPT-017, C3-OPT-019 |
| NI17 | `notice.shown` | a prompt, code entry or the countdown takes the message line | - | `notice.none` | cancel `timer.notImplemented`; the notice is not shown again | C3-OPT-019, C3-MSG-017 |
| NI18 | `notice.shown` | switch-off (`Power off?` confirmed, hard off, power-down) | - | `notice.none` | cancel `timer.notImplemented` | C3-OPT-019; 03 |
| NI19 | power-off prompt or code entry shown | `press.event`, `press.alarm`, `press.browser`, `press.home` | - | prompt removed | 03 removes the prompt as `Cancel` (C3-PWR-029); Event, Alarm and Browser then follow NI01..NI06; the Home press starts no hold timer and has no further effect | C3-OPT-016; OQ-549, OQ-763 |
| NI20 | - | - | - | - | see UI05 (02): the main menu opens with `Alarms` highlighted | C3-OPT-026 |
| NI21 | - | - | - | - | see UI16 (02): the highlight moves one item, wrapping | C3-OPT-029, OQ-770 |
| NI22 | - | - | - | - | see UI17 (02): the submenu of the item opens with its first entry highlighted | see C3-OPT-030 |
| NI23 | - | - | - | - | see UI19 (02): the highlight moves one entry, wrapping | C3-OPT-032, OQ-770 |
| NI24 | - | - | - | - | see UI21 (02): Back returns to the main menu | see C3-OPT-034 |
| NI25 | - | - | - | - | see UI18 (02): Back closes the main menu | see C3-OPT-034 |
| NI26 | - | - | - | - | see UI23 (02): a short Home press closes both menus | see C3-OPT-035 |
| NI27 | - | - | - | - | see UI22 (02): the 30 s timeout closes both menus | see C3-OPT-036 |
| NI28 | - | - | - | - | see UI32 (02): a short Monitor press closes both menus | see C3-OPT-037 |
| NI29 | - | - | - | - | see UI30 (02): a softkey closes both menus, then acts (`Trend`, `LT-ECG`, `Views`: NI08, NI09, NI11; `D-ECG`: DG01, DG02 of 10) | see C3-OPT-037 |
| NI30 | - | - | - | - | see UI31 (02): a therapy or mode key closes both menus, then acts | C3-OPT-037, C3-OPT-040 |
| NI31 | - | - | - | - | see UI31 (02): an On/Off press closes both menus, then `Power off?` opens at the press (C3-PWR-022) | C3-OPT-037, C3-OPT-040 |
| NI32 | `ui.mainMenu`, `ui.subMenu` | notice trigger NI01..NI07 | - | same | the notice (NI01..NI07); both menus stay open; restart `timer.menu`; a held Monitor key toggles the palette instead (UI33 of 02) | C3-OPT-036, C3-OPT-037; MD-3 |

## Screens

- **Not Implemented notice**: component message line, information style (12, C3-MSG-002); text `Not Implemented`; softkeys 1..7 unchanged; no highlight; ends after 3.0 s, earlier only when a prompt takes the message line or at switch-off (C3-OPT-019). Over the monitoring screen it covers the curve area from y 406; in a therapy mode it covers the instruction line of the panel.
- **Main menu**: component main menu (02); 13 rows as C3-OPT-027 with left triangles; default highlight `Alarms`; softkeys unchanged (monitoring labels `QRS/PT`, `Views`, `Trend`, `LT-ECG`, `D-ECG`, `NIBP`, empty); timeout 30 s; closed by Back, Home, Monitor, mode keys, softkeys, On/Off.
- **Submenu**: component main menu, submenu variant; entries as in the main menu tree; default highlight the first entry; placement and width per 02 (C3-SCR-064); softkeys unchanged; timeout 30 s; Back returns to the main menu.
