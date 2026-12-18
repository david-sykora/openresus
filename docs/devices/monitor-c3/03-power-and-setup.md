# 03 Power, batteries and setup profile

Scope and conventions. MonitorC3 is modelled as the compact variant with keys: the three modules (display module, patient module, therapy module) are always mechanically connected and switch on and off together. Screen texts are quoted exactly as drawn (sentence case). The technical alarm texts of this area (`Battery low`, `No battery inserted`, `Selftest failed`) are shown in the status/alarm line as information only while the alarm system is deferred: no tone, no jog-dial light, not confirmable, removed when the cause ends (alarms area). "Dark palette" is the setup value `inverted`, "light palette" the setup value `default`. Out-of-scope entry points show the Not Implemented notice (11). Times are relative to the key press `t0` unless stated. LED element names (`led_power`, `led_operating`) and the jog dial light are those of 01-controls.

## Power on

| ID | Behaviour |
| --- | --- |
| C3-PWR-001 | While off, a press of the On/Off key (`button_on`) switches the device on (all three modules) and starts the start-up sequence (C3-PWR-010); the device then runs in monitoring mode. |
| C3-PWR-002 | While off, a press of the AED key (`button_aed`) switches the device on and it starts in AED mode; a press of the Manual key (`button_manual`) switches it on and it starts in manual defibrillation mode. Both use the shortened start-up of C3-PWR-010 (OQ-541). |
| C3-PWR-003 | While off, every other key (Analyse, Charge, Shock, Monitor, Pacer, Browser, Back, Home, Alarm, Event, softkeys 1-7) and the jog dial have no effect. |
| C3-PWR-004 | Every switch-on starts a new mission (data record with its own mission number, time and date); all data until switch-off belong to it. There is no continuation of the previous mission after a short off time (difference to the 30 s rule of MonitorL15). |
| C3-PWR-005 | The device always starts at user level DEFAULT. |
| C3-PWR-006 | At switch-on the setup profile (section "Setup profile") applies; settings changed during the previous mission are not kept. Date and time are the only settings that survive (C3-PWR-072). |
| C3-PWR-007 | The switch-on sends `powerChanged { on: true }` at the key press, before the start-up sequence (MonitorL15 analogy). |
| C3-PWR-008 | Values that start fresh at every switch-on (new mission, C3-PWR-004): shock counter 0; mode clock and CPR timer stopped at 0; NIBP results cleared; pacer values DEMAND, 0 mA, 70 /min (C3-SET-115); manual energy back to `defib.autoEnergyManualAdultJ` at the first manual entry; metronome off unless an autostart is set; QRS/pulse tone at the step of `simulation.qrsToneAtSwitchOn` (C3-SET-159; factory `off`); palette from `display.colours`; access-code unlock cleared (C3-PWR-085); every runtime change of settings discarded (C3-PWR-070). |

## Start-up sequence

Times run from the press of the On/Off key (`t0`).

| ID | Behaviour |
| --- | --- |
| C3-PWR-010 | With `simulation.startMode` `realistic` (C3-SET-155; `instant`: C3-PWR-095), start-up after the On/Off key (OQ-540): (1) `t0` to +3.0 s screen dark; the operating status LED lights 0.2 s at +0.8 s, is dark 1.0 s and lights steadily from +2.0 s (OQ-566); (2) +3.0 s the jog-dial light (C3-CTL-044) lights for 0.6 s; (3) +3.4 s splash screen (C3-PWR-011) for 4.2 s; (4) +7.6 s plain white screen for 4.1 s; (5) +11.7 s the softkey line is drawn at the bottom (labels of the start mode from about +12.2 s to +13.2 s), the rest stays white; (6) +14.7 s the curve area turns to the background of the palette, curve labels and flat traces at +15.5 s; (7) +19.7 s the parameter area is drawn; (8) +20.9 s to +21.1 s the status/alarm line is drawn; the home screen is complete at +21.1 s. After a start with the AED or Manual key the blank phase (4) is skipped and every later phase comes 4.1 s earlier: complete at +17.0 s, the therapy panel drawn with the curve area (OQ-541). The power-supply LED keeps showing the supply throughout (C3-PWR-060). |
| C3-PWR-011 | Splash screen: full screen white `#FFFFFF`, independent of the palette (OQ-575); centred a neutral wordmark `MonitorC3` followed by three round module symbols (patient module, display module, defibrillator) in red; bottom left three grey lines `Starting System`, `Monitor mode`, `Performing Self-Test...` followed by an hourglass symbol, shown for the whole splash phase. After a start with the AED or Manual key the second line reads `AED mode` or `Manual mode` (OQ-542; catalogue keys `splashMonitorMode`, `splashAedMode` and `splashManualMode` of 12). |
| C3-PWR-012 | During the start-up sequence a short press of the On/Off key, every other key, every softkey and the jog dial have no effect (MonitorL15 analogy; OQ-543). |
| C3-PWR-013 | During the start-up sequence a new press of the On/Off key held for 8 s switches the device off at once (hard off, C3-PWR-030). The hold of the press that switched the device on does not count (MonitorL15 analogy; OQ-543). |
| C3-PWR-014 | The device performs a complete internal check at every switch-on (automatic self-test). The simulator takes its result from `simulation.selfTestResult` (C3-SET-142). The daily-check expectations are met by the sequence of C3-PWR-010: splash screen, jog dial briefly lit, screen lit, curve and parameter fields, remaining running time or percent, module connection symbol. |
| C3-PWR-015 | A passed self-test shows no message (difference to MonitorL15). |
| C3-PWR-016 | A failed self-test (`simulation.selfTestResult = fail`) shows the technical alarm text `Selftest failed` in the status/alarm line from the moment the home screen is complete until switch-off, as information only (conventions); the simulated device stays fully usable (MonitorL15 analogy; OQ-574). |
| C3-PWR-017 | Start-up tone: four ascending tones of about 880, 990, 1110 and 1320 Hz, 0.25 s each (about 1.1 s in total), starting at +22.5 s (1.4 s after the home screen is complete); after the shortened start-up 1.4 s after +17.0 s (OQ-544). Silent in 1.0 while `unsure` (C3-SND-024, OQ-544): the machine plans the tone and its timing, the sound engine plays nothing. |
| C3-PWR-018 | The simulator shows no warning about a software version after a switch-on. Module start delays of SpO2, CO2 and NIBP belong to the monitoring area. |
| C3-PWR-019 | The start-up keeps the technical-data limits: switch-on to `Ready for shock` in AED mode under 30 s, charge to maximum energy after switch-on in manual mode under 25 s; the shortened start-up of 17.0 s leaves room for both. |
| C3-PWR-095 | Instant start: with `simulation.startMode` `instant` (C3-SET-155), a press of On/Off, AED or Manual while off enters `on.<startMode>` (monitoring, AED or manual mode, C3-PWR-020) at once with the home screen complete: no dark screen, jog-dial light, splash, blank screen or progressive draw (C3-PWR-010 does not run), the operating LED lit as in `on` (C3-PWR-061), the pending profile taken into force as at any switch-on (C3-PWR-004). The announcement of PW10 runs as usual (power evaluation, the code prompt of a Manual start with the code required, C3-PWR-021) except that `Selftest failed` is never shown (`simulation.selfTestResult` has no effect), and `tone-startup` is planned at once, not 1.4 s later; it is silent in 1.0 while `unsure` (C3-SND-024, OQ-544) and sounds only when its status in `docs/sounds.md` is `verified`. The profile that decides is the pending one, else the one in force. With `realistic` C3-PWR-010 is unchanged. |

## Start mode

