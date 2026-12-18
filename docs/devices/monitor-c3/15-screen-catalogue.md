# 15 Screen catalogue

Source: all files of this folder; transition IDs refer to the transition tables of the area files
(`UI` 02-screen, `PW` 03-power-and-setup, `EC`, `MO`, `SP`, `CO`, `NB` 04-monitoring, `AE`
06-aed, `MA`, `CP` 07-manual-therapy, `SY` 08-sync, `PA` 09-pacing, `DG` 10-twelve-lead, `NI`
11-not-implemented),
which [13-statechart](13-statechart.md) keeps.

This file lists every distinct screen, panel, prompt, menu, submenu, softkey context menu, field
state and message state of MonitorC3 with the exact texts, so that the screen can be rendered and
tested without reading the other files first. It is a catalogue, not a requirements file: an entry
restates what the requirement IDs in its `Source` field already define, and where an entry and a
requirement differ the requirement wins and the entry is a defect. The entries carry `SC-NNN` ids,
which are not requirement IDs and are not listed in the conformance file.

Geometry, fonts and colours are not repeated here unless a position or colour is part of the
state; each entry names the component of [02-screen](02-screen.md) (`C3-SCR-xxx`) that defines
them, and for the therapy and pacer panels the panel requirements of 06, 07 and 09. Every entry
exists in the dark palette (setup value `inverted`, the default of every built-in profile) and in
the light palette (setup value `default`); SC-024 switches between them.

## Entry fields

| Field     | Meaning                                                                                                                                                                                            |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Component | the `C3-SCR-xxx` component that draws the entry (layout, fonts, colours), with the panel requirements where 02 delegates them                                                                      |
| Title     | the title text of the panel or menu, `none` when it has no title                                                                                                                                   |
| Content   | the exact lines, rows, texts and softkey labels with their casing, top to bottom and left to right; values in `<angle brackets>` are filled from the device state                                  |
| Default   | the highlighted or default row or value when the entry opens                                                                                                                                       |
| Timeout   | how long the entry stays, or after which input-free time it closes, with the timer name of the area file                                                                                           |
| Controls  | which controls act and the transition rows of the area files (kept by [13-statechart](13-statechart.md)) that perform the action; all other controls follow the control matrices of the area files |
| Source    | the requirement IDs and open questions the entry is derived from                                                                                                                                   |

Notation: `OQ-nnn` is an open question of [open-questions](open-questions.md); the working default
of the question is what the entry shows. Placeholders: `<n>` a number, `<E>` the selected energy
in J, `<X>` an electrode name, `<mode>` a metronome mode text, `<sys>`, `<dia>`, `<MAP>` NIBP
values, `<H:MM>` the time of an NIBP result, `<x>` a lead name. A softkey line is always given as
the seven positions left to right; — is an empty position without effect. "(tab)" marks a filled
tab label of the pacer panel, "(greyed)" a greyed label without effect. `◉` is the jog-dial symbol
drawn before an instruction text; it is not part of the text. "Jog symbol" in a menu row is the
jog-dial symbol at the right end of a row that holds a value.

