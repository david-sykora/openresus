# 15 Screen catalogue

Source: all files of this folder; transition IDs refer to [13-statechart](13-statechart.md).

This file lists every distinct screen, panel, dialog, menu, sub-menu and message state of
MonitorL15 with the exact texts, so that the screen can be rendered and tested without reading the
other files first. It is a catalogue, not a requirements file: an entry restates what the
requirement IDs in its `Source` field already define, and where an entry and a requirement
differ the requirement wins and the entry is a defect. The entries carry `SC-NNN` ids, which are
not requirement IDs and are not listed in the conformance file.

Geometry, fonts and colours are not repeated here; each entry names the component of
[02-screen](02-screen.md) (`L15-SCR-xxx`) that defines them.

## Entry fields

| Field     | Meaning                                                                                                                                                                   |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Component | the `L15-SCR-xxx` component that draws the entry (layout, fonts, colours)                                                                                                 |
| Title     | the title text of the panel, dialog or menu, `none` when it has no title                                                                                                  |
| Content   | the exact lines, rows and texts with their casing, top to bottom; values in `<angle brackets>` are filled from the device state                                           |
| Default   | the highlighted or default row or value when the entry opens                                                                                                              |
| Timeout   | how long the entry stays, or after which input-free time it closes                                                                                                        |
| Controls  | which controls act and the transition rows of [13-statechart](13-statechart.md) that perform the action; all other controls follow the control matrices of the mode files |
| Source    | the requirement IDs and open questions the entry is derived from                                                                                                          |

Notation: `OQ-nnn` is an open question of [open-questions](open-questions.md); the working default
of the question is what the entry shows. `<mode>`, `<E>`, `<n>`, `<port>`, `<site>` and `<label>`
are placeholders.