| ID | Behaviour |
| --- | --- |
| C3-PWR-020 | The start mode follows the key used to switch on: On/Off gives monitoring mode, AED gives AED mode, Manual gives manual defibrillation mode. The device configuration has no start-mode setting, so the profile has none. |
| C3-PWR-021 | Switch-on with the Manual key while `access.manualDefibCodeRequired` is on: the start-up ends on the monitoring home screen with the access-code prompt (C3-PWR-082) in the message line; the correct code enters manual mode, `Cancel` leaves the device in monitoring mode (OQ-545). |

## Switching off

| ID | Behaviour |
| --- | --- |
| C3-PWR-022 | While on, a press of the On/Off key opens the confirmation prompt `Power off?` in the message line (question style of the screen area), in every mode: a full-width band above the softkey line, also over the therapy panel. The device stays on until the prompt is answered. The prompt appears at the press (OQ-577). Look in the dark palette: white band, black bold centred text. |
| C3-PWR-023 | Prompt softkeys 1-7: blank, blank, blank, `OK`, blank, blank, `Cancel`; the softkey line keeps the colour of the current mode. `OK` (softkey 4) switches the device off (C3-PWR-026); `Cancel` (softkey 7) removes the prompt and the device stays on with the softkeys of the mode. |
| C3-PWR-024 | Softkey 1 `Now` (skip the mission upload and shut down at once) exists only when mission upload is enabled and configured. Mission upload is disabled in the factory settings and is not simulated, so softkey 1 stays blank (OQ-546). |
| C3-PWR-025 | Without an answer the prompt disappears after 10 s and the device stays on. |
| C3-PWR-026 | `OK`: the shutdown image is shown for 6 s (OQ-547), then the screen goes dark and the operating status LED goes off; the power-supply LED keeps showing the supply (C3-PWR-060). Shutdown image: grey `#CCCCCC` background, bottom left `Shutdown...` followed by an hourglass symbol, centred the neutral wordmark `MonitorC3`. The operating status LED stays lit during the image. During the image every key, softkey and the jog dial have no effect. |
| C3-PWR-027 | Switching off (at `OK`, at the hard off, at power exhaustion) ends the mission; removes any defibrillator charge by internal discharge without a message and without `defibrillate`; stops the pacer, the metronome and a running NIBP measurement (no NIBP action is sent), each region sending its own stop action (for example `pacingChanged { on: false }`, C3-PAC-101, and `cprMetronome { on: false }`, C3-CPR-020) before the power action; closes menus, prompts and messages; and then sends `powerChanged { on: false }` (MonitorL15 analogy). |
| C3-PWR-028 | While the pacer is active (any substate with an intensity above 0 mA, C3-PAC-071, OQ-733; in pacer mode or behind another mode; OQ-548), the On/Off key opens `Switch off pacer? - Power off?` instead, with the softkeys of C3-PWR-023 on the softkey line of the current mode (C3-SCR-043): `OK` ends pacing and switches off, `Cancel` keeps the device on and pacing continues unchanged, 10 s without an answer acts as `Cancel` (the device asks for confirmation before it switches off). |
| C3-PWR-029 | While a power-off prompt is shown, any other key or jog action removes it as `Cancel` (the blank softkeys have no effect); Back and Home have no further effect, every other key then performs its normal function. A second press of the On/Off key has no effect on the prompt (it only starts the 8 s hold of C3-PWR-030) (the prompt ends when the user does nothing; OQ-549). |
| C3-PWR-030 | Hard off: holding the On/Off key for 8 s switches the device off without confirmation, from every powered state including the start-up and an open prompt. The screen goes dark at once without the shutdown image (OQ-547); the effects are those of C3-PWR-027 (the key held for at least 8 s). |
| C3-PWR-031 | The shutdown image shows no warning about the modules: the compact model is always connected. |
| C3-PWR-032 | The mission upload at switch-off is not simulated: no upload screen and no upload prompt. |

## Batteries and remaining running time

| ID | Behaviour |
| --- | --- |
| C3-PWR-040 | Each module has its own identical lithium-ion battery (4.4 Ah, 7.4 V). Battery slot 1 is the display module, slot 2 the patient module, slot 3 the therapy module. Each slot holds a battery with a charge of 0-100 % or is empty (`absent`); the instructor sets them (C3-PWR-064). |
| C3-PWR-041 | The energy comes from the battery with the highest charge; one battery with charge is enough to run the compact device, and there is no exchange between batteries. The device runs while mains is on or at least one present battery has a charge above 0 %. |
| C3-PWR-042 | On battery operation the power block of the status/alarm line shows the battery symbol followed by the remaining running time `<n> min` (for example `475 min`). The symbol has 0 to 4 bars by charge (full: 4 bars, empty: no bar); working rule: bars = min(4, ceil(mean charge / 25)) with an absent battery counted as 0 % (OQ-550). Position and size: screen area. |
| C3-PWR-043 | Remaining running time: minutes = round(1.9 x (charge 1 + charge 2 + charge 3)), absent = 0, which gives 570 min with three full batteries, inside the 7-10 h operating time of the compact device. The value is recalculated at once on every battery or mains change and every 10 s (OQ-551). |
| C3-PWR-044 | The charge of each battery in percent is only shown in the system information and on printouts; `System` ► `Info` and printing show the Not Implemented notice (11). |
| C3-PWR-045 | On battery operation, each present battery below 20 % raises the technical alarm text `Battery low` (one entry per module, module not named), as information only (conventions); it is removed when that battery reaches 20 % or more, is removed, or mains comes on (an alarm message for each module concerned; OQ-552). |
| C3-PWR-046 | Each empty slot raises the technical alarm text `No battery inserted` (long form; one entry per module), as information only, also on mains operation; it is removed when a battery is inserted (batteries must stay inserted at all times; OQ-552). |
| C3-PWR-047 | Battery faults are not simulated: the instructor sets only a charge or an empty slot, so no text about a faulty or hot battery appears. |
| C3-PWR-048 | Power exhaustion on battery operation (mains off): when every present battery is at 0 %, the message line counts `System Power-down in 10 sec` down to `1 sec` in 1 s steps (information style), then the device switches off through the shutdown image (C3-PWR-026, -027). Mains on or a battery above 0 % during the count stops it and removes the text. When the condition arises during the start-up sequence (or holds at switch-on), the start-up continues and the count starts when the home screen is complete (OQ-579). During the count a manual-mode request that needs the access code has no effect and the count continues (OQ-578). When no battery is present and mains is off (the last battery removed, or mains switched off without a battery), the device goes dark at once without the shutdown image, with the effects of C3-PWR-027 (OQ-553). |
| C3-PWR-049 | The defibrillator charge time follows the charge-time model of the manual area (C3-MAN-029), including its factor for a low therapy module battery (C3-MAN-036, OQ-692); there is no text about the printer supply (printing out of scope). |
| C3-PWR-050 | The simulator neither drains nor charges the batteries by itself: charges change only by the instructor (condition or profile) (MonitorL15 schema analogy; OQ-569). |
| C3-PWR-051 | Inserting a battery into a slot of a switched-off device does not switch it on (OQ-555). |

## External power and power LEDs

