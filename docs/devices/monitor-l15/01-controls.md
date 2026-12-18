# 01 Controls, LEDs and connectors

The device front ("the art") is `devices/monitor-l15/assets/device-front.svg`
(`docs/assets.md`); its view box is the rectangle of the `<image>`
element of `devices/monitor-l15/assets/layout.svg`, so the drawing and the layout share
one coordinate frame. Every interactive element is a named element in `layout.svg`;
the codegen script turns those names into `layout.generated.ts`. The element ID
is the contract between art and code. The view box of `layout.svg` (98, 20, 604 x 374
units) is the stage: `layout.config.json` maps it onto
`{ "x": 0, "y": 0, "width": 1744.17 }` with `"centredInWidth": 1920` (the height, 1080 stage px, follows from the view box; the `display_area` is at x 316.16),
`manifest.stage` is that 1744.17 x 1080 (ADR 0026), and the art clips itself to it.
L15-SCR-060 stays true.

Conventions as in 06-aed: exact texts in backticks; their casing is defined in
12-messages-and-sounds. Per-state control matrices are in 06-aed (AED),
07-manual-therapy (Manual), 08-sync (Sync) and 09-pacing (pacing); the summary
in [Control matrix](#control-matrix) points to them. Details of the ECG menus
are in 04-monitoring (L15-ECG-002, L15-ECG-003, L15-ECG-012). The alarm system
is deferred.

## Front panel controls

### Area 1: therapy (right column, top)

| Control               | Layout ID                                                              | Behaviour                                                                                                                                                                                                                                                                                                                                                                                     | Req         |
| --------------------- | ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| ON                    | `power_button_outline`, LED `power_button_led`                         | Pressed while off: turns the device on, the LED lights at once (L15-PWR-001). While on a short press has no effect; **held 2 s** it turns the device off (L15-PWR-002). While the pacer is on neither turns it off: `tone-alert` and `Pacing in Progress` (L15-PAC-021). LED lit while on.                                                                                                    | L15-CTL-001 |
| ENERGY SELECT up/down | `energy_select_up_button_outline`, `energy_select_down_button_outline` | Manual mode: the first press opens the energy dialog with the current energy, further presses and speed dial detents step one level (L15-MAN-003, L15-MAN-004). AED mode: requests Manual mode (L15-AED-060). No sound.                                                                                                                                                                       | L15-CTL-002 |
| CHARGE                | `charge_button_outline`                                                | Manual mode: charges the selected energy (L15-MAN-010), also while pacing (L15-PAC-022). AED mode: requests Manual mode (L15-AED-060). Refused with `Connect electrodes` or `Connect cable` + `Cannot Charge` (L15-MAN-011, L15-MAN-017).                                                                                                                                                     | L15-CTL-003 |
| SHOCK                 | `shock_button_outline`, LED `shock_button_led`                         | Delivers the energy when charged (Sync: must be held, L15-SYN-006); no effect otherwise. LED flashes 0.57 s on / 0.47 s off while the charged panel with `Push SHOCK button!` is shown, off otherwise. Disabled when standard paddles are attached (not simulated in v1, see OQ-005).                                                                                                         | L15-CTL-004 |
| CPR                   | `cpr_button_outline`, LED `cpr_button_led`                             | Manual mode: starts the metronome and opens the `CPR Metronome` menu (L15-CPR-004). AED mode: silences or resumes the metronome in a CPR interval (L15-AED-026). Refused while the pacer is on (L15-PAC-033). LED steady while the metronome runs and is not silenced (L15-AED-028).                                                                                                          | L15-CTL-005 |
| ANALYZE               | `analyze_button_outline`, LED `analyze_button_led`                     | Starts shock advisory analysis (AED mode); in Manual mode it enters AED mode (L15-AED-001). LED flashing 0.2 s on / 0.2 s off (2.5 Hz) while `Push ANALYZE` is shown, steady during analysis and motion, otherwise off (L15-AED-028).                                                                                                                                                         | L15-CTL-006 |
| LEAD                  | `lead_button_outline`                                                  | The first press switches channel 1 at once: from any ECG lead to `Paddles`, from `Paddles` to `II`; about 0.1 s later the `Lead` menu opens with the new lead highlighted. Further presses move the highlight down the list; the speed dial moves it either way. List in order: `Paddles`, `I`, `II`, `III`, `aVR`, `aVL`, `aVF`, `II, ---, CO2` (shorter with a shorter cable, L15-ECG-012). | L15-CTL-007 |
| SIZE                  | `size_button_outline`                                                  | The first press opens the `Size` menu of channel 1 with the current size highlighted, without changing it; each further press steps one entry larger (`0.25`, `0.5`, `1.0`, `1.5`, `2.0`, `2.5`, `3.0`, `4.0`), the speed dial moves either way; the size applies to the trace as it is drawn (L15-ECG-003).                                                                                  | L15-CTL-008 |
| SYNC                  | `sync_button_outline`, LED `sync_button_led`                           | Manual mode only: toggles Sync mode (L15-SYN-001); refused while the pacer is on (L15-SYN-002). LED steady while Sync is on and off for 100 ms at each sensed QRS.                                                                                                                                                                                                                            | L15-CTL-009 |
| Service LED           | `service_led_indicator`                                                | Dark in normal operation; red during the boot LED test (L15-PWR-001); lit when a simulated fault prevents normal operation.                                                                                                                                                                                                                                                                   | L15-CTL-010 |
| Auxiliary power LED   | `charging_led_indicator`                                               | Plug symbol LED; steady yellow-green while auxiliary power is connected, also while the device is off (L15-PWR-023, L15-CTL-089).                                                                                                                                                                                                                                                             | L15-CTL-011 |
| Battery charging LED  | `battery_led_indicator`                                                | Battery symbol LED; flashes at 1 Hz while a battery charges, steady when all batteries are full, off with no battery or a charge failure (L15-CTL-090).                                                                                                                                                                                                                                       | L15-CTL-012 |

### Area 2: pacing (right column, green block)

| Control         | Layout ID                                                                | Behaviour                                                                                                                                                                                                | Req         |
| --------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| PACER           | `pacer_button_outline`, LED `pacer_button_led`                           | Turns pacing on (pacing dialog on `Rate`, L15-PAC-010) and off. Without therapy cable: `Connect cable` (L15-PAC-030). LED steady while the pacer is on and dark for about 80 ms at each delivered pulse. | L15-CTL-020 |
| RATE up/down    | `rate_select_up_button_outline`, `rate_select_down_button_outline`       | While the pacer is on: rate in steps of 10 PPM, opens or updates the pacing dialog on `Rate` (L15-PAC-027). No effect with the pacer off.                                                                | L15-CTL-021 |
| CURRENT up/down | `current_select_up_button_outline`, `current_select_down_button_outline` | While the pacer is on: current in steps of 10 mA, switches the dialog label to `Current` (L15-PAC-027). No effect with the pacer off; the current cannot be raised while the pads are off (L15-PAC-011). | L15-CTL-022 |
| PAUSE           | `pause_button_outline`                                                   | **Press and hold**: the pacer paces at the set rate divided by 4 and the rate field reads `Paused <n> PPM`; release resumes at once (L15-PAC-018, OQ-169). No effect with the pacer off.                 | L15-CTL-023 |

### Area 3: monitoring and navigation

| Control      | Layout ID                                        | Behaviour                                                                                                                                                                                                                                                                                                 | Req         |
| ------------ | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| NIBP         | `nibp_button_outline`, LED `nibp_button_led`     | Starts a blood pressure measurement; press again to cancel. LED lit (yellow-green) during a measurement (L15-NBP-002, L15-NBP-004).                                                                                                                                                                       | L15-CTL-030 |
| ALARMS       | `alarms_button_outline`, LED `alarms_button_led` | Alarm system deferred: no effect, except that it silences the COHb/MetHb advisory (L15-SPO-009). LED rules in L15-CTL-087.                                                                                                                                                                                | L15-CTL-031 |
| OPTIONS      | `options_button_outline`                         | Opens the `Options` menu (not in AED protocol states): two columns of commands, `Patient...`, `Pacing...`, `Date/Time...`, `Alarm Volume...` and `Archives...`, `Print...`, `User Test`; opens with `Patient...` selected. Every item except `User Test` opens the `Not Implemented` panel (L15-OPT-008). | L15-CTL-032 |
| EVENT        | `event_button_outline`                           | Opens the `Not Implemented` panel (L15-OPT-008); event marking is in the project backlog (L15-EVT-001..007).                                                                                                                                                                                              | L15-CTL-033 |
| HOME SCREEN  | `home_button_outline`                            | Closes any menu and returns to the home screen; it does not close therapy panels (OQ-138).                                                                                                                                                                                                                | L15-CTL-034 |
| SPEED DIAL   | `speed_dial_outline`                             | Rotate = move highlight / change value; press = select / confirm. Pressing while charging or charged disarms. Meaning per context: L15-CTL-053.                                                                                                                                                           | L15-CTL-035 |
| Display mode | `brightness_button_outline`                      | Toggles full colour / high-contrast display (L15-SCR-006).                                                                                                                                                                                                                                                | L15-CTL-036 |

### Area 4: data

| Control       | Layout ID                      | Behaviour                                                                                                                                                                                  | Req         |
| ------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| 12-LEAD       | `12lead_button_outline`        | Starts 12-lead acquisition (not in AED mode). The key has no LED (L15-CTL-091).                                                                                                            | L15-CTL-040 |
| TRANSMIT      | `transmit_button_outline`      | Opens the `Transmit` menu (SC-160, L15-REP-020); it stops a running 12-lead and closes the pacing dialog as the other menu keys do (OQ-334).                                               | L15-CTL-041 |
| EVENT SUMMARY | `event_summary_button_outline` | Opens the `Not Implemented` panel (L15-OPT-008); the Event Summary is in the project backlog (L15-REP-010..015).                                                                           | L15-CTL-042 |
| PRINT         | `print_button_outline`         | Opens the `Not Implemented` panel (L15-OPT-008); the printer strip is in the project backlog (L15-REP-001). While the pacing dialog is open PRINT has no effect and the dialog stays open. | L15-CTL-043 |

### Speed dial interaction on a pointer device

| Gesture                                                                                             | Meaning                                                      | Req         |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ----------- |
| Mouse wheel over the dial, or drag around the dial                                                  | Rotate (one detent per wheel step or per 30 degrees of drag) | L15-CTL-050 |
| Click / tap on the dial centre                                                                      | Press                                                        | L15-CTL-051 |
| Keyboard (when the device stage has focus): Arrow Up/Down rotate, Enter press, Escape = HOME SCREEN | Accessibility and testing                                    | L15-CTL-052 |

### Speed dial by context

| ID          | Behaviour                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L15-CTL-053 | Home screen: the first detent in either direction draws the outline on channel 1 and each further detent moves it one area in the order of L15-SCR-050, also over inactive areas (hidden areas appear while outlined; about 0.2 s per detent when turned fast); from channel 1 one detent reaches channel 2, the next channel 3. A press opens the menu of the outlined area (the `Channel 3` dialog on a channel, L15-TRD-002). Open list, `Size` or `Lead` menu: rotation moves the highlight (applied live for `Size`); a press selects and closes. Dialogs with rows: rotation moves the row, a press opens the drop-down or runs an action row; in a drop-down rotation moves the highlight and a press selects. Pacing dialog: L15-PAC-002. Energy dialog: L15-MAN-003. Charging or charged: a press disarms. |

### Press-and-hold controls

ON (turn off), SHOCK in Sync mode and PAUSE use press-and-hold. The device host
must deliver separate `down` and `up` events for every control, never only
"click". (L15-CTL-060)

A control that has no effect in a state does nothing at all: no sound, no
message, no LED change. Refusals that give an alert tone and a message are
marked as such in the control matrices. (L15-CTL-061)

## Connectors (left side)

The side connectors (CO2, SpO2, NIBP, ECG, P1/P2 or TEMP, therapy cable) are
rendered on the device art. Attaching sensors to the patient is done by the
instructor (server patient state), not by clicking connectors. In v1 the
connectors are decorative. (L15-CTL-070)

## LED behaviour summary

LED colours are yellow-green for the key LEDs of PACER, NIBP and the power
LEDs, green for ON, amber for ALARMS (the art draws every LED off). Flash
patterns start with the LED on.

| LED     | Off                                       | Steady                          | Flashing                                                               | Req         |
| ------- | ----------------------------------------- | ------------------------------- | ---------------------------------------------------------------------- | ----------- |
| ON      | device off                                | device on                       | -                                                                      | L15-CTL-080 |
| SHOCK   | not charged, or the charged panel is gone | -                               | charged panel shown: 0.57 s on / 0.47 s off (about 1 Hz)               | L15-CTL-081 |
| ANALYZE | idle                                      | analysing, motion pause         | `Push ANALYZE` shown: 0.2 s on / 0.2 s off (2.5 Hz)                    | L15-CTL-082 |
| CPR     | metronome off or silenced                 | metronome running               | -                                                                      | L15-CTL-083 |
| SYNC    | Sync off                                  | Sync on                         | off for 100 ms at each sensed QRS                                      | L15-CTL-084 |
| PACER   | pacer off                                 | pacer on                        | dark for about 80 ms at each delivered pulse                           | L15-CTL-085 |
| NIBP    | idle                                      | measuring                       | -                                                                      | L15-CTL-086 |
| ALARMS  | alarms off                                | alarms on (deferred, 05-alarms) | alarm condition active; COHb/MetHb advisory until ALARMS (L15-SPO-009) | L15-CTL-087 |

The ALARMS LED flashes at 2 Hz with 50 % duty (OQ-001).

| ID          | Behaviour                                                                                                                                                                                                                                                                                                                                                 |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L15-CTL-088 | The boot LED test of L15-PWR-001 (all key LEDs 1.1 s, then the status LEDs 1.0 s with the service LED red) overrides the LED rules of the table above until it ends.                                                                                                                                                                                      |
| L15-CTL-089 | Auxiliary power LED (plug symbol): steady yellow-green while auxiliary power is connected, also with the device off; dark on battery power.                                                                                                                                                                                                               |
| L15-CTL-090 | Battery charging LED (battery symbol): while a battery charges it flashes with a period of 1.0 s and about 50 % duty, in the same frames as the flashing red bar of the battery tile (L15-PWR-023); steady when all installed batteries are full; dark with no battery installed or when an installed battery cannot be charged. Only on auxiliary power. |
| L15-CTL-091 | The 12-LEAD, TRANSMIT, EVENT SUMMARY, PRINT, OPTIONS, EVENT, HOME SCREEN, LEAD, SIZE, CHARGE, ENERGY SELECT, RATE, CURRENT and PAUSE keys have no LED.                                                                                                                                                                                                    |
| L15-CTL-092 | LED changes follow the state at once (within one frame) except the flash patterns above; an LED that depends on a panel (SHOCK, ANALYZE) goes dark in the frame the panel disappears.                                                                                                                                                                     |

## Control matrix

One row per control, one column per mode. "as 07" etc. means the cell of the
matrix in that file; `refused` = `tone-alert` and a message. Keys not listed
(NIBP, 12-LEAD, display mode) work in every state, except that 12-LEAD does
nothing in AED protocol states, and open menus close first where L15-SCR-053
says so. EVENT SUMMARY and PRINT open the `Not Implemented` panel (L15-OPT-008)
in every state where it can open; PRINT has no effect only while the pacing
dialog is open. TRANSMIT opens the `Transmit` menu (L15-REP-020).

| Control              | Manual, idle (monitoring)     | AED mode, protocol states        | Manual, charged                  | Sync on                     | Pacer on                          | Menu or dialog open                                                                                  |
| -------------------- | ----------------------------- | -------------------------------- | -------------------------------- | --------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------- |
| ON                   | hold 2 s: off                 | hold 2 s: off                    | hold 2 s: off, charge removed    | hold 2 s: off               | refused (L15-PAC-021)             | hold 2 s: off                                                                                        |
| ENERGY SELECT        | energy dialog (07 M02)        | Manual access (06 A29)           | disarm, step energy (07 M13)     | as 07                       | energy dialog (OQ-171)            | as 07                                                                                                |
| CHARGE               | charge (07 M05-M07)           | Manual access (06 A29)           | ignored                          | charge (08 S05, S06)        | stops pacing, charges (09 P20)    | charge (closes the menu, 07)                                                                         |
| SHOCK                | no effect                     | shock when charged (06 A22)      | shock (07 M18)                   | held: delivers at QRS (08)  | no effect                         | as the state underneath                                                                              |
| ANALYZE              | AED mode (L15-AED-001)        | analysis (06 A10)                | AED mode (OQ-044)                | AED mode, Sync off (08 S16) | AED mode, pacing off (OQ-171)     | as the state underneath                                                                              |
| CPR                  | metronome + menu (07 M21)     | silence / resume (06 A26)        | menu (OQ-138)                    | as 07                       | refused (L15-PAC-033)             | no effect in the CPR menu                                                                            |
| SYNC                 | Sync on (08 S01)              | no effect                        | Sync toggles (08 S07)            | Sync off (08 S02)           | refused (08 S03)                  | as 07                                                                                                |
| LEAD                 | lead change (L15-ECG-002)     | no effect (OQ-139)               | lead change                      | lead change (08 S04)        | lead menu, no `Paddles` (OQ-161)  | next lead when the menu is open                                                                      |
| SIZE                 | `Size` menu (L15-ECG-003)     | menu (OQ-139)                    | `Size` menu                      | `Size` menu                 | `Size` menu, closes pacing dialog | next larger size                                                                                     |
| ALARMS               | no effect                     | no effect                        | no effect                        | no effect                   | no effect                         | no effect                                                                                            |
| OPTIONS              | `Options` menu                | no effect                        | menu (OQ-138)                    | as 07                       | `Options` menu                    | `Options` menu                                                                                       |
| EVENT                | `Not Implemented` panel       | `Not Implemented` panel (OQ-091) | `Not Implemented` panel (OQ-138) | as 07                       | `Not Implemented` panel           | `Not Implemented` panel                                                                              |
| HOME SCREEN          | closes menus                  | no effect                        | no effect (OQ-138)               | as 07                       | closes menus and the dialog       | closes the menu                                                                                      |
| PACER                | pacing (09 P01)               | Manual access (06 A29)           | disarm, pacing (07 M16)          | Sync off, pacing (08 S15)   | pacing off (09 P19)               | as the state underneath                                                                              |
| RATE, CURRENT, PAUSE | no effect                     | no effect                        | no effect                        | no effect                   | 09 P06-P14                        | pacer on: RATE, CURRENT open the pacing dialog (the menu closes), PAUSE pauses; pacer off: no effect |
| Speed dial rotate    | home navigation (L15-SCR-050) | no effect                        | no effect                        | as 07                       | home navigation                   | moves the highlight                                                                                  |
| Speed dial press     | opens the outlined area menu  | disarm when charged (06 A18)     | disarm (07 M11)                  | as 07                       | opens the outlined area menu      | selects                                                                                              |

| ID          | Behaviour                                                                                                                                                                                                     |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L15-CTL-093 | The full per-state matrices of 06-aed, 07-manual-therapy, 08-sync and 09-pacing are normative; the summary above must not contradict them, and where a cell of the summary differs the per-state matrix wins. |