Message texts are listed once in the [Message states](#message-states) table with the screen row
they use and the transition rows that add or remove them.

## Start and home

### SC-001 White frame

- Component: L15-SCR-001 (whole logical screen)
- Title: none
- Content: One all-white frame; no text. ON LED and all other key LEDs lit.
- Default: none
- Timeout: 0.1 s (`timer.boot.white`)
- Controls: No control acts. ON held 2 s turns the device off (TOP09); other presses are ignored (TOP08).
- Source: L15-PWR-001, L15-PWR-011, L15-CTL-088

### SC-002 Splash screen

- Component: L15-SCR-131
- Title: none
- Content: Product name and subtitle `MONITOR/DEFIBRILLATOR`; below the panel the yellow line `Self Test in progress...` and the white version lines; the red square mark in the panel.
- Default: none
- Timeout: 6.9 s (`timer.boot.splash`, OQ-174)
- Controls: As SC-001 (TOP08, TOP09).
- Source: L15-PWR-001, L15-PWR-011, L15-SCR-131, OQ-120, OQ-174

### SC-003 Header-only frame

- Component: L15-SCR-019, L15-SCR-069
- Title: none
- Content: Only the vital area headers are drawn (no status bar, tiles, lead label, time or values). Status LEDs lit, service LED red.
- Default: none
- Timeout: 1.0 s (`timer.boot.headers`)
- Controls: As SC-001 (TOP08, TOP09). At the end the home screen follows with one 1000 Hz beep of 0.45 s (TOP06, TOP07).
- Source: L15-PWR-001, L15-PWR-011

### SC-004 Home screen

- Component: L15-SCR-016..L15-SCR-020, L15-SCR-019, L15-SCR-069
- Title: none
- Content: Status bar (wireless, two battery tiles, energy tile, time, heart symbol), channel 1 with the lead / size label, channels 2 and 3 as set up, vital column, message area. In AED start mode the AED panel is on top (SC-020..SC-034); in advisory monitoring the status row `Advisory Mode-Monitoring` is in the message area.
- Default: No outline; channel 1 `II x1.0` or `Paddles x1.0` per start mode
- Timeout: none
- Controls: Speed dial rotate starts the outline (UI01); OPTIONS (UI07), EVENT (EV01), LEAD (EC01, EC02), SIZE (EC07), CPR (ME01), PACER (PC01), 12-LEAD (AQ01..AQ04), PRINT (PR01), TRANSMIT (TX01), HOME SCREEN (UI06).
- Source: L15-PWR-001, L15-PWR-010, L15-SCR-019, L15-SCR-020, L15-AED-070

### SC-005 Home screen with outline

- Component: L15-SCR-050, L15-SCR-054
- Title: none
- Content: Home screen (SC-004) with the outline on one selectable area. Order: channel 1, channel 2, channel 3, HR, SpO2, EtCO2, P1, P2/TEMP, NIBP, time, battery, wireless. Areas that are not drawn are skipped; the outline rests on a hidden area as a dashed outline (OQ-188).
- Default: First detent in either direction: channel 1
- Timeout: none (stays until HOME SCREEN or a menu opens)
- Controls: Rotate moves the outline (UI02); press opens the menu of the area (UI03, UI04, UI05); HOME SCREEN removes it (UI06).
- Source: L15-SCR-050, L15-SCR-054, L15-CTL-051, OQ-188

### SC-010 Manual mode, idle

- Component: L15-SCR-014, L15-SCR-016
- Title: none
- Content: Home screen without a therapy panel. The energy tile shows the selected energy `<E>J` (`200J` at start); not drawn while the therapy cable is not connected or faulty. Channel 1 shows `Paddles` or the selected lead.
- Default: Energy = pads default energy of the setup profile
- Timeout: none
- Controls: ENERGY SELECT opens SC-040 (TH070); CHARGE (TH073..TH075); SYNC (TH100); PACER (PC01); ANALYZE enters AED mode (TH012..TH014).
- Source: L15-MAN-002, L15-MAN-018, L15-SCR-014

### SC-011 Wireless tile states

- Component: L15-SCR-012
- Title: none
- Content: Indicator and glyph of the tile: connected (lit indicator), not connected (indicator black), disabled (red X over the tile).
- Default: Not connected
- Timeout: none
- Controls: Outline the tile and press the speed dial: SC-174 (`Not Implemented`, UI04); SC-170 (WL01) is not in 1.0 (docs/ideas.md). States change by WL06..WL11.
- Source: L15-SCR-012, L15-REP-025, L15-REP-029

### SC-012 Battery tile states

- Component: L15-SCR-013, L15-SCR-071
- Title: none
- Content: Per well: number (boxed for the battery in use, not boxed otherwise, none boxed on auxiliary power) and battery symbol: charged (up to four bars), low (one bar), very low (one bar, flashing), unrecognised (`?`), absent or fault (flat grey), charging (flashing bottom bar). Both tiles grey for 1.0 s after a shock (SC-044).
- Default: Per battery state of the setup profile or instructor
- Timeout: none
- Controls: No control acts. Changes by PW01..PW12.
- Source: L15-SCR-013, L15-SCR-071, L15-PWR-020..L15-PWR-025

## AED mode panels

All panels are the AED therapy panel; the body is driven only by the front-panel controls.

### SC-020 AED: connect cable

- Component: L15-SCR-128 (therapy panel, `AED Mode` body)
- Title: `AED Mode`
- Content: Line `Connect cable`; white picture field with the device drawing, a red dot at the therapy connector and a flashing red arrow. Channel 1 `Paddles` dashed. No voice, no tone.
- Default: none
- Timeout: none; closes when the cable is connected
- Controls: Cable on: SC-021 or SC-022 (TH020, TH021). ENERGY SELECT, CHARGE, PACER: Manual access (TH051..TH054). ANALYZE: no effect (TH012 applies in advisory and Manual states only).
- Source: L15-AED-011, L15-AED-010, OQ-133

### SC-021 AED: connect electrodes

- Component: L15-SCR-128 (therapy panel, `AED Mode` body)
- Title: `AED Mode`
- Content: Line `Connect electrodes`; white picture field with a torso drawing and two red pads (upper right chest, left lateral chest), flashing. Voice prompt on entry and every 15 s.
- Default: none
- Timeout: voice repeat 15 s (`timer.voiceRepeat`, TH023)
- Controls: Pads on: SC-022 (TH022). Cable off: SC-020 (TH027). Manual access as SC-020.
- Source: L15-AED-010, OQ-041, OQ-133

### SC-022 AED: push ANALYZE

- Component: L15-SCR-128 (therapy panel, `AED Mode` body)
- Title: `AED Mode`
- Content: One centred line `Push ANALYZE`. ANALYZE LED flashes 0.2 s on, 0.2 s off. Voice prompt on entry and every 20 s.
- Default: none
- Timeout: voice repeat 20 s (TH024)
- Controls: ANALYZE: SC-023 (TH030). Pads off: SC-021 (TH025). Cable off: SC-020 (TH027). Manual access as SC-020.
- Source: L15-AED-012, L15-AED-028

### SC-023 AED: analyzing

- Component: L15-SCR-128 (therapy panel, `AED Mode` body)
- Title: `AED Mode`
- Content: One centred line `Analyzing now--Stand clear` (two hyphens, no spaces). ANALYZE LED steady. Channel 1 switches to `Paddles` with `Switching Primary to Paddles` in the message area when it was a limb lead.
- Default: none
- Timeout: 5.4 s from the ANALYZE press (`timer.analysis`)
- Controls: Decision: SC-025 (TH034) or SC-030 (TH035). Motion: SC-024 (TH031). Pads off: SC-021 (TH033).
- Source: L15-AED-013, L15-AED-015, OQ-127

### SC-024 AED: motion detected

- Component: L15-SCR-128 (therapy panel, `AED Mode` body)
- Title: `AED Mode`
- Content: Two centred lines `Motion detected!` and `Stop motion!`. Voice prompt and a warning tone. Analysis paused.
- Default: none
- Timeout: 10 s, then the analysis resumes (TH032)
- Controls: Motion stops or 10 s: SC-023 (TH032). Pads off: SC-021 (TH033).
- Source: L15-AED-014, OQ-128

### SC-025 AED: shock advised, charging

- Component: L15-SCR-128 (therapy panel, `AED Mode` body)
- Title: `AED Mode`, with the shock counter after the first shock (SC-029)
- Content: Line 1 `SHOCK ADVISED!`; line 2 `Charging to <E>J`; charge bar filling left to right with the running stored energy `<n>J` right of it (from `3J`); bottom line `To cancel, push Speed Dial`. Voice prompt; charging tone.
- Default: none
- Timeout: charge time per L15-MAN-012 (`timer.charge`)
- Controls: Charge complete: SC-026 (TH036). Speed dial press: SC-028 (TH038). Pads off: SC-028 (TH040).
- Source: L15-AED-016, L15-AED-024, L15-MAN-012

### SC-026 AED: charge complete

- Component: L15-SCR-128 (therapy panel, `AED Mode` body)
- Title: `AED Mode`
- Content: Line 1 `<E>J Available`; line 2 `Charging to <E>J`; full bar with `<E>J`; bottom line `To cancel, push Speed Dial`. Charging tone ends.
- Default: none
- Timeout: 1.0 s (`timer.chargeReady`)
- Controls: Then SC-027 (TH037). Cancel as SC-025 (TH038, TH040).
- Source: L15-AED-024

### SC-027 AED: charged

- Component: L15-SCR-128 (therapy panel, `AED Mode` body)
- Title: `AED Mode`
- Content: Line 1 `Stand clear!`; line 2 `Push SHOCK button!`; white box with a flashing dark down triangle above the red shock symbol; bottom line `To cancel, push Speed Dial`. Voice prompt, then the charged tone until shock or disarm. SHOCK LED flashes 0.57 s on, 0.47 s off.
- Default: none
- Timeout: 60 s (`timer.autoDisarm`, TH039)
- Controls: SHOCK: SC-043 then SC-029 (TH042). Speed dial press, 60 s, pads off: SC-028 (TH038, TH039, TH040).
- Source: L15-AED-017, L15-AED-018, L15-AED-028

### SC-028 AED: disarming

- Component: L15-SCR-128 (therapy panel, `AED Mode` body)
- Title: `AED Mode`
- Content: Body shows only `Disarming...`; the same text in message row 2. Tones stop, SHOCK LED off.
- Default: none
- Timeout: 3 s (`timer.disarm`)
- Controls: Then SC-022, SC-021 or SC-020 depending on the cause (TH041). ENERGY SELECT, CHARGE, PACER: Manual access.
- Source: L15-AED-019

### SC-029 AED: energy delivered

- Component: L15-SCR-128 (therapy panel, `AED Mode` body)
- Title: `AED Mode` with the shock counter (bolt and number) at the right end
- Content: Line `Energy delivered`. Shown after the discharge display SC-043.
- Default: none
- Timeout: 2.5 s (`timer.delivered`)
- Controls: Then SC-031 (TH043), SC-022 (TH131, stacked shocks) or the pulse-check prompt SC-034 (TH130).
- Source: L15-AED-018, L15-AED-020, L15-AED-025

### SC-030 AED: no shock advised

- Component: L15-SCR-128 (therapy panel, `AED Mode` body)
- Title: `AED Mode`
- Content: One centred line `No shock advised`. Voice prompt. ANALYZE LED off.
- Default: none
- Timeout: 2.3 s (`timer.noShock`)
- Controls: Then SC-031 (TH044) or SC-034 (TH130).
- Source: L15-AED-021

### SC-031 AED: start CPR

- Component: L15-SCR-128 (therapy panel, `AED Mode` body)
- Title: `AED Mode`
- Content: Line `Start CPR` in the upper third, no timer. Voice prompt. The metronome starts and the status row `CPR: Adult - No Airway 30:2` appears.
- Default: none
- Timeout: 0.4 s (`timer.cprStart`); 3 s with initial CPR `cprFirst` (TH120)
- Controls: Then SC-032 (TH045). CPR key silences or resumes the metronome (TH046).
- Source: L15-AED-020, L15-AED-026, L15-AED-050

### SC-032 AED: CPR countdown

- Component: L15-SCR-128 (therapy panel, `AED Mode` body)
- Title: `AED Mode`
- Content: Label `Start CPR` and the large countdown `m:ss` (`2:00` at start) counting down once per second.
- Default: none
- Timeout: CPR time 1 or 2 (factory 120 s)
- Controls: At `0:00`: SC-022 or SC-021 (TH048, TH049). ANALYZE: SC-023 (TH050). CPR key: TH046.
- Source: L15-AED-020, L15-AED-022, L15-AED-023

### SC-033 AED: CPR countdown with initial CPR

- Component: L15-SCR-128 (therapy panel, `AED Mode` body)
- Title: `AED Mode`
- Content: As SC-032 with the bottom line `If you witnessed the arrest, push ANALYZE`.
- Default: none
- Timeout: initial CPR time
- Controls: ANALYZE ends CPR: SC-023 (TH121) or the charged prompt (TH126). At `0:00`: SC-022 (TH122) or charged (TH127).
- Source: L15-AED-050, L15-AED-051, OQ-049

### SC-034 AED: pulse-check prompt

- Component: L15-SCR-128 (therapy panel, `AED Mode` body)
- Title: `AED Mode`
- Content: One prompt: `Check for pulse`, `If no pulse, start CPR` or `If no pulse, push ANALYZE` (setup option pulse check).
- Default: none
- Timeout: order and timing: OQ-049
- Controls: As the following state (TH130).
- Source: L15-AED-053, OQ-049

### SC-035 Manual Mode confirmation

- Component: L15-SCR-127
- Title: `Manual Mode`
- Content: Line `Enter Manual Mode?`; buttons `Yes`, `No`; footer `Push Speed Dial to confirm`. AED timers keep running underneath.
- Default: `No` highlighted
- Timeout: none (OQ-042)
- Controls: Rotate moves the highlight (TH055); press on `Yes`: Manual mode, SC-010 (TH056); press on `No`: back to the AED panel (TH057).
- Source: L15-AED-062, L15-AED-067

### SC-036 Manual Mode passcode

- Component: L15-SCR-126
- Title: `Manual Mode`
- Content: Prompt `Enter Manual Mode passcode`; four digits `0000`; accepted digits show as dots.
- Default: Digit 1 active, value `0`
- Timeout: none
- Controls: Rotate changes the active digit (TH058); press accepts it and moves on (TH059); last digit: TH060, TH061 or TH062.
- Source: L15-AED-063

### SC-037 Passcode incorrect

- Component: L15-SCR-126
- Title: `Manual Mode`
- Content: Passcode entry SC-036 with the digits reset to `0000` and the message `Incorrect--Try again`. After the third wrong code `Access Denied` and return to the AED panel.
- Default: Digit 1 active
- Timeout: message 3 s
- Controls: As SC-036 (TH061, TH062).
- Source: L15-AED-063, OQ-146

## Manual mode panels

### SC-040 Manual: select energy

- Component: L15-SCR-128 (therapy panel, `Manual Mode` light body)
- Title: `Manual Mode`
- Content: Label `Select Biphasic Energy`; a box with the value `<E> J` (space before `J`) highlighted. Energies: 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 30, 50, 70, 100, 125, 150, 175, 200, 225, 250, 275, 300, 325, 360 J.
- Default: Current energy (first press does not step, OQ-136)
- Timeout: menu timeout (30 s default, `timer.menuTimeout`)
- Controls: ENERGY SELECT and speed dial rotate step the energy, no wrap (TH071); dial press, HOME SCREEN, timeout close (TH072); CHARGE starts SC-041 (TH073).
- Source: L15-MAN-001, L15-MAN-003, L15-MAN-004, L15-MAN-006, OQ-136

### SC-041 Manual: charging

- Component: L15-SCR-128 (therapy panel, `Manual Mode` light body)
- Title: `Manual Mode`
- Content: Line `Charging to <E>J`; charge bar with the running value `<n>J` (from `0J`); bottom line `To cancel, push Speed Dial`. Charging tone.
- Default: none
- Timeout: charge time per L15-MAN-012 (`timer.charge`)
- Controls: Charge complete: SC-042 (TH078). Disarm by dial press, ENERGY SELECT, pads off, cable off or PACER: no panel, `Disarming...` in message row 2 (TH079..TH086).
- Source: L15-MAN-010, L15-MAN-012

### SC-042 Manual: charged

- Component: L15-SCR-128 (therapy panel, `Manual Mode` light body)
- Title: `Manual Mode`
- Content: Line 1 `<E>J Available`; line 2 `Push SHOCK button!`; white box with a flashing dark down triangle above the red shock symbol; bottom line `To cancel, push Speed Dial`. Charged tone. SHOCK LED flashes 0.57 s on, 0.47 s off.
- Default: none
- Timeout: 60 s (`timer.autoDisarm`, TH080)
- Controls: SHOCK: SC-043 (TH088) or the sync path (TH107). Disarm: TH079..TH084.
- Source: L15-MAN-014, L15-MAN-020

### SC-043 Discharge display

- Component: L15-SCR-128 (therapy panel, `Manual Mode` light body), whole screen
- Title: unchanged
- Content: The charged panel and the whole screen dimmed (panel greyed, symbol faded) for 0.3 s; channel 1 cleared.
- Default: none
- Timeout: 0.3 s (`timer.discharge`)
- Controls: No control acts. Then SC-044 (TH089) or SC-029 (aed.energyDelivered).
- Source: L15-MAN-021, L15-MAN-026, OQ-132

### SC-044 Manual: energy delivered

- Component: L15-SCR-128 (therapy panel, `Manual Mode` light body)
- Title: `Manual Mode` with the shock counter
- Content: Line `Energy delivered`. For the first 1.0 s the battery tiles are grey and the energy tile empty; HR dashes until the next update.
- Default: none
- Timeout: 2.5 s (`timer.delivered`)
- Controls: Then SC-010 (TH090). ENERGY SELECT or CHARGE close the panel and act as in SC-010 (TH091).
- Source: L15-MAN-021, L15-MAN-023, L15-MAN-026, L15-MAN-027

### SC-045 Manual: connect electrodes

- Component: L15-SCR-128 (therapy panel, `Manual Mode` light body)
- Title: `Manual Mode`
- Content: Line `Connect electrodes`; white picture field with the torso drawing, two pads alternating between outline and red fill. No voice, no tone.
- Default: none
- Timeout: none; closes when pads are attached
- Controls: Pads on: SC-010 (TH076). CHARGE: stays (TH092). ENERGY SELECT: SC-040 (TH093). Cable off: SC-046 (TH094).
- Source: L15-MAN-011, OQ-133, OQ-134

### SC-046 Manual: connect cable

- Component: L15-SCR-128 (therapy panel, `Manual Mode` light body)
- Title: `Manual Mode`
- Content: Line `Connect cable`; picture field with the device drawing, red dot and flashing red arrow; message `Cannot Charge` when entered from CHARGE (not when entered by cable loss or PACER). Energy tile not drawn. Channel 1 `Paddles` dashed.
- Default: none
- Timeout: none; closes when the cable is connected
- Controls: Cable on: SC-010 (TH077). CHARGE: stays (TH092).
- Source: L15-MAN-017, L15-MAN-018, OQ-134

### SC-047 Sync discharge blank

- Component: whole screen
- Title: none
- Content: The screen is blank, HR and SpO2 values too. Sync mode and `Sync Mode` removed first unless sync after shock is on.
- Default: none
- Timeout: 0.35 s (`timer.syncBlank`)
- Controls: No control acts. Then SC-044 (TH111).
- Source: L15-SYN-008, L15-SYN-009

## Pacing

### SC-050 Pacing dialog: rate

- Component: L15-SCR-129
- Title: mode, rate, current: `<mode> <rate> PPM <current> mA`, for example `Demand 60 PPM 0 mA`
- Content: Label `Rate`; value box `<n> PPM` (40 to 170 PPM, 60 at start). Title fields: `Demand` or `Non-Demand`; `<n> PPM`; `<n> mA`.
- Default: Label `Rate`, value `60 PPM`
- Timeout: 30 s without input, then closes to SC-053 (`timer.dialogTimeout`, OQ-150 adopted)
- Controls: RATE up and down step by 10 PPM, speed dial by 5 (PC05, PC08); CURRENT switches to SC-051 (PC07); SIZE closes it (PC09); HOME SCREEN, dial press, OPTIONS, EVENT, LEAD and 12-LEAD close it and the pressed key's menu opens (PC10); PRINT has no effect (PC31).
- Source: L15-PAC-026, L15-PAC-027, OQ-150

### SC-051 Pacing dialog: current

- Component: L15-SCR-129
- Title: as SC-050
- Content: Label `Current`; value box `<n> mA` (0 to 200 mA, `0 mA` at start).
- Default: Label `Current`, value `0 mA`
- Timeout: as SC-050
- Controls: CURRENT up and down step by 10 mA, speed dial by 5 (PC06, PC08); RATE returns to SC-050 (PC05).
- Source: L15-PAC-027, OQ-152

### SC-052 Pacing dialog: paused

- Component: L15-SCR-129
- Title: rate field `Paused <n> PPM`
- Content: As SC-050 or SC-051 while PAUSE is held; the rate field reads `Paused <n> PPM`.
- Default: none
- Timeout: as SC-050
- Controls: PAUSE held: PC12; released: PC13.
- Source: L15-PAC-028

### SC-053 Pacer line

- Component: L15-SCR-020
- Title: none
- Content: One message row with three fields `<mode>`, `<n> PPM` (or `Paused <n> PPM`), `<n> mA`, for example `Demand 60 PPM 0 mA`; lower row when alone, upper row when another message is shown. Sense markers on channel 1 at each sensed QRS.
- Default: none
- Timeout: none
- Controls: RATE and CURRENT reopen the dialog (PC11); PAUSE does not (PC12); PACER again turns pacing off (PC18).
- Source: L15-PAC-028, L15-PAC-029, L15-PAC-034

## Speed dial menus

Menus open over channels 2 and 3 and share the timeout of the setup profile (30 s default) unless stated.

### SC-070 Lead menu

- Component: L15-SCR-120 menu panel, L15-SCR-121 command list
- Title: `Lead`
- Content: Rows `Paddles`, `I`, `II`, `III`, `aVR`, `aVL`, `aVF`; with the short cable without `aVR`, `aVL`, `aVF`; entry `II, ---, CO2` (chest leads: OQ-154). While pacing `Paddles` is not selectable.
- Default: The new lead
- Timeout: menu timeout
- Controls: LEAD steps the highlight (EC04); rotate (EC05); press selects (EC06); HOME SCREEN closes.
- Source: L15-ECG-012, L15-ECG-002, OQ-154, OQ-155

### SC-071 Size menu

- Component: L15-SCR-120 menu panel
- Title: `Size`
- Content: Rows `0.25`, `0.5`, `1.0`, `1.5`, `2.0`, `2.5`, `3.0`, `4.0`.
- Default: The current size
- Timeout: menu timeout
- Controls: SIZE steps up (EC08); rotate (EC09).
- Source: L15-ECG-003

### SC-072 HR area menu

- Component: L15-SCR-120 menu panel, L15-SCR-124 value bar
- Title: HR area menu (OQ-188)
- Content: Row `QRS Volume` with a value bar (0 to 10).
- Default: `QRS Volume` row
- Timeout: menu timeout
- Controls: Rotate changes the volume (UI18, EC19).
- Source: L15-ECG-008, OQ-188

### SC-073 CPR Metronome menu

- Component: L15-SCR-120 menu panel, L15-SCR-121
- Title: `CPR Metronome`
- Content: Left column `Adult - No Airway`, `Adult - Airway`, `Stop Metronome`; right column `Youth - No Airway`, `Youth - Airway`.
- Default: The active entry
- Timeout: menu timeout
- Controls: Rotate and press select (UI16, UI17, ME05, ME06); CPR steps through the entries (ME03, ME04).
- Source: L15-CPR-004, L15-CPR-011

### SC-074 SpO2 menu

- Component: L15-SCR-120 menu panel, L15-SCR-122
- Title: `SpO2_COHb_MetHb`
- Content: Rows `Parameter` (`SpO2`, `COHb`, `MetHb`), `SpO2 Volume` (value bar), `Sensitivity` (`Normal`, `High`), `Averaging Time` (`4 Seconds`, `8 Seconds`, `12 Seconds`, `16 Seconds`).
- Default: `Parameter`
- Timeout: menu timeout
- Controls: Press edits a row (UI19); a parameter choice shows SC-116 (SP10).
- Source: L15-SPO-006

### SC-075 NIBP menu

- Component: L15-SCR-120 menu panel, L15-SCR-122
- Title: `NIBP`
- Content: Rows `Start` (action), `Interval` (`Off`, `60 min`, `30 min`, `15 min`, `10 min`, `5 min`, `3 min`, `2 min`), `Initial Pressure` (`180 mmHg` to `80 mmHg` in steps of 20).
- Default: `Start`
- Timeout: menu timeout
- Controls: Press on `Start` (UI20, NB04); press on the others edits the value (UI21, NB10, NB13).
- Source: L15-NBP-005

### SC-076 Pressure menu

- Component: L15-SCR-120 menu panel, L15-SCR-122
- Title: `P1` or `P2` (the port name)
- Content: Rows `Label` (`P1`, `ART`, `PA`, `CVP`, `ICP`, `LAP`), `Scale` (`Autoscale` and fixed scales), `Zero` (action).
- Default: `Label`
- Timeout: menu timeout
- Controls: Press edits `Label`, `Scale` (UI23, IP06, IP07); press on `Zero` (UI22, IP02).
- Source: L15-IP-001, L15-IP-002
- Backlog: not in 1.0 (docs/ideas.md); a press on the outlined P1 or P2 area opens the `Not Implemented` panel instead (SC-174, UI04, L15-SCR-050).

### SC-077 Temperature menu

- Component: L15-SCR-120 menu panel, L15-SCR-122
- Title: `Temperature`
- Content: Rows `Sensor` (`On`, `Off`), `Label` (`Temp`, `T-esoph`, `T-naso`, `T-bladder`, `T-rectal`, `T-skin`).
- Default: `Sensor`
- Timeout: menu timeout
- Controls: Press edits a row (UI24, TP02, TP05, TP06).
- Source: L15-TMP-002
- Backlog: not in 1.0 (docs/ideas.md); the temperature area has no menu; a press on the P2 position opens the `Not Implemented` panel (SC-174, UI04, L15-SCR-050).

### SC-078 CO2 menu

- Component: L15-SCR-120 menu panel, L15-SCR-122
- Title: `CO2` (OQ-125)
- Content: Row `Scale` (`Autoscale`, 0-20, 0-50, 0-100).
- Default: `Scale`
- Timeout: menu timeout
- Controls: Press edits `Scale` (UI25, CO10).
- Source: L15-CO2-003, OQ-125

### SC-079 Channel dialog

- Component: L15-SCR-120 menu panel, L15-SCR-122
- Title: `Channel 2` or `Channel 3`
- Content: Row `Waveform` with the drop-down SC-080; with `Trend` the rows of SC-081.
- Default: `Waveform`
- Timeout: menu timeout
- Controls: Press opens SC-080 (UI26).
- Source: L15-TRD-002, L15-TRD-006

### SC-080 Waveform drop-down

- Component: L15-SCR-123
- Title: none (over the value column of `Waveform`)
- Content: Channel 2: `None`, `Cascading ECG`, `SpO2`, `CO2`, `ART`, `Trend`. Channel 3: `None`, `ECG`, `SpO2`, `CO2`, `Trend`.
- Default: The channel's current setting
- Timeout: menu timeout
- Controls: Rotate moves, press selects (UI11, UI12, UI26).
- Source: L15-TRD-002
- Backlog: `ART` and `Trend` are not offered in 1.0 (docs/ideas.md): channel 2 offers `None`, `Cascading ECG`, `SpO2`, `CO2`; channel 3 offers `None`, `ECG`, `SpO2`, `CO2`.

### SC-081 Trend rows

- Component: L15-SCR-120 menu panel, L15-SCR-122
- Title: `Channel 2` or `Channel 3`
- Content: Rows `Source` (a vital sign or `ST`), `Lead` (for `ST`), `Scale` (`Auto` or a fixed scale), `Range` (`Auto` or a fixed time range) below `Waveform`. The option lists are OQ-156.
- Default: `Waveform`
- Timeout: menu timeout
- Controls: Press edits a row (UI26, TR02, TR06).
- Source: L15-TRD-002, L15-TRD-006, OQ-156
- Backlog: not in 1.0 (docs/ideas.md); the `Waveform` drop-down offers no `Trend` (SC-080).

### SC-082 Options menu

- Component: L15-SCR-120 menu panel, L15-SCR-121
- Title: `Options`
- Content: Left column `Patient...`, `Pacing...`, `Date/Time...`, `Alarm Volume...`; right column `Archives...`, `Print...`, `User Test`. Not available in AED mode.
- Default: `Patient...`
- Timeout: menu timeout
- Controls: Press on any item except `User Test` opens SC-174 (UI27..UI32, L15-OPT-008); the submenus SC-083 to SC-088 are in the backlog; `User Test` is not simulated (UI33).
- Source: L15-CTL-032, L15-OPT-001..L15-OPT-007

### SC-083 Options / Patient

- Component: L15-SCR-120 menu panel, L15-SCR-122
- Title: `Options / Patient`
- Content: Rows `Last Name...`, `First Name...`, `Patient ID...`, `Incident...`, `Age`, `Sex`; values empty until entered; `Patient ID` defaults to the record ID.
- Default: `Last Name...`
- Timeout: menu timeout
- Controls: Text rows open SC-089 (UI34); `Age` and `Sex` open SC-091 (UI35).
- Source: L15-OPT-001
- Backlog: not in 1.0, docs/ideas.md; the Options item, key or entry that opens it opens SC-174 instead (L15-OPT-008).

### SC-084 Options / Pacing

- Component: L15-SCR-120 menu panel, L15-SCR-122
- Title: `Options / Pacing`
- Content: Rows `Mode` (`Demand`, `Non-Demand`), `Internal Pacer` (`Detection Off`, `Detection On`).
- Default: `Mode`
- Timeout: 30 s
- Controls: Press edits a row (UI36, UI37, PC30).
- Source: L15-OPT-002, OQ-124
- Backlog: not in 1.0, docs/ideas.md; the Options item, key or entry that opens it opens SC-174 instead (L15-OPT-008).

### SC-085 Options / Date/Time

- Component: L15-SCR-120 menu panel
- Title: `Options / Date/Time`
- Content: Date and time, read-only.
- Default: none
- Timeout: menu timeout
- Controls: No control changes a value (UI29).
- Source: L15-OPT-003, OQ-092
- Backlog: not in 1.0, docs/ideas.md; the Options item, key or entry that opens it opens SC-174 instead (L15-OPT-008).

### SC-086 Options / Alarm Volume

- Component: L15-SCR-120 menu panel, L15-SCR-124
- Title: `Options / Alarm Volume`
- Content: Row `Alarm Volume` with a value bar of the steps 1 to 10 (default 5, L15-SET-100, OQ-170); each step plays the volume tone.
- Default: Step 5
- Timeout: menu timeout
- Controls: Rotate changes the step (UI38).
- Source: L15-OPT-004, OQ-170
- Backlog: not in 1.0, docs/ideas.md; the Options item, key or entry that opens it opens SC-174 instead (L15-OPT-008).

### SC-087 Options / Archives

- Component: L15-SCR-127
- Title: `Options / Archives`
- Content: Lines `Enter patient archives?`, `This will end monitoring and close`, `patient record`; buttons `Yes`, `No`.
- Default: `No`
- Timeout: menu timeout
- Controls: Press on `No` (AR01, UI41); press on `Yes` (AR02, UI42).
- Source: L15-OPT-005, L15-PWR-030
- Backlog: not in 1.0, docs/ideas.md; the Options item, key or entry that opens it opens SC-174 instead (L15-OPT-008).

### SC-088 Options / Print

- Component: L15-SCR-120 menu panel, L15-SCR-122
- Title: `Options / Print`
- Content: Rows `Print` (action), `Report` (list SC-090), `Format` (`3-Channel`, `4-Channel`; 12-lead only), `Mode` (`Monitor`, `Diagnostic`), `Speed` (`12.5mm/sec`, `25mm/sec`). Archives lists other rows (SC-101).
- Default: `Print`
- Timeout: menu timeout
- Controls: Press on `Print` (UI39, PR03); press on the other rows (UI40).
- Source: L15-OPT-006, L15-TRD-009, L15-PWR-033
- Backlog: not in 1.0, docs/ideas.md; the Options item, key or entry that opens it opens SC-174 instead (L15-OPT-008).

### SC-089 Character entry

- Component: L15-SCR-125
- Title: `Options / Patient / <field>` (for example `Options / Patient / Last Name`)
- Content: Field line `<field>:` with underscores and a block cursor; alphabet `A`..`Z`; digits `0`..`9`, `-`; commands `End`, `Space`, `Backspace`, `Clear`. `Incident` up to 14 characters.
- Default: not specified
- Timeout: menu timeout
- Controls: Rotate scrolls characters and commands; press adds, or runs the command (UI34, AR12).
- Source: L15-OPT-001, L15-SCR-125
- Backlog: not in 1.0, docs/ideas.md; the Options item, key or entry that opens it opens SC-174 instead (L15-OPT-008).

### SC-090 Print Report drop-down

- Component: L15-SCR-123
- Title: none (over the value column of `Report`)
- Content: `Event Summary`, `Trend Summary`, `Vital Signs`, `12-Lead <n>`; a check mark marks a 12-lead report already printed; a down triangle shows that the list continues.
- Default: `Event Summary`
- Timeout: menu timeout
- Controls: Rotate and press (UI40).
- Source: L15-OPT-006, L15-TRD-009
- Backlog: not in 1.0, docs/ideas.md; the Options item, key or entry that opens it opens SC-174 instead (L15-OPT-008).

### SC-091 Age and Sex drop-downs

- Component: L15-SCR-123
- Title: none (over the value column)
- Content: `Age`: 0 to 120; `Sex`: `Male`, `Female`.
- Default: Empty value
- Timeout: menu timeout
- Controls: Rotate and press (UI35).
- Source: L15-OPT-001, OQ-080
- Backlog: not in 1.0, docs/ideas.md; the Options item, key or entry that opens it opens SC-174 instead (L15-OPT-008).

### SC-174 Not Implemented panel

- Component: L15-SCR-120 menu panel
- Title: `Not Implemented`
- Content: No rows and no text besides the title; it takes no dial input.
- Default: none
- Timeout: menu timeout (setup 5, 10 or 30 s; a dial turn restarts it)
- Controls: HOME SCREEN or the timeout closes it (UI13, UI14, UI44). Opened by the Options items `Patient...`, `Pacing...`, `Date/Time...`, `Alarm Volume...`, `Archives...`, `Print...` (UI27..UI32), by a speed dial press on the outlined P1, P2 or wireless area (UI04) and by EVENT (EV01), EVENT SUMMARY (PR05) and PRINT (PR01) in every powered-on state except booting, archives, `aed.manualConfirm` and `aed.manualPasscode`; PRINT has no effect while the pacing dialog is open (PC31).
- Source: L15-OPT-008

## Archives mode

### SC-100 Archives main

- Component: L15-SCR-130 (full screen)
- Title: `Options / Archives`
- Content: Rows `Send Data...`, `Edit...` (right column), `Print...`, `Delete...`; footer `Turn power off to exit Archives Mode`.
- Default: not specified; first row in the traversal order of OQ-167
- Timeout: none
- Controls: Rotate (AR04); press opens SC-101..SC-104 (AR05..AR08); other keys no effect (AR18); ON held turns off (AR19).
- Source: L15-PWR-031, L15-PWR-032
- Backlog: not in 1.0 (docs/ideas.md); `Archives...` opens SC-174 instead (L15-OPT-008).

### SC-101 Archives: print

- Component: L15-SCR-130 (full screen)
- Title: `Options / Archives / Print`
- Content: Rows `Print`, `Patient` (record list SC-105), `Report` (`Event Summary`, `Trend Summary`, `Vital Signs`, `12-Lead`), `Format` (`3-Channel`, `4-Channel`), `Cancel`.
- Default: `Print`
- Timeout: none
- Controls: `Print` (AR10); `Cancel` (AR11); HOME SCREEN returns to SC-100 (AR09).
- Source: L15-PWR-033
- Backlog: not in 1.0 (docs/ideas.md); `Archives...` opens SC-174 instead (L15-OPT-008).

### SC-102 Archives: edit

- Component: L15-SCR-130 (full screen)
- Title: `Options / Archives / Edit`
- Content: Rows `Patient` (record list), `Last Name`, `First Name`, `Patient ID`, `Incident`, `Age`, `Sex`; only blank fields can be edited.
- Default: `Patient`
- Timeout: none
- Controls: Press on a blank field opens SC-089 (AR12); HOME SCREEN returns (AR09).
- Source: L15-PWR-034
- Backlog: not in 1.0 (docs/ideas.md); `Archives...` opens SC-174 instead (L15-OPT-008).

### SC-103 Archives: delete

- Component: L15-SCR-130 (full screen)
- Title: `Options / Archives / Delete`
- Content: Rows `Delete`, `Patient`, `Undo`.
- Default: `Delete`
- Timeout: none
- Controls: `Delete` (AR13); `Undo` (AR14); HOME SCREEN returns (AR09).
- Source: L15-PWR-035
- Backlog: not in 1.0 (docs/ideas.md); `Archives...` opens SC-174 instead (L15-OPT-008).

### SC-104 Archives: send data

- Component: L15-SCR-130 (full screen)
- Title: `Options / Archives / Send Data`
- Content: Rows `Send`, `Patient` (`All Patients` or a record), `Report` (`All`, `Event Summary`, `Trend Summary`, `Vital Signs`, ...), `Site`, `Connection...`, `Cancel...`.
- Default: `Send`
- Timeout: none
- Controls: `Send` (AR15); `Cancel...` (AR16); `Connection...` (AR17); HOME SCREEN returns (AR09).
- Source: L15-PWR-036
- Backlog: not in 1.0 (docs/ideas.md); `Archives...` opens SC-174 instead (L15-OPT-008).

### SC-105 Archives record list

- Component: L15-SCR-123 in the full screen
- Title: none
- Content: Entries: patient name (`NOVAK, JAN` form) or, without a name, the record ID, with date and time right aligned (`DD MMM YY HH:MM:SS`, for example `05 JUN 26 09:14:30`), newest first. The send list starts with `All Patients`.
- Default: First entry
- Timeout: none
- Controls: Rotate and press as in any drop-down.
- Source: L15-PWR-037, L15-PWR-038
- Backlog: not in 1.0 (docs/ideas.md); `Archives...` opens SC-174 instead (L15-OPT-008).

## Monitoring areas

Rows describe the area states; geometry and colours are in the L15-SCR components cited.

### SC-110 HR area from ECG

- Component: L15-SCR-081
- Title: `HR`
- Content: Header `HR`; value in bpm (20 to 300) after the first detection; heart symbol and QRS beep.
- Default: none
- Timeout: value after about 3 s (`timer.hrFirst`, OQ-177)
- Controls: No control acts (QRS volume SC-072).
- Source: L15-ECG-013, L15-SCR-031, L15-SCR-032

### SC-111 HR area from SpO2

- Component: L15-SCR-081
- Title: `PR (SpO2)`
- Content: Header `PR (SpO2)`; value of the SpO2 pulse rate; grey area colour unless the pleth is in a channel.
- Default: none
- Timeout: header changes within 0.6 s of the ECG loss
- Controls: No control acts.
- Source: L15-ECG-013, L15-SCR-033

### SC-112 HR area from NIBP

- Component: L15-SCR-081
- Title: `PR (NIBP)`
- Content: Header `PR (NIBP)`; value of the NIBP pulse.
- Default: none
- Timeout: none
- Controls: No control acts.
- Source: L15-ECG-013, L15-SCR-033

### SC-113 HR dashes

- Component: L15-SCR-081, L15-SCR-091
- Title: `HR`
- Content: Value `---`: pacing current above 0, or HR outside 20 to 300 bpm.
- Default: none
- Timeout: from the next HR update
- Controls: No control acts.
- Source: L15-SCR-032, L15-PAC-017, OQ-160

### SC-114 SpO2 area, measuring

- Component: L15-SCR-082
- Title: `SpO2`
- Content: Value in % (50 to 100, `<50` below), pulse rate, pulse bar.
- Default: none
- Timeout: values within 10 s of the sensor
- Controls: Speed dial press: SC-074.
- Source: L15-SCR-034, L15-SPO-002

### SC-115 SpO2 area, no sensor

- Component: L15-SCR-082, L15-SCR-091
- Title: `SpO2`
- Content: Dashes for SpO2 and PR; empty pulse bar outline; status `SpO2: No Sensor Detected` in the message area.
- Default: none
- Timeout: area inactive after 10 s (`timer.spo2Inactive`)
- Controls: No control acts.
- Source: L15-SPO-002

### SC-116 COHb / MetHb view

- Component: L15-SCR-082
- Title: `COHb` or `MetHb`
- Content: Light-blue box with the header `COHb` or `MetHb`, unit `%`, value in bold.
- Default: none
- Timeout: 10 s (`timer.spo2View`)
- Controls: Returns to SC-114 after the time (SP11).
- Source: L15-SPO-006

### SC-117 COHb / MetHb advisory

- Component: L15-SCR-082
- Title: `COHb` or `MetHb`
- Content: The area flashes at 1 Hz; message `Advisory: COHb > 10%` or `Advisory: MetHb > 3%`; ALARMS LED flashes.
- Default: none
- Timeout: until ALARMS or the value is below the threshold
- Controls: ALARMS silences (SP13).
- Source: L15-SPO-009

### SC-118 NIBP area, last result

- Component: L15-SCR-085
- Title: `NIBP`
- Content: Systolic and diastolic large, MAP small without brackets (or dashes before the first measurement, SC-120).
- Default: none
- Timeout: none
- Controls: NIBP key and menu start (NB04); speed dial press: SC-075.
- Source: L15-SCR-085, L15-SCR-036

### SC-119 NIBP area, measuring

- Component: L15-SCR-085
- Title: `NIBP`
- Content: The live cuff pressure as one large number in the systolic position; diastolic and MAP blank.
- Default: none
- Timeout: 35 to 45 s (`timer.nibpMeasure`)
- Controls: NIBP key cancels (NB09).
- Source: L15-NBP-002

### SC-120 NIBP area, no result

- Component: L15-SCR-085, L15-SCR-091
- Title: `NIBP`
- Content: Dashes in the systolic, diastolic and MAP positions.
- Default: none
- Timeout: none
- Controls: As SC-118.
- Source: L15-NBP-001

### SC-121 NIBP interval countdown

- Component: L15-SCR-085
- Title: `NIBP`
- Content: Countdown `MM:SS` to the next automatic measurement in the NIBP area.
- Default: none
- Timeout: interval of SC-075
- Controls: As SC-118.
- Source: L15-NBP-005

### SC-122 NIBP failure

- Component: L15-SCR-085, L15-SCR-091
- Title: `NIBP`
- Content: Dashes; one message for 3 s: `NIBP Check Cuff`, `NIBP Weak Pulse`, `NIBP Motion`, `NIBP Time Out`, `NIBP Overpressure` or `NIBP Air Leak`.
- Default: none
- Timeout: 3 s
- Controls: As SC-118.
- Source: L15-NBP-002, OQ-021

### SC-123 CO2 area, initializing

- Component: L15-SCR-083, L15-SCR-091
- Title: `EtCO2`
- Content: Values `---` and `--RR`; a shown CO2 trace dashed at mid scale; status `CO2 Initializing`.
- Default: none
- Timeout: 18 s (`timer.co2Init`)
- Controls: Speed dial press: SC-078.
- Source: L15-CO2-001

### SC-124 CO2 area, monitoring

- Component: L15-SCR-083
- Title: `EtCO2`
- Content: EtCO2 value (maximum of the last 20 s) and RR; no value at 3.5 mmHg or less; orange when the waveform is in a channel. Without values when the line is off (alarm `CO2 Line Off`).
- Default: none
- Timeout: none
- Controls: Speed dial press: SC-078.
- Source: L15-CO2-002, L15-CO2-003, L15-CO2-005

### SC-125 CO2 apnea counter

- Component: L15-SCR-020
- Title: none
- Content: Message `Alarm Apnea m:ss` with a running counter from `0:30`.
- Default: none
- Timeout: until a breath is detected
- Controls: No control acts (the tone belongs to the deferred alarm system).
- Source: L15-CO2-004

### SC-126 Pressure area, no signal

- Component: L15-SCR-084, L15-SCR-091
- Title: `P1`, `P2` or the label
- Content: Dashes; a message that the transducer is missing or the port is not zeroed (port name, not the label); a channel shows scale ticks and the label only.
- Default: none
- Timeout: while the condition holds
- Controls: Speed dial press: SC-076; `Zero` (IP02).
- Source: L15-IP-002, L15-IP-005
- Backlog: not in 1.0 (docs/ideas.md); while a transducer is attached the area shows dashes and no message (the port is never zeroed); a speed dial press opens the `Not Implemented` panel (SC-174, UI04), not SC-076 (L15-SCR-050).

### SC-127 Pressure zeroing

- Component: L15-SCR-084
- Title: `P1`, `P2` or the label
- Content: Flat zero line; status message of the zeroing; menu closed.
- Default: none
- Timeout: 3 s (`timer.ipZeroing`)
- Controls: No control acts.
- Source: L15-IP-002
- Backlog: not in 1.0 (docs/ideas.md); the ports are never zeroed, so the area keeps its dashes (SC-126).

### SC-128 Pressure area, measuring

- Component: L15-SCR-084
- Title: `P1`, `P2` or the label
- Content: Waveform, systolic, diastolic and mean (mean only for CVP, ICP, LAP); autoscale numbers `150` and `0`; confirmation message for 2 s. Open to air the value stays 0.
- Default: none
- Timeout: none
- Controls: Speed dial press: SC-076.
- Source: L15-IP-002, L15-IP-003
- Backlog: not in 1.0 (docs/ideas.md); the ports are never zeroed, so the area keeps its dashes (SC-126).

### SC-129 Temperature area

- Component: L15-SCR-086
- Title: `TEMP` or the label
- Content: Value with one decimal in the unit of the setup profile; in the P2 position.
- Default: none
- Timeout: none
- Controls: Speed dial press: SC-077.
- Source: L15-TMP-001, L15-SCR-086
- Backlog: partly in 1.0. The area is drawn in the P2 position while only the temperature probe is attached, headed `TEMP`, with the server value (one decimal, blank outside 24.8 to 45.2 degrees C); labels, the `Sensor` row and the menu SC-077 are not in 1.0 (docs/ideas.md).

### SC-130 Temperature probe error

- Component: L15-SCR-086, L15-SCR-091
- Title: `TEMP` or the label
- Content: Dashes outside 24.8 to 45.2 degrees C, else the last value; a message that asks to check the probe (no tone).
- Default: none
- Timeout: while the probe is off
- Controls: As SC-129.
- Source: L15-TMP-003, OQ-126
- Backlog: not in 1.0 (docs/ideas.md); the message is never shown.

### SC-131 Trend graph in a channel

- Component: L15-SCR-093
- Title: label of the graph
- Content: The graph replaces the waveform of the channel; data since power on; the vital area takes the graph colour.
- Default: none
- Timeout: none
- Controls: Channel dialog SC-079 chooses it (TR02, TR06).
- Source: L15-TRD-002, L15-TRD-007
- Backlog: not in 1.0 (docs/ideas.md); the channel dialog offers no `Trend` (SC-080).

## Events, 12-lead, transmission and wireless

### SC-140 Events menu, page 1

- Component: L15-SCR-120 menu panel, L15-SCR-121
- Title: `Events`
- Content: Left column `Generic`, `Oxygen`, `IV Access`, `Nitroglycerin`, `Morphine`, `Cancel Last`; right column `Intubation`, `CPR`, `Epinephrine`, `Atropine`, `Lidocaine`, `More...`.
- Default: `Generic`
- Timeout: menu timeout; a highlighted but unselected event logs `Generic` (OQ-178)
- Controls: Rotate (EV07); press on an event (EV04, EV06) or on `More...` (EV02); HOME SCREEN or timeout (EV05).
- Source: L15-EVT-001, L15-EVT-003, OQ-090, OQ-178
- Backlog: not in 1.0, docs/ideas.md; the Options item, key or entry that opens it opens SC-174 instead (L15-OPT-008).

### SC-141 Events menu, page 2

- Component: L15-SCR-120 menu panel, L15-SCR-121
- Title: `Events`
- Content: `ASA`, `Heparin`, `Thrombolytic`, `Glucose`, `Naloxone`, `Transport`, `Adenosine`, `Vasopressin`, `Amiodarone`, `Dopamine`, `Bicarb`, and the navigation entry `Back...`.
- Default: First entry
- Timeout: as SC-140
- Controls: As SC-140; `Back...` returns to page 1 (EV03).
- Source: L15-EVT-001, OQ-090
- Backlog: not in 1.0, docs/ideas.md; the Options item, key or entry that opens it opens SC-174 instead (L15-OPT-008).

### SC-150 12-lead age prompt

- Component: L15-SCR-120 menu panel
- Title: `12-Lead / Age`
- Content: Centred line `Enter Patient Age`; white value strip with the value cell `---`; footer `Rotate Speed Dial to select`. First detent shows `50`, then 0 to 120 in steps of 1.
- Default: Value `---`
- Timeout: 30 s accepts the shown value; `---` gives the default age 50, marked as default (OQ-191)
- Controls: Rotate (AQ05); press accepts and opens SC-151 (AQ06; on `---` the default age 50, OQ-366); timeout (AQ07). PRINT, ANALYZE, HOME SCREEN and the keys that open another menu close it and stop the 12-lead (AQ17, OQ-362).
- Source: L15-L12-003, L15-L12-013, OQ-080

### SC-151 12-lead sex prompt

- Component: L15-SCR-120 menu panel
- Title: `12-Lead / Sex`
- Content: Centred line `Indicate Patient Sex`; value cell `---`; rotating gives `Female`, then `Male`.
- Default: Value `---`
- Timeout: 30 s accepts the shown value; `---` gives the default sex male, marked as default (OQ-191)
- Controls: Rotate (AQ08); press accepts and starts the acquisition (AQ09; on `---` the default male, OQ-366); timeout (AQ07). The keys that stop the 12-lead close it as on SC-150 (AQ17).
- Source: L15-L12-003, L15-L12-013

### SC-160 Transmit menu

- Component: L15-SCR-120 menu panel, L15-SCR-122
- Title: `Transmit`
- Content: Rows `Send` (action), `Report` (value `12-Lead` or `Event Summary`), `Site` (value: the site), `Cancel...` (action). `Send` is drawn grey (`#6B6C6D`) and cannot be selected while `Report` is `12-Lead` and the patient record has no 12-lead (OQ-379); `Site` is grey and cannot be highlighted when the profile has no site (OQ-381).
- Default: `Send`
- Timeout: 30 s
- Controls: Press on `Send` closes the menu (TX02, TX03); `Cancel...` closes it (TX09); `Report` or `Site` open SC-161, SC-162 (TX11). Opened by TRANSMIT (TX01).
- Source: L15-REP-020, L15-REP-021, L15-REP-022, OQ-379..OQ-382

### SC-161 Transmit Report drop-down

- Component: L15-SCR-123
- Title: none
- Content: `12-Lead`, `Event Summary` (the other kinds are backlog, OQ-382).
- Default: Setup profile default
- Timeout: 30 s
- Controls: Rotate and press (TX11).
- Source: L15-REP-020, OQ-382

### SC-162 Transmit Site drop-down

- Component: L15-SCR-123
- Title: none
- Content: The sites of the setup profile.
- Default: Setup profile default
- Timeout: 30 s
- Controls: Rotate and press (TX11).
- Source: L15-REP-020

### SC-170 Wireless Setup

- Component: L15-SCR-120 menu panel, L15-SCR-122
- Title: `Wireless Setup`
- Content: Rows `Connect` (connected device name or `(Not Connected)`), `Search Filter` (`On`, `Off`), `Passcode...` (`0000`), `Wireless` (`On`, `Off`), `Disconnect`; footer `Device ID: <device ID>`.
- Default: `Connect`
- Timeout: menu timeout
- Controls: Press opens SC-171, SC-173 or toggles (WL02, WL10, WL11, WL12); `Disconnect` (WL08).
- Source: L15-REP-027
- Backlog: not in 1.0 (docs/ideas.md); a press on the outlined wireless tile opens the `Not Implemented` panel (SC-174, UI04).

### SC-171 Wireless Connect drop-down

- Component: L15-SCR-123
- Title: none
- Content: `(Not Connected)`, `Find Devices...`, then known receiver names.
- Default: Current value
- Timeout: menu timeout
- Controls: Press on `Find Devices...` opens SC-172 (WL03); press on a name connects (WL06).
- Source: L15-REP-028
- Backlog: not in 1.0 (docs/ideas.md); a press on the outlined wireless tile opens the `Not Implemented` panel (SC-174, UI04).

### SC-172 Wireless device search

- Component: L15-SCR-120 menu panel
- Title: `When device appears, select Stop`
- Content: Two columns of found device names (newest first); button `Stop`.
- Default: `Stop`
- Timeout: none
- Controls: Press on `Stop` (WL05); new names arrive by WL04.
- Source: L15-REP-028, OQ-196
- Backlog: not in 1.0 (docs/ideas.md); a press on the outlined wireless tile opens the `Not Implemented` panel (SC-174, UI04).

### SC-173 Wireless passcode

- Component: L15-SCR-126
- Title: `Wireless Setup`
- Content: Passcode entry with four digits `0000`; no effect on the simulation.
- Default: `0000`
- Timeout: menu timeout
- Controls: Rotate and press as in SC-036 (WL12).
- Source: L15-REP-027
- Backlog: not in 1.0 (docs/ideas.md); a press on the outlined wireless tile opens the `Not Implemented` panel (SC-174, UI04).

## Message states

One entry per message key of [12-messages-and-sounds](12-messages-and-sounds.md). `Row` is the
message-area row model of that file: `lower` and `status` are the two message rows, `panel` is a
text of a panel or menu. `Shown by` lists the rows of [13-statechart](13-statechart.md) that add
(`msg+`) or remove (`msg-`) the message; `-` means the message is not raised by a transition row
of this version (a title or label text).

### Therapy: AED and Manual panels

| ID     | Key                      | Text                                        | Class  | Row    | Lifetime and clearing                                                                          | Source                   | Shown by                                                                                                                                          |
| ------ | ------------------------ | ------------------------------------------- | ------ | ------ | ---------------------------------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| SC-200 | `titleAedMode`           | `AED Mode`                                  | prompt | panel  | title of every AED panel while in AED mode                                                     | L15-AED-027              | SC-020, SC-021, SC-022, SC-023, SC-024, SC-025, SC-026, SC-027, SC-028, SC-029, SC-030, SC-031, SC-032, SC-033, SC-034                            |
| SC-201 | `titleManualMode`        | `Manual Mode`                               | prompt | panel  | title of every Manual panel                                                                    | L15-MAN-019              | SC-035, SC-036, SC-037, SC-040, SC-041, SC-042, SC-044, SC-045, SC-046                                                                            |
| SC-202 | `pushAnalyze`            | `Push ANALYZE`                              | prompt | panel  | while the device asks for ANALYZE (voice repeats every 20 s)                                   | L15-AED-012              | SC-022                                                                                                                                            |
| SC-203 | `analyzingStandClear`    | `Analyzing now--Stand clear`                | prompt | panel  | during analysis; no spaces around `--`                                                         | L15-AED-013              | SC-023                                                                                                                                            |
| SC-204 | `motionDetected`         | `Motion detected!` / `Stop motion!`         | prompt | panel  | while motion is detected during analysis, at most 10 s; two centred lines                      | L15-AED-014              | SC-024                                                                                                                                            |
| SC-205 | `shockAdvised`           | `SHOCK ADVISED!`                            | prompt | panel  | line 1 from the shockable decision until `{energy}J Available`                                 | L15-AED-016              | SC-025                                                                                                                                            |
| SC-206 | `chargingTo`             | `Charging to {energy}J`                     | prompt | panel  | while charging (AED line 2, Manual line 1); no space before `J`                                | L15-AED-016, L15-MAN-010 | SC-025, SC-026, SC-041                                                                                                                            |
| SC-207 | `availableEnergy`        | `{energy}J Available`                       | prompt | panel  | from charge complete; AED: 1.0 s, then `standClearPushShock`; Manual: while charged            | L15-AED-024, L15-MAN-014 | SC-026, SC-042                                                                                                                                    |
| SC-208 | `standClearPushShock`    | `Stand clear!` / `Push SHOCK button!`       | prompt | panel  | AED charged, until shock, disarm or 60 s                                                       | L15-AED-017              | SC-027                                                                                                                                            |
| SC-209 | `pushShock`              | `Push SHOCK button!`                        | prompt | panel  | Manual charged, line 2                                                                         | L15-MAN-014              | SC-027, SC-042                                                                                                                                    |
| SC-210 | `toCancelPushSpeedDial`  | `To cancel, push Speed Dial`                | prompt | panel  | bottom line of the charging and charged panels                                                 | L15-MAN-010, L15-AED-016 | SC-025, SC-026, SC-027, SC-041, SC-042                                                                                                            |
| SC-211 | `energyDelivered`        | `Energy delivered`                          | prompt | panel  | 2.5 s after a shock, with the shock counter in the title                                       | L15-AED-020, L15-MAN-021 | SC-029, SC-044                                                                                                                                    |
| SC-212 | `noShockAdvised`         | `No shock advised`                          | prompt | panel  | 2.3 s after a non-shockable decision                                                           | L15-AED-021              | SC-030                                                                                                                                            |
| SC-213 | `startCpr`               | `Start CPR`                                 | prompt | panel  | without timer 0.4 s, with CPR first 3 s, then the CPR countdown                                | L15-AED-020              | SC-031, SC-032                                                                                                                                    |
| SC-214 | `disarming`              | `Disarming...`                              | prompt | lower  | AED: 3 s in the panel and in row 2; Manual: row 2 only, 2.4 s, starting 0.4 s after the disarm | L15-AED-019, L15-MAN-020 | `therapy:aed.disarming`, `TH041`, `TH085`, `TH086`                                                                                                |
| SC-215 | `selectEnergy`           | `Select Biphasic Energy`                    | prompt | panel  | label of the Manual energy dialog                                                              | L15-MAN-004              | SC-040                                                                                                                                            |
| SC-216 | `energyValue`            | `{energy} J`                                | prompt | panel  | value in the energy dialog; space before `J`                                                   | L15-MAN-004              | -                                                                                                                                                 |
| SC-217 | `connectElectrodes`      | `Connect electrodes`                        | prompt | panel  | while the therapy electrodes have no contact; voice repeats every 15 s in AED mode             | L15-AED-010, L15-MAN-011 | SC-021, SC-045                                                                                                                                    |
| SC-218 | `connectCable`           | `Connect cable`                             | prompt | panel  | while the therapy cable is not connected or faulty; closes when connected (OQ-134)             | L15-AED-011, L15-MAN-017 | SC-020, SC-046                                                                                                                                    |
| SC-219 | `cannotCharge`           | `Cannot Charge`                             | prompt | lower  | after CHARGE with cable fault or without sync source; lifetime OQ-134                          | L15-MAN-017, L15-SYN-004 | `therapy:manual.connectCable`, `TH075`, `TH077`, `TH093`, `TH105`, `TH116`                                                                        |
| SC-220 | `syncMode`               | `Sync Mode`                                 | status | status | while Sync is on                                                                               | L15-SYN-001              | `TH100`, `TH101`, `TH104`, `TH108`, `TH112`, `TH113`, `TH114`                                                                                     |
| SC-221 | `cprRatio`               | `CPR: {setting} {ratio}`                    | status | status | while the metronome runs, for example `CPR: Adult - No Airway 30:2`                            | L15-CPR-004              | `therapy:aed.cprStart`, `TH046`, `TH048`, `metronome:off`, `metronome:running.compressions`, `metronome:silenced`, `ME01`, `ME05`, `ME07`, `ME08` |
| SC-222 | `cprMetronomeTitle`      | `CPR Metronome`                             | status | panel  | title of the metronome menu                                                                    | L15-CPR-001              | SC-073                                                                                                                                            |
| SC-223 | `cprAdultNoAirway`       | `Adult - No Airway`                         | status | panel  | metronome menu entry and `{setting}`                                                           | L15-CPR-004              | SC-031, SC-073                                                                                                                                    |
| SC-224 | `cprAdultAirway`         | `Adult - Airway`                            | status | panel  | metronome menu entry and `{setting}`                                                           | L15-CPR-004              | SC-073                                                                                                                                            |
| SC-225 | `cprYouthNoAirway`       | `Youth - No Airway`                         | status | panel  | metronome menu entry and `{setting}`                                                           | L15-CPR-004              | SC-073                                                                                                                                            |
| SC-226 | `cprYouthAirway`         | `Youth - Airway`                            | status | panel  | metronome menu entry and `{setting}`                                                           | L15-CPR-004              | SC-073                                                                                                                                            |
| SC-227 | `cprStopMetronome`       | `Stop Metronome`                            | status | panel  | metronome menu entry                                                                           | L15-CPR-004              | SC-073                                                                                                                                            |
| SC-228 | `checkForPulse`          | `Check for pulse`                           | prompt | panel  | pulse check prompt                                                                             | L15-AED-053              | SC-034                                                                                                                                            |
| SC-229 | `ifNoPulsePushAnalyze`   | `If no pulse, push ANALYZE`                 | prompt | panel  | pulse check prompt                                                                             | L15-AED-053              | SC-034                                                                                                                                            |
| SC-230 | `ifNoPulseStartCpr`      | `If no pulse, start CPR`                    | prompt | panel  | pulse check prompt                                                                             | L15-AED-053              | SC-034                                                                                                                                            |
| SC-231 | `ifWitnessedPushAnalyze` | `If you witnessed the arrest, push ANALYZE` | prompt | panel  | initial CPR prompt                                                                             | L15-AED-050              | SC-033                                                                                                                                            |
| SC-232 | `checkPatientIfNoPulse`  | `Check patient. If no pulse, push ANALYZE`  | prompt | lower  | check-patient prompt of VF/VT surveillance, in the message area (OQ-295)                       | L15-AED-072              | `therapy:advisory.checkPatient`                                                                                                                   |
| SC-233 | `advisoryMonitoring`     | `Advisory Mode-Monitoring`                  | status | status | AED advisory mode, monitoring                                                                  | L15-AED-070              | `therapy:advisory.monitoring`                                                                                                                     |
| SC-234 | `enterManualMode`        | `Enter Manual Mode?`                        | prompt | panel  | confirmation dialog                                                                            | L15-AED-062              | SC-035                                                                                                                                            |
| SC-235 | `manualModeDisabled`     | `Manual Mode Disabled`                      | prompt | lower  | 3 s                                                                                            | L15-AED-064              | `TH054`                                                                                                                                           |
| SC-236 | `accessDenied`           | `Access Denied`                             | prompt | lower  | 3 s                                                                                            | L15-AED-063              | `TH062`                                                                                                                                           |
| SC-237 | `passcodeIncorrect`      | `Incorrect--Try again`                      | prompt | panel  | wrong passcode (OQ-146)                                                                        | L15-AED-063              | SC-037                                                                                                                                            |

### ECG, pacing and leads

| ID     | Key                  | Text                             | Class  | Row    | Lifetime and clearing                                                                                        | Source                   | Shown by                                             |
| ------ | -------------------- | -------------------------------- | ------ | ------ | ------------------------------------------------------------------------------------------------------------ | ------------------------ | ---------------------------------------------------- |
| SC-241 | `paddlesLeadsOff`    | `Paddles Leads Off`              | alarm  | lower  | channel 1 on `Paddles` and the therapy electrodes not connected; while the condition holds; channel 1 dashed | L15-ECG-004              | `ecg:signal.paddlesOff`, `EC12`                      |
| SC-242 | `leadOff`            | `{label} Leads Off`              | alarm  | lower  | one limb or chest electrode off, `{label}` = `RA`, `LA`, `LL`, `V1`...; while off; tone L15-ECG-005          | L15-ECG-005              | `ecg:signal.electrodesOff`                           |
| SC-243 | `ecgLeadsOff`        | `ECG Leads Off`                  | alarm  | lower  | several electrodes off                                                                                       | L15-ECG-005              | `ecg:signal.electrodesOff`                           |
| SC-244 | `connectEcgLeads`    | `Connect ECG Leads`              | alarm  | lower  | limb lead selected and no ECG cable or electrodes                                                            | L15-ECG-006, L15-PAC-012 | `PC01`, `ecg:signal.noLeads`, `EC14`, `EC17`         |
| SC-245 | `switchingToLeadII`  | `Switching Primary to Lead II`   | info   | lower  | PACER with channel 1 on `Paddles`, 3 s                                                                       | L15-PAC-012              | `PC01`, `EC17`                                       |
| SC-246 | `switchingToPaddles` | `Switching Primary to Paddles`   | info   | lower  | switch to AED mode with a limb lead, 3 s                                                                     | L15-AED-013              | `TH012`, `TH030`, `EC16`                             |
| SC-247 | `demand`             | `Demand`                         | status | status | mode field of the pacer line and of the pacing dialog header                                                 | L15-PAC-028              | SC-050, SC-053, SC-084                               |
| SC-248 | `nonDemand`          | `Non-Demand`                     | status | status | mode field; capital `D` after the hyphen                                                                     | L15-PAC-028, L15-PAC-015 | SC-050, SC-084                                       |
| SC-249 | `paused`             | `Paused`                         | status | status | inserted before the rate while PAUSE is held: `Paused 80 PPM`                                                | L15-PAC-018              | SC-052, SC-053                                       |
| SC-250 | `pacerLine`          | `{mode} {rate} PPM {current} mA` | status | status | whole pacer line, three fields; for example `Demand Paused 80 PPM 70 mA`                                     | L15-PAC-028              | `pacer:on.view.line`                                 |
| SC-251 | `pacingStopped`      | `Pacing Stopped`                 | alarm  | lower  | after CHARGE (centred, yellow) or electrodes off; lifetime OQ-159                                            | L15-PAC-020, L15-PAC-022 | `pacer:on.view.noElectrodes`, `PC19`, `PC21`, `PC25` |
| SC-252 | `pacingInProgress`   | `Pacing in Progress`             | prompt | lower  | ON, SYNC or CPR with the pacer on, 3 s, `tone-alert`                                                         | L15-PAC-021              | `TH102`, `PC20`, `PC23`, `PC24`                      |

### Monitoring

| ID     | Key                        | Text                                  | Class  | Row    | Lifetime and clearing                                                                                  | Source      | Shown by                                        |
| ------ | -------------------------- | ------------------------------------- | ------ | ------ | ------------------------------------------------------------------------------------------------------ | ----------- | ----------------------------------------------- |
| SC-255 | `spo2NoSensor`             | `SpO2: No Sensor Detected`            | alarm  | lower  | no sensor; stays in the message area until a sensor is connected                                       | L15-SPO-002 | `spo2:noSensor`, `SP03`                         |
| SC-256 | `spo2Searching`            | `SpO2: Searching for Pulse`           | status | status | sensor attached, no pulse yet, up to 10 s                                                              | L15-SPO-002 | `spo2:searching`, `SP06`, `SP07`                |
| SC-257 | `spo2LowPerfusion`         | `SpO2: Low Perfusion`                 | alarm  | lower  | while perfusion is low                                                                                 | L15-SPO-005 | `spo2:lowPerfusion`, `SP08`, `SP09`             |
| SC-260 | `advisoryCohb`             | `Advisory: COHb > 10%`                | alarm  | lower  | while COHb is above 10 %; stays after ALARMS (alarm-system independent)                                | L15-SPO-009 | `spo2:advisory.cohb`, `advisory.methb`, `SP14`  |
| SC-261 | `advisoryMethb`            | `Advisory: MetHb > 3%`                | alarm  | lower  | while MetHb is above 3 %                                                                               | L15-SPO-009 | `spo2:advisory.cohb`, `advisory.methb`, `SP14`  |
| SC-262 | `nibpInitializing`         | `NIBP Initializing`                   | info   | lower  | NIBP pressed during the module self-test, 3 s                                                          | L15-NBP-001 | `NB02`, `NB08`                                  |
| SC-263 | `nibpCheckCuff`            | `NIBP Check Cuff`                     | alarm  | lower  | NIBP pressed without a cuff, 3 s                                                                       | L15-NBP-002 | `NB03`, `NB06`, `NB08`                          |
| SC-264 | `nibpWeakPulse`            | `NIBP Weak Pulse`                     | alarm  | lower  | measurement failure, 3 s                                                                               | L15-NBP-006 | `NB08`                                          |
| SC-265 | `nibpMotion`               | `NIBP Motion`                         | alarm  | lower  | measurement failure, 3 s                                                                               | L15-NBP-006 | `NB08`                                          |
| SC-266 | `nibpTimeOut`              | `NIBP Time Out`                       | alarm  | lower  | measurement failure, 3 s                                                                               | L15-NBP-006 | `NB08`                                          |
| SC-267 | `nibpOverpressure`         | `NIBP Overpressure`                   | alarm  | lower  | measurement failure, 3 s                                                                               | L15-NBP-006 | `NB08`                                          |
| SC-268 | `nibpAirLeak`              | `NIBP Air Leak`                       | alarm  | lower  | measurement failure, 3 s                                                                               | L15-NBP-006 | `NB08`                                          |
| SC-269 | `autoNibpCancelled`        | `Auto NIBP Cancelled`                 | info   | lower  | an interval measurement is cancelled, 3 s                                                              | L15-NBP-005 | `NB09`                                          |
| SC-270 | `co2Initializing`          | `CO2 Initializing`                    | status | status | sampling line connected, 18 s                                                                          | L15-CO2-001 | `co2:initializing`, `CO02`                      |
| SC-271 | `co2Autozero`              | `CO2 Autozero`                        | status | status | periodic autozero, 2 s                                                                                 | L15-CO2-007 | `co2:autozero`, `CO08`                          |
| SC-272 | `co2LineOff`               | `CO2 Line Off`                        | alarm  | lower  | sampling line removed                                                                                  | L15-CO2-005 | `co2:lineOff`, `CO01`                           |
| SC-281 | `acquiringTwelveLead`      | `Acquiring 12-Lead`                   | status | status | about 11 s from the sex selection                                                                      | L15-L12-004 | `acquisition:acquiring`, `AQ09`, `AQ11`, `AQ14` |
| SC-282 | `analyzingTwelveLead`      | `Analyzing 12-Lead`                   | status | status | about 1.2 s                                                                                            | L15-L12-004 | `acquisition:analyzing`                         |
| SC-283 | `noisyTwelveLead`          | `Noisy data! Press 12-LEAD to accept` | prompt | lower  | acquisition paused by noise or an electrode off; `Acquiring 12-Lead` starts again when the noise stops | L15-L12-005 | `acquisition:noisy`, `AQ11`                     |
| SC-284 | `twelveLeadStopped`        | `12-Lead Stopped`                     | info   | lower  | stopped by the device: PRINT, the 12-lead cable disconnected (OQ-362)                                  | L15-L12-013 | `AQ17`                                          |
| SC-285 | `twelveLeadUnavailable`    | `12-Lead ECG Unavailable`             | info   | lower  | no ECG cable, or `RA`, `LA`, `LL` all off (OQ-364)                                                     | L15-L12-002 | `AQ01`                                          |
| SC-286 | `connectChestLeads`        | `Connect Chest Leads`                 | info   | lower  | 3-wire or 5-wire cable, or chest electrodes all off (OQ-364)                                           | L15-L12-002 | `AQ02`                                          |
| SC-287 | `excessiveNoiseTwelveLead` | `Excessive Noise - 12-Lead Cancelled` | info   | lower  | noise for more than 30 s                                                                               | L15-L12-006 | `AQ13`                                          |

### Power, printer and transmission

| ID     | Key                     | Text                              | Class  | Row    | Lifetime and clearing                                                                          | Source              | Shown by                                          |
| ------ | ----------------------- | --------------------------------- | ------ | ------ | ---------------------------------------------------------------------------------------------- | ------------------- | ------------------------------------------------- |
| SC-290 | `batteryLow`            | `Battery {battery} low`           | alarm  | lower  | battery in use at 5-15 %; while the condition holds (OQ-158); shown with the single yellow bar | L15-PWR-021         | `power:supply.aux`, `power:level.low`             |
| SC-291 | `replaceBattery`        | `Replace battery {battery}`       | alarm  | lower  | battery in use below 5 %; while the condition holds (OQ-158)                                   | L15-PWR-021         | `power:supply.aux`, `power:level.veryLow`, `PW04` |
| SC-292 | `cannotChargeBattery`   | `Cannot Charge Battery {battery}` | alarm  | lower  | charging failure of one battery on auxiliary power                                             | L15-PWR-025         | `PW10`                                            |
| SC-293 | `cannotChargeBatteries` | `Cannot Charge Batteries`         | alarm  | lower  | charging failure of both batteries                                                             | L15-PWR-025         | `PW10`                                            |
| SC-295 | `selfTestPassed`        | `Self Test Passed`                | info   | lower  | 3 s                                                                                            | L15-PWR-007         | `TOP06`                                           |
| SC-296 | `selfTestFailed`        | `Self Test Failed`                | alarm  | lower  | self-test fault                                                                                | L15-PWR-007         | `TOP07`                                           |
| SC-298 | `attemptingToTransmit`  | `Attempting to Transmit`          | status | status | while attempting                                                                               | L15-REP-021         | `transmission:attempting`, `TX05`                 |
| SC-299 | `connectingTo`          | `Connecting to {site}`            | status | status | while connecting                                                                               | L15-REP-021         | `transmission:connecting`, `TX06`, `WL06`, `WL07` |
| SC-301 | `transmittingTo`        | `Transmitting to {site}`          | status | status | while transmitting                                                                             | L15-REP-021         | `transmission:transmitting`, `TX07`               |
| SC-302 | `transmissionCompleted` | `Transmission Completed`          | info   | lower  | 3 s                                                                                            | L15-REP-021         | `TX07`                                            |
| SC-303 | `transmissionCancelled` | `Transmission Cancelled`          | info   | lower  | 3 s                                                                                            | L15-REP-022         | `TX09`                                            |
| SC-305 | `noSitesDefined`        | `No Sites Defined`                | info   | lower  | 3 s                                                                                            | L15-REP-023         | `TX02`                                            |
| SC-310 | `transmittedPercent`    | `{percent}% Transmitted`          | status | status | while transmitting, redrawn every 1 s                                                          | L15-REP-021, OQ-194 | `transmission:transmitting`, `TX07`, `TX10`       |

### Apnea

| ID     | Key             | Text                    | Class | Row   | Lifetime and clearing                                                                          | Source      | Shown by       |
| ------ | --------------- | ----------------------- | ----- | ----- | ---------------------------------------------------------------------------------------------- | ----------- | -------------- |
| SC-306 | `alarmNoBreath` | `Alarm Apnea {counter}` | alarm | lower | no breath for 30 s; the counter starts at `0:30` and runs while the alarm lasts, also silenced | L15-ALM-024 | `CO04`, `CO05` |