| ID | Behaviour |
| --- | --- |
| C3-PWR-055 | External power (12 V DC through the charging bracket or the mains charger; one magnetic contact on the therapy module powers the compact device) runs the device with any battery state, also with no battery. It is one instructor condition, `mains` (on or off). |
| C3-PWR-056 | On mains operation the power block shows the plug symbol followed by the state of charge `<n> %` (number, space, `%`). The plug carries a small lightning bolt while at least one present battery is below 100 % (being charged) and is plain when every present battery is full. Working value: `<n>` = round(mean of the three slots, absent = 0), so `0 %` without batteries (OQ-556). |
| C3-PWR-057 | The power block changes from minutes to plug and percent 4.5 s after mains comes on, and back to minutes 4.3 s after mains goes off; the power-supply LED follows at once (OQ-572). |
| C3-PWR-058 | Charging times are not simulated; the charge does not rise by itself on mains (C3-PWR-050). |
| C3-PWR-059 | On mains operation no `Battery low` text appears (MonitorL15 analogy; OQ-552). |
| C3-PWR-060 | Power-supply LED (`led_power`, above the operating status LED right of the On/Off key): dark on battery operation; on mains orange while at least one present battery is below 100 %, green when every present battery is full or no battery is present. It also works while the device is off (OQ-573). |
| C3-PWR-061 | Operating status LED (`led_operating`): green while the device is on, including the start-up pattern of C3-PWR-010 and the shutdown image; dark while off. |
| C3-PWR-063 | The jog dial light is used by this area only at start-up (C3-PWR-010); otherwise it stays dark while the alarm system is deferred. |
| C3-PWR-064 | Instructor conditions of this area: battery slot 1-3 (charge 0-100 % or `absent`; `setBattery` with `well` 1-3) and `mains` (on or off). They apply at once, also while the device is off or starting up, and do not change the setup profile. The profile's simulation fields set the same state when the profile is applied (C3-SET-002). |
| C3-PWR-065 | Device status published to the instructor: `powered` (true from the switch-on press to the end of the shutdown image), the three battery slots and `mains` at all times; mode and the other run-time fields only while powered (they belong to the other areas). |

## Settings retention

| ID | Behaviour |
| --- | --- |
| C3-PWR-070 | Settings the trainee changes on the device during a mission (through context menus, softkeys, the Monitor hold or the energy controls) apply at once and last until switch-off; at the next switch-on the setup profile applies again (unsaved adjustments are lost at switch-off). |
| C3-PWR-071 | Within a mission, an energy changed in manual mode stays available when manual mode is entered again; `defib.autoEnergyManualAdultJ` applies only at the first entry of the mission. |
| C3-PWR-072 | The device shows the real local date and time: they come from the injected wall clock in the time zone of the host (the browser), so they survive a switch-off and follow summer time (C3-SCR-009, C3-NBP-010, OQ-513). Durations, timers and the mission time run on the session `Clock`, which can be paused or accelerated (MonitorL15 analogy). |
| C3-PWR-073 | The mission time shown in the status/alarm line (alternating with the time of day, screen area) counts from the switch-on press and restarts with every mission. |

## Access codes and user levels

| ID | Behaviour |
| --- | --- |
| C3-PWR-080 | User levels: DEFAULT (start level) and OPERATOR (persons responsible for the device). The simulated device always stays at DEFAULT; `System` ► `Login` and every OPERATOR function show the Not Implemented notice (11). |
| C3-PWR-081 | With `access.manualDefibCodeRequired` on, the trainee must enter `access.manualDefibCode` before manual defibrillation mode is usable. The pacer authorisation is not modelled: the Pacer key never asks for a code (OQ-567). |
| C3-PWR-082 | Code prompt: the message line shows `Enter code: _ _ _ _` (information style of the screen area); softkeys 1-7 `0`, `1`, `2`, `3`, `4`, `➔`, `Cancel`. Each digit softkey fills the next place with that digit (OQ-559). |
| C3-PWR-083 | Patient use is allowed only at user level DEFAULT; the simulator never leaves it. |
| C3-PWR-084 | `➔` (softkey 6) shows the second digit page: softkeys 1-5 `5`, `6`, `7`, `8`, `9`, softkey 6 `⬅` back to `0`-`4`, softkey 7 `Cancel`; the page stays until it is changed (a softkey switches to the digits 5 to 9; OQ-559). |
| C3-PWR-085 | The code prompt opens when manual mode is requested while the code is required and not yet unlocked in this mission: Manual key in monitoring, AED or pacer mode, Charge key outside manual mode (it selects manual mode only, no charge), switch-on with the Manual key (C3-PWR-021). While the pacer is active its confirmation prompt `Switch off pacer?` comes first (C3-PAC-068, C3-PAC-092). A correct code unlocks manual mode for the rest of the mission (OQ-558). |
| C3-PWR-086 | After the fourth digit, a correct code closes the prompt and manual mode is entered as if no code were required (manual area). |
| C3-PWR-087 | After the fourth digit, a wrong code shows `Code invalid - Retry?` with softkey 3 `Yes` and softkey 5 `No`, the others blank; `Yes` opens an empty code prompt, `No` or 10 s without an answer closes it and the previous mode stays (OQ-560). |
| C3-PWR-088 | `Cancel`, Back or Home close the code prompt and the previous mode stays. The Manual and Charge keys and the jog dial have no effect. Any other key closes the prompt and then performs its normal function; the On/Off key opens `Power off?` instead. The code prompt has no timeout (OQ-561). |

## Not simulated

| ID | Behaviour |
| --- | --- |
| C3-PWR-074 | Screen brightness, the dimmed level and AutoDim are not simulated: the screen keeps one constant brightness (OQ-557). |
| C3-PWR-090 | The demonstration mode (`System` ► `Demo`, OPERATOR only: stored curves) is not simulated; the menu leaf shows the Not Implemented notice (11). |
| C3-PWR-091 | Software update mode is not simulated: with the jog dial pressed during switch-on the device starts normally (OQ-562). |
| C3-PWR-092 | Modular use is not simulated: no separate switching of modules (module On/Off keys held 3 s), no radio connection, pairing, disconnection signal or module warning. |
| C3-PWR-093 | The configuration functions of the persons responsible (`Store`, `Load`, `Reset default`, `Export`, `Import`, access-code change and reset, memory-card format, phone book) are replaced by the instructor-side setup profile; the device shows no message about the configuration, a changed code or invalid settings. |
| C3-PWR-094 | The daily check with the test load and the system information are not simulated beyond the switch-on self-test (C3-PWR-014). |

## Screens of this area

| Screen | Content | Softkeys 1-7 | Timeout | Rows |
| --- | --- | --- | --- | --- |
| dark screen | black, backlight off; LEDs per C3-PWR-060, C3-PWR-061 | none | - | see C3-PWR-010 |
| splash | white, wordmark `MonitorC3`, three module symbols, three grey status lines + hourglass | none | 4.2 s | see C3-PWR-011 |
| blank | white | none | 4.1 s (skipped: OQ-541) | see C3-PWR-010 |
| progressive draw | softkey line, curve area, parameter area, status/alarm line in this order | labels of the start mode from +12.2 s | until +21.1 s | see C3-PWR-010 |
| `Power off?` prompt | message line, question style, centred bold text | blank, blank, blank, `OK`, blank, blank, `Cancel` | 10 s | C3-PWR-022 to -025 |
| pacer power-off prompt | `Switch off pacer? - Power off?` on the softkey line of the current mode | as `Power off?` | 10 s | see C3-PWR-028 |
| shutdown image | grey `#CCCCCC`, wordmark centred, `Shutdown...` + hourglass bottom left | none | 6 s | see C3-PWR-026 |
| power block (status line) | battery symbol + `<n> min`, or plug symbol + `<n> %` | - | - | C3-PWR-042, -056, -057 |
| code prompt | message line, information style, `Enter code: _ _ _ _` | `0`, `1`, `2`, `3`, `4`, `➔`, `Cancel` (page 2: `5`-`9`, `⬅`) | none | C3-PWR-082, -084 |
| wrong-code prompt | `Code invalid - Retry?`, question style | blank, blank, `Yes`, blank, `No`, blank, blank | 10 s | see C3-PWR-087 |
| power-down count | message line `System Power-down in <n> sec`, information style | softkeys of the mode | 10 s count | see C3-PWR-048 |

## Texts and sounds of this area

