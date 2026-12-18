# 06 AED mode

The rhythm analysis of the AED mode is called **shock advisory analysis (SAA)**. The AED mode has its own window in the therapy window region (`therapyWindow`, README "Screen regions"): the label `AED` with a state pictogram at the left, one or two bold prompt lines in the centre, and the impedance indicator, `Shocks: n` and `Energy: nJ` at the right. The analysis starts by itself on entry; a shockable decision charges automatically, the user presses Shock; the energy escalates through the three configured energies; after a shock series or a non-shockable decision the device enters the **CPR status** with a countdown and the CPR metronome.

Conventions. Requirements use the form `| ID | Behaviour | Source |` with one testable behaviour per row. Exact screen texts are in backticks with their casing (MD-1); voice prompts are in double quotes with the README wording and its voice ids. Voice prompts are silent (MD-20): each keeps its place in the voice queue and its text shows in the AED window; the timings below are state timers and do not depend on the voice. State names `aed.<state>` are descriptive (the code may differ); `AE01`... are rows of the [transition table](#transitions). "The charge model of 07" means charging, the charge bar, charge done, the charge tones, the Shock key light, the internal disarm, the shock delivery, the shock counter and the contact impedance indicator as 07 specifies them for Manual Defib mode; this chapter states only what differs in AED mode. Times run from the event that starts the step; tests use a fake clock. Working defaults cite an open question (OQ-2250..OQ-2289).

## Entering and leaving AED mode

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-AED-001 | AED mode is entered when the mode knob reaches the `aed` position from `manual`, `monitor` or `pacer`; positions passed on the way have no effect (MD-4). The status view shows `mode { name: "aed", therapyMode: "aed" }`. | MD-4 |
| D3-AED-002 | With the device off, turning the mode knob to `aed` switches the device on and it starts directly in AED mode after the fast start-up of 03 (MD-5); the AED protocol begins when the main screen appears. The switch-on is a new mission: shock counter `0`, runtime `00:00` (MD-6). | MD-4; MD-5; MD-6 |
| D3-AED-003 | A charge of Manual Defib mode is removed internally when the knob leaves `manual` for `aed`; AED mode starts without a charge and shows no `Charge Removed` text (MD-11). Synchronised cardioversion ends with the mode (08). | MD-11; OQ-2006 |
| D3-AED-004 | On every entry the AED protocol starts from the beginning: the shock series count (D3-AED-052) is `0`, and the first state is the initial CPR status (D3-AED-075) when `aed.initialCprTimeS` is not `Off`, else `aed.connectCable`, `aed.applyPads` or `aed.analyzing` by the electrodes (D3-AED-020). | OQ-2265 |
| D3-AED-005 | The shock counter is not reset by entering or leaving AED mode; `Shocks: n` shows the counter of the mission (07, MD-6). | MD-6; OQ-2263 |
| D3-AED-006 | AED mode is always asynchronous: there are no R-wave markers, and every AED shock is sent with `synchronized: false`. | - |
| D3-AED-007 | Leaving AED mode (mode knob to another position, including `off`) stops an analysis without a decision (no `analysisDecided`), removes a charge internally without a shock and without text (MD-11), ends the CPR status and stops a running metronome with `cprMetronome { on: false }` (D3-AED-083). | MD-11; OQ-2006 |
| D3-AED-008 | Turning the knob to `manual` or `pacer` from AED mode follows the manual therapy access of the setup (direct, confirmed or password, 03): AED mode ends at the turn as in D3-AED-007; with `confirmed` or `password` the device runs Monitor mode while the dialog of 03 is open and enters the new mode only when the dialog grants access (03 D3-PWR-071 to D3-PWR-074). | 03; OQ-2117 |
| D3-AED-009 | Turning the knob to `off` from AED mode starts the switch-off delay of 03; AED mode ends at once as in D3-AED-007, and turning the knob back to `aed` within the delay re-enters AED mode as in D3-AED-004. | MD-4; OQ-2002 |

## AED window and screen composition

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-AED-010 | Screen layout in AED mode: the top row, `wave1` with `ecgBlock`, the AED window in `therapyWindow`, the auxiliary row (`auxWave`, `auxBlock`) with the parameter set by `Monitor Para.` of the Manual Defib setup (07 D3-SET-453; with the factory `Off` there is no auxiliary row and the AED window sits directly above the bottom row, 02 D3-SCR-017) and the bottom row (02). `wave2`, `wave3` and the other parameter blocks are not shown. | - |
| D3-AED-011 | `wave1` shows the ECG acquired through the pads with the lead label `Pads`, whatever the lead set or the ECG cable leads (04); without pads or pads cable it shows the dashed no-signal line of 04. `ecgBlock` shows the heart rate as 04 specifies in every AED state, also in `aed.cpr`. | OQ-2272 |
| D3-AED-012 | The AED window is the light therapy window of 02 (dark text) across the full width. `therapyMode` shows the label `AED` at its top, centred on x 86 with its cap top at window top + 10, and, below it, the pictogram of the current state (D3-AED-013). | - |
| D3-AED-013 | Pictograms: `cable`, `pads` and `cpr` are line drawings that fill a box of 172 x 112 px at x 4 to 175, window top + 45 to + 156, below the `AED` label (2 px lines in `therapyText`, the pads and the package in the pads tile colour; each drawing is at least 150 x 95 px): `cable` (a front-view torso from the shoulders to the waist with the two pads and their cable that ends in the plug) in `aed.connectCable`; `pads` (the same torso with the two pad places, below the right collarbone and on the left lower ribs, and a pads package beside it) in `aed.applyPads`; `shock` (the pads tile of 07 D3-MAN-034, 130 x 68 px at x 25 to 154, window top + 64 to + 131, with its white ring and bolt) in `aed.charged`; `cpr` (a patient lying on the back with a rescuer's interlocked hands pressing the middle of the chest) in `aed.cpr`; no pictogram in every other state. | - |
| D3-AED-014 | `therapyPrompt` shows the prompt of the state (table [AED window texts](#aed-window-texts)) as one or two bold centred lines, every prompt starting on the top line: a single line (`Connect Pads Cable`, `Apply Pads`, `No Shock Advised!`, `Monitoring`) has its cap top at window top + 26, two bold lines (`Analyzing,` and `Do Not Touch Patient!`, the charged lines) have cap tops + 26 and + 77, `Shock Delivered` + 24 with the delivered line at + 80, the refusal as 07 D3-MAN-045; a second line belongs to the same prompt and is shown with the first. | - |
| D3-AED-015 | The right column shows from top to bottom the contact impedance indicator of 07 (only when its setup field is on; factory off, MD-15), `Shocks:` with the shock counter (value cap top at window top + 100), and `Energy:` with the energy of the next AED shock written without a space (`200J`, value cap top at + 134); x positions and label drop as 07 D3-MAN-011. | - |
| D3-AED-016 | The value after `Energy:` is drawn in the charged colour of 07 from charge done (`aed.charged`) until the end of `aed.shockDelivered`, and in the normal text colour in every other state. | - |
| D3-AED-017 | In `aed.shockAdvised` and `aed.charging` `Shock Advised!` is bold (`therapyPrompt`, cap top at window top + 17) and `Charging to <E> J` is in the regular class `therapySubPrompt` (cap 22 px, cap top at + 66, about 222 px wide), both centred on x 394.5; under them is the charge bar of 07 with a 1 px outline in `therapyText` (outline box x 194 to 595, window top + 104 to + 133; track and fill 400 x 28 px at x 195 to 594, + 105 to + 132); the bar is empty in `aed.shockAdvised` and fills with the charge in `aed.charging`. | - |
| D3-AED-018 | In `aed.cpr` `Paused,` and `If Needed, Begin CPR` are bold with their cap tops at window top + 9 and + 51, and under them a large orange countdown `m:ss` (token `energy`, class `cprCountdown`, D3-SCR-126) is shown centred on x 394.5 with its digit top at + 95, about 96 px wide (D3-AED-078). | - |
| D3-AED-019 | The microphone symbol of voice recording is never shown (voice recording is not implemented, MD-27). | MD-27 |

## Pads and pads cable

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-AED-020 | The electrodes are usable when the pads cable is connected (`therapyCable` true, MD-9) and the pads are on the patient (attachment `pads`). The cable is checked first: cable off gives `aed.connectCable`, cable on with pads off gives `aed.applyPads`, both usable allow an analysis. | MD-9 |
| D3-AED-021 | `aed.connectCable`: the AED window shows `Connect Pads Cable` with the `cable` pictogram; the impedance indicator shows all dots off and `---` (07); voice `voice-connect-cable`. No analysis and no charge are possible. | MD-15 |
| D3-AED-022 | `aed.applyPads`: the AED window shows `Apply Pads` with the `pads` pictogram; the impedance indicator shows the red dot and `---` (07); voice `voice-apply-pads`. No analysis and no charge are possible. | - |
| D3-AED-023 | `Connect Pads Cable` and `Apply Pads` stay until the cause is corrected; their voice prompt plays on entry into the state and again every `aed.voicePromptIntervalS` while the state lasts (once only with `Off`). | OQ-2262 |
| D3-AED-024 | When the electrodes become usable in `aed.connectCable` or `aed.applyPads`, a new analysis starts at once (D3-AED-030). | OQ-2251 |
| D3-AED-025 | Pads or pads cable lost during `aed.analyzing`: the analysis stops without a decision (no `analysisDecided`) and `aed.applyPads` or `aed.connectCable` follows. | OQ-2253 |
| D3-AED-026 | Pads or pads cable lost in `aed.shockAdvised`, `aed.charging` or `aed.charged`: the charge is removed internally (charge tones stop, Shock key light off, no text) and `aed.applyPads` or `aed.connectCable` follows; no shock can be delivered. | OQ-2254 |
| D3-AED-027 | Pads or pads cable lost in `aed.nsaMonitor`: the monitoring stops and `aed.applyPads` or `aed.connectCable` follows. | OQ-2253 |
| D3-AED-028 | Pads or pads cable lost in `aed.cpr`, `aed.shockDelivered`, `aed.noShock` or `aed.impedanceHigh`: the state runs to its end; then `aed.applyPads` or `aed.connectCable` follows instead of the analysis or the CPR status. | OQ-2266 |
| D3-AED-029 | With unusable electrodes the technical alarm `Pads/Paddles Off` is not shown in AED mode; the AED window prompt replaces it (05 owns the technical alarms). | OQ-2273 |

## Shock advisory analysis

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-AED-030 | An analysis starts with usable electrodes on AED entry (without initial CPR), when the electrodes become usable, at the end of the CPR status, after a shock within the shock series, after an auto disarm and after an internal disarm by the continued analysis. There is no key to start an analysis. | OQ-2251 |
| D3-AED-031 | `aed.analyzing`: the AED window shows `Analyzing,` / `Do Not Touch Patient!` without pictogram; voice `voice-analyzing` at the start of the analysis. | - |
| D3-AED-032 | The device sends `analysisStarted { at }` once at the start of every analysis. | MD-12; protocol `analysisStarted` |
| D3-AED-033 | The decision follows 6.0 s after the start of the analysis. | OQ-2250 |
| D3-AED-034 | The decision is the shared shock advisory decision (`@openresus/device-sdk/shock-advisory`, default settings) on the rhythm of the latest patient snapshot at the decision time, with the instructor's forced decision (`setNextAnalysisOverride`: `shock`, `noShock`, `auto`) applied and consumed by this decision (MD-12). | MD-12; OQ-2007 |
| D3-AED-035 | The device sends `analysisDecided { decision, at }` with `decision` `shock` or `noShock` once at every decision; an analysis that stops without a decision sends nothing. | MD-12; protocol `analysisDecided` |
| D3-AED-036 | The flags `motion`, `ecgNoise` and `cprInProgress` of the patient snapshot do not delay or stop the analysis; there is no motion prompt. | OQ-2269 |
| D3-AED-037 | `Pause for CPR` in `aed.analyzing` stops the analysis without a decision and enters the CPR status (D3-AED-075). | OQ-2267 |

## Shock advised, charge and shock

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-AED-040 | Decision `shock`: `aed.shockAdvised` with `Shock Advised!` / `Charging to <E> J` (the AED energy of D3-AED-060, with a space before `J`) and the empty charge bar; voice `voice-shock-advised`. | - |
| D3-AED-041 | Charging to the AED energy starts by itself 2.6 s after the decision (`aed.charging`); the charge time, the filling charge bar and `tone-charging` follow the charge model of 07, at the charge tone volume of the Manual Defib setup (07). The Charge key is not needed and has no effect. | OQ-2252 |
| D3-AED-042 | Charge done: `aed.charged` with `Do Not Touch Patient!` / `Press Shock Button` and the `shock` pictogram; `tone-charge-done` repeats and the Shock key light flashes as in 07; voice `voice-press-shock`. | - |
| D3-AED-043 | The analysis continues while the device is in `aed.shockAdvised`, `aed.charging` or `aed.charged`: on every patient snapshot the shared decision is evaluated without override; when it gives no shock, the charge is removed internally (tones stop, light off, no text) and a new analysis starts (D3-AED-030). | OQ-2255 |
| D3-AED-044 | When the decision `shock` came from a forced decision (`basis: override`), D3-AED-043 does not apply: the charge stays until shock, auto disarm, `Pause for CPR`, loss of the electrodes or leaving the mode. | MD-12; OQ-2255 |
| D3-AED-045 | Auto disarm: when Shock is not pressed within `aed.autoDisarmS` (factory 30 s) after charge done, the charge is removed internally as in 07 (tones stop, light off) without a `Charge Removed` text, and a new analysis starts at once. | OQ-2256 |
| D3-AED-046 | `Pause for CPR` in `aed.shockAdvised`, `aed.charging` or `aed.charged` removes the charge internally (tones stop, light off) and enters the CPR status (D3-AED-075). | - |
| D3-AED-047 | The Shock key delivers a shock only in `aed.charged`; in every other AED state it has no effect, no tone and no notice. The device never shocks by itself. | MD-18 |
| D3-AED-048 | Shock in `aed.charged` with a contact impedance of 300 Ω or less: the shock is delivered as in 07 (charge-done tone stops, light off, shock counter +1) and `defibrillate { energyJ: <E>, synchronized: false, shockNumber }` is sent with the AED energy and the new counter value. | MD-13; MD-15 |
| D3-AED-049 | After a delivered shock `aed.shockDelivered` shows `Shock Delivered` / `<E> J Delivered` (the AED energy with one decimal, `200.0 J Delivered`, MD-13) without pictogram; voice `voice-shock-delivered` 0.3 s after the shock. The device makes no own sound at the shock. | OQ-2258; OQ-2013 |
| D3-AED-050 | 1.2 s after the shock `aed.shockDelivered` ends: a new analysis starts when the shock series count is below `aed.shockSeries`, else the CPR status starts (D3-AED-075). | OQ-2258 |
| D3-AED-051 | `Pause for CPR` in `aed.shockDelivered` enters the CPR status at once. | - |
| D3-AED-052 | The shock series count is the number of shocks delivered since the AED entry or since the start of the last CPR status; a CPR status resets it to `0`. A `noShock` decision within a series follows the NSA action (D3-AED-065). | - |
| D3-AED-053 | Shock in `aed.charged` with a contact impedance above 300 Ω (MD-15): no shock is delivered, no `defibrillate` is sent and the counter stays; the charge is removed internally (tones stop, light off); `aed.impedanceHigh` shows `Impedance Too High, Shock Not Delivered` for 3 s with voice `voice-impedance-high`, then a new analysis starts. | MD-15; OQ-2008; OQ-2257 |
| D3-AED-054 | Additional shocks of a series use the same prompts as the first shock; no other prompt about the shock counter is given. | OQ-2271 |

## Patient category and energies

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-AED-060 | The AED energy of the next shock is energy k of the patient category with k = shock counter + 1, at most 3: `aed.energyAdu1`..`aed.energyAdu3` (factory 200, 300, 360 J) for `Adu`, `aed.energyPed1`..`aed.energyPed3` (factory 50, 70, 100 J) for `Ped`. From the fourth shock on energy 3 applies. | OQ-2263 |
| D3-AED-061 | `Energy:` (D3-AED-015), `Charging to <E> J`, `defibrillate.energyJ` and the status `selectedEnergyJ` all use the AED energy of D3-AED-060 in AED mode; the energy keys do not change it. | MD-10; OQ-2270 |
| D3-AED-062 | The patient category (`Adu`, `Ped`; `Neo` not offered, MD-7) can be changed in AED mode with the navigation knob on the category field (03); the AED energy and `Energy:` follow the new category at once. | MD-7 |
| D3-AED-063 | In `aed.shockAdvised`, `aed.charging` and `aed.charged` the category cannot be changed: the navigation knob has no effect on it, so the energy being charged stays. | OQ-2264 |
| D3-AED-064 | A category change in `aed.cpr` while the metronome runs keeps the running pattern and sends no `cprMetronome`; the next metronome start uses the CPR mode of the new category (07 D3-CPR-010). | OQ-2304 |

## No shock advised

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-AED-065 | Decision `noShock`: no charge; the next state follows `aed.nsaAction` (factory `CPR`). | - |
| D3-AED-066 | NSA action `CPR`: `aed.noShock` shows `No Shock Advised!` (one line, no pictogram) with voice `voice-no-shock`; 2.0 s after the decision the CPR status starts (D3-AED-075). | OQ-2260 |
| D3-AED-067 | `Pause for CPR` in `aed.noShock` enters the CPR status at once. | OQ-2267 |
| D3-AED-068 | NSA action `Monitor`: `aed.nsaMonitor` keeps monitoring the pads ECG; the prompt line alternates `No Shock Advised!` and `Monitoring`, each shown for 2 s, starting with `No Shock Advised!`. | OQ-2261 |
| D3-AED-069 | In `aed.nsaMonitor` voice `voice-nsa-monitor` plays at the decision and again every `aed.voicePromptIntervalS` (factory 30 s) while the state lasts; with `Off` it plays once. | - |
| D3-AED-070 | In `aed.nsaMonitor` a new analysis starts by itself when the shared decision on the current patient snapshot, without override, gives a shock (a potentially shockable rhythm). | MD-12; OQ-2261 |
| D3-AED-071 | `Pause for CPR` in `aed.nsaMonitor` ends the monitoring and enters the CPR status; at its end an analysis starts (D3-AED-079). | - |

## CPR status

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-AED-075 | The CPR status (`aed.cpr`) starts after a completed shock series (D3-AED-050), after `No Shock Advised!` with NSA action `CPR` (D3-AED-066), with `Pause for CPR` (D3-AED-037, -046, -051, -067, -071) and on AED entry when `aed.initialCprTimeS` is not `Off` (initial CPR, D3-AED-085). Entering it resets the shock series count. | - |
| D3-AED-076 | `aed.cpr` shows `Paused,` / `If Needed, Begin CPR` with the `cpr` pictogram and the countdown; voice `voice-paused-cpr` at the start. | - |
| D3-AED-077 | No analysis runs in `aed.cpr`: no `analysisStarted`, no rhythm check, and an armed forced decision stays armed for the next analysis. | - |
| D3-AED-078 | The countdown starts at `aed.cprTimeS` (factory 120 s; initial CPR: `aed.initialCprTimeS`) when the CPR status starts and shows the remaining time rounded down to whole seconds as `m:ss` (`1:59` during the first second, `1:58` during the second). | OQ-2258 |
| D3-AED-079 | When the countdown reaches `0:00` the CPR status ends: a running metronome stops (D3-AED-083) and a new analysis starts with usable electrodes, else `aed.applyPads` or `aed.connectCable` follows. | - |
| D3-AED-080 | `Resume Analyzing` ends the CPR status at once, as at the end of the countdown (D3-AED-079). | - |
| D3-AED-081 | The CPR metronome of 07 runs in `aed.cpr` when `cpr.metronome` (07) and `aed.voicePrompts` are both on; it starts 3.0 s after the start of the CPR status and runs until the CPR status ends. | MD-22; OQ-2259 |
| D3-AED-082 | At the metronome start the device sends `cprMetronome { on: true, ... }` with the CPR mode of the patient category (`cpr.modeAdu` factory `30:2`, `cpr.modePed` factory `15:2`, 07): `ratio: "30:2"` or `ratio: "15:2"`, or `continuous: true` for compressions only; `patient: "adult"` for `Adu`, `"child"` for `Ped`. | MD-22; protocol `cprMetronome` |
| D3-AED-083 | When a running metronome stops (end of the CPR status, `Resume Analyzing`, leaving AED mode) the device sends `cprMetronome { on: false }`; a CPR status that ends before the metronome started sends nothing. | MD-22; protocol `cprMetronome` |
| D3-AED-084 | The metronome plays `tone-metronome` at 110 /min with the pause and the ventilation cue of the pattern as 07 specifies; its volume follows the current voice volume (D3-AED-093), not the key volume. | - |
| D3-AED-085 | Initial CPR: with `aed.initialCprTimeS` not `Off`, every AED entry starts with the CPR status for that time, whatever the state of the pads and the cable; the first analysis follows its end (D3-AED-079). | OQ-2265 |

## Soft keys and keys

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-AED-090 | Soft-key labels per state follow the table [Soft keys per state](#soft-keys-per-state): `soft1` is `Pause for CPR` in the analysis, charge, shock and no-shock states, `Resume Analyzing` in `aed.cpr`, and blank in `aed.connectCable`, `aed.applyPads` and `aed.impedanceHigh`; a blank `soft1` does nothing (MD-18). | OQ-2274 |
| D3-AED-091 | `soft2` is `High Contrast` in every AED state while the full-colour palette is in use; it switches the whole screen to high-contrast mode (MD-23, 02) and its label becomes `Full Color`; `Full Color` switches back. The choice stays when the mode changes. | MD-23 |
| D3-AED-092 | `soft3` is the voice-volume key in every AED state: a label with a speaker (body and cone about x slot left + 3 to + 21, y slot top + 3 to + 29) with three short rays to its right (up to slot left + 33) and a rising wedge from (slot left + 11, slot bottom) to (slot right - 1, slot bottom - 31) cut into three segments at x slot left + 18 to + 39, + 43 to + 69 and + 74 to + 99 (`soft3`: x 712 to 733, 737 to 763, 768 to 793); the segments up to the current voice volume (`Low` one, `Med` two, `High` three) are filled, the others are 1 px outlines, all in `softKeyText`. | OQ-2268 |
| D3-AED-093 | Each press of the voice-volume key steps the voice volume `Low` → `Med` → `High` → `Low`; the change applies at once to the following voice prompts and to the metronome. | MD-20; OQ-2268 |
| D3-AED-094 | The voice volume starts at `aed.voiceVolume` (factory `High`) at every switch-on and is kept across mode changes of the mission. | MD-6; OQ-2268 |
| D3-AED-095 | A soft-key press with an effect gives `tone-key` (MD-21). | MD-21 |
| D3-AED-096 | In AED mode the Lead Select, Alarm Pause, NIBP and Menu keys are inactive: no effect, no tone, no notice (01 key matrix). The Gain key keeps its function (04). | MD-18; 01 |
| D3-AED-097 | In AED mode the Event key marks event A `Generic` directly without the `Mark Event` menu and without changing the AED state (01, MD-19). | MD-19 |
| D3-AED-098 | In AED mode the energy keys `-` and `+` and the Charge key have no effect, no tone and no notice. | MD-18; OQ-2270 |

## Alarms and monitoring in AED mode

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-AED-100 | From AED entry the physiological alarms are paused indefinitely: no physiological alarm message, tone or lamp signal appears in AED mode, whatever the vital signs (05). | MD-17 |
| D3-AED-101 | Scheduled NIBP measurements are paused in AED mode; a running interval does not start a measurement until the device leaves AED mode (04). | 04 |
| D3-AED-102 | Technical alarms other than the pads alarms of D3-AED-029 are presented in AED mode by their clearing class and are silent; the special battery alarms keep their signals; 05 specifies both (D3-ALM-138). | 05; OQ-2215 |

## Voice prompt rules

| ID | Behaviour | Source |
| --- | --- | --- |
| D3-AED-105 | Every AED voice prompt has the id and trigger of the table [Voice prompts](#voice-prompts); each is silent (`unsure`), keeps its place and nominal length in the voice queue of 12, and its text shows in the AED window (MD-20). | MD-20; OQ-2384 |
| D3-AED-106 | With `aed.voicePrompts` `Off` no AED voice prompt is queued and the metronome does not run in AED mode; screen texts and every timing of this chapter stay the same. | - |
| D3-AED-107 | The AED timings (analysis, charge start, `Shock Delivered`, `No Shock Advised!`, metronome start) are state timers; a voice prompt never delays or advances a state. | MD-20 |

## Panels

### AED window texts

| State | `therapyMode` pictogram | Prompt line 1 | Prompt line 2 | Below the prompt | Source |
| --- | --- | --- | --- | --- | --- |
| `aed.connectCable` | `cable` | `Connect Pads Cable` | - | - | - |
| `aed.applyPads` | `pads` | `Apply Pads` | - | - | - |
| `aed.analyzing` | none | `Analyzing,` | `Do Not Touch Patient!` | - | - |
| `aed.shockAdvised` | none | `Shock Advised!` | `Charging to <E> J` | empty charge bar | - |
| `aed.charging` | none | `Shock Advised!` | `Charging to <E> J` | charge bar (07) | - |
| `aed.charged` | `shock` | `Do Not Touch Patient!` | `Press Shock Button` | - | - |
| `aed.shockDelivered` | none | `Shock Delivered` | `<E> J Delivered` (smaller) | - | - |
| `aed.impedanceHigh` | none | `Impedance Too High, Shock Not Delivered` | - | - | OQ-2257 |
| `aed.noShock` | none | `No Shock Advised!` | - | - | - |
| `aed.nsaMonitor` | none | `No Shock Advised!` / `Monitoring` (alternating) | - | - | OQ-2261 |
| `aed.cpr` | `cpr` | `Paused,` | `If Needed, Begin CPR` | countdown `m:ss` | - |

Right column in every state: impedance indicator (07, when on), `Shocks: n`, `Energy: <E>J`.

### Soft keys per state

| State | `soft1` | `soft2` | `soft3` | Source |
| --- | --- | --- | --- | --- |
| `aed.connectCable`, `aed.applyPads` | blank | `High Contrast` / `Full Color` | voice volume | - |
| `aed.analyzing`, `aed.shockAdvised`, `aed.charging`, `aed.charged`, `aed.shockDelivered`, `aed.noShock`, `aed.nsaMonitor` | `Pause for CPR` | `High Contrast` / `Full Color` | voice volume | - |
| `aed.impedanceHigh` | blank | `High Contrast` / `Full Color` | voice volume | OQ-2274 |
| `aed.cpr` | `Resume Analyzing` | `High Contrast` / `Full Color` | voice volume | - |

### Keys in AED mode (informative; 01 owns the key matrix)

| Control | Effect in AED mode | Requirement |
| --- | --- | --- |
| `lead`, `alarmPause`, `nibp`, `menu` | none | D3-AED-096 |
| `gain` | size of `wave1` (04) | D3-AED-096 |
| `event` | marks event A `Generic` | D3-AED-097 |
| `navKnob` | patient category (not in the charge states) | D3-AED-062, D3-AED-063 |
| `energyDown`, `energyUp`, `charge` | none | D3-AED-098 |
| `shock` | shock in `aed.charged`, else none | D3-AED-047, D3-AED-048 |
| `modeKnob` | leaves AED mode | D3-AED-007 to -009 |
| `soft1`..`soft3` | per state | D3-AED-090 to -093 |

## Transitions

Region `aed` (active while `mode.name` is `aed`). Timers: `timer.analysis` 6.0 s, `timer.chargeStart` 2.6 s, `timer.autoDisarm` `aed.autoDisarmS`, `timer.shockDelivered` 1.2 s, `timer.noShock` 2.0 s, `timer.impedance` 3 s, `timer.cpr` (`aed.cprTimeS` or `aed.initialCprTimeS`), `timer.metronome` 3.0 s, `timer.nsaText` 2 s, `timer.voiceRepeat` `aed.voicePromptIntervalS`. `usable` means cable and pads usable (D3-AED-020); `seriesDone` means the shock series count has reached `aed.shockSeries`. `analysis.start` is the entry action of `aed.analyzing`: `analysisStarted`, voice `voice-analyzing`, `start:timer.analysis`. `cpr.start` is the entry action of `aed.cpr`: reset the series count, `start:timer.cpr`, voice `voice-paused-cpr`, `start:timer.metronome` when the metronome may run (D3-AED-081).

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| AE01 | (entry) | `knob.aed`, switch-on in `aed` | initial CPR not `Off` | `aed.cpr` | `cpr.start` with `aed.initialCprTimeS` | D3-AED-085 |
| AE02 | (entry) | `knob.aed`, switch-on in `aed` | initial CPR `Off`, cable off | `aed.connectCable` | voice `voice-connect-cable`; `start:timer.voiceRepeat` | D3-AED-021 |
| AE03 | (entry) | `knob.aed`, switch-on in `aed` | initial CPR `Off`, cable on, pads off | `aed.applyPads` | voice `voice-apply-pads`; `start:timer.voiceRepeat` | D3-AED-022 |
| AE04 | (entry) | `knob.aed`, switch-on in `aed` | initial CPR `Off`, `usable` | `aed.analyzing` | `analysis.start` | D3-AED-030 |
| AE05 | `aed.connectCable` | `cable.on` | pads off | `aed.applyPads` | voice `voice-apply-pads`; restart `timer.voiceRepeat` | D3-AED-020 |
| AE06 | `aed.connectCable`, `aed.applyPads` | `cable.on`, `pads.on` | `usable` | `aed.analyzing` | `analysis.start` | D3-AED-024 |
| AE07 | `aed.applyPads` | `cable.off` | - | `aed.connectCable` | voice `voice-connect-cable`; restart `timer.voiceRepeat` | D3-AED-020 |
| AE08 | `aed.connectCable`, `aed.applyPads` | `timer.voiceRepeat` | interval not `Off` | same | repeat the voice prompt of the state | D3-AED-023 |
| AE09 | `aed.analyzing`, `aed.nsaMonitor` | `cable.off`, `pads.off` | - | `aed.connectCable` / `aed.applyPads` | stop timers; no `analysisDecided` | D3-AED-025, D3-AED-027 |
| AE10 | `aed.analyzing` | `timer.analysis` | decision `shock` | `aed.shockAdvised` | `analysisDecided { shock }`; voice `voice-shock-advised`; `start:timer.chargeStart` | D3-AED-034, D3-AED-040 |
| AE11 | `aed.analyzing` | `timer.analysis` | decision `noShock`, NSA action `CPR` | `aed.noShock` | `analysisDecided { noShock }`; voice `voice-no-shock`; `start:timer.noShock` | D3-AED-066 |
| AE12 | `aed.analyzing` | `timer.analysis` | decision `noShock`, NSA action `Monitor` | `aed.nsaMonitor` | `analysisDecided { noShock }`; voice `voice-nsa-monitor`; start `timer.nsaText`, `timer.voiceRepeat` | D3-AED-068, D3-AED-069 |
| AE13 | `aed.analyzing` | `press.pauseForCpr` | - | `aed.cpr` | stop `timer.analysis`; no `analysisDecided`; `cpr.start` | D3-AED-037 |
| AE14 | `aed.shockAdvised` | `timer.chargeStart` | - | `aed.charging` | start the charge of 07 to the AED energy; `tone-charging` | D3-AED-041 |
| AE15 | `aed.charging` | `charge.done` (07) | - | `aed.charged` | `tone-charge-done`, Shock key light (07); voice `voice-press-shock`; `start:timer.autoDisarm` | D3-AED-042 |
| AE16 | `aed.shockAdvised`, `aed.charging`, `aed.charged` | `patient.snapshot` | not forced, shared decision gives no shock | `aed.analyzing` | internal disarm (07), no text; `analysis.start` | D3-AED-043, D3-AED-044 |
| AE17 | `aed.charged` | `timer.autoDisarm` | - | `aed.analyzing` | internal disarm (07), no text; `analysis.start` | D3-AED-045 |
| AE18 | `aed.shockAdvised`, `aed.charging`, `aed.charged` | `press.pauseForCpr` | - | `aed.cpr` | internal disarm (07); `cpr.start` | D3-AED-046 |
| AE19 | `aed.shockAdvised`, `aed.charging`, `aed.charged` | `cable.off`, `pads.off` | - | `aed.connectCable` / `aed.applyPads` | internal disarm (07), no text | D3-AED-026 |
| AE20 | `aed.charged` | `press.shock` | impedance ≤ 300 Ω | `aed.shockDelivered` | shock (07): counter +1, `defibrillate`; series count +1; voice `voice-shock-delivered` at +0.3 s; `start:timer.shockDelivered` | D3-AED-048, D3-AED-049 |
| AE21 | `aed.charged` | `press.shock` | impedance > 300 Ω | `aed.impedanceHigh` | internal disarm (07); voice `voice-impedance-high`; `start:timer.impedance` | D3-AED-053 |
| AE22 | `aed.impedanceHigh` | `timer.impedance` | `usable` | `aed.analyzing` | `analysis.start` | D3-AED-053 |
| AE23 | `aed.shockDelivered` | `timer.shockDelivered` | `usable`, not `seriesDone` | `aed.analyzing` | `analysis.start` | D3-AED-050 |
| AE24 | `aed.shockDelivered` | `timer.shockDelivered` | `seriesDone` | `aed.cpr` | `cpr.start` | D3-AED-050, D3-AED-075 |
| AE25 | `aed.shockDelivered`, `aed.noShock`, `aed.nsaMonitor` | `press.pauseForCpr` | - | `aed.cpr` | stop the state timers; `cpr.start` | D3-AED-051, -067, -071 |
| AE26 | `aed.noShock` | `timer.noShock` | - | `aed.cpr` | `cpr.start` | D3-AED-066 |
| AE27 | `aed.nsaMonitor` | `timer.nsaText` | - | same | swap `No Shock Advised!` / `Monitoring`; restart `timer.nsaText` | D3-AED-068 |
| AE28 | `aed.nsaMonitor` | `timer.voiceRepeat` | interval not `Off` | same | voice `voice-nsa-monitor` | D3-AED-069 |
| AE29 | `aed.nsaMonitor` | `patient.snapshot` | shared decision without override gives shock | `aed.analyzing` | `analysis.start` | D3-AED-070 |
| AE30 | `aed.cpr` | `timer.metronome` | metronome may run | same | start the metronome (07); `cprMetronome { on: true, ratio or continuous, patient }` | D3-AED-081, D3-AED-082 |
| AE31 | `aed.cpr` | `timer.cpr`, `press.resumeAnalyzing` | `usable` | `aed.analyzing` | stop the metronome, `cprMetronome { on: false }` if it ran; `analysis.start` | D3-AED-079, D3-AED-080 |
| AE32 | `aed.cpr` | `timer.cpr`, `press.resumeAnalyzing` | not `usable` | `aed.connectCable` / `aed.applyPads` | stop the metronome as AE31; voice of the new state | D3-AED-028, D3-AED-079 |
| AE33 | `aed.shockDelivered`, `aed.noShock`, `aed.impedanceHigh` | state timer | not `usable` | `aed.connectCable` / `aed.applyPads` | voice of the new state | D3-AED-028 |
| AE34 | any `aed.*` | `knob.leave` | - | (AED mode ends) | stop timers, no `analysisDecided`; internal disarm (07); stop the metronome as AE31 | D3-AED-007 |

## Timings

| Item | Value | Source |
| --- | --- | --- |
| Switch-on into AED mode to the AED protocol | 2 s (fast start-up of 03) | MD-5 |
| Electrodes usable to the analysis start | 0 s | D3-AED-024; OQ-2251 |
| Analysis start to decision | 6.0 s | OQ-2250 |
| Decision `shock` to charge start | 2.6 s | OQ-2252 |
| Charge time | charge model of 07 | 07 |
| Charge done to auto disarm | `aed.autoDisarmS`, factory 30 s | - |
| Shock to "Shock delivered." | 0.3 s | - |
| Shock to the end of `aed.shockDelivered` | 1.2 s | OQ-2258 |
| `Impedance Too High, Shock Not Delivered` to re-analysis | 3 s | OQ-2257 |
| Decision `noShock` to the CPR status (NSA action `CPR`) | 2.0 s | OQ-2260 |
| `No Shock Advised!` / `Monitoring` alternation | 2 s each | OQ-2261 |
| NSA monitor voice repetition | `aed.voicePromptIntervalS`, factory 30 s | - |
| CPR status | `aed.cprTimeS`, factory 120 s; countdown step 1 s | - |
| CPR status start to the first metronome beat | 3.0 s | OQ-2259 |
| Metronome rate | 110 /min | - |
| Initial CPR | `aed.initialCprTimeS`, factory `Off` | - |

## Sounds

Tone and voice ids of the README; 12 owns the definitions, statuses, lengths and the voice queue.

| Tone | When in AED mode | Source |
| --- | --- | --- |
| `tone-charging` | from charge start to charge done (charge model of 07) | - |
| `tone-charge-done` | repeating from charge done until shock, auto disarm or internal disarm (07) | - |
| `tone-metronome` | each compression beat of the metronome in `aed.cpr` (07), at the voice volume | - |
| `tone-key` | a soft-key press with an effect | MD-21 |

No tone sounds at the shock, at a decision or at an internal disarm (the running tone stops). No physiological alarm tone sounds in AED mode (D3-AED-100).

### Voice prompts

All silent (`unsure`, MD-20). 12 sets the nominal lengths.

| Id | Prompt | Trigger | Source |
| --- | --- | --- | --- |
| `voice-connect-cable` | "Connect pads cable." | entry into `aed.connectCable`, then every voice prompt interval | OQ-2262 |
| `voice-apply-pads` | "Apply pads." | entry into `aed.applyPads`, then every voice prompt interval | OQ-2262 |
| `voice-analyzing` | "Analyzing now. Do not touch patient." | start of every analysis | - |
| `voice-shock-advised` | "Shock advised. Charging." | decision `shock` | - |
| `voice-press-shock` | "Do not touch patient. Press the shock button." | charge done | - |
| `voice-shock-delivered` | "Shock delivered." | 0.3 s after a delivered shock | - |
| `voice-no-shock` | "No shock advised." | decision `noShock` with NSA action `CPR` | - |
| `voice-paused-cpr` | "Paused. If needed, begin CPR." | start of `aed.cpr` (also initial CPR, OQ-2265) | - |
| `voice-nsa-monitor` | "No shock advised. If needed, press Pause for CPR." | decision `noShock` with NSA action `Monitor`, then every interval | - |
| `voice-impedance-high` | "Impedance too high. Shock not delivered." | entry into `aed.impedanceHigh` | - |
| `voice-ventilate` | ventilation prompt of the metronome (wording unknown) | ventilation pause of a ratio pattern (07) | 07; 12 |

Common sequences (factory profile, `Adu`, shock series 1):

1.  Shockable: (entry) "Analyzing now. Do not touch patient." - (+6.0 s) "Shock advised. Charging." - (+2.6 s) charging tone - (charge done) charge-done tone and "Do not touch patient. Press the shock button." - (Shock) "Shock delivered." - (+1.2 s) "Paused. If needed, begin CPR." - (+3.0 s) metronome for the rest of the 120 s - (end) "Analyzing now. Do not touch patient." with 300 J.
2.  Non-shockable, NSA action `CPR`: "Analyzing now. Do not touch patient." - (+6.0 s) "No shock advised." - (+2.0 s) "Paused. If needed, begin CPR." - metronome - (end) analysis.
3.  Non-shockable, NSA action `Monitor`: "No shock advised. If needed, press Pause for CPR." every 30 s until a shockable rhythm starts a new analysis or `Pause for CPR` is pressed.
4.  No shock within 30 s of charge done: charge-done tone stops, then at once "Analyzing now. Do not touch patient."

## Configuration

Setup profile group `aed` (structure and built-in profiles in 03). All values apply at switch-on; the energy fields keep `energy 1 ≤ energy 2 ≤ energy 3`. The CPR metronome on/off and the CPR modes per category belong to the `cpr` group of 07 (`cpr.metronome`, `cpr.modeAdu`, `cpr.modePed`), the charge tone volume, the contact impedance indicator and `Monitor Para.` to the `manual` group of 07.

| ID | Setup field | On-screen setting | Choices | Factory | Source |
| --- | --- | --- | --- | --- | --- |
| D3-SET-400 | `aed.shockSeries` | `Shock Series` | 1, 2, 3 | 1 | - |
| D3-SET-401 | `aed.energyAdu1` | `Energy 1 (Adu)` | 100, 150, 170, 200, 300, 360 J | 200 J | - |
| D3-SET-402 | `aed.energyAdu2` | `Energy 2 (Adu)` | energy 1 to 360 J (list of MD-10) | 300 J | MD-10 |
| D3-SET-403 | `aed.energyAdu3` | `Energy 3 (Adu)` | energy 2 to 360 J (list of MD-10) | 360 J | MD-10 |
| D3-SET-404 | `aed.energyPed1` | `Energy 1 (Ped)` | 10, 15, 20, 30, 50, 70, 100 J | 50 J | - |
| D3-SET-405 | `aed.energyPed2` | `Energy 2 (Ped)` | energy 1 to 100 J (list of MD-10) | 70 J | MD-10 |
| D3-SET-406 | `aed.energyPed3` | `Energy 3 (Ped)` | energy 2 to 100 J (list of MD-10) | 100 J | MD-10 |
| D3-SET-407 | `aed.autoDisarmS` | `Time to Auto Disarm` | 30, 60, 90, 120 s | 30 s | - |
| D3-SET-408 | `aed.cprTimeS` | `CPR Time` | 30, 60, 90, 120, 150, 180 s | 120 s | - |
| D3-SET-409 | `aed.nsaAction` | `NSA Action` | `monitor`, `cpr` | `cpr` | - |
| D3-SET-410 | `aed.voicePrompts` | `Voice Prompts` | on, off | on | - |
| D3-SET-411 | `aed.voiceVolume` | `Voice Volume` | `high`, `med`, `low` | `high` | - |
| D3-SET-412 | `aed.voicePromptIntervalS` | `Voice Prompt Interval` | `off`, 30, 60, 90, 120, 150, 180 s | 30 s | - |
| D3-SET-413 | `aed.initialCprTimeS` | `Initial CPR Time` | `off`, 30, 60, 90, 120, 150, 180 s | `off` | - |

`Voice Recording` (factory `Off`) is not a profile field: voice recording is not implemented (MD-27, 11).

## Server interface

- Patient facts read: `rhythm` with its shock advisory descriptor and `flags.pulsePresent` (the shared decision, D3-AED-034, -043, -070); attachment `pads` (D3-AED-020). `motion`, `ecgNoise` and `cprInProgress` are not used (D3-AED-036). The pads ECG for `wave1` comes from 04.
- Device actions sent: `analysisStarted` (D3-AED-032), `analysisDecided` (D3-AED-035), `defibrillate { energyJ, synchronized: false, shockNumber }` (D3-AED-048), `cprMetronome` (D3-AED-082, D3-AED-083); `eventMarked` with `generic` by the Event key (01, D3-AED-097).
- Instructor conditions and commands: `therapyCable` with `setTherapyCable` (D3-AED-020); the forced decision `setNextAnalysisOverride` (`shock`, `noShock`, `auto`; consumed by the next decision, D3-AED-034); the armed shock outcome is applied by the server after `defibrillate` (MD-13); the setup field `simulation.padImpedanceOhm` (07) decides D3-AED-053.
- Status view: `mode { name: "aed", therapyMode: "aed" }`, `selectedEnergyJ` = the AED energy of the next shock (D3-AED-061), `shockCount` (07).

## Messages and names defined here

Message keys this chapter triggers (`device.monitorD3.msg.<key>`; 12 holds the catalogue; a text shared with 07 has one key): `connectPadsCable`, `applyPads`, `analyzing` (`Analyzing,`), `doNotTouchPatient`, `shockAdvised`, `chargingTo` (`Charging to {energy} J`), `pressShockButton`, `shockDelivered`, `energyDelivered` (`{energy} J Delivered`), `impedanceTooHigh` (`Impedance Too High, Shock Not Delivered`), `noShockAdvised`, `monitoring`, `paused` (`Paused,`), `ifNeededBeginCpr`. Screen labels: `screen.aed` (`AED`), `screen.shocks` (`Shocks:`), `screen.energy` (`Energy:`). Soft keys: `softkey.pauseForCpr`, `softkey.resumeAnalyzing`, `softkey.highContrast`, `softkey.fullColor`, `softkey.voiceVolume` (accessible name of the icon key). Pictogram ids: `cable`, `pads`, `shock`, `cpr`. AED states: `aed.connectCable`, `aed.applyPads`, `aed.analyzing`, `aed.shockAdvised`, `aed.charging`, `aed.charged`, `aed.shockDelivered`, `aed.impedanceHigh`, `aed.noShock`, `aed.nsaMonitor`, `aed.cpr`. Setup fields: `aed.*` above; referenced from 07: `cpr.metronome`, `cpr.modeAdu`, `cpr.modePed`.

## Not implemented entry points

None of these has a control in AED mode, so no Not Implemented notice is triggered from this chapter (11 lists them): voice recording and its microphone symbol, CPR sensor feedback in the CPR status, external and internal paddles (MD-9), the pads test load (`Disconnect test load`), automatic recordings at charge and shock, and the review of AED and CPR events.