Message texts are listed once more in the [Message states](#message-states) table with their place
and the transition rows that add or remove them.

## Start, power and prompts

### SC-001 Device off

- Component: C3-SCR-001 (whole screen); LEDs of C3-CTL-042, C3-CTL-043, C3-CTL-044
- Title: none
- Content: Screen black, no text. Operating status LED dark. Power-supply LED dark on battery operation; on mains orange while a present battery is below 100 %, green when every present battery is full or no battery is present. Jog-dial light dark.
- Default: none
- Timeout: none
- Controls: On/Off: start-up with the start mode monitoring, SC-002 (PW01). AED: start-up into AED mode (PW02). Manual: start-up into manual mode, or into monitoring mode with the code prompt SC-009 when the manual code is required (PW03). Every other key, every softkey and the jog dial: no effect. Instructor mains and battery changes update the power-supply LED at once (PW29, PW30).
- Source: C3-PWR-001..C3-PWR-003, C3-PWR-051, C3-PWR-060, C3-PWR-061, C3-CTL-015, OQ-555, OQ-573

### SC-002 Start-up: dark phase and jog-dial light

- Component: C3-SCR-001 (whole screen); LEDs of C3-CTL-042, C3-CTL-044
- Title: none
- Content: Screen dark from the key press `t0` to +3.4 s. Operating status LED lit 0.2 s at +0.8 s, dark for 1.0 s, lit steadily from +2.0 s. At +3.0 s the whole jog-dial cap lit red for 0.6 s. The power-supply LED keeps showing the supply.
- Default: none
- Timeout: +3.4 s, then SC-003 (`timer.boot`, PW04..PW06)
- Controls: No control acts (PW12). A new On/Off press held 8 s switches the device off at once without the shutdown image (PW13, PW14); the hold of the press that switched the device on does not count.
- Source: C3-PWR-010, C3-PWR-012, C3-PWR-013, C3-PWR-061, C3-PWR-063, C3-CTL-044, C3-CTL-056, OQ-540, OQ-543, OQ-566

### SC-003 Splash screen

- Component: C3-SCR-001 (whole screen, independent of the palette)
- Title: none
- Content: Full screen white `#FFFFFF` in both palettes. Centred the neutral wordmark `MonitorC3` followed by three round red module symbols (patient module, display module, defibrillator). Bottom left three grey lines `Starting System`, `Monitor mode`, `Performing Self-Test...` followed by an hourglass symbol, shown for the whole phase; after a start with the AED or Manual key the second line reads `AED mode` or `Manual mode` (catalogue keys `splashStartingSystem`, `splashMonitorMode`, `splashAedMode`, `splashManualMode` and `splashSelfTest` of 12).
- Default: none
- Timeout: 4.2 s, +3.4 s to +7.6 s (`timer.boot`)
- Controls: As SC-002 (PW12..PW14). Then SC-004 after an On/Off start (PW07), or SC-005 at once after an AED or Manual start (PW08).
- Source: C3-PWR-010, C3-PWR-011, OQ-541, OQ-542, OQ-575

### SC-004 Blank white screen

- Component: C3-SCR-001 (whole screen, independent of the palette)
- Title: none
- Content: Plain white screen, no text and no symbol.
- Default: none
- Timeout: 4.1 s, +7.6 s to +11.7 s (`timer.boot`); skipped after an AED or Manual start
- Controls: As SC-002 (PW12..PW14). Then SC-005 (PW09).
- Source: C3-PWR-010, OQ-541, OQ-575

### SC-005 Progressive draw

- Component: C3-SCR-003, C3-SCR-004 (the regions, drawn one after the other)
- Title: none
- Content: From +11.7 s the softkey line at the bottom (the labels of the start mode appear from about +12.2 s to +13.2 s), the rest of the screen white; +14.7 s the curve area turns to the background of the palette; +15.5 s curve labels and flat traces; +19.7 s the parameter area; +20.9 s to +21.1 s the status/alarm line. After an AED or Manual start every phase comes 4.1 s earlier, the home screen is complete at +17.0 s and the therapy panel is drawn with the curve area. The draw ends in the palette of the setup profile.
- Default: none
- Timeout: until +21.1 s, after an AED or Manual start until +17.0 s (`timer.boot`)
- Controls: As SC-002 (PW12..PW14). At the end the home screen of the start mode (PW10): SC-020 for monitoring; SC-101, SC-102, SC-103 or SC-105 for AED mode; SC-131 for manual mode; SC-020 with SC-009 for a Manual start with the code required. With a failed self-test also `Selftest failed`, SC-235 (PW11). The start-up tone (880, 990, 1110 and 1320 Hz, 0.25 s each) follows 1.4 s after the home screen is complete; a passed self-test shows no message.
- Source: C3-PWR-010, C3-PWR-014..C3-PWR-017, C3-PWR-020, C3-PWR-021, C3-SND-005, OQ-541, OQ-544, OQ-545, OQ-574, OQ-575

### SC-006 Power-off prompt

- Component: C3-SCR-036..C3-SCR-039 (message line, question style)
- Title: none
- Content: Full-width band above the softkey line, also over a therapy or pacer panel, with the bold centred text `Power off?` (dark palette: white band, black text; light palette: black band, white text). Softkeys: —, —, —, `OK`, —, —, `Cancel`; the softkey line keeps the colour of the current mode. Softkey 1 `Now` never appears (mission upload is not simulated). The state of the current mode continues under the prompt.
- Default: none
- Timeout: 10 s, then the prompt is removed and the device stays on (`timer.powerOffPrompt`, PW17)
- Controls: Opened at the On/Off key-down while the pacer is not active (PW15), also from the code prompt (PW39); an open menu closes and the highlight is removed first (UI31). `OK`: shutdown image SC-008 (PW18). `Cancel` or the timeout: prompt removed, softkeys of the mode (PW17). Back, Home: prompt removed, nothing else (PW19). Any other key or a jog action: prompt removed as `Cancel`, then that input acts (PW20); Event, Alarm and Browser then show the Not Implemented notice (NI19). On/Off again: prompt kept, only the 8 s hold runs (PW21, PW13, PW14). Blank softkeys: no effect.
- Source: C3-PWR-022..C3-PWR-025, C3-PWR-029, C3-CTL-011, C3-SCR-038, C3-SCR-039, C3-MSG-006, C3-OPT-016, OQ-516, OQ-546, OQ-549, OQ-577

### SC-007 Pacer power-off prompt

- Component: C3-SCR-036..C3-SCR-039 (message line, question style)
- Title: none
- Content: As SC-006 with the text `Switch off pacer? - Power off?`. Softkeys: —, —, —, `OK`, —, —, `Cancel` on the softkey line of the current mode: the pacer panel colour in pacer mode, the monitoring colours while the pacer runs behind monitoring mode (C3-PWR-023, C3-PWR-028, C3-SCR-043). Pacing continues under the prompt.
- Default: none
- Timeout: 10 s, acts as `Cancel`: the device stays on and pacing is unchanged (`timer.powerOffPrompt`, PW17)
- Controls: Opened by On/Off while the pacer is active, in pacer or monitoring mode (PW16, PA40); active means any pacer state with an intensity above 0 mA (C3-PWR-028, C3-PAC-071, OQ-733). `OK`: pacing ends and the device switches off, SC-008 (PW18, PA41). Other controls as SC-006 (PW17, PW19..PW21).
- Source: C3-PWR-023, C3-PWR-028, C3-PWR-029, C3-PAC-071, C3-PAC-101, C3-SCR-043, C3-MSG-006, OQ-548, OQ-733

### SC-008 Shutdown image

- Component: C3-SCR-001 (whole screen, independent of the palette)
- Title: none
- Content: Grey `#CCCCCC` background; bottom left `Shutdown...` followed by an hourglass symbol; centred the neutral wordmark `MonitorC3`; no warning about the modules. The operating status LED stays lit.
- Default: none
- Timeout: 6 s, then the screen goes dark and the operating status LED goes off: SC-001 (`timer.shutdown`, PW22)
- Controls: No key, softkey or jog action acts (PW23). Opened by `OK` in SC-006 or SC-007 (PW18) and at the end of the power-down count (PW26).
- Source: C3-PWR-026, C3-PWR-027, C3-PWR-031, C3-MSG-021, OQ-547, OQ-575

### SC-009 Code prompt, digits 0 to 4

- Component: C3-SCR-036..C3-SCR-039 (message line, information style)
- Title: none
- Content: Text `Enter code: _ _ _ _`; each entered digit replaces the next `_` (after `1` and `2`: `Enter code: 1 2 _ _`). Softkeys: `0`, `1`, `2`, `3`, `4`, `➔`, `Cancel`. Opened from AED mode the AED state continues underneath (analysis, charging, timers, voice prompts).
- Default: digit page 1, no digit entered
- Timeout: none
- Controls: Opened when manual mode is requested while `access.manualDefibCodeRequired` is on and the code is not yet unlocked in this mission: Manual key, Charge key outside manual mode, switch-on with the Manual key (PW34, MA02, AE43), and after `Switch off pacer?` `OK` (PA37). A digit softkey fills the next place; after the fourth digit a correct code enters manual mode, unlocked for the mission (PW35, AE44), a wrong code opens SC-011 (PW36). `➔`: SC-010. `Cancel`, Back, Home: prompt closed, the previous mode stays (PW38, AE45); coming from the pacer prompt the device stays in pacer mode with SC-161. Manual, Charge and the jog dial: no effect. On/Off: SC-006 or SC-007 (PW39). Any other key: prompt closed, then the key acts (PW40).
- Source: C3-PWR-081, C3-PWR-082, C3-PWR-084..C3-PWR-088, C3-AED-072, C3-MAN-056, C3-PAC-092, C3-SET-120, C3-SET-122, OQ-558, OQ-559, OQ-561, OQ-743

### SC-010 Code prompt, digits 5 to 9

- Component: C3-SCR-036..C3-SCR-039 (message line, information style)
- Title: none
- Content: As SC-009 with the softkeys `5`, `6`, `7`, `8`, `9`, `⬅`, `Cancel`. The page stays until it is changed.
- Default: none
- Timeout: none
- Controls: As SC-009; `⬅` returns to the digits 0 to 4 of SC-009.
- Source: C3-PWR-084, OQ-559

### SC-011 Wrong code prompt

- Component: C3-SCR-036..C3-SCR-039 (message line, question style)
- Title: none
- Content: Text `Code invalid - Retry?`. Softkeys: —, —, `Yes`, —, `No`, —, —.
- Default: none
- Timeout: 10 s, closes as `No` (`timer.codeRetry`, PW38)
- Controls: `Yes`: empty code prompt SC-009, page 1 (PW37). `No` or the timeout: prompt closed, the previous mode stays (PW38); coming from the pacer prompt SC-161. On/Off: SC-006 or SC-007 (PW39). Any other key as SC-009 (PW40).
- Source: C3-PWR-087, C3-PWR-088, C3-PAC-092, OQ-560, OQ-743

### SC-012 Power-down count

- Component: C3-SCR-036..C3-SCR-038 (message line, information style)
- Title: none
- Content: Text `System Power-down in <n> sec` counting from `10` down to `1` in 1 s steps, starting with `System Power-down in 10 sec`. Softkeys of the current mode. An open prompt or the code entry closes when the count starts.
- Default: `<n>` = 10
- Timeout: 10 s count, then SC-008 (`timer.powerDown`, PW25, PW26)
- Controls: Starts when mains is off, a battery is present and every present battery is at 0 % (PW24). Mains on or a present battery above 0 %: count stops, text removed (PW27). On/Off: no effect, the count continues; the 8 s hold switches off (PW13, PW14). Every other control acts normally. No battery present and mains off: dark at once without count and shutdown image (PW28).
- Source: C3-PWR-048, C3-MSG-012, C3-MSG-017, OQ-553

## Monitoring view and field states

### SC-020 Monitoring view

- Component: C3-SCR-003..C3-SCR-005, C3-SCR-016..C3-SCR-018, C3-SCR-025, C3-SCR-026, C3-SCR-040..C3-SCR-044, C3-SCR-074..C3-SCR-076
- Title: none
- Content: Status/alarm line SC-021. Parameter row, always all five fields, each with the crossed bell and its limits: `HR` (SC-027, SC-028), `SpO2` and `PR` (SC-029..SC-034), `NIBP` (SC-035..SC-038), `CO2` (SC-039..SC-042). Curve fields top to bottom: 1 `DEauto` or `IIauto` (SC-043), 2 `III` (SC-044), 3 `Pleth` (SC-047), 4 `CO2` (SC-048, SC-049). No message line while nothing needs it. Softkeys: `QRS/PT` with the speaker symbol, `Views`, `Trend`, `LT-ECG`, `D-ECG`, `NIBP`, —; position 7 reads `Metr. off` while the CPR metronome runs. `QRS/PT` is drawn greyed with the crossed speaker while `qrsPulseTone.enabled` is off.
- Default: no field highlighted; curve field 1 label `DEauto` until a valid ECG is seen; `QRS/PT` with the crossed speaker (volume `Off` at every switch-on)
- Timeout: none
- Controls: Jog rotate: SC-025 (UI01). Jog press with nothing highlighted: main menu SC-200 (UI05). `QRS/PT`: SC-075 (MO01); greyed: no effect (MO06). `Views`, `Trend`, `LT-ECG`: SC-220 (NI11, NI08, NI09). `D-ECG`: SC-180 (DG01), or SC-185 while the pacer is active (DG02). `NIBP`: SC-080 (NB01). `Metr. off`: the metronome stops and the label disappears (CP20). AED, Analyse: AED mode (AE01..AE04). Manual, Charge: manual mode without a charge, SC-131 (MA01..MA03). Pacer: SC-160 or SC-161 (PA01, PA02). On/Off: SC-006 (PW15). Monitor short, Back, Home short: no effect. Monitor held 3 s: SC-024 (UI33). Event, Alarm, Browser, Home held: SC-220 (NI01..NI07). Shock: no effect.
- Source: C3-SCR-003, C3-SCR-016, C3-SCR-044, C3-SCR-074..C3-SCR-077, C3-ECG-003, C3-ECG-023, C3-ECG-025, C3-CPR-023, C3-CTL-017, C3-CTL-035, OQ-525, OQ-716

### SC-021 Status/alarm line

- Component: C3-SCR-007..C3-SCR-010, C3-SCR-014, C3-SCR-015
- Title: none
- Content: Left to right: patient label `Pat.ID n/a`; time block alternating every 5 s between the clock symbol with the time of day `HH:MM:SS` and the hourglass symbol with the deployment time since switch-on `m:ss` (from one hour `h:mm:ss`, for example `0:21`, `12:03`, `1:20:16`); the telemetry area (x 347..435) is empty unless a 12-lead ECG transmission runs or has just ended, then it holds the symbol of SC-239..SC-241; energy block SC-022 or SC-023; connection icon at the right end (patient module, display module and therapy module symbols joined by two solid bars, static). An active technical text covers the patient label and the time block (SC-230).
- Default: time of day first after switch-on
- Timeout: phase 5 s (`timer.statusPhase`, UI34)
- Controls: No control acts.
- Source: C3-SCR-007..C3-SCR-010, C3-SCR-014, C3-SCR-015, C3-PWR-073, C3-MSG-001, C3-TX-008, OQ-512, OQ-513

### SC-022 Energy block, battery operation

- Component: C3-SCR-011..C3-SCR-013
- Title: none
- Content: Battery symbol with 0 to 4 bars (bars = min(4, ceil(mean charge / 25)), an absent battery counted as 0 %) followed by the remaining running time `<n> min` with `<n>` = round(1.9 x (charge 1 + charge 2 + charge 3)), for example `570 min` with three full batteries.
- Default: four bars and `570 min` with the `factory` profile
- Timeout: recalculated at once on every battery change and every 10 s (`timer.runTime`, PW30, PW31)
- Controls: No control acts. Mains on: SC-023 4.5 s later (`timer.mainsDisplay`, PW29).
- Source: C3-SCR-011..C3-SCR-013, C3-PWR-042, C3-PWR-043, C3-PWR-057, OQ-550, OQ-551, OQ-572

### SC-023 Energy block, mains operation

- Component: C3-SCR-011, C3-SCR-012
- Title: none
- Content: Plug symbol with a small lightning bolt while a present battery is below 100 % (plain when every present battery is full), followed by the state of charge `<n> %` with `<n>` = round(mean of the three slots, absent = 0), so `0 %` without batteries.
- Default: none
- Timeout: none
- Controls: No control acts. Mains off: SC-022 4.3 s later (PW29). Battery changes recalculate at once (PW30).
- Source: C3-SCR-011, C3-SCR-012, C3-PWR-056, C3-PWR-057, OQ-556, OQ-572

### SC-024 Dark and light palette

- Component: C3-SCR-080..C3-SCR-084 (palette tokens)
- Title: none
- Content: Every element of the current screen in the other palette from the next frame: dark palette (black background, setup value `inverted`) or light palette (white background, setup value `default`). Mode, menus, highlight, values and texts stay. The splash, the blank screen and the shutdown image keep their fixed colours.
- Default: the palette of `display.colours` at switch-on (`inverted` in every built-in profile)
- Timeout: none; the toggle lasts until switch-off
- Controls: Monitor held 3 s in every powered state except the start-up and the shutdown image (UI33); the release that follows does nothing. During the power-off prompts the press first removes the prompt as `Cancel` (PW20).
- Source: C3-SCR-080..C3-SCR-084, C3-CTL-018, C3-OPT-010, C3-SET-023, OQ-520, OQ-575

### SC-025 Field highlight, monitoring mode

- Component: C3-SCR-046..C3-SCR-048
- Title: none
- Content: The whole rectangle of one field inside its separators filled with `fieldHighlight`; content and running trace keep their colours; no outline. Order clockwise: curve fields 1 to 4, then the parameter fields `HR`, `SpO2`, `PR`, `NIBP`, `CO2`, then curve field 1 again; counter-clockwise the reverse.
- Default: the first detent in either direction highlights curve field 1
- Timeout: 10 s after the last jog input while no menu is open (`timer.highlight`, UI03)
- Controls: Rotate: one field, wrapping (UI02). Press: the context menu of the field, SC-060..SC-068 (UI07, MO07). Back: highlight removed (UI04). Home short, Monitor short: removed (UI23, UI32). A softkey, therapy key, mode key or On/Off: removed, then the key acts (UI30, UI31).
- Source: C3-SCR-046..C3-SCR-048, C3-CTL-036, C3-CTL-039, OQ-505, OQ-507

### SC-026 Field highlight, AED, manual and pacer mode

- Component: C3-SCR-047, C3-SCR-100
- Title: none
- Content: As SC-025 over the fields above the panel; order curve fields 1 and 2, then the five parameter fields, with the same start and wrap; the therapy or pacer panel is never highlighted.
- Default: the first detent highlights curve field 1
- Timeout: 10 s (`timer.highlight`, UI03)
- Controls: Only while the jog dial navigates: AED energy locked or confirmed (AE39), manual energy confirmed (SC-134), pacer basic panel without a field selection (PA48). Rotate (UI02); press opens the context menu of the field (UI07); a press with nothing highlighted has no effect (UI06). The AED, manual or pacer state continues while a context menu is open.
- Source: C3-SCR-100, C3-CTL-038, C3-AED-080, C3-MAN-022, C3-PAC-093, OQ-508, OQ-665, OQ-749

### SC-027 HR field with a value

- Component: C3-SCR-018, C3-SCR-021, C3-SCR-024 (parameter field 1)
- Title: `HR`
- Content: Label `HR`, unit `1/min`, crossed bell top right, limits `120` above `50` (a limit set off shows `--`), value in the ECG colour from 18 to 300, from the QRS events while the lead of curve field 1 is valid, redrawn at each QRS. While the pacer is active the value stays numeric, captured paced complexes included.
- Default: none
- Timeout: the first value 5 s after the lead of curve field 1 becomes valid (`timer.hrFirst`, EC16, EC17)
- Controls: No control acts; highlighted, a jog press opens SC-060.
- Source: C3-ECG-017, C3-ECG-018, C3-ALM-002, C3-ALM-003, C3-PAC-039, C3-SET-136, OQ-586

### SC-028 HR field without a value

- Component: C3-SCR-021, C3-SCR-032 (parameter field 1)
- Title: `HR`
- Content: As SC-027 with the no-value bars (two bars of 9 x 4 px) in the value position: before the first value, without a valid ECG in curve field 1, after 3.3 s without a QRS, and while the rate is outside 18 to 300 /min.
- Default: at switch-on
- Timeout: while the cause lasts (`timer.hrNoBeat` 3.3 s, EC18, EC19)
- Controls: As SC-027.
- Source: C3-ECG-017, C3-ECG-018, C3-SCR-032

### SC-029 SpO2 and PR fields, no sensor

- Component: C3-SCR-021, C3-SCR-023, C3-SCR-032 (parameter fields 2 and 3)
- Title: `SpO2`, `PR`
- Content: SpO2 field: label `SpO2`, unit `%`, empty outline of the pulse-signal bar, no-value bars, crossed bell, limits `--` above `90`. PR field: label `PR`, unit `1/min`, no-value bars, crossed bell, limits `120` above `50`. Pleth curve SC-047 with the no-signal line. No text.
- Default: at switch-on without a sensor on the patient
- Timeout: none
- Controls: No control acts. Sensor on: SC-030 (SP01).
- Source: C3-SPO-001, C3-SPO-002, C3-SPO-009, C3-ALM-003, C3-SET-137, C3-SET-138

### SC-030 SpO2 and PR fields, calibrating

- Component: C3-SCR-021, C3-SCR-023, C3-SCR-032 (parameter fields 2 and 3)
- Title: `SpO2`, `PR`
- Content: As SC-029 with an hourglass in place of the crossed bell in the SpO2 field; SpO2 and PR show the no-value bars; status/alarm line text `Oxi: Calibrating` (SC-232).
- Default: none
- Timeout: 10 s (`timer.spo2Ready`), then SC-031 (SP02) or SC-033 (SP03)
- Controls: No control acts. Sensor off before a valid reading: SC-029 (SP05).
- Source: C3-SPO-004, C3-ALM-004, OQ-601

### SC-031 SpO2 and PR fields, measuring

- Component: C3-SCR-021, C3-SCR-023 (parameter fields 2 and 3)
- Title: `SpO2`, `PR`
- Content: SpO2 as an integer from 1 to 100 (no `<50` rule); pulse-signal bar filled from the left by the perfusion index divided by 10 %, full at 10 % and above; PR from 25 to 240 (no-value bars outside); both the mean over `oximetry.averaging` (factory 8 s) and redrawn once per second. Pleth curve with peaks at 70 % of the field. While no valid ECG drives the HR the heart symbol of curve field 1 flashes in the SpO2 colour at each pulse.
- Default: none
- Timeout: none
- Controls: No control acts; highlighted, a jog press opens SC-061 or SC-062.
- Source: C3-SPO-001..C3-SPO-003, C3-SPO-005, C3-SPO-006, C3-SPO-010, C3-SPO-014, OQ-602, OQ-603

### SC-032 SpO2 and PR fields, low perfusion

- Component: C3-SCR-021, C3-SCR-023 (parameter fields 2 and 3)
- Title: `SpO2`, `PR`
- Content: As SC-031; the values continue; pleth peaks at 30 % of the field; status/alarm line text `Oxi: Low perfusion` (SC-232).
- Default: none
- Timeout: while the perfusion index is below 0.3 % (SP07, SP08)
- Controls: As SC-031.
- Source: C3-SPO-005, C3-SPO-009, OQ-603

### SC-033 SpO2 and PR fields, no pulse

- Component: C3-SCR-021, C3-SCR-023, C3-SCR-032 (parameter fields 2 and 3)
- Title: `SpO2`, `PR`
- Content: Pleth flat on its baseline (not the no-signal line); SpO2 and PR show the no-value bars after the averaging time; no text.
- Default: none
- Timeout: while `flags.pulsePresent` is false (SP03, SP09, SP10)
- Controls: As SC-031.
- Source: C3-SPO-009

### SC-034 SpO2 and PR fields, sensor loose

- Component: C3-SCR-021, C3-SCR-023, C3-SCR-032 (parameter fields 2 and 3)
- Title: `SpO2`, `PR`
- Content: No-value bars in both fields, empty pulse-signal bar, pleth no-signal line; status/alarm line text `Oxi sensor loose` (SC-232).
- Default: none
- Timeout: while the sensor is off after a valid reading in this mission (SP04)
- Controls: Sensor on again: SC-030 (SP06).
- Source: C3-SPO-009

### SC-035 NIBP field without a result

- Component: C3-SCR-021, C3-SCR-023 (parameter field 4)
- Title: `NIBP`
- Content: Label `NIBP` top left, `mmHg` bottom left, `--/--`, below left `(--)`, below right three outline stars `☆☆☆`, crossed bell top right, no limits column. The framed indicator `R-wave` above the value while `nibp.rWaveGating` is on and the lead of curve field 1 is valid. During a measurement the field shows nothing of the cuff pressure.
- Default: at every switch-on
- Timeout: none
- Controls: No control acts; highlighted, a jog press opens SC-063.
- Source: C3-NBP-008, C3-NBP-018, C3-NBP-019, C3-NBP-024, C3-NBP-029, C3-ALM-003, OQ-633

### SC-036 NIBP field with a result

- Component: C3-SCR-021, C3-SCR-023 (parameter field 4)
- Title: `NIBP`
- Content: `<sys>/<dia>` without spaces (for example `123/83`), `(<MAP>)` with MAP = round(dia + (sys - dia) / 3), stars `★★★` (no motion and no ECG noise at the result) or `★★☆`; the indicator `R-wave` as SC-035. The values stay until the next result, also during a measurement and in every mode.
- Default: none
- Timeout: none
- Controls: As SC-035.
- Source: C3-NBP-010, C3-NBP-018..C3-NBP-020, C3-NBP-027, OQ-621, OQ-622

### SC-037 NIBP field after a failure or without a signal

- Component: C3-SCR-021, C3-SCR-023 (parameter field 4)
- Title: `NIBP`
- Content: `--/--`, `(--)`, `☆☆☆`; status/alarm line text of the failure kind or `NIBP no signal` (SC-234).
- Default: none
- Timeout: until the next result
- Controls: As SC-035.
- Source: C3-NBP-022, C3-NBP-025, OQ-624, OQ-626

### SC-038 NIBP field in interval mode

- Component: C3-SCR-021, C3-SCR-023 (parameter field 4)
- Title: `NIBP`
- Content: As SC-035, SC-036 or SC-037 plus the countdown `MM:SS` to the next automatic measurement, bold, between the label `NIBP` and the unit `mmHg` (`--:--` before the first start, while a measurement runs and after `Stop`); the clock symbol alternates with the crossed bell in the top right corner, 1 s each.
- Default: `--:--` when `Auto` is selected
- Timeout: countdown in 1 s steps, start to start (`timer.nibpSecond`, `timer.nibpClock`)
- Controls: Set and left in the NIBP user interface (NB19, NB25); countdown NB21..NB24, NB26, NB27.
- Source: C3-NBP-014, C3-NBP-016, C3-ALM-004, OQ-618, OQ-619

### SC-039 CO2 field without a sensor

- Component: C3-SCR-021 (parameter field 5)
- Title: `CO2`
- Content: Label `CO2`, unit `mmHg` (or `kPa`), crossed bell, limits `50` above `30` (`6.7` above `4.0` in kPa), and in the value position `No` / `Sensor` on two centred lines.
- Default: at switch-on without the sensor on the airway
- Timeout: none
- Controls: No control acts. Sensor on: SC-040 (CO01).
- Source: C3-CO2-001, C3-CO2-003, C3-ALM-003, C3-SET-139

### SC-040 CO2 field, sensor starting

- Component: C3-SCR-021, C3-SCR-032 (parameter field 5)
- Title: `CO2`
- Content: `No` / `Sensor` removed; no-value bars; capnogram flat on the zero line (SC-049).
- Default: none
- Timeout: 5 s until the sensor is ready (`timer.co2Ready`, CO02), then the value at the end of the first exhalation
- Controls: Sensor off before it was ready: SC-039 (CO04); off after it was ready: SC-042 (CO03).
- Source: C3-CO2-002, OQ-608

### SC-041 CO2 field, measuring

- Component: C3-SCR-021 (parameter field 5)
- Title: `CO2`
- Content: Value = the maximum CO2 partial pressure of the last exhalation, an integer in mmHg or one decimal in kPa (`5.5`), range 1 to 100 mmHg (no-value bars outside); limits as SC-039. No RR field.
- Default: none
- Timeout: updated at the end of each exhalation and at least every 10 s (`timer.co2Update`, CO06)
- Controls: No control acts; highlighted, a jog press opens SC-064. A unit change converts value and limits at once (CO07).
- Source: C3-CO2-003, C3-CO2-004, C3-CO2-008, OQ-608, OQ-614

### SC-042 CO2 field, sensor loose

- Component: C3-SCR-021, C3-SCR-032 (parameter field 5)
- Title: `CO2`
- Content: No-value bars; capnogram no-signal line (SC-049); status/alarm line text `CO2 sensor loose` (SC-233).
- Default: none
- Timeout: while the sensor is off after it was ready in this mission (CO03)
- Controls: Sensor on again: SC-040 without `No` / `Sensor` (CO05).
- Source: C3-CO2-009, OQ-611

### SC-043 ECG curve field 1

- Component: C3-SCR-026..C3-SCR-030, C3-SCR-033 (curve field 1)
- Title: the curve label
- Content: Label at the top left: `DEauto` or `IIauto` for the auto lead (`DEauto` until a valid ECG is seen; the label keeps the last source when it is lost), otherwise `I`, `II`, `III`, `aVR`, `aVL`, `aVF`, `-aVR`, `V1`..`V6` or `DE`; no gain in the label. Calibration mark with the label `1mV` (37 px at `x1`, 18 px at `x0.5`, 9 px at `x0.25`; at `x2` a 37 px mark labelled `0.5mV`). In the label row the heart symbol for 200 ms at each QRS that drives the HR (in the SpO2 colour when the beats come from the pleth) and, while the 20 Hz filter is on, the framed `20Hz` box right of the heart. QRS markers (filled up-pointing triangles) at the bottom under each QRS that drives the HR while `ecg.qrsMarker` is on, and always in manual mode with the sync mode `Sync` or `Auto Sync`. Trace from x 31 to x 638 (OQ-537) with the erase gap at 25 mm/s (setup). Pacer markers: SC-176.
- Default: `DEauto`, gain `x1`, 25 mm/s, filter off (setup profile)
- Timeout: heart symbol 200 ms (`timer.heartFlash`, EC15)
- Controls: Highlighted, a jog press opens SC-065, in AED and manual mode SC-066. Auto source changes: EC01..EC06; the pads lead is preferred, lead II in pacer mode and while the pacer is active (SC-177).
- Source: C3-ECG-003, C3-ECG-006..C3-ECG-008, C3-ECG-010..C3-ECG-012, C3-ECG-016, C3-SPO-010, C3-SYN-007, C3-PAC-008, OQ-580, OQ-581, OQ-583, OQ-595, OQ-709

### SC-044 ECG curve field 2

- Component: C3-SCR-026..C3-SCR-028, C3-SCR-030, C3-SCR-033 (curve field 2)
- Title: `III`
- Content: Label `III` (or the lead chosen in SC-065), calibration mark and trace as SC-043; no heart symbol, no `20Hz` box and no QRS markers (extras of curve field 1). In the pacer view curve field 2 shows the CO2 curve instead (SC-050).
- Default: `III`
- Timeout: none
- Controls: Highlighted, a jog press opens SC-065.
- Source: C3-ECG-005, C3-ECG-006, C3-ECG-011, C3-SCR-029, C3-SCR-075

### SC-045 ECG curve without a signal

- Component: C3-SCR-033 (curve fields 1 and 2)
- Title: the curve label
- Content: Label unchanged; dotted line (2 px dot, 2 px gap) at the vertical centre of the field in the ECG colour, written by the sweep from the sweep position. No lead-off text before the 4-pole cable delivered a valid ECG in this mission.
- Default: at switch-on without an ECG source
- Timeout: 1 s after an electrode or the cable comes off (`timer.leadOff`, EC07); the trace resumes at the sweep position (EC08)
- Controls: As SC-043.
- Source: C3-ECG-013, C3-ECG-014, C3-ECG-019, C3-ECG-020, OQ-587, OQ-596

### SC-046 ECG lead change

- Component: C3-SCR-027, C3-SCR-030 (curve fields 1 and 2)
- Title: the new curve label
- Content: The label changes at once, the curve field is cleared, and the trace of the new lead starts at the left edge of the trace area 1 s later.
- Default: none
- Timeout: 1 s (`timer.traceStart`, EC20)
- Controls: Opened by confirming a lead in SC-069 (MO12).
- Source: C3-ECG-015, C3-ECG-027

### SC-047 Pleth curve field

- Component: C3-SCR-026, C3-SCR-027, C3-SCR-030, C3-SCR-033 (curve field 3)
- Title: `Pleth`
- Content: Label `Pleth` in the SpO2 colour; normalised curve with peaks at 70 % of the field (30 % with low perfusion), erase-bar sweep at 25 mm/s (setup); the no-signal line without a sensor and after the sensor came off; flat on its baseline without a pulse.
- Default: the no-signal line
- Timeout: none
- Controls: Highlighted, a jog press opens SC-067.
- Source: C3-SPO-005, C3-SPO-009, C3-SPO-013, OQ-603

### SC-048 CO2 curve field without a sensor

- Component: C3-SCR-027, C3-SCR-031, C3-SCR-033 (curve field 4)
- Title: `CO2`
- Content: Label `CO2` followed by `No Sensor`, unit line `mmHg` (or `kPa`), the scale axis with the mid-scale and zero labels, and the no-signal line on the zero line of the scale (C3-CO2-001; the CO2 exception of C3-SCR-033).
- Default: at switch-on without the sensor
- Timeout: none
- Controls: Sensor on: SC-049 (CO01).
- Source: C3-CO2-001, C3-CO2-005, C3-CO2-009, C3-SCR-033

### SC-049 CO2 curve field with the sensor

- Component: C3-SCR-027, C3-SCR-031, C3-SCR-033 (curve field 4)
- Title: `CO2`
- Content: Label `CO2` with the unit line `mmHg` or `kPa`; vertical axis at the left with the mid-scale and zero labels: `30` and `0` at `0 - 60`, `40` and `0` at `0 - 80`, `50` and `0` at `0 - 100`, `4.0` and `0.0` at `0 - 8.0`, `5.3` and `0.0` at `0 - 10.7`, `6.7` and `0.0` at `0 - 13.3`; the area under the trace filled in the CO2 colour, clipped at the top; sweep 6.25 mm/s (setup). While starting (SC-040) the flat zero line; with the sensor loose (SC-042) the no-signal line on the zero line of the scale (C3-CO2-009, C3-SCR-033). The zero label is `0` on every mmHg scale and `0.0` on every kPa scale (C3-CO2-005).
- Default: scale `0 - 60` mmHg, 6.25 mm/s
- Timeout: none
- Controls: Highlighted, a jog press opens SC-068. Unit, scale and sweep changes: CO07, CO08.
- Source: C3-CO2-002, C3-CO2-005, C3-CO2-009, C3-CO2-014, OQ-609, OQ-611

### SC-050 Upper half in AED, manual and pacer mode

- Component: C3-SCR-006, C3-SCR-025, C3-SCR-075
- Title: none
- Content: The status/alarm line and the five parameter fields stay. Defibrillator view in AED and manual mode: curve field 1 `Auto II/DE` (label `DEauto`, `IIauto` while only lead II is valid) with the gain fixed at `x1` and `Auto` off, curve field 2 `III` (C3-AED-004, C3-ECG-003, C3-ECG-004, C3-MAN-060). Pacer view: curve field 1 `Auto II/DE` with lead II preferred, curve field 2 `CO2` (SC-049). A 1 px line at y 263, below it the panel. Returning to monitoring mode restores the monitoring view as it was.
- Default: none
- Timeout: none
- Controls: Highlight and context menus per SC-026; the CO2 curve of the pacer view has SC-068.
- Source: C3-SCR-006, C3-SCR-075, C3-SCR-077, C3-ECG-004, C3-ECG-005, C3-AED-004, C3-MAN-060, C3-PAC-007, C3-PAC-008, OQ-742

## Context menus

Parameter and curve context menus open over their field with the first row highlighted; the
top-left frame pixel lies at the field's left edge + 39 and its top + 9 (parameter field) or + 8
(curve field); a menu that would cross x 639 opens to the left of the field, one that would cross y
454 moves up (OQ-517). Greyed rows are drawn in `menuTextGreyed`. The softkey line keeps its labels.
Menu controls of this section: rotate moves the row highlight, greyed rows included, and stops at
the first and the last row (UI08); a press on the first row shows the Not Implemented notice
SC-220 and the menu stays (MO08); a press on a value row starts editing, SC-069 (MO10); a press on
a greyed row has no effect (MO09); Back closes the menu and the field stays highlighted (UI15);
Home short closes the menu and the highlight (UI23); Monitor short closes them (UI32); the timeout
closes them (UI22); a softkey, therapy key, mode key or On/Off closes them and then acts (UI30,
UI31); Event, Alarm, Browser and Home held show the notice and the menu stays (NI01..NI07).

### SC-060 HR parameter context menu

- Component: C3-SCR-049..C3-SCR-055, C3-SCR-101
- Title: none (first row `HR`)
- Content: Rows top to bottom: `HR` (jog symbol), `Alarm ON` (greyed), `Autolimits` (greyed), `VT/VF alarm ON` (greyed).
- Default: `HR` highlighted
- Timeout: 30 s after the last input (`timer.menu`, UI22)
- Controls: Menu controls of this section (UI08, UI15, UI22, UI23, UI30..UI32, MO08, MO09).
- Source: C3-ECG-028, C3-ECG-033, C3-ALM-007, C3-OPT-024, OQ-591, OQ-635

### SC-061 SpO2 parameter context menu

- Component: C3-SCR-049..C3-SCR-055, C3-SCR-101
- Title: none (first row `SpO2`)
- Content: Rows top to bottom: `SpO2` (jog symbol), `Fast averaging on`, `Sens. Normal` (jog symbol), `Alarm ON` (greyed), `Autolimits` (greyed).
- Default: `SpO2` highlighted
- Timeout: 30 s (`timer.menu`, UI22)
- Controls: Menu controls of this section; a press on `Fast averaging on` or `Sens. Normal` shows SC-220 and the menu stays (MO13).
- Source: C3-SPO-007, C3-ECG-033, C3-ALM-007, OQ-591, OQ-602, OQ-635

### SC-062 PR parameter context menu

- Component: C3-SCR-049..C3-SCR-055, C3-SCR-101
- Title: none (first row `PR`)
- Content: Rows top to bottom: `PR` (jog symbol), `Alarm ON` (greyed), `Autolimits` (greyed).
- Default: `PR` highlighted
- Timeout: 30 s (`timer.menu`, UI22)
- Controls: Menu controls of this section.
- Source: C3-SPO-008, C3-ECG-033, C3-SCR-050, C3-SCR-052, C3-ALM-007, OQ-591

### SC-063 NIBP parameter context menu

- Component: C3-SCR-049..C3-SCR-055, C3-SCR-101
- Title: none (first row `NIBP`)
- Content: Rows top to bottom: `NIBP` (jog symbol), `Alarm ON` (greyed), `Autolimits` (greyed). No `Auto ON` and no `Start NIBP` row.
- Default: `NIBP` highlighted
- Timeout: 30 s (`timer.menu`, UI22)
- Controls: Menu controls of this section.
- Source: C3-NBP-026, C3-ECG-033, C3-ALM-007, OQ-591, OQ-627

### SC-064 CO2 parameter context menu

- Component: C3-SCR-049..C3-SCR-055, C3-SCR-101
- Title: none (first row `CO2`)
- Content: Rows top to bottom: `CO2` (jog symbol), unit row `mmHg` or `kPa` (jog symbol), scale row with the current scale such as `0 - 60` (jog symbol), `Alarm ON` (greyed), `Autolimits` (greyed).
- Default: `CO2` highlighted
- Timeout: 30 s (`timer.menu`, UI22)
- Controls: Menu controls of this section; the unit and scale rows are edited in SC-069 and close the menu on confirm (MO10..MO12, CO07, CO08).
- Source: C3-CO2-013, C3-CO2-008, C3-ECG-033, C3-ALM-007, OQ-591, OQ-610

### SC-065 ECG curve context menu

- Component: C3-SCR-049..C3-SCR-055
- Title: none (first row `ECG`)
- Content: Rows top to bottom: `ECG` (jog symbol), lead row `Auto II/DE` or `Lead <x>` (jog symbol), sweep row such as `25 mm/s` (jog symbol), gain row such as `x1` (jog symbol), filter row `20 Hz filter on` while the filter is off or `20 Hz filter Off` while it is on (action row without symbol). The value rows show the current values.
- Default: `ECG` highlighted
- Timeout: 30 s (`timer.menu`, UI22)
- Controls: Menu controls of this section; lead, sweep and gain rows: SC-069; a press on the filter row toggles the filter for all ECG curves, closes the menu and the field stays highlighted (EC21, EC22, UI10).
- Source: C3-ECG-016, C3-ECG-026, C3-ECG-027, C3-ECG-033, C3-SCR-052, OQ-591, OQ-598

### SC-066 ECG curve context menu of curve field 1 in AED and manual mode

- Component: C3-SCR-049..C3-SCR-055, C3-SCR-101
- Title: none (first row `ECG`)
- Content: As SC-065 with the lead row `Auto II/DE` and the gain row `x1` greyed without effect; the sweep and filter rows work. Curve field 2 keeps SC-065: its gain row works and sets the common gain, which curve field 1 shows again in monitoring mode, while curve field 1 stays at `x1` (OQ-638); in pacer mode SC-065 applies to both curve fields.
- Default: `ECG` highlighted
- Timeout: 30 s (`timer.menu`, UI22)
- Controls: Menu controls of this section; a press on a greyed row has no effect (MO09).
- Source: C3-ECG-004, C3-ECG-010, OQ-597, OQ-638

### SC-067 Pleth curve context menu

- Component: C3-SCR-049..C3-SCR-055
- Title: none (first row `Pleth`)
- Content: Rows top to bottom: `Pleth` (jog symbol), sweep row such as `25 mm/s` (jog symbol).
- Default: `Pleth` highlighted
- Timeout: 30 s (`timer.menu`, UI22)
- Controls: Menu controls of this section; the sweep row is edited in SC-069 and closes the menu on confirm (SP13).
- Source: C3-SPO-013, C3-ECG-033, OQ-591, OQ-607

### SC-068 CO2 curve context menu

- Component: C3-SCR-049..C3-SCR-055
- Title: none (first row `CO2`)
- Content: Rows top to bottom: `CO2` (jog symbol), unit row `mmHg` or `kPa` (jog symbol), sweep row such as `6.25 mm/s` (jog symbol), scale row such as `0 - 60` (jog symbol); current values.
- Default: `CO2` highlighted
- Timeout: 30 s (`timer.menu`, UI22)
- Controls: Menu controls of this section; the value rows are edited in SC-069 and close the menu on confirm (CO07, CO08).
- Source: C3-CO2-007, C3-CO2-008, C3-ECG-033, OQ-591

### SC-069 Context menu row in edit

- Component: C3-SCR-051, C3-SCR-054, C3-SCR-055 (`menuEdit` row)
- Title: none
- Content: The edited row in `menuEdit` with the jog symbol drawn filled; rotation shows the next or previous value in the row. Lists in rotation order (clockwise = down the list): lead `Auto II/DE`, `Lead DE`, `Lead I`, `Lead II`, `Lead III`, `Lead aVR`, `Lead aVL`, `Lead aVF`, `Lead -aVR`, then `Lead V1`..`Lead V6` only while the lead set is `twelveLead`; ECG sweep `12.5 mm/s`, `25 mm/s`, `50 mm/s`; gain `Auto`, `x0.25`, `x0.5`, `x1`, `x2`; pleth sweep `12.5 mm/s`, `25 mm/s`, `50 mm/s`; CO2 unit `mmHg`, `kPa`; CO2 sweep `3.13 mm/s`, `6.25 mm/s`, `12.5 mm/s`, `25 mm/s`; CO2 scale `0 - 60`, `0 - 80`, `0 - 100` (in kPa `0 - 8.0`, `0 - 10.7`, `0 - 13.3`).
- Default: the current value
- Timeout: 30 s, discards the value and closes the menu (`timer.menu`, UI22)
- Controls: Rotate steps the value and stops at both ends (UI11, MO11). Press confirms, applies at once, closes the menu and the field stays highlighted (MO12, UI12); a new lead gives SC-046. Back leaves the edit with the old value (MO14, UI14). Home short discards and closes (UI23).
- Source: C3-ECG-027, C3-ECG-032, C3-SPO-013, C3-CO2-007, C3-CO2-008, C3-SCR-051, C3-SCR-054, OQ-592, OQ-598

## Softkey context menus

The metronome and sync softkey context menus are in [Manual panels](#manual-panels) (SC-141..SC-143).

### SC-075 QRS softkey context menu

- Component: C3-SCR-056..C3-SCR-060 (column standing on the softkey line above position 1)
- Title: none
- Content: Rows bottom to top: `Off`, `4`, `6`, `8`, `10`. Softkey 1 reads `QRS/PT` with the speaker symbol of the applied volume: crossed speaker `Off`, plain speaker `4`, one wave `6`, two waves `8`, three waves `10`; the QRS/pulse tone sounds with the column open. Other softkeys unchanged: `QRS/PT`, `Views`, `Trend`, `LT-ECG`, `D-ECG`, `NIBP`, — (or `Metr. off`).
- Default: `Off` highlighted and applied at the opening press (the tone stops, crossed speaker), whatever the volume was
- Timeout: 3 s after the last press or detent; the applied volume stays (`timer.softkeyMenu`, MO03)
- Controls: Opened by `QRS/PT` in monitoring mode (MO01). `QRS/PT` again: one row up, applied at once, `10` wraps to `Off` (MO02). Rotate: one row, clockwise = larger volume, no wrap, applied at once (MO04). Jog press, Back, Home short, Monitor short: column closes, the volume stays (MO05, UI32). `Views`, `Trend`, `LT-ECG`: SC-220 and the column stays (UI29). `D-ECG`: the column closes because the softkey labels change, then SC-180 (DG01, C3-SCR-058); while the pacer is active SC-185 and the column stays. `NIBP`: column closes, SC-080 opens (UI35). `Metr. off`: the column closes because the softkey labels change, then the metronome stops and the label disappears (UI35, C3-SCR-058). AED, Analyse, Manual, Charge, Pacer: column closes, then the key acts (UI36). On/Off: column closes, then SC-006 or SC-007 (UI36, C3-CTL-011).
- Source: C3-ECG-022..C3-ECG-025, C3-ECG-034, C3-SCR-056..C3-SCR-059, C3-CTL-011, OQ-518, OQ-589, OQ-699

## NIBP user interface

The NIBP user interface covers x 0..639, y 264..455 (over curve fields 3 and 4) in monitoring mode;
the parameter row and curve fields 1 and 2 stay live. Colours: light palette background `#0000A5`
with white texts; dark palette background `#40B0E8` with dark navy `#002850` texts and black boxes
with white text for selected or edited items. It closes with `Close`, Back, Home short, Monitor
short, and with a key that selects AED, manual or pacer mode; a running measurement and the
interval continue in the background (NB03).

### SC-080 NIBP user interface, large view

- Component: layout of C3-NBP-002 over curve fields 3 and 4, colours of C3-NBP-031; softkey line C3-SCR-040..C3-SCR-043
- Title: `NIBP`
- Content: Left: `NIBP` (bold), `mmHg`, the framed indicator `R-wave` while active, an arrow `➜` left of the vertical pressure scale at the height of the initial pressure, the scale with the labels `300`, `200`, `100`, `0` and an empty cuff bar. Centre: `--/--` large, `(--)` with `☆☆☆` to its right, `Last: --:--`. Bottom row above the softkeys: the patient mode `Adult` above `Mode` and the initial pressure `180` above `Initial`. Softkeys: `Mode`, `Initial`, `Interv.` (greyed), `Auto`, `View`, `Start`, `Close`.
- Default: large view; patient mode and initial pressure from the setup profile (`Adult`, `180`); at the first opening of a mission with `nibp.autoEnabled` on, `Auto` selected (SC-082)
- Timeout: none
- Controls: Opened by `NIBP` in monitoring mode (NB01). `Mode`: next patient mode `Adult`, `Child`, `Neonate`, `Adult` with the setup initial pressure of the mode (`180`, `120`, `90`) (NB15). `Initial`: SC-085 (NB16). `Auto`: SC-082 (NB19). `View`: SC-088 (NB02). `Start` with a cuff on the patient: SC-083 (NB04); without a cuff: SC-084 (NB05). `Close`, Back, Home, Monitor: closed (NB03). AED, Manual, Charge, Pacer: closed, then the mode change (NB03). Jog: no effect outside SC-085.
- Source: C3-NBP-001, C3-NBP-002, C3-NBP-004..C3-NBP-006, C3-NBP-015, C3-NBP-017, C3-NBP-024, C3-NBP-029, C3-NBP-031, OQ-615, OQ-620, OQ-628, OQ-630, OQ-633

### SC-081 NIBP user interface with a result

- Component: as SC-080
- Title: `NIBP`
- Content: As SC-080 with `<sys> / <dia>` large (spaces around the slash, for example `123 / 83`), `(<MAP>)` with the stars `★★★` or `★★☆`, and `Last: <H:MM>` (local time of the result, hour without a leading zero, for example `9:32`). The initial pressure becomes `<sys>` + 30 rounded to the nearest 10 within the range of the mode (`123/83` gives `150`).
- Default: none
- Timeout: none
- Controls: As SC-080; after the result the lockout SC-086 runs first.
- Source: C3-NBP-010, C3-NBP-013, C3-NBP-020, OQ-617, OQ-621, OQ-622

### SC-082 NIBP user interface in interval mode

- Component: as SC-080
- Title: `NIBP`
- Content: As SC-080 or SC-081 with the softkey `Auto` drawn inverted (light palette white box with navy text, dark palette black box with white text) and `Interv.` active: `Mode`, `Initial`, `Interv.`, `Auto` (inverted), `View`, `Start`, `Close`. The bottom row adds the interval `MM:SS` above `Interv.` (`05:00` from `nibp.autoIntervalMin`) and above `Auto` the countdown `MM:SS` to the next automatic measurement, or `--:--` before the first start, while a measurement runs and after `Stop`. The NIBP field shows SC-038.
- Default: interval `05:00`, countdown `--:--`
- Timeout: countdown in 1 s steps, start to start (`timer.nibpSecond`)
- Controls: `Interv.`: next interval `01:00`, `02:00`, `03:00`, `05:00`, `10:00`, `15:00`, `30:00`, `60:00`, then `01:00`; a running countdown is recalculated start to start, not below `00:00` (NB26). `Start`: the first automatic measurement (NB20). At `00:00` the next measurement starts by itself as soon as no measurement and no lockout runs (NB23, NB24). `Auto` again: interval and countdown removed, a running measurement continues (NB25). `Stop`: `--:--`, no automatic start until `Start` (NB27).
- Source: C3-NBP-004, C3-NBP-014..C3-NBP-016, OQ-618, OQ-629

### SC-083 NIBP measuring

- Component: as SC-080
- Title: `NIBP`
- Content: The cuff bar fills the pressure scale from `0` up to the initial pressure, then falls linearly to `0`; no numeric cuff pressure; the value area keeps the previous result or `--/--`, `(--)`, `Last: --:--`. Softkeys: `Mode` (greyed), `Initial` (greyed), `Interv.` (greyed unless `Auto` is selected), `Auto`, `View`, `Stop`, `Close`.
- Default: none
- Timeout: realistic profile 32 mmHg/s up, 6 mmHg/s down, result 1.0 s after the bar reaches 0 (36.7 s at 180 mmHg); demo profile 4.9 s up, 4.8 s down, result 1.0 s later (`timer.nibpResult`)
- Controls: `Start` becomes `Stop` in the frame of the press and the bar rises 0.1 s later (NB04). `Stop`: the bar drops to 0, no value, the previous result stays, no lockout (NB12). Result: SC-081 with SC-086 (NB08). Armed failure: SC-087 (NB09); failure now: SC-087 (NB10); pulseless snapshot: SC-087 with `NIBP no signal` (NB11). Cuff off: the bar drops to 0, no value, no text (NB13). `Close`: closed, the measurement continues (NB03).
- Source: C3-NBP-007..C3-NBP-009, C3-NBP-012, C3-NBP-028, OQ-616, OQ-631

### SC-084 NIBP start without a cuff

- Component: as SC-080
- Title: `NIBP`
- Content: Softkey 6 reads `Stop`; `Mode` and `Initial` are greyed as during a measurement (OQ-637); the cuff bar stays at `0`. Softkeys: `Mode` (greyed), `Initial` (greyed), `Interv.` (greyed unless `Auto` is selected), `Auto`, `View`, `Stop`, `Close`. After 3 s the status/alarm line shows `NIBP inflating impossible` (SC-234), no value, then the lockout SC-086; in interval mode the schedule continues.
- Default: none
- Timeout: 3 s (`timer.nibpNoCuff`, NB06)
- Controls: `Stop` during the 3 s: back to SC-080 without a lockout (NB12).
- Source: C3-NBP-023, OQ-625, OQ-637

### SC-085 NIBP initial pressure edit

- Component: as SC-080
- Title: `NIBP`
- Content: The initial pressure in the bottom row boxed (light palette white box with navy digits, dark palette black box with white digits); the arrow `➜` at the height of the value. Softkeys unchanged: `Mode`, `Initial`, `Interv.` (greyed unless `Auto` is selected), `Auto`, `View`, `Start`, `Close`.
- Default: the current initial pressure
- Timeout: none
- Controls: Rotate: ±10 mmHg within the range of the mode (Adult 120-280, Child 80-170, Neonate 60-140), clockwise higher, stops at the ends (NB17). Jog press or `Initial`: the edit ends, value kept (NB18). `Mode`: the edit ends, then the next mode; `Start`: the edit ends and the measurement starts; `View`: the edit stays; `Close`, Back, Home: closed, value kept (NB03).
- Source: C3-NBP-006, OQ-628

### SC-086 NIBP lockout

- Component: as SC-080
- Title: `NIBP`
- Content: The result (SC-081) or the dashes (SC-087); softkeys: `Mode` (greyed), `Initial` (greyed), `Interv.` (greyed), `Auto` (greyed), `View`, `Start` (greyed), `Close`.
- Default: none
- Timeout: 5 s after a result or failure, then the measurement softkeys are active again (`timer.nibpLockout`, NB14)
- Controls: `View` (NB02) and `Close` (NB03) act; the greyed softkeys have no effect.
- Source: C3-NBP-011, OQ-624, OQ-629

### SC-087 NIBP failure or no signal

- Component: as SC-080
- Title: `NIBP`
- Content: The bar dropped to `0`; `--/--`, `(--)`, `☆☆☆` in the large view and in the field; status/alarm line text of the kind (SC-234): `weakPulse` `NIBP weak signal`, `motion` `NIBP noisy/erratic signal`, `timeOut` `NIBP measurement failed`, `overpressure` `NIBP cuff overpressure`, `airLeak` `NIBP inflating impossible`, plus `NIBP automeas. failed` for an automatic measurement; a pulseless snapshot gives `NIBP no signal`. Then the lockout SC-086.
- Default: none
- Timeout: the texts stay until the next start, at most 60 s (`timer.nibpText`, NB29)
- Controls: Opened by NB09, NB10, NB11; the next start removes the texts (NB04, NB05).
- Source: C3-NBP-022, C3-NBP-025, OQ-623, OQ-624, OQ-626

### SC-088 NIBP trend view

- Component: trend layout of C3-NBP-003 over curve fields 3 and 4
- Title: `NIBP`
- Content: Left part and bottom row as SC-080. The last five results of the mission, newest first: the first row larger (`<sys> / <dia>`, `(<MAP>)`, stars, `<H:MM>`), a separator line, then four smaller rows; rows without a result stay empty; failures are not listed. Softkeys as in the large view of the same measurement state.
- Default: none
- Timeout: none
- Controls: `View`: back to the large view (NB02); other softkeys as SC-080.
- Source: C3-NBP-003, OQ-624

## AED panels

All entries are the AED variant of the therapy panel over y 264..479 with the upper half SC-050;
SC-100 is the common layout and the entries list what changes. Common AED controls: `Metronome`
opens SC-142 (AE40); `Connect` shows SC-221 (AE41); Manual and Charge leave to manual mode without a
charge, or open SC-009 when the code is required (AE42, AE43); Monitor short leaves to monitoring
mode (AE46); Pacer leaves to pacer mode (AE47); AED has no effect (AE49); On/Off opens SC-006 (AE52);
Back and Home short close an open menu; Event, Alarm, Browser and Home held show SC-221; the jog
dial navigates the fields (AE39) unless the energy selection SC-104 is active. Leaving AED mode
during an analysis or with a charge stops the analysis and discharges silently.

### SC-100 AED therapy panel

- Component: C3-SCR-006, C3-SCR-040..C3-SCR-043 (therapy panel, AED variant of C3-AED-011..C3-AED-025)
- Title: `Defibrillator` (line 1) and `AED` (line 2); with `Analyse AED` ► `Autostart` enabled the outlined label `Auto Analyse` follows `AED`, also during the analysis
- Content: Metronome line `Metronome: off` or `Metronome: <mode>` (`Adult 30:2`, `Adult cont.`, `Child 30:2`, `Child 15:2`, `Child cont.`). Energy box with the AED energy in large digits and a smaller `J` (`200` `J`; `0 J` without the therapy cable). Impedance boxes `LOW`, `OK`, `HIGH` with the caption `Impedance`: `OK` filled with the pads on the patient, `HIGH` with the cable connected and the pads off, none without the cable; `LOW` never filled. Vertical charge bar (empty, filling, full). Pie chart of the CPR interval while `CPR cycle` is on (outline only before the first start; outline and a radius line at 12 o'clock after a reset). Counter column: `mm:ss ⧗` mode clock, `n ⚡` shock counter, `mm:ss ◔` CPR timer (from 60 min `hh:mm:ss`). During an analysis the progress bar under the metronome line. Divider at y 406 and the instruction line below it (bold, centred; `◉` before it while the energy selection is active). Softkeys: `Metronome`, —, —, —, —, `Connect`, `Cancel`; with `Auto energy AED` ► `Locked` disabled, in `aed.connect` with the cable and in the idle states: `Metronome`, `Energy`, `100`, `200`, —, `Connect`, `Cancel`. From monitoring mode the curve area is redrawn 0.7 s and the panel is complete 1.8 s after the AED key; from manual mode only the panel content changes, within 0.2 s.
- Default: mode clock `00:00` at the entry from monitoring or pacer mode and at switch-on (it continues across a switch between AED and manual mode); shock counter `0` and CPR timer `00:00` at switch-on
- Timeout: none
- Controls: Common AED controls of this section.
- Source: C3-AED-004, C3-AED-005, C3-AED-011..C3-AED-025, C3-AED-054, C3-AED-068, C3-SET-105, OQ-660, OQ-664, OQ-667, OQ-668, OQ-674

### SC-101 AED: connect therapy electrodes, cable not connected

- Component: as SC-100
- Title: `Defibrillator` / `AED`
- Content: Instruction `Connect therapy electrodes`; energy box `0 J`, plain; no impedance class; softkeys `Metronome`, —, —, —, —, `Connect`, `Cancel` (no energy softkeys, also with unlocked energy); no voice, no tone; status/alarm line `Connect therapy electr.` (SC-236).
- Default: none
- Timeout: none; leaves when the electrodes are usable
- Controls: Cable and pads on: SC-103 (AE05) or SC-105 (AE06); cable on with the pads off: SC-102 (AE07). Analyse: no effect (AE50). `Cancel`: CPR timer `00:00` and running (AE30). Common AED controls.
- Source: C3-AED-026, C3-AED-027, C3-AED-078, OQ-643, OQ-644, OQ-673

### SC-102 AED: connect therapy electrodes, pads off the patient

- Component: as SC-100
- Title: `Defibrillator` / `AED`
- Content: Instruction `Connect therapy electrodes` (`◉` before it while the energy selection is active); energy box with the AED energy (highlighted while selecting); `HIGH` filled; softkeys `Metronome`, —, —, —, —, `Connect`, `Cancel`, with unlocked energy `Metronome`, `Energy`, `100`, `200`, —, `Connect`, `Cancel`; status/alarm line `Therapy electrodes loose` once the pads had contact (SC-236).
- Default: energy selection active at AED entry when the energy is unlocked
- Timeout: none; leaves when the electrodes are usable
- Controls: Pads on: SC-103 (AE05) or SC-105 (AE06). Cable off: SC-101 (AE07). Analyse: no effect (AE50). `Energy`, `100`, `200` and the jog dial: SC-104 (AE35..AE38). `Cancel`: CPR timer reset (AE30). Common AED controls.
- Source: C3-AED-028, C3-AED-065, OQ-643, OQ-658

### SC-103 AED: press Analyse

- Component: as SC-100
- Title: `Defibrillator` / `AED`
- Content: Instruction `Press Analyse` (`◉` before it while the energy selection is active); energy box with the AED energy; `OK` filled; voice "Press Analyse." once, 0.5 s after the entry (at mode entry 0.5 s after the AED key), not repeated; softkeys `Metronome`, —, —, —, —, `Connect`, `Cancel`, with unlocked energy `Metronome`, `Energy`, `100`, `200`, —, `Connect`, `Cancel`.
- Default: energy selection active at the entry when the energy is unlocked
- Timeout: none
- Controls: Analyse: SC-106 (AE11). `Cancel`: CPR timer `00:00` (AE30). Electrodes lost: SC-101 or SC-102 (AE08). Energy: SC-104 (AE35..AE38). Common AED controls.
- Source: C3-AED-006, C3-AED-027, C3-AED-033, C3-AED-056, C3-AED-086, OQ-642, OQ-645

### SC-104 AED: energy selection

- Component: as SC-100
- Title: `Defibrillator` / `AED`
- Content: Only with `Auto energy AED` ► `Locked` disabled, in SC-102 and in the idle states SC-103 and SC-110..SC-113: energy box filled in the highlight colour with the digits in the panel colour, `◉` before the instruction; softkeys `Metronome`, `Energy`, `100`, `200`, —, `Connect`, `Cancel`. With `Locked` enabled (factory) the energy box stays plain and no `◉` appears in any AED state.
- Default: active at AED entry and at every return to an idle state from the analysis or shock states
- Timeout: none
- Controls: `Energy`: selection active (AE35). `100`, `200`: that energy at once (AE36). Rotate: one step in 2, 3, 4, 5, 10, 15 ... 200 J, clockwise larger, no wrap (AE37). Jog press: confirmed, box plain, `◉` removed (AE38). The selection also ends at the Autostart warning and at an analysis start.
- Source: C3-AED-064..C3-AED-067, C3-AED-080, OQ-658, OQ-665

### SC-105 AED: Autostart warning

- Component: as SC-100
- Title: `Defibrillator` / `AED` `Auto Analyse`
- Content: Instruction `Do not touch patient - Analysing heart rhythm` without `◉`; energy box plain; no progress bar; voice "Do not touch patient. Analysing heart rhythm." at the start; the metronome pauses; softkeys `Metronome`, —, —, —, —, `Connect`, `Cancel`.
- Default: none
- Timeout: 3 s, then SC-106 with the instruction `Analysing heart rhythm` and no voice (`timer.autoWarning`, AE12)
- Controls: `Cancel`: SC-113 without voice (AE29). Electrodes lost: SC-101 or SC-102 (AE09). Analyse, Shock, AED: no effect (AE50, AE51, AE49). Common AED controls.
- Source: C3-AED-034, C3-AED-041, C3-AED-059, C3-AED-061, OQ-645, OQ-646, OQ-648

### SC-106 AED: analysing

- Component: as SC-100
- Title: `Defibrillator` / `AED`
- Content: Instruction `Do not touch patient` (analysis started by Analyse) or `Analysing heart rhythm` (started by Autostart), without `◉`; energy box plain; outlined progress bar at x 14..196, y 366..388, filling from the left in twelfths: two twelfths at t0 + 0.2 s, one more each second, full from t0 + 10.2 s until the decision; charge bar filling from t0 + 5.2 s when block 1 is shockable; after an Analyse press the voice "Do not touch patient. Analysing heart rhythm." at t0 + 0.9 s; the CPR timer starts if it is not running; the metronome pauses; softkeys `Metronome`, —, —, —, —, `Connect`, `Cancel`.
- Default: none
- Timeout: decision at t0 + 8.6 s or t0 + 12.6 s (`timer.block`)
- Controls: Decision: SC-109 (AE15), SC-107 (AE16), SC-108 (AE17), SC-111 (AE18); block ends AE13, AE14. `Cancel`: SC-113 without voice (AE29). Electrodes lost: SC-101 or SC-102 (AE09). Analyse, Shock, AED: no effect (AE50, AE51, AE49). Common AED controls.
- Source: C3-AED-019, C3-AED-033..C3-AED-036, C3-AED-041, C3-AED-043, OQ-646, OQ-648, OQ-650, OQ-792

### SC-107 AED: charging after a shockable result

- Component: as SC-100
- Title: `Defibrillator` / `AED`
- Content: Instruction unchanged from SC-106 (`Do not touch patient` or `Analysing heart rhythm`); progress bar removed; charge bar filling; no `Charging` text; no voice; `tone-charging` only with `Charging tone` ► `AED` enabled; softkeys `Metronome`, —, —, —, —, `Connect`, `Cancel`.
- Default: none
- Timeout: charge time 0.5 s + 4.8 s x E / 200 J (5.3 s at 200 J), then SC-109 (`timer.charge`, AE19)
- Controls: `Cancel`: SC-112 (AE28). Analyse: discharge and a new analysis, SC-106 (AE34). Electrodes lost: discharge, SC-101 or SC-102 (AE10). Shock: no effect (AE51). Common AED controls.
- Source: C3-AED-043, C3-AED-044, C3-AED-077, C3-AED-079, OQ-666, OQ-670, OQ-671

### SC-108 AED: preShock CPR

- Component: as SC-100
- Title: `Defibrillator` / `AED`
- Content: Instruction `Perform preShock CPR`; metronome line `Metronome: preShock CPR`; progress bar removed; charge bar filling, then full; `tone-ready` from charge complete; no voice; N compression tones only with `preShock CPR` ► `Metronome` enabled; softkeys `Metronome`, —, —, —, —, `Connect`, `Cancel`.
- Default: none
- Timeout: (N + 1) x 60 / adult compression rate s from the decision (6.6 s for N = 10 at 100 /min), then the metronome line returns and 0.3 s later SC-109 (`timer.preShock`, `timer.deliverPrompt`, AE20..AE22)
- Controls: Shock: no effect (AE51). `Cancel`: SC-112 (AE28). Analyse: SC-106 (AE34). Electrodes lost: SC-101 or SC-102 (AE10). Common AED controls.
- Source: C3-AED-045, C3-AED-047, C3-AED-048, C3-AED-062, OQ-651, OQ-652, OQ-653

### SC-109 AED: deliver shock

- Component: as SC-100
- Title: `Defibrillator` / `AED`
- Content: Instruction `Deliver shock`; charge bar full; `tone-ready` continuous (about 1378 Hz); voice "Deliver shock." 0.5 s after the text appears; softkeys `Metronome`, —, —, —, —, `Connect`, `Cancel`.
- Default: none
- Timeout: 30 s, then internal discharge and SC-112 (`timer.internalDischarge`, AE27)
- Controls: Shock held 0.2 s: delivery, SC-110 (AE23, AE25); released earlier: nothing delivered (AE24). `Cancel`: SC-112 (AE28). Analyse: SC-106 (AE34). Electrodes lost: SC-101 or SC-102 (AE10). The metronome resumes 10 s after readiness without a shock (AE33). Common AED controls.
- Source: C3-AED-045, C3-AED-046, C3-AED-049, C3-AED-052, C3-AED-061, OQ-654, OQ-675

### SC-110 AED: shock performed

- Component: as SC-100
- Title: `Defibrillator` / `AED`
- Content: Instruction `Shock performed - Perform CPR` (`◉` before it while the energy selection is active) within 0.4 s of the delivery; charge bar empty; `tone-ready` stopped; shock counter +1; CPR timer `00:00` and running; pie cleared; voice "Shock performed." 0.5 s after the delivery; softkeys `Metronome`, —, —, —, —, `Connect`, `Cancel`, with unlocked energy `Metronome`, `Energy`, `100`, `200`, —, `Connect`, `Cancel`.
- Default: none
- Timeout: 4.6 s after the delivery, then SC-113 with "Perform CPR." (`timer.note`, AE26)
- Controls: Analyse: SC-106 (AE11). `Cancel`: CPR timer `00:00` (AE30). Energy: SC-104. Electrodes lost: SC-101 or SC-102 (AE08). Common AED controls.
- Source: C3-AED-049..C3-AED-051, C3-AED-057, OQ-655

### SC-111 AED: shock not recommended

- Component: as SC-100
- Title: `Defibrillator` / `AED`
- Content: Instruction `Shock not recommended` (`◉` before it while the energy selection is active); progress bar removed; a running or completed charge discharged internally; CPR timer `00:00`; voice "Shock not recommended." 0.5 s after the result; the metronome resumes; Shock stays locked; softkeys as SC-110.
- Default: none
- Timeout: 4.6 s, then SC-113 with "Perform CPR." (`timer.note`, AE26)
- Controls: As SC-110.
- Source: C3-AED-038, C3-AED-055, C3-AED-057, OQ-655

### SC-112 AED: shock aborted

- Component: as SC-100
- Title: `Defibrillator` / `AED`
- Content: Instruction `Shock aborted - Perform CPR` (`◉` before it while the energy selection is active), no voice; charge bar empty; charging or ready tone stopped; CPR timer `00:00`; the metronome resumes; softkeys as SC-110.
- Default: none
- Timeout: 4.6 s, then SC-113 with "Perform CPR." (`timer.note`, AE26)
- Controls: As SC-110.
- Source: C3-AED-052, C3-AED-054, C3-AED-057, OQ-656

### SC-113 AED: perform CPR

- Component: as SC-100
- Title: `Defibrillator` / `AED`
- Content: Instruction `Perform CPR` (`◉` before it while the energy selection is active); the pie fills with the CPR timer; voice "Perform CPR." at the entry, not after `Cancel` during an analysis; softkeys as SC-110.
- Default: none
- Timeout: until the CPR timer reaches `Algorithm` ► `Interval` (factory 2 min), then SC-103 (AE31) or SC-105 (AE32)
- Controls: Analyse: SC-106 (AE11). `Cancel`: CPR timer `00:00` (AE30). Electrodes lost: SC-101 or SC-102 (AE08). Common AED controls.
- Source: C3-AED-054, C3-AED-056, C3-AED-057, C3-AED-078, OQ-657

## Manual panels

All entries are the manual variant of the therapy panel over y 264..479 with the upper half SC-050;
SC-130 is the common layout. Softkeys of the idle states: `Metronome`, `Sync`, `100`, `200`, —,
`Connect`, `Cont.CPR`; while charging, ready, holding Shock and aborting: `Metronome`, `Sync`, `100`,
`200`, —, `Connect`, `Cancel`. Instruction priority, highest first: `Ready for shock`, `Charging`,
`Connect therapy electrodes`, the temporary texts `Shock performed - Perform CPR` and `Shock
aborted`, `Assess heart rhythm`, `Select energy / Charge energy`; `◉` stands before the instruction
while the jog dial is assigned to the energy, never with `Ready for shock`. Common manual controls:
`Metronome` opens SC-142 (CP01); `Sync` opens SC-141 (SY01); `Connect` shows SC-221 (MA30); AED,
Analyse: AED mode, a charge discharged silently (MA27); Monitor short: monitoring mode (MA28);
Pacer: pacer mode, the metronome off (MA29); On/Off: SC-006, the therapy state continues; Event,
Alarm, Browser, Home held: SC-221; pads off the patient: `HIGH` (MA31); pads on: `OK` (MA32).

### SC-130 Manual therapy panel

- Component: C3-SCR-006 (therapy panel, manual variant with the geometry and colours of C3-AED-011..C3-AED-025)
- Title: `Defibrillator` (line 1) and `Manual` (line 2)
- Content: Metronome line `Metronome: off` or `Metronome: <mode>`; sync boxes `ASYNC` and `SYNC`, with the caption `Auto Sync.` in Auto Sync mode (SC-140); energy box with the selected energy `<E>` and a smaller `J` (highlighted while the jog dial is assigned, plain after the jog press; always the selected energy, also while charging and ready); impedance boxes `LOW`, `OK`, `HIGH` with the caption `Impedance` (`OK` with the pads on the patient, `HIGH` with the pads plugged in but off the patient, none without pads plugged in); charge bar; pie; counter column `mm:ss ⧗`, `n ⚡`, `mm:ss ◔`; divider; instruction line; softkeys of the idle or the charge states.
- Default: energy `200` (`Auto energy man.` ► `Adult`) at the first entry of a mission, later the energy last selected; the jog dial assigned to the energy at every entry; sync mode `Auto Sync` at the first entry
- Timeout: none
- Controls: Common manual controls of this section.
- Source: C3-MAN-005..C3-MAN-015, C3-MAN-020, C3-MAN-021, C3-MAN-045, C3-MAN-046, C3-MAN-049, C3-MAN-059, C3-MAN-062, C3-SYN-015, OQ-668, OQ-687, OQ-705, OQ-712

### SC-131 Manual: switching to manual mode

- Component: C3-SCR-001 (whole screen)
- Title: none
- Content: The previous screen stays; the manual panel is not drawn yet.
- Default: none
- Timeout: 1.5 s, then SC-132 or SC-133 (`timer.manualEntry`, MA05)
- Controls: Every key, softkey and jog input is ignored except On/Off. Opened by Manual or Charge from monitoring, AED or pacer mode (MA01) and after a switch-on with the Manual key (MA04).
- Source: C3-MAN-001..C3-MAN-004, C3-MAN-058, OQ-681

### SC-132 Manual: assess heart rhythm

- Component: as SC-130
- Title: `Defibrillator` / `Manual`
- Content: Instruction `Assess heart rhythm` (`◉` before it while the jog dial is assigned); softkeys `Metronome`, `Sync`, `100`, `200`, —, `Connect`, `Cont.CPR`. At the entry text only; at each whole multiple of the CPR interval while idle also the voice "Assess heart rhythm." once.
- Default: shown at every entry while `Reminder Man.` ► `Analyse` is enabled (factory)
- Timeout: until the first key, softkey or jog action, Charge or a CPR timer restart
- Controls: Any input removes it before its own action (MA26); reminder due (MA25); `Cont.CPR`: CPR timer `00:00`, text removed (MA24); Charge: SC-136 (MA11). A multiple reached while charging, ready, holding, aborting or during a temporary text is skipped.
- Source: C3-MAN-048, C3-MAN-061, C3-SND-011, OQ-682, OQ-683

### SC-133 Manual: select energy, jog dial on the energy

- Component: as SC-130
- Title: `Defibrillator` / `Manual`
- Content: Instruction `Select energy / Charge energy` with `◉` before it; energy box highlighted; impedance class per the pads; charge bar empty; softkeys `Metronome`, `Sync`, `100`, `200`, —, `Connect`, `Cont.CPR`.
- Default: none
- Timeout: none
- Controls: Rotate: one level of 2, 3, 4, 5, 10, 15 ... 195, 200 J, clockwise higher, stops at 2 J and 200 J (MA06, MA07). Jog press: SC-134 (MA08). `100`, `200`: that energy at once (MA10). Charge with the pads plugged in: SC-136 (MA11). `Cont.CPR`: CPR timer `00:00` (MA24). Pads unplugged: SC-135 (MA33). Shock, Manual, Back, Home short: no effect. Common manual controls.
- Source: C3-MAN-014, C3-MAN-017, C3-MAN-019, C3-MAN-021, C3-MAN-047, C3-MAN-062, OQ-684, OQ-685, OQ-697

### SC-134 Manual: select energy, energy confirmed

- Component: as SC-130
- Title: `Defibrillator` / `Manual`
- Content: Instruction `Select energy / Charge energy` without `◉`; energy box plain; softkeys `Metronome`, `Sync`, `100`, `200`, —, `Connect`, `Cont.CPR`.
- Default: none
- Timeout: none
- Controls: Rotate and press: field highlight and context menus, SC-026. Manual: SC-133 (MA09). `100`, `200`: that energy, the jog dial back on the energy (MA10). Charge: SC-136 (MA11). `Cont.CPR`: CPR timer `00:00` (MA24). Back and Home short act on a highlight or context menu. Common manual controls.
- Source: C3-MAN-022..C3-MAN-024, C3-MAN-026

### SC-135 Manual: connect therapy electrodes

- Component: as SC-130
- Title: `Defibrillator` / `Manual`
- Content: Instruction `Connect therapy electrodes` (`◉` before it while the jog dial is assigned); no impedance box filled; the energy box keeps the energy; curve field 1 falls back to `IIauto` or the no-signal line; softkeys `Metronome`, `Sync`, `100`, `200`, —, `Connect`, `Cont.CPR`; status/alarm line `Connect therapy electr.` (SC-236).
- Default: none
- Timeout: while the pads are not plugged into the device
- Controls: Charge: no effect, no tone (MA12). Pads plugged in: the idle text by priority, impedance from the patient (MA35). Common manual controls.
- Source: C3-MAN-035, C3-MAN-063, OQ-691

### SC-136 Manual: charging

- Component: as SC-130
- Title: `Defibrillator` / `Manual`
- Content: Instruction `Charging` (`◉` before it while the jog dial is assigned); charge bar filling linearly from the bottom; the energy box keeps `<E>`; softkeys `Metronome`, `Sync`, `100`, `200`, —, `Connect`, `Cancel`; silent unless `Charging tone` ► `Man. Defib.` is enabled (`tone-charging`). An open softkey context menu stays open.
- Default: none
- Timeout: t(E) = 0.5 s + 4.8 s x E / 200 J, x 1.3 with a low therapy module battery and mains off (`timer.charge`), then SC-137 (MA13)
- Controls: `Cancel`: internal discharge, idle text, `Cont.CPR`, CPR timer `00:00` (MA14). `100`, `200`: discharge, then the new energy (MA15). Rotate with the jog dial assigned: discharge and one level in the rotation direction (MA16); jog press: confirmed (MA08). Pads unplugged: discharge, SC-135 (MA34). Charge, Shock: no effect. Common manual controls.
- Source: C3-MAN-027..C3-MAN-030, C3-MAN-032, C3-MAN-033, C3-MAN-036, C3-MAN-037, OQ-686, OQ-689, OQ-690, OQ-692

### SC-137 Manual: ready for shock

- Component: as SC-130
- Title: `Defibrillator` / `Manual`
- Content: Instruction `Ready for shock` without `◉`; charge bar full; softkeys `Metronome`, `Sync`, `100`, `200`, —, `Connect`, `Cancel`; `tone-ready` continuous (about 1378 Hz) until the shock or a discharge; nothing flashes; the metronome pauses. The same panel during the shock hold (Async, up to 0.2 s) and the sync hold (Sync, Auto Sync), in every sync mode.
- Default: none
- Timeout: 30 s, then internal discharge as `Cancel` (`timer.readyTimeout`, MA17, SY15)
- Controls: Shock in Async with the impedance `OK`: hold 0.2 s, then SC-138 (MA18, MA20); released before: nothing delivered (MA19). Shock in Sync or Auto Sync: sync hold, delivery 15 ms after the next QRS (SY10, SY11), in Auto Sync asynchronously 1 s after the press without a QRS (SY14); released before: nothing delivered (SY13). Shock with the impedance `HIGH` or `LOW`: SC-139 (MA21, SY12). `Cancel`: discharge (MA14). `100`, `200`: discharge, then the new energy (MA15). Rotate: no effect on the energy while the jog dial is assigned, field highlight after the jog confirmation. Pads unplugged: discharge, SC-135 (MA34). The metronome resumes 10 s after ready without a shock (CP19). Common manual controls.
- Source: C3-MAN-031, C3-MAN-038, C3-MAN-040, C3-MAN-041, C3-SYN-009..C3-SYN-011, C3-SYN-018, C3-SYN-021, C3-CPR-015, OQ-695, OQ-702, OQ-710, OQ-714

### SC-138 Manual: shock performed

- Component: as SC-130
- Title: `Defibrillator` / `Manual`
- Content: Instruction `Shock performed - Perform CPR` (`◉` before it while the jog dial is assigned); charge bar empty; shock counter +1; CPR timer `00:00` (pie outline and radius line); softkeys `Metronome`, `Sync`, `100`, `200`, —, `Connect`, `Cont.CPR`; no tone, no voice, no dimming; the sync mode stays.
- Default: none
- Timeout: 2.4 s, then the idle text (`timer.instrMsg`, MA23)
- Controls: Controls of SC-133 or SC-134.
- Source: C3-MAN-041, C3-MAN-043, C3-MAN-045, C3-MAN-062, C3-SYN-012, C3-SYN-013

### SC-139 Manual: shock aborted

- Component: as SC-130
- Title: `Defibrillator` / `Manual`
- Content: For 0.5 s after the Shock press `Ready for shock` with the softkeys `Metronome`, `Sync`, `100`, `200`, —, `Connect`, `Cancel` and `tone-ready` (state `manual.aborting`); then internal discharge: instruction `Shock aborted` (`◉` before it while the jog dial is assigned), charge bar empty, `tone-ready` stopped, softkeys `Metronome`, `Sync`, `100`, `200`, —, `Connect`, `Cont.CPR`; shock counter unchanged; CPR timer `00:00`.
- Default: none
- Timeout: 0.5 s (`timer.shockAbort`, MA22), then 3 s (`timer.instrMsg`, MA23), then the idle text
- Controls: During the 0.5 s `Cancel` discharges at once (MA14) and Shock and Charge have no effect; afterwards the controls of SC-133 or SC-134.
- Source: C3-MAN-040, C3-SYN-021, OQ-694

### SC-140 Sync indicator

- Component: C3-SCR-006 (sync boxes of C3-MAN-008 in the manual panel)
- Title: none
- Content: Boxes `ASYNC` and `SYNC` under the metronome line; the caption `Auto Sync.` centred under both only in Auto Sync mode. Filled box (highlight fill, text in the panel colour) by how the next shock would be released: Async mode `ASYNC` with a valid ECG on curve field 1; Sync mode `SYNC` while QRS complexes are detected (the last QRS less than 2 s old), none otherwise; Auto Sync mode `SYNC` while QRS complexes are detected, `ASYNC` with a valid ECG but no QRS. No valid ECG on curve field 1: no box filled. In Sync and Auto Sync mode every detected QRS is marked by the QRS triangle under the complex in curve field 1, whatever the setup `QRS marker`. Not shown in AED mode.
- Default: Auto Sync mode at the first manual entry of a mission
- Timeout: none
- Controls: Changed by SC-141 (SY05); the boxes follow SY18 and SY19.
- Source: C3-MAN-008, C3-SYN-004, C3-SYN-006..C3-SYN-008, C3-SYN-015, C3-SYN-016, OQ-708, OQ-709, OQ-712

### SC-141 Sync softkey context menu

- Component: C3-SCR-056..C3-SCR-060 (column standing on the softkey line above position 2)
- Title: none
- Content: Rows top to bottom `Async.`, `Sync.`, `Auto Sync.` (with the periods), x about 92..237. Manual mode only; the softkey line keeps the labels of the manual state.
- Default: the active sync mode highlighted
- Timeout: 3 s after the last `Sync` press or jog step; the highlighted mode becomes active (`timer.softkeyMenu`, SY05)
- Controls: `Sync` again: one row up, cyclic `Auto Sync.`, `Sync.`, `Async.` (SY03). Rotate: one row, cyclic, clockwise down (SY04). Jog press: applies and closes (SY05). Back, Home short: closes without a change (SY06). `Metronome`: applies, then SC-142 (SY07). `100`, `200`, `Connect`, `Cont.CPR` or `Cancel`: act as in the manual state and the menu stays (UI29), except a softkey whose function changes the softkey labels (`Cancel`, `100` or `200` while charging or ready): the menu closes without applying, then the softkey acts (UI35). Charge, Shock, Manual: act and the menu stays (UI36, C3-MAN-028, C3-SCR-058). On/Off: closes without applying, then SC-006 (UI36, C3-CTL-011). AED, Analyse, Monitor short, Pacer: closes without applying, then the mode change (SY08). While charging or ready an applied change keeps the charge (SY09).
- Source: C3-SYN-001..C3-SYN-003, C3-SYN-005, C3-SYN-014, C3-SYN-017, C3-SCR-058, C3-SCR-059, C3-MAN-028, C3-CTL-011, OQ-699, OQ-711, OQ-715

### SC-142 Metronome softkey context menu

- Component: C3-SCR-056..C3-SCR-060 (column standing on the softkey line above position 1, top frame at y 287)
- Title: none
- Content: Rows top to bottom `Volume <n>` (jog symbol at its right end; `<n>` the compression tone volume, factory `10`), `Child cont.`, `Child 15:2`, `Child 30:2`, `Adult cont.`, `Adult 30:2`, `Off`; x about 6..150. Opens in AED and manual mode over the panel; the therapy state continues and the softkey line keeps its labels.
- Default: the running mode highlighted, `Off` while the metronome is stopped
- Timeout: 3 s after the last softkey press or jog step: the highlighted mode applies; with `Volume <n>` highlighted the menu closes without a change (`timer.softkeyMenu`, CP06)
- Controls: Opened by `Metronome` (CP01, CP02, SY07). `Metronome` again: one mode row up, cyclic, skipping `Volume` (CP03). Rotate: one row through all seven, cyclic, clockwise down (CP04). Jog press on a mode row: applies and closes (CP05); on `Volume <n>`: SC-143 (CP07). Back, Home short: closes without a change (CP12). `Sync` in manual mode: applies, then SC-141 (SY02). Softkeys 3 to 7: act as in the therapy state and the menu stays (UI29), except a softkey whose function changes the softkey labels (in manual mode `Cancel`, `100` or `200` while charging or ready): the menu closes without applying, then the softkey acts (UI35). Charge, Shock and Manual in manual mode, Shock in AED mode: act and the menu stays (UI36, C3-MAN-028, C3-SCR-058). Charge and Manual in AED mode select manual mode: the menu closes without applying, then the mode change (UI36). On/Off: closes without applying, then SC-006 (UI36, C3-CTL-011). AED, Analyse, Monitor, Pacer: closes without applying, then the mode change (UI36). An applied mode sets the metronome line `Metronome: <mode>` or `Metronome: off` (CP13, CP14, CP22).
- Source: C3-CPR-001..C3-CPR-005, C3-CPR-022, C3-AED-060, C3-SCR-057..C3-SCR-059, C3-MAN-028, C3-CTL-011, OQ-699, OQ-700, OQ-704

### SC-143 Metronome volume edit

- Component: C3-SCR-051, C3-SCR-055 (edit look of a row of SC-142)
- Title: none
- Content: The row `Volume <n>` in `menuEdit` with the filled jog symbol; the other rows unchanged.
- Default: the current volume
- Timeout: 3 s, closes with the old value (`timer.softkeyMenu`, CP11)
- Controls: Rotate: `<n>` ±1 within 3 to 10, stops at the ends (CP08). Jog press: the volume for the rest of the mission (compression tones and, unless `Vent. tone` is `Off`, ventilation tones), closes (CP09). Back: leaves editing with the old value (CP10). Home short: closes with the old value (CP12). `Metronome`: no effect.
- Source: C3-CPR-006, C3-SND-015, OQ-701

## Pacer panels and prompts

All entries are the pacer panel over y 264..479 (component C3-SCR-006 with the layout of
C3-PAC-009..C3-PAC-015) with the pacer view above it (SC-050). Left column: `Pacer`, the mode
`DEMAND` or `FIX`, and `(OVERDRIVE)` under `DEMAND` while OVERDRIVE is selected. Value fields:
`Intensity` with `<n>mA` (`0mA`, `10mA` to `150mA`) and `Frequency` with `<n>/min` (`70/min` after
switch-on and after a reset), digits and the smaller unit without a space. Softkeys 1 and 2 are
empty in every pacer state. A pacer prompt replaces the instruction text and relabels the softkeys
with plain answer labels; the left column and the values stay. Common pacer controls: Pacer and
Monitor short leave to monitoring mode (PA28, PA29, PA49); Event, Alarm, Browser and Home held show
SC-221, except during a pacer prompt and the placement picture (no effect); during a pacer prompt
any other key or jog action closes it as `No` or `Cancel`, then Pacer, Monitor, AED, Analyse,
Manual, Charge and On/Off act while Back, Home, Shock and the jog dial do nothing further (PA52).

### SC-160 Pacer: electrode placement picture

- Component: C3-SCR-006 (pacer panel); picture window of C3-PAC-004
- Title: left column `Pacer` / `DEMAND` behind the picture
- Content: Window of about x 121..520, y 160..388 with a 1 px frame in the panel colour, over the bottom of curve field 1, curve field 2 and the panel above the divider: a line drawing of an upper torso with the front pad (red, filled) at the level of the lower third of the sternum and the rear pad (blue, hatched) beside the spine below the left shoulder blade, joined by a dashed cable line (light palette: white window, black lines; dark palette: black window, pale grey lines). Behind it the panel shows `0mA` and `70/min`. Instruction `Recommended electrode placement`. Softkeys: —, —, —, `OK`, —, —, —.
- Default: shown at the first entry to pacer mode after a switch-on
- Timeout: none
- Controls: `OK`: SC-161 (PA03). Pacer, Monitor short: monitoring mode, the picture counts as shown (PA49). AED, Analyse, Manual, Charge: mode entry without a prompt (PA39). On/Off: SC-006. Jog, Event, Alarm, Browser, Home held: no effect.
- Source: C3-PAC-001, C3-PAC-003, C3-PAC-004, C3-PAC-083, C3-PAC-094, C3-OPT-016, OQ-720, OQ-729

### SC-161 Pacer: basic panel, inactive

- Component: C3-SCR-006 (pacer panel)
- Title: left column `Pacer` / `DEMAND` (or `FIX`)
- Content: `0mA` and `<n>/min`; instruction `Select intensity/frequency`, or `Connect pacer cable` while the pads are not plugged into the device; no `STIM`. Softkeys: —, —, `Intens.` (tab), `Mode`, `Freq.` (tab), —, —.
- Default: DEMAND, `0mA`, `70/min` after switch-on and after a reset; otherwise the kept mode and frequency
- Timeout: none
- Controls: `Intens.`: SC-162 (PA04). `Freq.`: SC-163 (PA05). `Mode`: SC-164 (PA16). Pads plugged in or unplugged: the instruction switches (PA45). AED, Analyse, Manual, Charge: mode entry without a prompt, values kept (PA39). Pacer, Monitor short: monitoring mode, values kept (PA28). On/Off: SC-006. Jog: field highlight and context menus (PA48). Back, Home short: remove a highlight.
- Source: C3-PAC-002, C3-PAC-009..C3-PAC-016, C3-PAC-018, C3-PAC-064, C3-PAC-069, C3-PAC-087, OQ-732, OQ-738

### SC-162 Pacer: intensity selected

- Component: C3-SCR-006 (pacer panel)
- Title: left column `Pacer` / `<mode>`
- Content: Intensity box filled with the selection colour and its value in the panel colour; instruction `Select intensity` with `◉` before it. Softkeys, all plain: —, —, `Intens.` (greyed), `Mode`, `Freq.`, —, `OK`. Each detent shows the new value in the same frame; a new intensity applies to the next pulse at once.
- Default: the current intensity
- Timeout: 10 s without a detent ends the selection (`timer.pacerSelect`, PA09)
- Controls: Rotate clockwise: `0` → `10` → `15` ... `150` mA (PA06); counter-clockwise the same steps down to `0` (PA07); no step beyond `0` or `150`. Above 0 mA the pacer becomes active: running (PA10), circuit open with the pads off the patient, or SC-173 in DEMAND or OVERDRIVE without a valid lead II (PA11); at `0` mA it becomes inactive (PA15). Clockwise at `0` with the pads not plugged in: no effect (PA12). `OK`, jog press, Back, Home short, timeout: the basic panel of the therapy state (PA09). `Freq.`: SC-163 (PA53). `Mode`: SC-164 (PA16).
- Source: C3-PAC-019..C3-PAC-024, C3-PAC-028, C3-PAC-062, C3-PAC-064, OQ-721, OQ-734, OQ-736

### SC-163 Pacer: frequency selected

- Component: C3-SCR-006 (pacer panel)
- Title: left column `Pacer` / `<mode>`
- Content: Frequency box filled; instruction `Select frequency` with `◉` before it. Softkeys, all plain: —, —, `Intens.`, `Mode`, `Freq.` (greyed), —, `OK`. A new frequency applies at once.
- Default: the current frequency
- Timeout: 10 s without a detent ends the selection (`timer.pacerSelect`, PA09)
- Controls: Rotate: ±5 /min within 30..150 in FIX and DEMAND, ±1 /min within 30..300 in OVERDRIVE, clockwise higher, no step beyond the limits (PA08). `OK`, jog press, Back, Home short, timeout: basic panel (PA09). `Intens.`: SC-162 (PA53). `Mode`: SC-164 (PA16).
- Source: C3-PAC-025..C3-PAC-028, OQ-721

### SC-164 Pacer: mode selection

- Component: C3-SCR-006 (pacer panel)
- Title: left column `Pacer` / `<mode>`
- Content: Instruction `Select mode`. Softkeys: —, —, `FIX`, `DEMAND`, `OVR`, —, —; the label of the current mode is greyed without effect; `OVR` is greyed unless the mode is DEMAND with a valid lead II and a numeric HR. Pacing continues meanwhile.
- Default: none
- Timeout: 10 s without a press, mode unchanged (`timer.pacerSelect`, PA50)
- Controls: `FIX`: FIX, OVERDRIVE ends (PA17). `DEMAND`: DEMAND (PA18); from FIX without a valid lead II SC-174 (PA19). `OVR`: OVERDRIVE with the frequency = displayed HR - 10 rounded down to a multiple of 5 within 30..300 and the line `(OVERDRIVE)` (PA20). Leaving OVERDRIVE sets a frequency above 150 or not a multiple of 5 to the next lower multiple of 5, at most 150. Back, Home short, timeout: closes unchanged (PA50). Jog: no effect.
- Source: C3-PAC-029..C3-PAC-031, C3-PAC-033, C3-PAC-084, C3-PAC-085, OQ-722, OQ-723, OQ-724

### SC-165 Pacer: basic panel, running

- Component: C3-SCR-006 (pacer panel)
- Title: left column `Pacer` / `DEMAND` or `FIX` (`(OVERDRIVE)` in OVERDRIVE)
- Content: Values; instruction `Pacing`. Softkeys: —, —, `Intens.` (tab), `Mode`, `Freq.` (tab), `Pause`, `Off`. Curve markers SC-176.
- Default: none
- Timeout: none
- Controls: `Intens.`, `Freq.`, `Mode`: SC-162, SC-163, SC-164 (PA04, PA05, PA16). `Pause`: SC-169 (PA21). `Off`: SC-171 (PA26). AED, Analyse, Manual, Charge: SC-172 (PA36). On/Off: SC-007 (PA40). Pacer, Monitor short: monitoring mode, pacing continues, SC-177 (PA29). Pads off the patient: SC-166 (PA42). Lead II lost in DEMAND or OVERDRIVE: SC-173 (PA30). Pads unplugged: reset, SC-175 (PA44). Jog: field highlight (PA48).
- Source: C3-PAC-017, C3-PAC-036, C3-PAC-040, C3-PAC-067, OQ-733

### SC-166 Pacer: circuit open

- Component: C3-SCR-006 (pacer panel)
- Title: left column `Pacer` / `<mode>`
- Content: As SC-165 with the instruction `Circuit open - Check pacer electrodes` (during a field selection the selection text stays until it ends); no pulses, spikes or lozenges; `STIM` hidden; values kept; softkeys —, —, `Intens.` (tab), `Mode`, `Freq.` (tab), `Pause`, `Off`; status/alarm line `Pacer circuit open` (SC-237).
- Default: none
- Timeout: while the pads are off the patient
- Controls: As SC-165; pads on: SC-165, the first pulse per C3-PAC-037 (PA43).
- Source: C3-PAC-037, C3-PAC-066, C3-PAC-089, OQ-739

### SC-167 Pacer: paused

- Component: C3-SCR-006 (pacer panel)
- Title: left column `Pacer` / `<mode>`
- Content: Instruction `Pause`; no pulses; `STIM` hidden; values and mode kept. Softkeys: —, —, —, `Continue pacing` (tab, wider than its slot, centred on position 4), —, —, `Off`.
- Default: none
- Timeout: none
- Controls: `Continue pacing`: SC-170 (PA24). `Off`: SC-171 (PA26). AED, Analyse, Manual, Charge: SC-172 (PA36). On/Off: SC-007 (PA40). Pacer, Monitor short: monitoring mode, stays paused (PA29).
- Source: C3-PAC-015, C3-PAC-050, C3-PAC-059

### SC-168 Pacer: no ECG in DEMAND, paused

- Component: C3-SCR-006 (pacer panel)
- Title: left column `Pacer` / `DEMAND` (`(OVERDRIVE)` in OVERDRIVE)
- Content: Instruction `No ECG cable in DEMAND mode`; no pulses; mode, intensity and frequency kept; curve field 1 `DEauto`; softkeys —, —, —, `Continue pacing` (tab), —, —, `Off`; status/alarm line `No ECG cable (Pacer)` (SC-237).
- Default: none
- Timeout: while lead II is invalid
- Controls: Lead II valid again: instruction `Pause`, SC-167, curve field 1 back to `IIauto` (PA34). `Continue pacing`: SC-170 (PA24). `Off`: SC-171 (PA26). AED, Analyse, Manual, Charge: SC-172 (PA36).
- Source: C3-PAC-058, C3-PAC-059, C3-PAC-061, OQ-737

### SC-169 Pacer prompt: pause pacing

- Component: C3-SCR-006 (instruction line of the pacer panel)
- Title: left column `Pacer` / `<mode>`
- Content: Instruction line `Pause pacing?`. Softkeys, plain: —, —, `Yes`, —, `No`, —, —. Pacing continues while the prompt is shown.
- Default: none
- Timeout: 10 s, acts as `No` (`timer.pacerPrompt`, PA23)
- Controls: `Yes`: SC-167, pulses stop (PA22). `No`, timeout: the running panel unchanged (PA23). Other keys and jog actions close it as `No` (PA52). Empty softkeys and Event, Alarm, Browser, Home held: no effect.
- Source: C3-PAC-049, C3-PAC-050, C3-PAC-054, C3-PAC-082, C3-PAC-095, OQ-731

### SC-170 Pacer prompt: continue pacing

- Component: C3-SCR-006 (instruction line of the pacer panel)
- Title: left column `Pacer` / `<mode>`
- Content: Instruction line `Continue pacing?`. Softkeys, plain: —, —, `Yes`, —, `No`, —, —.
- Default: none
- Timeout: 10 s, acts as `No` (`timer.pacerPrompt`, PA23)
- Controls: `Yes`: SC-165 with `Pacing` and an extra `STIM` flash (PA25); circuit open with the pads off; SC-173 in DEMAND or OVERDRIVE without a valid lead II (PA35). `No`, timeout: stays paused (PA23). Other keys as SC-169 (PA52).
- Source: C3-PAC-043, C3-PAC-051, C3-PAC-052, C3-PAC-054, C3-PAC-060, OQ-735

### SC-171 Pacer prompt: switch off pacer, softkey Off

- Component: C3-SCR-006 (instruction line of the pacer panel)
- Title: left column `Pacer` / `<mode>`
- Content: Instruction line `Switch off pacer?`. Softkeys, plain: —, —, `Yes`, —, `No`, —, —. Pacing continues while the prompt is shown.
- Default: none
- Timeout: 10 s, acts as `No` (`timer.pacerPrompt`, PA23)
- Controls: `Yes`: pacing ends, reset to DEMAND, `0mA`, `70/min`, pacer mode stays: SC-175, then SC-161 (PA27). `No`, timeout: unchanged (PA23). Other keys as SC-169 (PA52).
- Source: C3-PAC-053, C3-PAC-054, C3-PAC-086, OQ-730, OQ-732

### SC-172 Pacer prompt: switch off pacer, defibrillation key

- Component: pacer mode: C3-SCR-006 (instruction line of the pacer panel); monitoring mode: C3-SCR-036..C3-SCR-039 (message line, question style)
- Title: none
- Content: `Switch off pacer?`. Softkeys, plain: —, —, —, `OK`, —, —, `Cancel`; in monitoring mode they replace the monitoring softkeys. Pacing continues.
- Default: none
- Timeout: 10 s, acts as `Cancel` (`timer.pacerPrompt`, PA38)
- Controls: Opened by AED, Analyse, Manual or Charge while the pacer is active, in pacer or monitoring mode; an open selection ends (PA36). `OK`: reset without the `Pacer off` note, then the mode entry of the key: AED and Analyse into AED mode, Manual into manual mode, Charge into manual mode without a charge, with SC-009 first when the manual code is required (PA37). `Cancel`, timeout: unchanged (PA38). A second defibrillation key: no effect. Other keys close it as `Cancel`, then act (PA52).
- Source: C3-PAC-068, C3-PAC-090, C3-PAC-092, C3-PAC-095, C3-PAC-101, OQ-730, OQ-731, OQ-743, OQ-750

### SC-173 Pacer prompt: switch to FIX, ECG lost

- Component: pacer mode: C3-SCR-006 (instruction line of the pacer panel); monitoring mode: C3-SCR-036..C3-SCR-039 (message line, question style)
- Title: none
- Content: `Switch pacer to FIX mode?`. Softkeys, plain: —, —, `Yes`, —, `No`, —, —; in monitoring mode they replace the monitoring softkeys. Pulses stopped; an open field or mode selection ended; curve field 1 `DEauto` with the HR from the pads lead; status/alarm line `No ECG cable (Pacer)` (SC-237).
- Default: none
- Timeout: 10 s, then SC-168 (`timer.fixPrompt`, PA33)
- Controls: Opened when lead II becomes invalid in DEMAND or OVERDRIVE while running or circuit open (PA30), when the intensity is first raised above 0 mA without a valid lead II (PA11), and by `Continue pacing?` `Yes` without a valid lead II (PA35). `Yes`: FIX with the same values, line `FIX`, OVERDRIVE ends (PA31). `No`: SC-168 (PA33). Lead II valid again: prompt removed, pacing continues in the previous mode (PA32). Other keys close it as `No`, then act (PA52).
- Source: C3-PAC-055..C3-PAC-058, C3-PAC-060..C3-PAC-062, C3-PAC-090, OQ-735, OQ-736, OQ-737, OQ-750

### SC-174 Pacer prompt: switch to FIX, DEMAND chosen

- Component: C3-SCR-006 (instruction line of the pacer panel)
- Title: left column `Pacer` / `FIX`
- Content: `Switch pacer to FIX mode?`. Softkeys, plain: —, —, `Yes`, —, `No`, —, —. The mode stays FIX; pulses continue when the pacer is active.
- Default: none
- Timeout: 10 s (`timer.pacerPrompt`, PA51)
- Controls: `Yes`, `No`, timeout: the basic panel, FIX unchanged (PA51). Other keys close it, then act (PA52).
- Source: C3-PAC-085, OQ-736

### SC-175 Pacer note: pacer off

- Component: pacer mode: C3-SCR-006 (instruction line of the pacer panel); monitoring mode: C3-SCR-036..C3-SCR-038 (message line, information style)
- Title: left column `Pacer` / `DEMAND`
- Content: `Pacer off`; values reset to `0mA` and `70/min`; softkeys of the inactive panel —, —, `Intens.` (tab), `Mode`, `Freq.` (tab), —, — (the monitoring softkeys in monitoring mode).
- Default: none
- Timeout: 3 s, then `Select intensity/frequency` or `Connect pacer cable` (`timer.pacerNote`)
- Controls: Opened by `Switch off pacer?` `Yes` (PA27) and by unplugging the pads while the pacer is active (PA44); controls of SC-161.
- Source: C3-PAC-065, C3-PAC-086, C3-PAC-090, OQ-738, OQ-750, OQ-776

### SC-176 Pacer markers on the ECG curves

- Component: C3-SCR-029 (label row and QRS marker row of curve field 1); every ECG curve field
- Title: none
- Content: `STIM` bold in the ECG colour in the heart row of curve field 1, 32 to 64 px right of the heart's left edge (x 93..125): hidden while inactive, paused, in the ECG-loss states and with the circuit open; flashing, one flash per delivered pulse from the pulse + 0.1 s for 0.4 s; steady after 2 escape intervals without a pulse (DEMAND or OVERDRIVE inhibited); an extra 0.4 s flash at each intensity step after which the pacer runs and at `Continue pacing?` `Yes`. Large lozenge (about 15 x 15 px, ECG colour) between the heart and `STIM` at each pulse for half the RR interval of the displayed HR. Spike: a 1 px vertical line of about 46 px (30 px above to 15 px below the baseline) at each pulse in every curve field that shows a lead of the ECG cable. Small lozenge (about 5 px) under each spike in the QRS marker row, followed by the QRS triangle when the paced complex is sensed (`◆▲`). No spike and no small lozenge in a curve field that shows `DE` or `DEauto`. DEMAND has no sense marker of its own.
- Default: hidden
- Timeout: `STIM` flash 0.4 s (`timer.stimFlash`); steady after 2 escape intervals (`timer.stimSteady`, PA55); large lozenge 60 / HR / 2 s (`timer.lozenge`)
- Controls: Drawn at each pulse (PA13); also on the monitoring curves while the pacer runs behind monitoring mode (SC-177).
- Source: C3-PAC-041..C3-PAC-048, C3-PAC-091, OQ-727, OQ-728, OQ-729, OQ-741, OQ-745, OQ-748

### SC-177 Monitoring mode with the pacer active

- Component: monitoring view of SC-020; message line C3-SCR-036..C3-SCR-039
- Title: none
- Content: The monitoring view with the curve markers of SC-176 on the monitoring curves; curve field 1 prefers lead II (`IIauto`, `DEauto` while lead II is lost). `Pacing` and `Pause` are not shown. SC-172 and SC-173 appear in the message line in the question style with their softkeys in place of the monitoring softkeys; `Circuit open - Check pacer electrodes`, `No ECG cable in DEMAND mode` and `Pacer off` (3 s) appear in the message line in the information style while they last, with the monitoring softkeys; status/alarm line texts of SC-237.
- Default: none
- Timeout: none
- Controls: Pacer: the pacer panel of the current state, without the picture (PA46). AED, Analyse, Manual, Charge: SC-172 in the message line (PA36). On/Off: SC-007 (PA40). `D-ECG`: SC-185, the preview does not open (DG02). Other controls as SC-020.
- Source: C3-PAC-008, C3-PAC-067, C3-L12-006, C3-PAC-090, C3-PAC-091, OQ-741, OQ-742, OQ-750

## Diagnostic ECG

The 12-lead ECG screens of [10-twelve-lead](10-twelve-lead.md). The status/alarm line (SC-021) and the
parameter row stay as in SC-020 and keep updating; the twelve-lead grid y 73..405 and the band
y 406..479 replace the curve fields, the message line and the softkey line. Grid: cells of 318 x 53
px in two columns (`I`, `II`, `III`, `aVR`, `aVL`, `aVF` left; `V1`..`V6` right), labels at x 3
and x 322, traces from x 48 and x 368 at 6.25 mm/s (234 px = 10 s), 20 px per mV x the gain, the
1 mV mark with `1mV` in the `I` cell only, QRS triangles under lead II. Band line 1: `6.25 mm/s`
left from x 14, the state text bold centred on x 279, `0.05 Hz - <n> Hz` right-aligned to x 621.
Common 12-lead ECG controls: Monitor short, Home short and Back close the 12-lead ECG and show SC-020 (DG22;
Back first ends an edit in the dialog, DG15); AED, Analyse, Manual, Charge and Pacer close it, then
act (DG23); the jog dial has no effect outside the dialog (DG24); Event, Alarm, Browser and Home
held show the Not Implemented notice over band line 1; Monitor held toggles the palette (SC-024);
On/Off: SC-006 over band line 1, the 12-lead ECG runs on under it; Shock: no effect.
The screens SC-238..SC-242 of the transmission (area `TX`) follow SC-185 although their numbers continue after SC-237.

### SC-180 12-lead ECG: preview filling

- Component: C3-L12-008..C3-L12-017 (grid and band)
- Title: none
- Content: Grid empty at the opening, then the twelve traces written from the left at the same x; leads that are not valid show the dotted no-signal line in their cell. Band line 1: `6.25 mm/s`, `Preview...`, `0.05 Hz - 150 Hz` (or `0.05 Hz - 40 Hz`). Softkeys: `Ampl+`, `Ampl-`, —, —, `Filter`, `Start` (greyed), `Cancel`.
- Default: gain x1 (mark 20 px), low pass 150 Hz
- Timeout: 10 s to SC-181 (`timer.ecg12Ready`, DG07)
- Controls: `Ampl+`, `Ampl-`: gain step, the grid clears and fills again from the left, SC-180 restarts (DG03..DG05). `Filter`: 150 Hz <-> 40 Hz, right band text follows, restart (DG06). `Start`: no effect (DG08). `Cancel`: SC-020 (DG10). Common 12-lead ECG controls.
- Source: C3-L12-004, C3-L12-008..C3-L12-024, OQ-828..OQ-831, OQ-840, OQ-841

### SC-181 12-lead ECG: ready to start

- Component: C3-L12-008..C3-L12-017
- Title: none
- Content: As SC-180 with the window full; the sweep continues as an erase bar from the left (gap 20 px). Band line 1 centre `Ready for D-ECG`. Softkeys: `Ampl+`, `Ampl-`, —, —, `Filter`, `Start`, `Cancel`.
- Default: none
- Timeout: none
- Controls: `Start`: SC-182 (DG09). `Ampl+`, `Ampl-`, `Filter`: SC-180 (DG03, DG04, DG06). `Cancel`: SC-020 (DG10). Common 12-lead ECG controls.
- Source: C3-L12-015, C3-L12-016, C3-L12-020, C3-L12-021, C3-L12-026, OQ-828, OQ-829

### SC-182 12-lead ECG: patient dialog

- Component: C3-L12-027 (dialog window over the frozen grid)
- Title: `Patient` (title bar in `configTitle`, white bold)
- Content: Grid frozen on the saved 10 s, oldest at the left. Window x 160..479, y 160..251: rows `Sex` with `<text>` (`Male`, `Female` or `---`) and `Age` with `<n>` (0..120 or `---`), value right-aligned. Band line 1: `6.25 mm/s`, no centre text, `0.05 Hz - <n> Hz`. Softkeys: —, —, —, —, —, `OK`, —.
- Default: `Sex` highlighted; values confirmed at the previous 12-lead ECG of the mission, else `---`
- Timeout: none
- Controls: Rotate: the other row (DG11); in editing the value (`Sex` `---` -> `Male` <-> `Female`; `Age` `---` -> `50`, +-1, 0..120; DG13). Press: edit the row (DG12), in editing end the edit (DG14). Back in editing: the value before the edit (DG15). `OK`: SC-183, unset values taken as male and 50 years (DG16). Common 12-lead ECG controls.
- Source: C3-L12-026..C3-L12-030, OQ-836, OQ-838, OQ-840

### SC-183 12-lead ECG: analysing

- Component: C3-L12-008..C3-L12-015
- Title: none
- Content: Grid frozen on the saved 10 s. Band line 1: `6.25 mm/s`, no centre text, `0.05 Hz - <n> Hz`. Softkeys all empty.
- Default: none
- Timeout: 2.5 s to SC-184 (`timer.ecg12Analysis`, DG17)
- Controls: Common 12-lead ECG controls (leaving creates no record, DG22, DG23).
- Source: C3-L12-031..C3-L12-033, OQ-837

### SC-184 12-lead ECG: measured

- Component: C3-L12-008..C3-L12-015, C3-L12-035
- Title: none
- Content: Grid frozen on the saved 10 s. Band line 1: `6.25 mm/s`, `D-ECG measured`, `0.05 Hz - <n> Hz`. Softkeys: `Config.`, —, `Cont.`, `Send`, `Print`, `22-lead` (greyed), `Cancel`.
- Default: none
- Timeout: none
- Controls: `Print`: opens the shared 12-lead view of the device page with this record, the screen stays (DG18). `Config.`, `22-lead`: the Not Implemented notice over band line 1 (DG19). `Send`: SC-238 (DG28), or SC-242 with no destination or while a transmission runs (DG29). `Cont.`: SC-180 at x1 and 150 Hz (DG20). `Cancel`: SC-020 (DG21). Common 12-lead ECG controls.
- Source: C3-L12-034..C3-L12-043, C3-TX-002, C3-TX-012, OQ-832, OQ-839

### SC-185 12-lead ECG refused while pacing

- Component: C3-SCR-036..C3-SCR-038 (message line, information style)
- Title: none
- Content: The monitoring view of SC-020 or SC-177 with the message line `Pacer active - D-ECG not available`; the softkeys stay the monitoring softkeys.
- Default: none
- Timeout: 3 s, restarted by a new `D-ECG` press (`timer.msg.pacerActiveEcg12`)
- Controls: As SC-177; the preview never opens while the pacer is active (DG02).
- Source: C3-L12-006, C3-L12-051, OQ-776, OQ-834

### SC-238 12-lead ECG: destination dialog

- Component: C3-TX-003 (dialog window over the frozen grid; the measured state behind it)
- Title: `Telemetry - Select destination` (title bar in `configTitle`, white bold)
- Content: Grid frozen on the saved 10 s. Window x 96..543, y 120..399: black header row with `Name/destination` (left) and `Type` (right) in regular white text; below it up to 11 rows of 20 px, one per destination of the profile in profile order: `<name>` left and the type text (`Fax`, `Server`, `Server auto`, `E-mail`) right; more rows scroll with the highlight. Band line 1 as in the measured state: `6.25 mm/s`, `D-ECG measured`, `0.05 Hz - <n> Hz`. Softkeys: —, —, —, —, `Cancel`, `OK`, —.
- Default: the row of `telemetry.defaultDestination`, else the first row
- Timeout: none
- Controls: Rotate: the next or previous row, wrapping (DG30). Press and `OK`: SC-184 and the transmission starts, SC-239 (DG31, DG33). `Cancel` and Back: SC-184, nothing sent (DG32). Monitor short and Home short: SC-020 (DG22). Mode keys: DG23. On/Off: SC-006 over band line 1, the dialog stays. Event, Alarm, Browser, Home held: the Not Implemented notice.
- Source: C3-TX-002..C3-TX-006, C3-TX-014, OQ-856..OQ-859

### SC-239 12-lead ECG transmission: connecting

- Component: C3-TX-008 (symbol in the telemetry area of SC-021)
- Title: none
- Content: The view the user is in (the measured state SC-184, the monitoring view SC-020 or a therapy view) with the dimmed 12-lead ECG transmission symbol at x 364..383, y 2..21 of the status/alarm line, flashing 0.5 s on and 0.5 s off. No message, no other change.
- Default: none
- Timeout: 3 s to SC-240 (`timer.ecg12Connect`, DG34)
- Controls: none of its own; the view's controls apply. The 12-lead ECG can be closed (DG21..DG23): the transmission goes on.
- Source: C3-TX-007, C3-TX-008, C3-TX-011, OQ-852, OQ-854

### SC-240 12-lead ECG transmission: sending

- Component: C3-TX-008
- Title: none
- Content: As SC-239 with the solid symbol, a small arrow mark at its lower right, flashing 0.5 s on and 0.5 s off.
- Default: none
- Timeout: 5 s to SC-241 (`timer.ecg12Send`, DG35)
- Controls: as SC-239.
- Source: C3-TX-007, C3-TX-008, C3-TX-011, OQ-852, OQ-854

### SC-241 12-lead ECG transmission: succeeded

- Component: C3-TX-008, C3-TX-009 (symbol and message line, information style)
- Title: none
- Content: The view the user is in with the solid symbol and a tick at its lower right, steady, and the message line `D-ECG transmission was successful` (over band line 1 while the 12-lead ECG is open).
- Default: none
- Timeout: the message 3 s (`timer.msg.ecg12TransmissionSuccess`), the symbol 10 s to an empty telemetry area (`timer.ecg12Result`, DG36)
- Controls: as SC-239. A new `Send` replaces the symbol at once (DG33).
- Source: C3-TX-009, C3-TX-010, OQ-853

### SC-242 12-lead ECG: send refused

- Component: C3-SCR-036..C3-SCR-038 (message line, information style), C3-L12-050 (over band line 1)
- Title: none
- Content: The measured state SC-184 with the message `D-ECG transmission has failed` over band line 1; the softkeys stay those of the measured state.
- Default: none
- Timeout: 3 s, restarted by a new `Send` press (`timer.msg.ecg12TransmissionFailed`)
- Controls: as SC-184; `Send` again restarts the text (DG29).
- Source: C3-TX-012, OQ-855

## Main menu and submenus

### SC-200 Main menu

- Component: C3-SCR-061..C3-SCR-063, C3-SCR-067
- Title: none
- Content: Column at the right edge, x 487..639, 13 rows top to bottom: `Alarms`, `Signals`, `Printer`, `Telemetry`, `Short range`, `ECG`, `Oximetry`, `CO2`, `NIBP`, `IBP`, `Defib`, `Patient`, `System`; each row with a left-pointing triangle and the centred item text. The curves keep running beside it. Softkeys unchanged: `QRS/PT`, `Views`, `Trend`, `LT-ECG`, `D-ECG`, `NIBP`, — (`Metr. off` in position 7 while the metronome runs).
- Default: `Alarms` highlighted
- Timeout: 30 s without any input (`timer.menu`, UI22)
- Controls: Opened by a jog press in monitoring mode with no field highlighted, no menu open, the NIBP user interface closed and no prompt shown (UI05). Rotate: one item, wrapping at both ends (UI16). Press: the submenu of the item, SC-201..SC-213 (UI17). Back: closes (UI18). Home short, Monitor short: closes (UI23, UI32). A softkey: closes, then acts (UI30). AED, Analyse, Manual, Charge, Pacer, On/Off: closes, then the key acts (UI31). Event, Alarm, Browser, Home held: SC-220, the menu stays and its timeout restarts (NI32). Monitor held: SC-024, the menu stays (UI33). Shock: no effect.
- Source: C3-SCR-061..C3-SCR-063, C3-SCR-067, C3-OPT-026..C3-OPT-029, C3-OPT-034..C3-OPT-040, OQ-519, OQ-527, OQ-770

### SC-201 Submenu Alarms

- Component: C3-SCR-064..C3-SCR-066 (submenu left of the main menu)
- Title: none; the main menu stays visible with `Alarms` highlighted
- Content: Entries top to bottom: `Settings`, `Limits`, `Autolimits`; centred text, no triangles; right frame at x 486, the top row level with the selected item, moved up to end at y 454 at most; width of the longest entry.
- Default: the first entry highlighted
- Timeout: 30 s without any input (`timer.menu`, UI22)
- Controls: Rotate: one entry, wrapping at both ends (UI19). Press: SC-220, the submenu stays with the same highlight and its timeout restarts (UI20, NI13). Back: SC-200 with the item highlighted (UI21). Home short, Monitor short: closes both menus (UI23, UI32). Other controls as SC-200.
- Source: C3-SCR-064..C3-SCR-066, C3-OPT-030..C3-OPT-033, C3-ALM-008, OQ-770, OQ-771, OQ-772

### SC-202 Submenu Signals

- Component: C3-SCR-064..C3-SCR-066 (submenu left of the main menu)
- Title: none; `Signals` highlighted in the main menu
- Content: Entries top to bottom: `Curves`, `Parameters`, `Views`, `Edit Views`, `Record`.
- Default: the first entry highlighted
- Timeout: 30 s (`timer.menu`, UI22)
- Controls: As SC-201.
- Source: C3-OPT-031, C3-SCR-065, OQ-771, OQ-772

### SC-203 Submenu Printer

- Component: C3-SCR-064..C3-SCR-066 (submenu left of the main menu)
- Title: none; `Printer` highlighted in the main menu
- Content: Entries top to bottom: `Curves`, `Trend`, `Trend page`, `D-ECG`, `Settings`, `CPR summary`, `Text message`.
- Default: the first entry highlighted
- Timeout: 30 s (`timer.menu`, UI22)
- Controls: As SC-201.
- Source: C3-OPT-031, C3-SCR-065, OQ-527, OQ-771, OQ-772

### SC-204 Submenu Telemetry

- Component: C3-SCR-064..C3-SCR-066 (submenu left of the main menu)
- Title: none; `Telemetry` highlighted in the main menu
- Content: Entries top to bottom: `Connect`, `Abort Fax`, `Settings`, `Services`, `Networks`, `Connections`, `Mission upload`, `Offline mode`; the first entry reads `Connect`, never `Disconnect`.
- Default: the first entry highlighted
- Timeout: 30 s (`timer.menu`, UI22)
- Controls: As SC-201.
- Source: C3-OPT-030, C3-OPT-031, C3-SCR-065, OQ-771, OQ-772

### SC-205 Submenu Short range

- Component: C3-SCR-064..C3-SCR-066 (submenu left of the main menu)
- Title: none; `Short range` highlighted in the main menu
- Content: Entries top to bottom: `Discovery`, `Settings`, `Connections`, `Connect`, `Disconnect`.
- Default: the first entry highlighted
- Timeout: 30 s (`timer.menu`, UI22)
- Controls: As SC-201.
- Source: C3-OPT-027, C3-OPT-031, C3-SCR-065, OQ-527, OQ-771, OQ-772

### SC-206 Submenu ECG

- Component: C3-SCR-064..C3-SCR-066 (submenu left of the main menu)
- Title: none; `ECG` highlighted in the main menu
- Content: One entry: `Settings`.
- Default: `Settings` highlighted
- Timeout: 30 s (`timer.menu`, UI22)
- Controls: As SC-201.
- Source: C3-OPT-031, C3-SCR-065, OQ-772

### SC-207 Submenu Oximetry

- Component: C3-SCR-064..C3-SCR-066 (submenu left of the main menu)
- Title: none; `Oximetry` highlighted in the main menu
- Content: One entry: `Settings`.
- Default: `Settings` highlighted
- Timeout: 30 s (`timer.menu`, UI22)
- Controls: As SC-201.
- Source: C3-OPT-031, C3-SCR-065, OQ-772

### SC-208 Submenu CO2

- Component: C3-SCR-064..C3-SCR-066 (submenu left of the main menu)
- Title: none; `CO2` highlighted in the main menu
- Content: One entry: `Settings`.
- Default: `Settings` highlighted
- Timeout: 30 s (`timer.menu`, UI22)
- Controls: As SC-201.
- Source: C3-OPT-031, C3-SCR-065, OQ-772

### SC-209 Submenu NIBP

- Component: C3-SCR-064..C3-SCR-066 (submenu left of the main menu)
- Title: none; `NIBP` highlighted in the main menu
- Content: One entry: `Settings` (an OPERATOR entry, shown like all others).
- Default: `Settings` highlighted
- Timeout: 30 s (`timer.menu`, UI22)
- Controls: As SC-201.
- Source: C3-OPT-031, C3-SCR-065, OQ-771, OQ-772

### SC-210 Submenu IBP

- Component: C3-SCR-064..C3-SCR-066 (submenu left of the main menu)
- Title: none; `IBP` highlighted in the main menu
- Content: Entries top to bottom: `Settings`, `Calibr. P1`, `Calibr. P2`, `Calibr. P3`, `Calibr. P4`.
- Default: the first entry highlighted
- Timeout: 30 s (`timer.menu`, UI22)
- Controls: As SC-201.
- Source: C3-OPT-031, C3-SCR-065, OQ-772

### SC-211 Submenu Defib

- Component: C3-SCR-064..C3-SCR-066 (submenu left of the main menu)
- Title: none; `Defib` highlighted in the main menu
- Content: Entries top to bottom: `Settings`, `CPR`, `CPR test`.
- Default: the first entry highlighted
- Timeout: 30 s (`timer.menu`, UI22)
- Controls: As SC-201.
- Source: C3-OPT-031, C3-SCR-065, OQ-771, OQ-772

### SC-212 Submenu Patient

- Component: C3-SCR-064..C3-SCR-066 (submenu left of the main menu)
- Title: none; `Patient` highlighted in the main menu
- Content: Entries top to bottom: `Edit Data`, `Erase Data`, `Settings`.
- Default: the first entry highlighted
- Timeout: 30 s (`timer.menu`, UI22)
- Controls: As SC-201.
- Source: C3-OPT-031, C3-SCR-065, OQ-771, OQ-772

### SC-213 Submenu System

- Component: C3-SCR-064..C3-SCR-066 (submenu left of the main menu)
- Title: none; `System` highlighted in the main menu
- Content: Entries top to bottom: `Settings`, `Login`, `Info`, `Events`, `Demo`, `Start Pairing`.
- Default: the first entry highlighted
- Timeout: 30 s (`timer.menu`, UI22)
- Controls: As SC-201.
- Source: C3-OPT-031, C3-SCR-065, C3-PWR-044, C3-PWR-080, C3-PWR-090, OQ-771, OQ-772

## Not Implemented notice

### SC-220 Not Implemented notice over the monitoring view

- Component: C3-SCR-036..C3-SCR-038 (message line, information style)
- Title: none
- Content: Message line band y 406..454 over the bottom of the curve area with the single bold centred text `Not Implemented`, without symbol. The softkey line, an open menu, context menu, softkey context menu, the NIBP user interface and the highlight stay; no tone, no device action.
- Default: none
- Timeout: 3.0 s from the last trigger (`timer.notImplemented`, NI15)
- Controls: Triggers: Event short or held (NI01, NI02), Alarm short or held (NI03, NI04), Browser short or held (NI05, NI06), Home held (NI07), the softkeys `Trend`, `LT-ECG`, `Views` after closing a main menu or context menu (NI08, NI09, NI11), a submenu entry (NI13), the first row of a context menu (MO08), `Fast averaging on` and `Sens. Normal` (MO13). A new trigger restarts the 3.0 s. Every other input acts as without the notice and the notice stays (NI16). A prompt, the code entry or the power-down count takes the line and ends it (NI17); switch-off ends it (NI18). No notice during the start-up, the shutdown image, a pacer prompt or the placement picture (NI14); during the power-off prompts and the code entry the press first removes the prompt as `Cancel` (NI19).
- Source: C3-OPT-001..C3-OPT-007, C3-OPT-009, C3-OPT-011, C3-OPT-013, C3-OPT-016..C3-OPT-019, C3-OPT-021, C3-OPT-023, C3-OPT-025, C3-MSG-017, C3-MSG-018, OQ-762, OQ-763, OQ-774, OQ-788

### SC-221 Not Implemented notice over a therapy or pacer panel

- Component: C3-SCR-036..C3-SCR-038 (message line over the instruction line of the panel)
- Title: none
- Content: The same band y 406..454 with `Not Implemented` covers the instruction line; the panel content above it, the charge bar, the counters, the pie and the panel softkey labels stay; the instruction of the current state (with its `◉`) returns unchanged when the notice ends. Voice prompts, tones, timers, the analysis, charging and pacing continue.
- Default: none
- Timeout: 3.0 s from the last trigger (`timer.notImplemented`, NI15)
- Controls: The triggers of SC-220 that exist in the mode, plus `Connect` in AED and manual mode (NI12, AE41, MA30). Shock, Charge, Analyse and the mode keys always act. No notice during a pacer prompt or the placement picture (NI14).
- Source: C3-OPT-012, C3-OPT-016, C3-OPT-017, C3-OPT-020, C3-PAC-094, C3-MSG-018, OQ-775

## Status/alarm line technical texts

### SC-230 Technical text slot

- Component: C3-SCR-015 (left part of the status/alarm line, layout of C3-ALM-005)
- Title: none
- Content: From x 0 to x 355 over the patient label and the time block, in the look of an active alarm: the bell outline symbol, then `(<n>)` with the number of active texts (also `(1)`), the priority marks `!!!` (high), `!!` (medium) or `!` (low) and the long text, separated by single spaces, for example `(1) !!! CO2 sensor loose`. Fill by priority: high red (light palette `#C50000` with white text, dark palette `#E89088` with `#2B2220` text), medium yellow `#F0D040` with black text, low blue (light palette `#0000A5` with white text, dark palette `#40B0E8` with `#002850` text). One text is shown: the highest priority, among equal priorities the newest; when it ends the next one appears at once. The energy block and the connection icon stay visible.
- Default: none
- Timeout: each text while its cause lasts
- Controls: No key removes a text; the Alarm key shows SC-220 or SC-221. No tone, no jog-dial light, no history. With no text active SC-021 shows the patient label and the time block again.
- Source: C3-ALM-001, C3-ALM-005, C3-ALM-006, C3-ALM-009, C3-ALM-010, C3-MSG-008, C3-MSG-010, C3-MSG-013, OQ-634, OQ-636

### SC-231 ECG electrode and cable texts

- Component: C3-SCR-015 (slot of SC-230)
- Title: none
- Content: `!!` `ECG electrode <X> loose` (exactly one electrode off; `<X>` = `R`, `L`, `F`, `N` with the colour code `code1`, `RA`, `LA`, `LL`, `RL` with `code2`, chest electrodes `V1`..`V6`), `!!` `ECG electrodes loose` (two or more electrodes off), `!!` `ECG cable (4-pole) loose` (the cable off the patient; replaces the electrode texts), `!!` `ECG cable (6-pole) loose` (lead set from `twelveLead` to a limb set after a valid chest lead). All are armed only after the 4-pole cable delivered a valid limb lead in this mission.
- Default: none
- Timeout: added 1 s after the condition starts (`timer.leadOff`), removed in the frame it ends
- Controls: EC09..EC14.
- Source: C3-ECG-019, C3-ECG-030, C3-ECG-031, OQ-568, OQ-587, OQ-596

### SC-232 Oximetry texts

- Component: C3-SCR-015 (slot of SC-230)
- Title: none
- Content: `!` `Oxi: Calibrating` (the 10 s after the sensor is put on), `!!` `Oxi sensor loose` (sensor off after a valid reading), `!!` `Oxi: Low perfusion` (perfusion index below 0.3 % while measuring).
- Default: none
- Timeout: while the condition holds
- Controls: SP01..SP09.
- Source: C3-SPO-004, C3-SPO-009, OQ-601, OQ-603

### SC-233 CO2 sensor text

- Component: C3-SCR-015 (slot of SC-230)
- Title: none
- Content: `!!!` `CO2 sensor loose` (sensor off after it was ready in this mission).
- Default: none
- Timeout: while the sensor is off
- Controls: CO03, CO05.
- Source: C3-CO2-009, OQ-611

### SC-234 NIBP texts

- Component: C3-SCR-015 (slot of SC-230)
- Title: none
- Content: `!!` `NIBP weak signal`, `!!` `NIBP noisy/erratic signal`, `!!` `NIBP measurement failed`, `!!` `NIBP cuff overpressure`, `!!` `NIBP inflating impossible` (failure `airLeak`, or 3 s after a start without a cuff), `!!` `NIBP automeas. failed` (with the failure text of an automatic measurement), `!!` `NIBP no signal` (pulseless snapshot).
- Default: none
- Timeout: until the next measurement starts, at most 60 s (`timer.nibpText`)
- Controls: Added by NB06, NB09..NB11; removed by NB04, NB05, NB29.
- Source: C3-NBP-022, C3-NBP-023, C3-NBP-025, OQ-623..OQ-626

### SC-235 Battery and self-test texts

- Component: C3-SCR-015 (slot of SC-230)
- Title: none
- Content: `!!!` `Battery low` (each present battery below 20 % on battery operation, one entry per module without the module name; never on mains operation), `!!!` `No battery inserted` (each empty slot, also on mains operation), `!!!` `Selftest failed` (from the end of the start-up after a failed self-test until switch-off).
- Default: none
- Timeout: while the condition holds; `Selftest failed` until switch-off
- Controls: PW11, PW29, PW30.
- Source: C3-PWR-016, C3-PWR-045, C3-PWR-046, C3-PWR-059, OQ-552, OQ-574

### SC-236 Therapy electrode texts

- Component: C3-SCR-015 (slot of SC-230)
- Title: none
- Content: `!!!` `Connect therapy electr.` (the pads not plugged into the device, in AED or manual mode), `!!!` `Therapy electrodes loose` (the pads plugged in but off the patient after they had contact, in AED or manual mode). `Shock aborted` is not shown in the status/alarm line.
- Default: none
- Timeout: while the condition holds
- Controls: AE03, AE05..AE10, MA31..MA35, mode changes.
- Source: C3-AED-026, C3-AED-028, C3-MAN-010, C3-MAN-063, C3-ECG-020, OQ-761

### SC-237 Pacer texts

- Component: C3-SCR-015 (slot of SC-230)
- Title: none
- Content: `!!!` `No ECG cable (Pacer)` (the active pacer in DEMAND or OVERDRIVE without a valid lead II: FIX prompt and ECG-loss paused state), `!!!` `Pacer circuit open` (circuit-open state). Example: `(3) !!! No ECG cable (Pacer)`.
- Default: none
- Timeout: while the condition holds
- Controls: Added by PA11, PA30, PA35, PA42; removed by PA15, PA22, PA27, PA31, PA32, PA34, PA37, PA43, PA44.
- Source: C3-PAC-061, C3-PAC-089, OQ-739

## Message states

One row per message key of [12-messages-and-sounds](12-messages-and-sounds.md) that is shown in
v1. `Region and row` names the text place: `panel` = the instruction line of the AED, manual or
pacer panel, `panel line 2` = the metronome line under the panel title, `panel label`, `menu` = a
softkey context menu row, `status` = the technical text slot of the status/alarm line with its
priority marks, `msg` = the message line in the question or information style, `field`, `curve`,
`splash`. `Added by` and `Removed by` name the transition rows of the area files (and the state
entry where a state sets the text); "leaving the mode" covers the mode keys and switch-off.

### Therapy: AED

| Key                         | Text                                            | Region and row | Source                             | Added by                                                              | Removed by                                                                  |
| --------------------------- | ----------------------------------------------- | -------------- | ---------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `connectTherapyElectrodes`  | `Connect therapy electrodes`                    | panel          | C3-AED-026, C3-AED-028, C3-MAN-063 | entry of `aed.connect` (AE03, AE08..AE10); manual MA33, MA34          | AE05, AE06; MA35; leaving the mode                                          |
| `pressAnalyse`              | `Press Analyse`                                 | panel          | C3-AED-006, C3-AED-056             | entry of `aed.pressAnalyse` (AE01, AE05, AE31)                        | AE11, AE08, leaving the mode                                                |
| `doNotTouchAnalysing`       | `Do not touch patient - Analysing heart rhythm` | panel          | C3-AED-034, C3-AED-059             | entry of `aed.autoWarning` (AE02, AE06, AE32)                         | AE12 (3 s), AE29, AE09                                                      |
| `doNotTouch`                | `Do not touch patient`                          | panel          | C3-AED-033, C3-AED-034             | AE11, AE34                                                            | AE15, AE17, AE18, AE19 (it stays in `aed.charging`), AE28, AE29, AE09, AE10 |
| `analysingHeartRhythm`      | `Analysing heart rhythm`                        | panel          | C3-AED-034                         | AE12                                                                  | as `doNotTouch`                                                             |
| `performPreShockCpr`        | `Perform preShock CPR`                          | panel          | C3-AED-047                         | AE17                                                                  | AE22, AE28, AE34, AE10                                                      |
| `metronomePreShock`         | `Metronome: preShock CPR`                       | panel line 2   | C3-AED-013, C3-AED-047             | AE17                                                                  | AE21 and every exit of `aed.preShock`                                       |
| `deliverShock`              | `Deliver shock`                                 | panel          | C3-AED-046, C3-AED-052             | AE15, AE19, AE22                                                      | AE25, AE27, AE28, AE34, AE10                                                |
| `shockPerformedCpr`         | `Shock performed - Perform CPR`                 | panel          | C3-AED-050, C3-MAN-041, C3-SYN-012 | AED AE25; manual MA20, SY11, SY14                                     | AED AE26 (4.6 s); manual MA23 (2.4 s) or a text of higher priority          |
| `shockNotRecommended`       | `Shock not recommended`                         | panel          | C3-AED-055                         | AE18                                                                  | AE26 (4.6 s)                                                                |
| `shockAbortedCpr`           | `Shock aborted - Perform CPR`                   | panel          | C3-AED-052                         | AE27, AE28                                                            | AE26 (4.6 s)                                                                |
| `performCpr`                | `Perform CPR`                                   | panel          | C3-AED-056                         | AE26, AE29                                                            | AE11, AE31, AE32, AE08                                                      |
| `connectTherapyElectrAlarm` | `Connect therapy electr.`                       | status `!!!`   | C3-AED-026, C3-MAN-063             | pads unplugged in AED or manual mode: AE03, AE07..AE10, MA33, MA34    | pads plugged in: AE05..AE07, MA35; leaving AED or manual mode               |
| `therapyElectrodesLoose`    | `Therapy electrodes loose`                      | status `!!!`   | C3-AED-028, C3-MAN-010             | pads off the patient after contact, pads plugged in: AE07..AE10, MA31 | pads on: AE05, AE06, MA32; pads unplugged; leaving AED or manual mode       |

### Therapy: manual mode, sync and metronome

| Key                  | Text                            | Region and row      | Source                 | Added by                                                                               | Removed by                                                          |
| -------------------- | ------------------------------- | ------------------- | ---------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `selectChargeEnergy` | `Select energy / Charge energy` | panel               | C3-MAN-014, C3-MAN-062 | `manual.idle` without a higher text: MA05 (reminder off), MA14, MA17, MA23, MA26, MA35 | MA11, MA25, MA33, a temporary text, leaving the mode                |
| `charging`           | `Charging`                      | panel               | C3-MAN-028             | MA11                                                                                   | MA13, MA14, MA15, MA16, MA34, MA27..MA29                            |
| `readyForShock`      | `Ready for shock`               | panel               | C3-MAN-031, C3-SYN-018 | MA13                                                                                   | MA14, MA15, MA17, MA20, MA22, MA34, SY11, SY14, SY15, MA27..MA29    |
| `assessHeartRhythm`  | `Assess heart rhythm`           | panel               | C3-MAN-048, C3-MAN-061 | MA05 (reminder on), MA25                                                               | MA26, MA11, MA14, MA24                                              |
| `shockAbortedManual` | `Shock aborted`                 | panel               | C3-MAN-040             | MA22, also after SY12                                                                  | MA23 (3 s)                                                          |
| `metronomeOff`       | `Metronome: off`                | panel line 2        | C3-MAN-007, C3-AED-013 | a therapy panel shown with the metronome off; CP14, CP20                               | CP13, CP21                                                          |
| `metronomeMode`      | `Metronome: <mode>`             | panel line 2        | C3-MAN-007, C3-CPR-005 | CP13, CP21, CP22                                                                       | CP14, CP20; replaced by `Metronome: preShock CPR` in `aed.preShock` |
| `metronomeVolume`    | `Volume <n>`                    | menu                | C3-CPR-001, C3-CPR-006 | CP01, CP02, SY07                                                                       | CP05, CP06, CP09, CP11, CP12, SY02, a mode key                      |
| `metronomeChildCont` | `Child cont.`                   | menu, panel line 2  | C3-CPR-001             | menu: as `metronomeVolume`; `<mode>`: CP13, CP21, CP22                                 | menu: as `metronomeVolume`; `<mode>`: CP14, CP20                    |
| `metronomeChild15`   | `Child 15:2`                    | menu, panel line 2  | C3-CPR-001             | as `metronomeChildCont`                                                                | as `metronomeChildCont`                                             |
| `metronomeChild30`   | `Child 30:2`                    | menu, panel line 2  | C3-CPR-001             | as `metronomeChildCont`                                                                | as `metronomeChildCont`                                             |
| `metronomeAdultCont` | `Adult cont.`                   | menu, panel line 2  | C3-CPR-001             | as `metronomeChildCont`                                                                | as `metronomeChildCont`                                             |
| `metronomeAdult30`   | `Adult 30:2`                    | menu, panel line 2  | C3-CPR-001             | as `metronomeChildCont`                                                                | as `metronomeChildCont`                                             |
| `metronomeMenuOff`   | `Off`                           | menu                | C3-CPR-001             | as `metronomeVolume`                                                                   | as `metronomeVolume`                                                |
| `syncAsync`          | `Async.`                        | menu                | C3-SYN-001             | SY01, SY02                                                                             | SY05..SY08                                                          |
| `syncSync`           | `Sync.`                         | menu                | C3-SYN-001             | SY01, SY02                                                                             | SY05..SY08                                                          |
| `syncAuto`           | `Auto Sync.`                    | menu, panel caption | C3-SYN-001, C3-SYN-006 | menu: SY01, SY02; caption: SY17, SY05 into Auto Sync                                   | menu: SY05..SY08; caption: SY05 into another mode, leaving the mode |
| `syncBoxAsync`       | `ASYNC`                         | panel label         | C3-MAN-008, C3-SYN-006 | manual panel drawn (MA05); filled per SY18, SY19                                       | leaving the mode                                                    |
| `syncBoxSync`        | `SYNC`                          | panel label         | C3-MAN-008, C3-SYN-006 | manual panel drawn (MA05); filled per SY18, SY19                                       | leaving the mode                                                    |

### Panel labels

| Key                  | Text            | Region and row             | Source                 | Added by                                             | Removed by                                 |
| -------------------- | --------------- | -------------------------- | ---------------------- | ---------------------------------------------------- | ------------------------------------------ |
| `labelDefibrillator` | `Defibrillator` | panel title, line 1        | C3-AED-012, C3-MAN-006 | AE01..AE03, MA05                                     | leaving AED or manual mode                 |
| `labelAed`           | `AED`           | panel title, line 2        | C3-AED-012             | AE01..AE03                                           | leaving the mode                           |
| `labelManual`        | `Manual`        | panel title, line 2        | C3-MAN-006             | MA05                                                 | leaving the mode                           |
| `labelAutoAnalyse`   | `Auto Analyse`  | outlined label after `AED` | C3-AED-012             | AED panel drawn with `Autostart` enabled             | leaving the mode                           |
| `labelImpedance`     | `Impedance`     | caption under the boxes    | C3-AED-015, C3-MAN-010 | AED or manual panel drawn                            | leaving the mode                           |
| `labelImpedanceLow`  | `LOW`           | impedance box              | C3-AED-015, C3-MAN-010 | AED or manual panel drawn; never filled in v1        | leaving the mode                           |
| `labelImpedanceOk`   | `OK`            | impedance box              | C3-AED-015, C3-MAN-010 | AED or manual panel drawn; filled with the pads on   | leaving the mode                           |
| `labelImpedanceHigh` | `HIGH`          | impedance box              | C3-AED-015, C3-MAN-010 | AED or manual panel drawn; filled with the pads off  | leaving the mode                           |
| `labelPacer`         | `Pacer`         | pacer panel, line 1        | C3-PAC-010             | PA01, PA02, PA46                                     | PA28, PA29, PA37, PA39, PA49               |
| `labelDemand`        | `DEMAND`        | pacer panel, line 2        | C3-PAC-010             | pacer panel in DEMAND or OVERDRIVE; PA18, PA27, PA54 | PA17, PA31; leaving pacer mode             |
| `labelFix`           | `FIX`           | pacer panel, line 2        | C3-PAC-010, C3-PAC-030 | PA17, PA31                                           | PA18, PA27; leaving pacer mode             |
| `labelOverdrive`     | `(OVERDRIVE)`   | pacer panel, line 3        | C3-PAC-010, C3-PAC-033 | PA20                                                 | PA17, PA18, PA27, PA31; leaving pacer mode |
| `labelIntensity`     | `Intensity`     | pacer panel, field label   | C3-PAC-011             | pacer panel drawn                                    | leaving pacer mode                         |
| `labelFrequency`     | `Frequency`     | pacer panel, field label   | C3-PAC-012             | pacer panel drawn                                    | leaving pacer mode                         |

### Pacer

| Key                        | Text                                    | Region and row                                 | Source                 | Added by                                                                                       | Removed by                                                               |
| -------------------------- | --------------------------------------- | ---------------------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `recommendedPlacement`     | `Recommended electrode placement`       | panel, with the picture                        | C3-PAC-003             | PA01                                                                                           | PA03, PA39, PA49                                                         |
| `selectIntensityFrequency` | `Select intensity/frequency`            | panel                                          | C3-PAC-016             | inactive basic panel with the pads plugged in: PA02, PA03, PA09, PA15, PA45, after `Pacer off` | PA04, PA05, PA16, PA45, PA28, PA39                                       |
| `selectIntensity`          | `Select intensity`                      | panel, after `◉`                               | C3-PAC-019             | PA04, PA53                                                                                     | PA09, PA16, PA53, PA11, PA30                                             |
| `selectFrequency`          | `Select frequency`                      | panel, after `◉`                               | C3-PAC-025             | PA05, PA53                                                                                     | PA09, PA16, PA53, PA30                                                   |
| `selectMode`               | `Select mode`                           | panel                                          | C3-PAC-029             | PA16                                                                                           | PA17..PA20, PA50, PA30                                                   |
| `pacing`                   | `Pacing`                                | panel, pacer mode only                         | C3-PAC-017             | running basic panel: PA09, PA10, PA23, PA25, PA31, PA32, PA43                                  | PA04, PA05, PA16, PA21, PA26, PA30, PA36, PA42, PA15                     |
| `pause`                    | `Pause`                                 | panel, pacer mode only                         | C3-PAC-050, C3-PAC-059 | PA22, PA34                                                                                     | PA24, PA26                                                               |
| `pausePacing`              | `Pause pacing?`                         | panel, prompt                                  | C3-PAC-049             | PA21                                                                                           | PA22, PA23, PA52                                                         |
| `continuePacing`           | `Continue pacing?`                      | panel, prompt                                  | C3-PAC-051             | PA24                                                                                           | PA25, PA35, PA23, PA52                                                   |
| `switchOffPacer`           | `Switch off pacer?`                     | panel, prompt; msg question in monitoring mode | C3-PAC-053, C3-PAC-068 | PA26 (`Yes` / `No`), PA36 (`OK` / `Cancel`)                                                    | PA23, PA27, PA37, PA38, PA44, PA52                                       |
| `switchPacerFix`           | `Switch pacer to FIX mode?`             | panel, prompt; msg question in monitoring mode | C3-PAC-055, C3-PAC-085 | PA11, PA19, PA30, PA35                                                                         | PA31..PA33, PA51, PA44, PA52                                             |
| `noEcgCableDemand`         | `No ECG cable in DEMAND mode`           | panel; msg information in monitoring mode      | C3-PAC-058, C3-PAC-090 | PA33                                                                                           | PA34, PA24, PA26, PA44                                                   |
| `connectPacerCable`        | `Connect pacer cable`                   | panel                                          | C3-PAC-064, C3-PAC-065 | inactive with the pads unplugged: PA02, PA03, PA45; PA44 after `Pacer off`                     | PA45 (plugged in), a selection text (PA04, PA05, PA16), leaving the mode |
| `circuitOpen`              | `Circuit open - Check pacer electrodes` | panel; msg information in monitoring mode      | C3-PAC-066, C3-PAC-090 | PA42; PA10, PA25, PA31, PA32 with the pads off the patient                                     | PA43, PA15, PA22, PA27, PA44                                             |
| `stim`                     | `STIM`                                  | curve field 1                                  | C3-PAC-041, C3-PAC-042 | flash PA13; extra flash PA06, PA25; steady PA55                                                | hidden at PA15, PA22, PA27, PA30, PA42, PA44                             |
| `noEcgCablePacerAlarm`     | `No ECG cable (Pacer)`                  | status `!!!`                                   | C3-PAC-061             | PA11, PA30, PA35                                                                               | PA31, PA32, PA34, PA15, PA27, PA37, PA44                                 |
| `pacerCircuitOpenAlarm`    | `Pacer circuit open`                    | status `!!!`                                   | C3-PAC-089             | PA42; a start into the circuit-open state                                                      | PA43, PA22, PA15, PA27, PA37, PA44                                       |
| `pacerOff`                 | `Pacer off`                             | panel; msg information in monitoring mode      | C3-PAC-086, C3-PAC-090 | PA27, PA44                                                                                     | 3 s (`timer.pacerNote`)                                                  |

### Monitoring

| Key                       | Text                        | Region and row               | Source                 | Added by                                     | Removed by              |
| ------------------------- | --------------------------- | ---------------------------- | ---------------------- | -------------------------------------------- | ----------------------- |
| `ecgElectrodeLoose`       | `ECG electrode <X> loose`   | status `!!`                  | C3-ECG-019, C3-ECG-031 | EC10 (one electrode off, after 1 s)          | EC10, EC11, switch-off  |
| `ecgElectrodesLoose`      | `ECG electrodes loose`      | status `!!`                  | C3-ECG-019             | EC10 (two or more electrodes off, after 1 s) | EC10, EC11, switch-off  |
| `ecgCable4Loose`          | `ECG cable (4-pole) loose`  | status `!!`                  | C3-ECG-019             | EC11                                         | EC12, switch-off        |
| `ecgCable6Loose`          | `ECG cable (6-pole) loose`  | status `!!`                  | C3-ECG-019             | EC13                                         | EC14, switch-off        |
| `oxiCalibrating`          | `Oxi: Calibrating`          | status `!`                   | C3-SPO-004             | SP01, SP06                                   | SP02, SP03, SP05        |
| `oxiSensorLoose`          | `Oxi sensor loose`          | status `!!`                  | C3-SPO-009             | SP04                                         | SP06                    |
| `oxiLowPerfusion`         | `Oxi: Low perfusion`        | status `!!`                  | C3-SPO-009             | SP07                                         | SP08, SP09              |
| `co2SensorLoose`          | `CO2 sensor loose`          | status `!!!`                 | C3-CO2-009             | CO03                                         | CO05                    |
| `co2NoSensorField`        | `No` / `Sensor`             | field, CO2, two lines        | C3-CO2-001             | switch-on without the sensor; CO04           | CO01                    |
| `co2NoSensorCurve`        | `No Sensor`                 | curve, after the label `CO2` | C3-CO2-001             | switch-on without the sensor; CO04           | CO01                    |
| `nibpWeakSignal`          | `NIBP weak signal`          | status `!!`                  | C3-NBP-022             | NB09, NB10 with the kind `weakPulse`         | NB04, NB05, NB29 (60 s) |
| `nibpNoisySignal`         | `NIBP noisy/erratic signal` | status `!!`                  | C3-NBP-022             | NB09, NB10 with the kind `motion`            | NB04, NB05, NB29 (60 s) |
| `nibpMeasurementFailed`   | `NIBP measurement failed`   | status `!!`                  | C3-NBP-022             | NB09, NB10 with the kind `timeOut`           | NB04, NB05, NB29 (60 s) |
| `nibpCuffOverpressure`    | `NIBP cuff overpressure`    | status `!!`                  | C3-NBP-022             | NB09, NB10 with the kind `overpressure`      | NB04, NB05, NB29 (60 s) |
| `nibpInflatingImpossible` | `NIBP inflating impossible` | status `!!`                  | C3-NBP-022, C3-NBP-023 | NB06; NB09, NB10 with the kind `airLeak`     | NB04, NB05, NB29 (60 s) |
| `nibpNoSignal`            | `NIBP no signal`            | status `!!`                  | C3-NBP-025             | NB11                                         | NB04, NB05, NB29 (60 s) |
| `nibpAutoFailed`          | `NIBP automeas. failed`     | status `!!`                  | C3-NBP-022             | NB09, NB10 for an automatic measurement      | NB04, NB05, NB29 (60 s) |

### Diagnostic ECG

| Key                                                                                                                                                 | Text                                                                                                   | Region and row      | Source                 | Added by                       | Removed by                                     |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------- | ---------------------- | ------------------------------ | ---------------------------------------------- |
| `ecg12Speed`                                                                                                                                        | `6.25 mm/s`                                                                                            | band line 1, left   | C3-L12-015             | DG01, DG20                     | DG10, DG21..DG23, DG27                         |
| `ecg12FilterBand`                                                                                                                                   | `0.05 Hz - <n> Hz`                                                                                     | band line 1, right  | C3-L12-015, C3-L12-023 | DG01, DG20; DG06 changes `<n>` | DG10, DG21..DG23, DG27                         |
| `ecg12Preview`                                                                                                                                      | `Preview...`                                                                                           | band line 1, centre | C3-L12-020             | DG01, DG03, DG04, DG06, DG20   | DG07 (10 s), DG10, DG22, DG23, DG27            |
| `ecg12Ready`                                                                                                                                        | `Ready for D-ECG`                                                                                      | band line 1, centre | C3-L12-021             | DG07                           | DG03, DG04, DG06, DG09, DG10, DG22, DG23, DG27 |
| `ecg12Measured`                                                                                                                                     | `D-ECG measured`                                                                                       | band line 1, centre | C3-L12-035             | DG17                           | DG20, DG21, DG22, DG23, DG27                   |
| `ecg12PatientTitle`, `ecg12Sex`, `ecg12Age`, `ecg12Male`, `ecg12Female`, `ecg12Unset`                                                               | `Patient`, `Sex`, `Age`, `Male`, `Female`, `---`                                                       | patient dialog      | C3-L12-027             | DG09; DG13 changes the values  | DG16, DG22, DG23, DG27                         |
| `pacerActiveEcg12`                                                                                                                                  | `Pacer active - D-ECG not available`                                                                   | msg information     | C3-L12-006             | DG02, DG25                     | 3 s (`timer.msg.pacerActiveEcg12`)             |
| `ecg12DestinationTitle`, `ecg12DestinationName`, `ecg12DestinationType`, `ecg12KindFax`, `ecg12KindServer`, `ecg12KindServerAuto`, `ecg12KindEmail` | `Telemetry - Select destination`, `Name/destination`, `Type`, `Fax`, `Server`, `Server auto`, `E-mail` | destination dialog  | C3-TX-003, C3-TX-004   | DG28                           | DG31, DG32, DG22, DG23, DG27                   |
| `ecg12TransmissionSuccess`                                                                                                                          | `D-ECG transmission was successful`                                                                    | msg information     | C3-TX-009              | DG35                           | 3 s (`timer.msg.ecg12TransmissionSuccess`)     |
| `ecg12TransmissionFailed`                                                                                                                           | `D-ECG transmission has failed`                                                                        | msg information     | C3-TX-012              | DG29                           | 3 s (`timer.msg.ecg12TransmissionFailed`)      |

### Power and system

| Key                    | Text                           | Region and row        | Source             | Added by                          | Removed by                                     |
| ---------------------- | ------------------------------ | --------------------- | ------------------ | --------------------------------- | ---------------------------------------------- |
| `batteryLow`           | `Battery low`                  | status `!!!`          | C3-PWR-045         | PW30 below 20 %; PW29 mains off   | PW30 at 20 % or more or removed; PW29 mains on |
| `noBatteryInserted`    | `No battery inserted`          | status `!!!`          | C3-PWR-046         | PW30 slot empty                   | PW30 battery inserted                          |
| `selftestFailed`       | `Selftest failed`              | status `!!!`          | C3-PWR-016         | PW11                              | switch-off (PW14, PW18, PW26, PW28)            |
| `systemPowerDown`      | `System Power-down in <n> sec` | msg information       | C3-PWR-048         | PW24; count PW25                  | PW26, PW27                                     |
| `patIdNa`              | `Pat.ID n/a`                   | status, patient label | C3-SCR-008         | status line drawn (PW10, PW11)    | covered while SC-230 shows a text; switch-off  |
| `splashStartingSystem` | `Starting System`              | splash, line 1        | C3-PWR-011         | PW06                              | PW07, PW08                                     |
| `splashMonitorMode`    | `Monitor mode`                 | splash, line 2        | C3-PWR-011         | PW06 after an On/Off start (PW01) | PW07, PW08                                     |
| `splashAedMode`        | `AED mode`                     | splash, line 2        | C3-PWR-011, OQ-542 | PW06 after an AED start (PW02)    | PW07, PW08                                     |
| `splashManualMode`     | `Manual mode`                  | splash, line 2        | C3-PWR-011, OQ-542 | PW06 after a Manual start (PW03)  | PW07, PW08                                     |
| `splashSelfTest`       | `Performing Self-Test...`      | splash, line 3        | C3-PWR-011         | PW06                              | PW07, PW08                                     |
| `shutdown`             | `Shutdown...`                  | shutdown image        | C3-PWR-026         | PW18, PW26                        | PW22                                           |

### Prompts and notice

| Key                      | Text                             | Region and row  | Source                 | Added by               | Removed by                   |
| ------------------------ | -------------------------------- | --------------- | ---------------------- | ---------------------- | ---------------------------- |
| `powerOff`               | `Power off?`                     | msg question    | C3-PWR-022, C3-PWR-025 | PW15, PW39             | PW17..PW20, PW14, PW24       |
| `switchOffPacerPowerOff` | `Switch off pacer? - Power off?` | msg question    | C3-PWR-028, C3-PAC-071 | PW16, PW39, PA40       | PW17..PW20, PW14, PW24       |
| `enterCode`              | `Enter code: _ _ _ _`            | msg information | C3-PWR-082, C3-AED-072 | PW34, PW37             | PW35, PW36, PW38..PW40, PW24 |
| `codeInvalid`            | `Code invalid - Retry?`          | msg question    | C3-PWR-087             | PW36                   | PW37..PW40, PW24             |
| `notImplemented`         | `Not Implemented`                | msg information | C3-OPT-001, C3-OPT-019 | NI01..NI13, MO08, MO13 | NI15 (3.0 s), NI17, NI18     |