| Text or sound | Place | When and how long | Rows |
| --- | --- | --- | --- |
| `Starting System`, `Monitor mode`, `AED mode`, `Manual mode`, `Performing Self-Test...` | splash | splash phase | see C3-PWR-011 |
| `Power off?` | message line, prompt | On/Off pressed, until answered or 10 s | see C3-PWR-022 |
| `Switch off pacer? - Power off?` | message line, prompt | On/Off pressed with the pacer active, until answered or 10 s | see C3-PWR-028 |
| `Shutdown...` | shutdown image | 6 s after `OK` or power exhaustion | see C3-PWR-026 |
| `Battery low` | status/alarm line, info | a present battery below 20 % on battery operation, while it holds | see C3-PWR-045 |
| `No battery inserted` | status/alarm line, info | an empty slot, while it holds | see C3-PWR-046 |
| `Selftest failed` | status/alarm line, info | failed self-test, until switch-off | see C3-PWR-016 |
| `System Power-down in <n> sec` | message line, information | every present battery at 0 % on battery operation, 10 s count | see C3-PWR-048 |
| `Enter code: _ _ _ _` | message line, information | manual mode requested with the code required, until closed | see C3-PWR-082 |
| `Code invalid - Retry?` | message line, prompt | wrong code, until answered or 10 s | see C3-PWR-087 |
| start-up tone | speaker | four ascending tones, 1.4 s after the home screen is complete; silent in 1.0 while `unsure` (C3-SND-024, OQ-544) | see C3-PWR-017 |

No voice prompt belongs to this area.

## Control matrix

States: `off`; `booting` (start-up sequence); `on` (any mode, power-relevant rows only); `offPrompt` (normal or pacer variant); `shuttingDown` (shutdown image); `codePrompt` (code entry and wrong-code prompt); `powerDown` (count of C3-PWR-048).

| Control | off | booting | on | offPrompt | shuttingDown | codePrompt | powerDown |
| --- | --- | --- | --- | --- | --- | --- | --- |
| On/Off press | switch on, monitoring mode (C3-PWR-001) | no effect (C3-PWR-012) | `Power off?` or pacer variant (C3-PWR-022, -028) | no effect (C3-PWR-029) | no effect | close entry, `Power off?` (C3-PWR-088) | no effect, the count continues (C3-PWR-048) |
| On/Off held 8 s | - | hard off, new press (C3-PWR-013) | hard off (C3-PWR-030) | hard off | no effect | hard off | hard off |
| AED key | switch on, AED mode (C3-PWR-002) | no effect | AED mode (AED area) | close as Cancel, then AED mode | no effect | close entry, then AED mode | normal |
| Manual key | switch on, manual mode (C3-PWR-002, -021) | no effect | manual mode, code prompt if required (C3-PWR-085) | close as Cancel, then manual mode | no effect | no effect (C3-PWR-088) | normal; with the code required no effect, the count continues (OQ-578) |
| Charge key | no effect (C3-PWR-003) | no effect | manual area; code prompt if required | close as Cancel, then normal | no effect | no effect (C3-PWR-088) | normal; with the code required no effect, the count continues (OQ-578) |
| Softkey 1, 2 | no effect | no effect | mode softkeys | blank, no effect | no effect | digits `0`, `1` (page 2: `5`, `6`) | mode softkeys |
| Softkey 3 | no effect | no effect | mode softkey | blank, no effect | no effect | digit `2` (`7`); wrong-code prompt: `Yes` | mode softkey |
| Softkey 4 | no effect | no effect | mode softkey | `OK`: switch off (C3-PWR-026) | no effect | digit `3` (`8`) | mode softkey |
| Softkey 5 | no effect | no effect | mode softkey | blank, no effect | no effect | digit `4` (`9`); wrong-code prompt: `No` | mode softkey |
| Softkey 6 | no effect | no effect | mode softkey | blank, no effect | no effect | `➔` / `⬅` page change (C3-PWR-084) | mode softkey |
| Softkey 7 | no effect | no effect | mode softkey | `Cancel`: stay on (C3-PWR-023) | no effect | `Cancel` (C3-PWR-088) | mode softkey |
| Back, Home | no effect | no effect | their areas | close as Cancel, nothing else (C3-PWR-029) | no effect | close, previous mode (C3-PWR-088) | normal |
| Jog dial rotate, press | no effect | no effect (C3-PWR-091) | their areas | close as Cancel, then normal | no effect | no effect | normal |
| Other keys (Analyse, Shock, Monitor, Pacer, Browser, Alarm, Event) | no effect | no effect | their areas | close as Cancel, then normal | no effect | close entry, then normal | normal |
| Instructor `mains` | power-supply LED (C3-PWR-060) | LED; power block once drawn | LED at once, power block after 4.5 s / 4.3 s (C3-PWR-057) | same | LED | same | mains on: count stops (C3-PWR-048) |
| Instructor battery slot | stored; LED | stored | power block, `Battery low`, `No battery inserted` (C3-PWR-042 to -048) | same | stored | same | a charge above 0 %: count stops |

## Transitions (power region)

Timers: `timer.boot` (phase times of C3-PWR-010), `timer.onHold` 8 s, `timer.powerOffPrompt` 10 s, `timer.shutdown` 6 s, `timer.mainsDisplay` 4.5 s (on) or 4.3 s (off), `timer.runTime` 10 s, `timer.powerDown` 1 s, `timer.codeRetry` 10 s.

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| PW01 | `off` | `press.on` | - | `booting.dark` | new mission, fresh values (C3-PWR-008); pending profile applied; `startMode = monitoring`; `send:powerChanged { on: true }`; `start:timer.boot`; the hold timer is not armed by this press | C3-PWR-001, -004, -006 to -008 |
| PW02 | `off` | `press.aed` | - | `booting.dark` | as PW01 with `startMode = aed`; shortened phases | C3-PWR-002, -020 |
| PW03 | `off` | `press.manual` | - | `booting.dark` | as PW01 with `startMode = manual` (`monitoring` plus a code request when the code is required and not unlocked); shortened phases | C3-PWR-002, -021 |
| PW04 | `booting.dark` | `timer.boot` (+0.8 s, +1.0 s, +2.0 s) | - | same | `led:operating` lit 0.2 s, dark, lit steadily | C3-PWR-010, -061 |
| PW05 | `booting.dark` | `timer.boot` (+3.0 s) | - | `booting.jogLight` | jog dial light red-orange for 0.6 s | C3-PWR-010, -063 |
| PW06 | `booting.jogLight` | `timer.boot` (+3.4 s) | - | `booting.splash` | splash screen | see C3-PWR-011 |
| PW07 | `booting.splash` | `timer.boot` (+7.6 s) | `startMode` is `monitoring` | `booting.blank` | plain white screen | see C3-PWR-010 |
| PW08 | `booting.splash` | `timer.boot` (+7.6 s) | `startMode` is `aed` or `manual` | `booting.drawing` | progressive draw starts (phases 4.1 s earlier) | C3-PWR-010, OQ-541 |
| PW09 | `booting.blank` | `timer.boot` (+11.7 s) | - | `booting.drawing` | progressive draw: softkey line, curve area (+14.7 s), parameter area (+19.7 s), status/alarm line (+20.9 s) | see C3-PWR-010 |
| PW10 | `booting.drawing` | `timer.boot` (+21.1 s, shortened +17.0 s) | `simulation.selfTestResult` is `pass` | `on.<startMode>` | home screen of the start mode complete; all regions start; `tone:tone-startup` after 1.4 s | C3-PWR-010, -015, -017 |
| PW11 | `booting.drawing` | `timer.boot` (+21.1 s, shortened +17.0 s) | `simulation.selfTestResult` is `fail` | `on.<startMode>` | as PW10, plus the text `Selftest failed` until switch-off | see C3-PWR-016 |
| PW12 | `booting.*` | any `press.*` except `press.on`; `dial.*` | - | same | no effect | see C3-PWR-012 |
| PW13 | `booting.*`, `on`, `offPrompt.*`, `codePrompt.*`, `powerDown` | `press.on` | not the press of PW01 to PW03 | same, or as PW15, PW16, PW39 | `start:timer.onHold`; `release.on` stops it; in `booting.*`, `offPrompt.*` and `powerDown` the press has no other effect | C3-PWR-012, -013, -029, -030 |
| PW14 | `booting.*`, `on`, `offPrompt.*`, `codePrompt.*`, `powerDown` | `timer.onHold` | - | `off` | effects of C3-PWR-027; screen dark at once, no shutdown image; `led:operating` dark; `send:powerChanged { on: false }` | C3-PWR-013, -030 |
| PW15 | `on` | `press.on` | pacer not active | `offPrompt.normal` | message line `Power off?`; softkeys blank, blank, blank, `OK`, blank, blank, `Cancel`; `start:timer.powerOffPrompt` | C3-PWR-022 to -025 |
| PW16 | `on` | `press.on` | pacer active (any substate, OQ-733) | `offPrompt.pacer` | message line `Switch off pacer? - Power off?`; softkeys as PW15; `start:timer.powerOffPrompt` | see C3-PWR-028 |
| PW17 | `offPrompt.*` | `press.soft7` or `timer.powerOffPrompt` | - | `on` | prompt removed; softkeys of the mode; pacing continues | C3-PWR-023, -025, -028 |
| PW18 | `offPrompt.*` | `press.soft4` | - | `shuttingDown` | shutdown image; effects of C3-PWR-027 (pacing ended); `send:powerChanged { on: false }`; `start:timer.shutdown` | C3-PWR-026 to -028 |
| PW19 | `offPrompt.*` | `press.back`, `press.home` | - | `on` | prompt removed, nothing else | see C3-PWR-029 |
| PW20 | `offPrompt.*` | `dial.*`; `press.*` of the other keys (not `press.on`, Back, Home or a blank softkey) | - | `on` | prompt removed; the event is handled again in `on` | see C3-PWR-029 |
| PW21 | `offPrompt.*` | `press.on` | - | same | prompt kept; only the hold timer of PW13 runs | see C3-PWR-029 |
| PW22 | `shuttingDown` | `timer.shutdown` | - | `off` | screen dark; `led:operating` dark; `led:power` per supply | C3-PWR-026, -060, -061 |
| PW23 | `shuttingDown` | any `press.*`, `dial.*` | - | same | no effect | see C3-PWR-026 |
| PW24 | `on`, `offPrompt.*`, `codePrompt.*` | battery or mains change; entry of `on` at the end of the start-up (OQ-579) | mains off, a battery present, every present battery at 0 % | `powerDown` | prompt or entry closed; message line `System Power-down in 10 sec`; `start:timer.powerDown` | see C3-PWR-048 |
| PW25 | `powerDown` | `timer.powerDown` | count above 1 | same | count minus 1; text updated | see C3-PWR-048 |
| PW26 | `powerDown` | `timer.powerDown` | count is 1 | `shuttingDown` | as PW18 | see C3-PWR-048 |
| PW27 | `powerDown` | battery or mains change | mains on or a present battery above 0 % | `on` | text removed | see C3-PWR-048 |
| PW28 | `booting.*`, `on`, `offPrompt.*`, `codePrompt.*`, `powerDown`, `shuttingDown` | `server.setBattery`, `server.setMains` | mains off and no battery present | `off` | effects of C3-PWR-027; screen dark at once | see C3-PWR-048 |
| PW29 | any | `server.setMains` | - | same | `led:power` at once; `start:timer.mainsDisplay` (4.5 s on, 4.3 s off), then the power block switches | C3-PWR-056, -057, -060 |
| PW30 | any | `server.setBattery` | - | same | slot updated; while powered: minutes or percent recalculated at once, `Battery low` and `No battery inserted` updated; `led:power` updated | C3-PWR-040 to -046, -060 |
| PW31 | `on` | `timer.runTime` | - | same | remaining running time recalculated | see C3-PWR-043 |
| PW32 | `off` | `setup.changed` | - | same | profile stored for the next switch-on; simulation fields applied at once | C3-SET-001, -002 |
| PW33 | `booting.*`, `on`, `offPrompt.*`, `codePrompt.*`, `powerDown`, `shuttingDown` | `setup.changed` | - | same | simulation fields applied at once; every other field pending until the next switch-on | C3-SET-001, -002 |
| PW34 | `on` | manual mode requested | `access.manualDefibCodeRequired` and not unlocked this mission | `codePrompt.entry` | message line `Enter code: _ _ _ _`; digit softkeys page 1 | C3-PWR-082, -085 |
| PW35 | `codePrompt.entry` | fourth digit | code equals `access.manualDefibCode` | `on.manual` | prompt closed; unlocked for the mission; manual mode entered | see C3-PWR-086 |
| PW36 | `codePrompt.entry` | fourth digit | code differs | `codePrompt.retry` | `Code invalid - Retry?`; softkeys 3 `Yes`, 5 `No`; `start:timer.codeRetry` | see C3-PWR-087 |
| PW37 | `codePrompt.retry` | `press.soft3` | - | `codePrompt.entry` | empty code prompt, page 1 | see C3-PWR-087 |
| PW38 | `codePrompt.*` | `press.soft7`, `press.soft5` (retry), `press.back`, `press.home`, `timer.codeRetry` | - | `on` | prompt closed; previous mode kept | C3-PWR-087, -088 |
| PW39 | `codePrompt.*` | `press.on` | - | `offPrompt.*` | entry closed; as PW15 or PW16 | see C3-PWR-088 |
| PW40 | `codePrompt.*` | `press.*` of a key that is not a softkey (not `press.on`, Back, Home, Manual or Charge) | - | `on` | entry closed; the event is handled again in `on`; Manual, Charge, `dial.*` and blank softkeys have no effect | see C3-PWR-088 |

## Setup profile

The setup profile is the simulated equivalent of the device configuration stored by the persons responsible for the device. The instructor chooses and edits it in the control panel.

| ID | Behaviour |
| --- | --- |
| C3-SET-001 | The profile applies at every switch-on (C3-PWR-006); there is no continuation rule. A profile chosen or changed while the device is off, starting up, on or shutting down is pending and takes effect at the next switch-on; the device status names the pending profile (MonitorL15 analogy; OQ-563). |
| C3-SET-002 | Simulation fields (`simulation.*`) apply at once, also while off: the battery slots and `mains` set the state of C3-PWR-040 and C3-PWR-055; `selfTestResult` is used at the next switch-on; `nibpDurationProfile` from the next NIBP measurement (MonitorL15 analogy). |
| C3-SET-003 | Settings the trainee changes during the mission last until switch-off (C3-PWR-070). The configuration dialogues of the main menu show the Not Implemented notice (11), so the profile cannot be changed on the device. |
| C3-SET-004 | Built-in profiles: `factory`, `aed-training`, `als-training` (section "Built-in profiles"). The instructor can also save custom profiles (server side, per instance). Profile ids are kebab-case and per model (MonitorL15 analogy). |
| C3-SET-005 | Schema: one field per row of the factory-defaults tables below, groups as in those tables, units in the field names, closed unions and ranges; unknown fields and values outside a list are rejected. |
| C3-SET-006 | Settings of the device configuration that are not profile fields are listed in "Device settings that are not profile fields" with what the simulator does instead (a constant, the local time of the host, the profile, or not simulated); any other setting has no counterpart. |

### Factory defaults (profile fields) - default profile `factory`

Every row is one profile field. All fields except the simulation group take effect at the next switch-on (C3-SET-001). Choices "on, off" are booleans. Values are the factory settings unless the row says otherwise.

#### System and display (`System - Settings`)

| ID | Setting (dialogue ► group ► field) | Schema field | Choices | Factory | Source |
| --- | --- | --- | --- | --- | --- |
| C3-SET-010 | `Language` ► `Selection` | `system.language` | `en`, `cs`, `uk` (the locales with a catalogue) | `en` | - |
| C3-SET-023 | `Display` ► `Colours` | `display.colours` | `default` (light palette), `inverted` (dark palette); `night` exists only on night-vision devices and is not simulated; holding Monitor 3 s toggles for the mission (01-controls) | `inverted` in every built-in profile; the factory value of the device is `default` | - |

#### ECG (`ECG - Settings`)

| ID | Setting (dialogue ► group ► field) | Schema field | Choices | Factory | Source |
| --- | --- | --- | --- | --- | --- |
| C3-SET-040 | `Screen` ► `Speed` | `ecg.speedMmPerS` | 12.5, 25, 50 | 25 | - |
| C3-SET-041 | `Screen` ► `Amplitude` | `ecg.amplitude` | `auto`, 0.25, 0.5, 1, 2 (screen `Auto`, `x0.25`, `x0.5`, `x1`, `x2`) | 1 | - |
| C3-SET-042 | `Screen` ► `QRS marker` | `ecg.qrsMarker` | on, off | on | - |
| C3-SET-043 | `Screen` ► `Auto curve` | `ecg.autoCurve` | on, off (lead DE appears when a valid ECG is detected; no visible effect in the fixed view of C3-SET-031) | off | - |
| C3-SET-048 | `20 Hz filter` ► `Enabled` | `ecg.filter20Hz` | on, off (also toggled for the mission in the ECG curve context menu) | off | - |
| C3-SET-051 | electrode labels (not a device setting: the colour code of the ECG cable) | `ecg.electrodeCode` | `code1` (`R`, `L`, `F`, `N`), `code2` (`RA`, `LA`, `LL`, `RL`) | `code1` (OQ-568) | - |

#### QRS/pulse tone (`ECG - Settings` and `Oximetry - Settings`)

The group `QRS/Pulse tone` appears in both dialogues; `Enabled`, `Dynamic` and `Volume` are one shared setting, the tone variant differs (OQ-576).

| ID | Setting (dialogue ► group ► field) | Schema field | Choices | Factory | Source |
| --- | --- | --- | --- | --- | --- |
| C3-SET-044 | `QRS/Pulse tone` ► `Enabled` | `qrsPulseTone.enabled` | on, off (on: the QRS/pulse tone softkey works; the tone is off at every switch-on, C3-PWR-008) | on | - |
| C3-SET-045 | `QRS/Pulse tone` ► `Dynamic` | `qrsPulseTone.dynamic` | on, off (pitch follows SpO2) | off | - |
| C3-SET-046 | `QRS/Pulse tone` ► `Volume` | `qrsPulseTone.volume` | 3-10, step 1 | 4 | - |
| C3-SET-047 | `ECG - Settings` ► `QRS/Pulse tone` ► `QRS tone` | `qrsPulseTone.qrsTone` | `tone1`, `tone2`, `tone3`, `tone4` (screen `Tone 1`-`Tone 4`) | `tone2` | - |
| C3-SET-057 | `Oximetry - Settings` ► `QRS/Pulse tone` ► `Pulse tone` | `qrsPulseTone.pulseTone` | `tone1`, `tone2`, `tone3`, `tone4` | `tone4` | - |

#### Oximetry (`Oximetry - Settings`)

| ID | Setting (dialogue ► group ► field) | Schema field | Choices | Factory | Source |
| --- | --- | --- | --- | --- | --- |
| C3-SET-055 | `Curve` ► `Speed` | `oximetry.speedMmPerS` | 12.5, 25, 50 | 25 | - |
| C3-SET-056 | `Curve` ► `Auto curve` | `oximetry.autoCurve` | on, off (pleth appears with valid values; no visible effect in the fixed view) | on | - |
| C3-SET-060 | `Mode` ► `Averaging` | `oximetry.averaging` | `2-4s`, `4-6s`, `8s`, `10s`, `12s`, `14s`, `16s` (effect: monitoring area) | `8s` | - |

#### CO2 (`CO2 - Settings`)

| ID | Setting (dialogue ► group ► field) | Schema field | Choices | Factory | Source |
| --- | --- | --- | --- | --- | --- |
| C3-SET-065 | `Curve` ► `Speed` | `co2.speedMmPerS` | 3.13, 6.25, 12.5, 25 | 6.25 | - |
| C3-SET-066 | `Curve` ► `Scale` | `co2.scaleMaxMmHg` | 60, 80, 100 (screen `0 - 60`, `0 - 80`, `0 - 100`; in kPa `0 - 8.0`, `0 - 10.7`, `0 - 13.3`) | 60 | - |
| C3-SET-067 | `Curve` ► `Auto curve` | `co2.autoCurve` | on, off (no visible effect in the fixed view) | on | - |
| C3-SET-068 | `Current unit` ► `Unit` | `co2.unit` | `mmHg`, `kPa` | `mmHg` | - |

#### NIBP (`NIBP - Settings`)

| ID | Setting (dialogue ► group ► field) | Schema field | Choices | Factory | Source |
| --- | --- | --- | --- | --- | --- |
| C3-SET-070 | `Automatic` ► `Interval` | `nibp.autoIntervalMin` | 1, 2, 3, 5, 10, 15, 30, 60 | 5 | - |
| C3-SET-071 | `Automatic` ► `Enabled` | `nibp.autoEnabled` | on, off (on: the interval measurement starts when the NIBP menu is opened and `Start` is pressed) | off | - |
| C3-SET-072 | `Initial mode` ► `Patient` | `nibp.initialPatient` | `adult`, `child`, `neonate` | `adult` (OQ-564) | - |
| C3-SET-073 | `Initial pressure` ► `Adult` | `nibp.initialPressureAdultMmHg` | 120-280, step 10 | 180 (OQ-615) | - |
| C3-SET-075 | `Initial pressure` ► `Child` | `nibp.initialPressureChildMmHg` | 80-170, step 10 | 120 | - |
| C3-SET-076 | `Initial pressure` ► `Neonate` | `nibp.initialPressureNeonateMmHg` | 60-140, step 10 | 90 | - |
| C3-SET-074 | R-wave gating group ► `Enabled` | `nibp.rWaveGating` | on, off (effect: NIBP area) | on | - |

#### Defibrillation (`Defib - Settings`)

Energy list (adult therapy electrodes): 2, 3, 4, 5, 10, then 15 to 200 J in 5 J steps.

| ID | Setting (dialogue ► group ► field) | Schema field | Choices | Factory | Source |
| --- | --- | --- | --- | --- | --- |
| C3-SET-080 | `Auto energy man.` ► `Adult` | `defib.autoEnergyManualAdultJ` | `off` or the energy list; energy at the first manual entry of a mission (C3-PWR-071); `off`: manual area | 200 | - |
| C3-SET-082 | `Reminder Man.` ► `Analyse` | `defib.reminderAnalyse` | on, off (on: `Assess heart rhythm` 2 or 3 min after the last shock, per C3-SET-104) | on | - |
| C3-SET-083 | `Auto energy AED` ► `Adult` | `defib.autoEnergyAedAdultJ` | the energy list | 200 | - |
| C3-SET-085 | `Auto energy AED` ► `Locked` | `defib.aedEnergyLocked` | on, off (off: energy selectable in AED mode as in manual mode) | on | - |
| C3-SET-086 | `preShock CPR` ► `Compress.` | `defib.preShockCprCompressions` | `none`, 8, 10, 15, 20 | `none` | - |
| C3-SET-087 | `preShock CPR` ► `Metronome` | `defib.preShockCprMetronome` | on, off (greyed while `Compress.` is `none`) | off | - |
| C3-SET-088 | `Analyse AED` ► `Autostart` | `defib.aedAnalysisAutostart` | on, off (on: the analysis starts after a 3 s warning; AED area) | off | - |
| C3-SET-089 | `Charging tone` ► `AED` | `defib.chargingToneAed` | on, off (on: rising-pitch charging tone; AED area) | off | - |
| C3-SET-096 | `Charging tone` ► `Man. Defib.` | `defib.chargingToneManual` | on, off (on: rising-pitch charging tone; manual area) | off | - |

#### CPR metronome and voice (`Defib - CPR`)

Metronome modes: `Off`, `Adult 30:2`, `Adult cont.`, `Child 30:2`, `Child 15:2`, `Child cont.`. The child modes are in scope; only child energies are not (therapy areas).

| ID | Setting (dialogue ► group ► field) | Schema field | Choices | Factory | Source |
| --- | --- | --- | --- | --- | --- |
| C3-SET-100 | `Adult` ► `Compress.` | `metronome.adultCompressionRatePerMin` | 80-120, step 5 | 100 | - |
| C3-SET-101 | `Adult` ► `Vent. 30:2` | `metronome.adultVentilation30to2S` | 3-6, step 1 | 4 | - |
| C3-SET-102 | `Child` ► `Compress.` | `metronome.childCompressionRatePerMin` | 80-140, step 5 | 100 | - |
| C3-SET-103 | `Child` ► `Vent. 15:2` | `metronome.childVentilation15to2S` | 3-8, step 1 | 4 | - |
| C3-SET-112 | `Child` ► `Vent. 30:2` | `metronome.childVentilation30to2S` | 3-8, step 1 | 4 | - |
| C3-SET-104 | `Algorithm` ► `Interval` | `metronome.cprIntervalMin` | 2, 3 (length of the resuscitation protocol: CPR timer and reminders) | 2 | - |
| C3-SET-105 | `Algorithm` ► `CPR cycle` | `metronome.cprCycleShown` | on, off (remaining CPR cycle as a pie chart) | on | - |
| C3-SET-108 | `Audio metronome` ► `Compress. tone` | `metronome.compressionToneVolume` | 3-10 | 10 | - |
| C3-SET-109 | `Audio metronome` ► `Vent. tone` | `metronome.ventilationToneVolume` | `off`, 3-10 | 10 | - |
| C3-SET-110 | `Autostart metr.` ► `AED` | `metronome.autostartAed` | `off`, `adult30to2`, `adultContinuous`, `child30to2`, `child15to2`, `childContinuous` (the metronome starts in that mode when AED mode is called up) | `off` | - |
| C3-SET-113 | `Autostart metr.` ► `Man. Defib` | `metronome.autostartManual` | as C3-SET-110, for manual mode | `off` | - |
| C3-SET-106 | `Audio AAM` ► `AED` | `voice.aedPrompts` | on, off (spoken messages in AED mode) | on | - |
| C3-SET-107 | `Audio AAM` ► `Volume` | `voice.volume` | `off`, 3-10 | 10 | - |

#### Pacer defaults

The pacer has no configuration field: its start values (DEMAND, 0 mA, 70 /min) and ranges are fixed and not configurable, so the profile has no pacer group (C3-SET-115, C3-SET-116 below).

#### Authorisation and access codes (`System - Settings`)

| ID | Setting (dialogue ► group ► field) | Schema field | Choices | Factory | Source |
| --- | --- | --- | --- | --- | --- |
| C3-SET-120 | `Authorisation` ► `Man. Defib.` | `access.manualDefibCodeRequired` | on, off (on: manual mode needs the `MAN. DEFIB.` code, C3-PWR-081 to -088) | off | - |
| C3-SET-122 | `Access codes` ► `MAN. DEFIB.` | `access.manualDefibCode` | four digits 0-9, kept as text so that leading zeros survive | `0000` (OQ-565) | - |

#### Alarm limits (`Alarms - Limits`; look only)

The alarm system is deferred; the limits are printed in the parameter fields next to the alarm-off symbol (alarms area). Each field holds a lower and an upper limit (`low`, `high`; NIBP `systolicLow`, `systolicHigh`, `diastolicLow`, `diastolicHigh`), each a value or `off` (screen `--`); a lower limit stays below its upper limit.

| ID | Setting (dialogue ► group ► field) | Schema field | Choices | Factory | Source |
| --- | --- | --- | --- | --- | --- |
| C3-SET-136 | `HR` | `alarms.hrLimitsPerMin` | low 25-150, high 70-250, step 5 | 50 / 120 | - |
| C3-SET-137 | `SpO2` | `alarms.spo2LimitsPercent` | low 65-98, high 90-99, step 1 | 90 / `off` | - |
| C3-SET-138 | `PR` | `alarms.prLimitsPerMin` | low 25-100, high 70-235, step 5 | 50 / 120 | - |
| C3-SET-139 | `CO2` | `alarms.co2LimitsMmHg` | low 10-80, high 15-100, step 1 (printed in kPa when `co2.unit` is `kPa`, OQ-570) | 30 / 50 | - |
| C3-SET-153 | `RR` | `alarms.rrLimitsPerMin` | low 5-40, high 15-80, step 1 | 8 / 18 | - |
| C3-SET-154 | `NIBP` (`sys`, `dia`) | `alarms.nibpLimitsMmHg` | systolic low 50-150, high 100-250; diastolic low 10-80, high 50-120; step 5 | sys 80 / 200, dia 40 / 100 | - |

#### Simulation (instructor side)

These fields apply at once (C3-SET-002). The therapy cable and NIBP failures are run-time instructor conditions of the other areas, not profile fields.

| ID | Setting | Schema field | Choices | Factory | Source |
| --- | --- | --- | --- | --- | --- |
| C3-SET-140 | Battery slot 1 (display module) | `simulation.battery1` | `charged` with `chargePercent` 0-100, or `absent` | charged, 100 | C3-PWR-040; MonitorL15 analogy |
| C3-SET-146 | Battery slot 2 (patient module) | `simulation.battery2` | as C3-SET-140 | charged, 100 | see C3-PWR-040 |
| C3-SET-147 | Battery slot 3 (therapy module) | `simulation.battery3` | as C3-SET-140 | charged, 100 | see C3-PWR-040 |
| C3-SET-141 | External power (mains or 12 V DC) | `simulation.mains` | on, off | off | C3-PWR-055 |
| C3-SET-142 | Self-test result | `simulation.selfTestResult` | `pass`, `fail` | `pass` | C3-PWR-014 |
| C3-SET-145 | NIBP measurement duration | `simulation.nibpDurationProfile` | `realistic` (realistic duration), `demo` (the short profile); durations: NIBP area | `realistic` | NIBP area |
| C3-SET-155 | Start mode | `simulation.startMode` | `instant` (switch-on enters the home screen at once, the start-up sequence and the self-test are skipped; the start-up tone is silent in 1.0 while `unsure`, C3-SND-024, OQ-544), `realistic` (21 s with On/Off, 17 s with AED or Manual) | `realistic` | C3-PWR-095; used at the next switch-on |
| C3-SET-159 | QRS/pulse tone at switch-on | `simulation.qrsToneAtSwitchOn` | `off` (the device's own value, C3-ECG-025) or a softkey step `4`, `6`, `8`, `10` (C3-ECG-024): the step the QRS/pulse tone starts with at every switch-on, so a training profile can switch the tone on; it works only with `qrsPulseTone.enabled` on | `off` | used at the next switch-on |

#### Telemetry (instructor side)

The destinations of the phone book (`Telemetry` ► `Connections`), which the 12-lead ECG `Send` asks for (10, C3-TX-003). The group is set by the instructor like `simulation` and applies at the next switch-on (C3-SET-001, C3-TX-015); the device cannot change it (C3-SET-003). It is the only telemetry setting with a field: `Auto upload`, the services, the interfaces and the other groups stay out (OQ-843).

| ID | Setting | Schema field | Choices | Factory | Source |
| --- | --- | --- | --- | --- | --- |
| C3-SET-156 | Destinations (phone book) | `telemetry.destinations` | a list of 0 to 50 entries (the 50 memory locations of the phone book, OQ-859), in the order shown in the dialog | one entry `Site 1` of kind `fax` | C3-TX-004 |
| C3-SET-157 | Entry of a destination | `telemetry.destinations[].name`, `telemetry.destinations[].kind` | `name` 1 to 14 characters (the length of MonitorL15 site names, OQ-859); `kind` `fax`, `server`, `serverAuto` or `email` (the four recipient types of the phone book, shown as `Fax`, `Server`, `Server auto`, `E-mail`; same behaviour in the simulator, OQ-858) | `Site 1`, `fax` | OQ-858, OQ-859 |
| C3-SET-158 | Default destination | `telemetry.defaultDestination` | the name of one of the entries, or `null`; the profile is invalid when the name is not one of the entries (as `transmission.defaultSite` of MonitorL15); the dialog opens with that entry highlighted, else the first one | `null` | C3-TX-005; MonitorL15 L15-SET-121 analogy; OQ-859 |

### Device settings that are not profile fields

| ID | Setting (dialogue ► group ► field) | Factory | In the simulator | Source |
| --- | --- | --- | --- | --- |
| C3-SET-012 | `Time/Date` ► `Set time`, `Set date`, `UTC offset`, `Autom. DST` | DST disabled | local time of the host (C3-PWR-072) | - |
| C3-SET-014 | memory-card group ► `Format`; `Phone book` ► `Export`, `Import`; `Configuration` ► `Store`, `Load`, `Reset default`, `Export`, `Import` | - | replaced by the profile (C3-PWR-093) | - |
| C3-SET-020 | `Display` ► `Brightness` (0-10) | 7 | not simulated (C3-PWR-074) | - |
| C3-SET-021 | `Display` ► `Dim mode` (0-10) | 3 | not simulated (C3-PWR-074) | - |
| C3-SET-022 | `Display` ► `AutoDim` (`Off`, 1-15 min) | 5 min | not simulated (C3-PWR-074) | - |
| C3-SET-030 | `Signals - Curves` ► `Settings` ► `Lines` (3-6) | 4 | fixed 4: one monitoring view, the factory `View 1` (screen area) | - |
| C3-SET-031 | `Signals - Curves` (ECG leads, `Pleth`, `CO2`, `P1`-`P4`, CPR curve) | `II/DE`, `III`, `Pleth`, `CO2` enabled | fixed: the curves of `View 1` | - |
| C3-SET-032 | `Signals - Parameters` | `HR`, `SpO2`, `PR`, `CO2`, `NIBP` enabled | fixed: the parameters of `View 1` | - |
| C3-SET-033 | `Signals - Parameters` ► `Settings` ► `Mode` | `Horizontal` | fixed `Horizontal` | - |
| C3-SET-034 | `Signals - Views` (`View 1`-`View 6`, `Defibrillator`, `Pacer`) | `View 1`; `Defibrillator` curves `II/DE`, `III`; `Pacer` curves `II/DE`, `CO2`; parameters `HR`, `SpO2`, `PR`, `NIBP`, `CO2` horizontal | fixed; the `Views` softkey shows the Not Implemented notice (11) | - |
| C3-SET-049 | `ECG - Settings` ► `Monitoring` ► `Low pass`, `High pass` | 25 Hz, 0.5 Hz | constant, no visible effect | - |
| C3-SET-050 | `Diagnostic` ► `Low pass`; `D-ECG preview` ► `10s preview`; therapy algorithm, ST limits and ACS alarm groups | 150 Hz; 10 s preview enabled; ACS alarms disabled | constant: `10s preview` on and the diagnostic low pass 150 Hz are constants of the 12-lead ECG (preview 6.25 mm/s, 150 Hz, `Filter` to 40 Hz; 10, C3-L12-002); the other fields (therapy algorithm, ST limits, ACS alarm groups) are not modelled; no profile field (OQ-843) | - |
| C3-SET-058 | `Oximetry - Settings` and `CO2 - Settings` ► `Respiration rate` ► `Priority` | `CO2` | constant `CO2`: respiration rate from the pleth is out of scope (one row for both dialogues) | - |
| C3-SET-094 | biphasic impulse (4/3 ms only by a service technician) | 6/4 ms | constant | - |
| C3-SET-095 | short-range radio settings ► `Quick select` ► `AED`, `Man. Defib.` | enabled, enabled | constant enabled: the `Connect` softkey is shown in AED and manual mode and shows the Not Implemented notice (11) | - |
| C3-SET-115 | pacer start values | DEMAND, 0 mA, 70 /min; pacer `Off` resets to them | constants; the device has no configuration field | - |
| C3-SET-116 | pacer ranges | frequency 30-150 /min in steps of 5 (OVERDRIVE 30-300 /min in steps of 1); intensity 0-150 mA | constants (pacer area) | - |
| C3-SET-121 | `System - Settings` ► `Authorisation` ► `Pacer` | disabled | constant disabled (OQ-567) | - |
| C3-SET-143 | battery drain and charging | - | not simulated: charges change only by the instructor (C3-PWR-050) | - |

Every other setting of the device configuration has no field and no effect in the simulator: it is not simulated, or it waits for the deferred alarm system (05). The 12-lead ECG result is shown in the shared 12-lead view (10, MD-19), and the destinations of the 12-lead ECG are C3-SET-156.

### Built-in profiles

Every built-in profile uses the dark palette (`display.colours = inverted`); the two training profiles list only their differences from `factory` (OQ-571).

| Profile | Differences from `factory` | Req |
| --- | --- | --- |
| `factory` | Exactly the factory column of the factory-defaults tables: factory values, `display.colours = inverted`, `access.manualDefibCode = 0000`; simulation: batteries 100 / 100 / 100 %, mains off, self-test `pass`, NIBP duration `realistic`, start mode `realistic`; telemetry: one destination `Site 1` (`fax`), no default destination (C3-SET-156..C3-SET-158). | C3-SET-150 |
| `aed-training` | The training values (below) and `access.manualDefibCodeRequired = true` (code `0000`): trainees work in AED mode and need the code from the instructor for manual mode. The device has no start-mode setting (C3-PWR-020, not to be confused with `simulation.startMode` of C3-SET-155); trainees start AED mode with the AED key. (MonitorL15 `aed-training` restricts manual access too.) | C3-SET-151 |
| `als-training` | The training values (below), `nibp.autoEnabled = true` and `simulation.qrsToneAtSwitchOn = 4` (C3-SET-159); manual mode needs no code. The factory view already shows the ECG, pleth and CO2 curves, so no view change is needed (MonitorL15 `als-training` added those waveforms). | C3-SET-152 |

The training values (`aed-training` and `als-training`): `simulation.startMode = instant` (C3-SET-155), `defib.chargingToneAed` and `defib.chargingToneManual` on, `voice.aedPrompts` on at `voice.volume` 10, `metronome.autostartAed` and `metronome.autostartManual = adult30to2`, tone volumes 10 (`metronome.compressionToneVolume`, `metronome.ventilationToneVolume`), `qrsPulseTone.enabled` on at volume 4, `simulation.nibpDurationProfile = demo`, batteries 100 / 100 / 100 % and `simulation.mains` on, and the telemetry destinations `Cardiac centre` (kind `server`) and `Dispatch` (kind `fax`) with `telemetry.defaultDestination = Cardiac centre` (OQ-858). The two names are sample data: they stay the same in every language of the device and of the control panel, as the sites of MonitorL15 do (`packages/protocol/src/devices/monitor-c3/setup-profiles.ts`). Only `aed-training` asks for the manual-mode code (C3-SET-151, OQ-849).
