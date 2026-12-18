# 09 Non-invasive pacing

Conventions as in 06-aed, 07-manual-therapy and 08-sync: exact texts in backticks with their casing, texts marked `derived` follow the casing rule L15-MSG-006 (OQ-149), voice prompts in double quotes, tones by the ids of 12-messages-and-sounds, `P01`... are rows of the [transition table](#transitions). The alarm system is deferred (so there are no HR alarms to disable while pacing). Pacing exists only in Manual mode (L15-AED-060). The mode texts of the pacing line and dialog are `Demand` and `Non-Demand` (capital `D` after the hyphen).

## Settings

| ID | Behaviour |
| --- | --- |
| L15-PAC-001 | Rate 40-170 PPM, default 60 (L15-SET-060). Current 0-200 mA, default 0 (L15-SET-061). Rate is shown as `<n> PPM`, current as `<n> mA`, one space between number and unit. |
| L15-PAC-002 | A RATE up/down press changes the rate by 10 PPM, a CURRENT up/down press the current by 10 mA; values clamp at the limits (40 and 170 PPM, 0 and 200 mA). While the pacing dialog is open (L15-PAC-026) the speed dial changes the shown value by 5 per detent, clockwise = higher. Whether the first press only opens the dialog: L15-PAC-027, OQ-152. |
| L15-PAC-003 | Mode `Demand` (default) or `Non-Demand`, set in OPTIONS / PACING (L15-OPT-002, layout OQ-124; setting L15-SET-062); `Options / Pacing` is in the project backlog (L15-OPT-008; not in 1.0, see `docs/ideas.md`), so the mode is the setup value. The setting is the mode the pacer starts in; the device switches to `Non-Demand` by itself while the ECG source is lost (L15-PAC-015) without changing the setting. |
| L15-PAC-004 | Pulse width 20 ms. Refractory period after a paced or sensed beat: 180-270 ms depending on rate (mapping: OQ-072); only relevant for demand inhibition in the model. The pulse itself is not drawn; the pace marker of L15-PAC-013 stands for it. |

## Operation

| ID | Behaviour |
| --- | --- |
| L15-PAC-010 | PACER with the pacer off (Manual mode, therapy cable connected, pads on the patient) turns pacing on within one frame: PACER LED lit (L15-CTL-020), the pacing dialog opens on `Rate` with header `Demand 60 PPM 0 mA` and value `60 PPM` (L15-PAC-026), sense markers appear on the next sensed QRS (L15-PAC-029), no pulse is delivered at 0 mA. Rate and current start at the setup values (L15-PAC-001). In AED mode PACER requests Manual mode first (L15-AED-060). |
| L15-PAC-011 | Pads not on the patient when PACER is pressed: the pacer turns on at 0 mA as in L15-PAC-010 and the Manual panel `Connect electrodes` (L15-MAN-019) is shown with an alert tone (OQ-153, OQ-159); the current cannot be raised from 0 mA (CURRENT up has no effect) until the pads are on, when the panel closes. |
| L15-PAC-012 | Pads cannot sense ECG while pacing. If channel 1 is `Paddles` when PACER is pressed, channel 1 changes to `II` (label `II x1.0`) and the message `Switching Primary to Lead II` (`derived`) is shown for 3 s. If no ECG leads are attached when PACER is pressed, `Connect ECG Leads` (`derived`) is shown and the pacer starts in `Non-Demand` (the line reads `Non-Demand`) until an ECG source is sensed (L15-PAC-015). |
| L15-PAC-013 | While the current is above 0 the pacer delivers a pulse at every escape interval (L15-PAC-014). Each delivered pulse draws a pace marker on channel 1: a thin vertical line from the baseline upward, about 40 px high (at size `x1.0`; OQ-163), pale green-white, one pixel column wide, whether or not the pulse captures. The PACER LED, otherwise steady, goes dark for about 80 ms at each delivered pulse. |
| L15-PAC-014 | Demand mode: a pulse is inhibited when an intrinsic QRS is sensed within the escape interval (60 / rate s; sensing threshold: OQ-330); the sense marker is drawn, no pace marker is drawn and the LED does not go dark. With the current at 150 mA and an intrinsic rhythm faster than the set rate no pace marker appears and the HR area shows `---`. Non-Demand mode: pulses at the set rate regardless of the rhythm. |
| L15-PAC-015 | ECG source lost during demand pacing (an electrode of the channel 1 lead comes off): the trace drops, and within 0.6 s the mode field changes to `Non-Demand`, the pacer line moves to the upper message row, a second message appears in the lower row (OQ-148), the HR area header changes to `PR (SpO2)` with the pulse rate from SpO2 (`80`, white) and channel 1 shows the dashed baseline (L15-SCR-090) from the sweep position onward. Pulses continue at the set rate and current regardless of the rhythm. When the electrode is reattached the mode field returns to `Demand`, HR returns to the ECG, and the second message goes (OQ-148). `PR (NIBP)` or dashes follow L15-SCR-033. |
| L15-PAC-016 | Capture is patient-side: the server patient model holds a capture threshold (mA). When current >= threshold, each pulse produces a wide paced QRS with T wave (electrical capture) and, if the scenario says so, a palpable pulse/pleth (mechanical capture). Below threshold only the pace marker appears over the intrinsic rhythm. The device sends `pacingChanged { on, rateBpm, currentMa, mode, paused }` to the server on each change of these values. `rateBpm` is always the set rate, also during PAUSE; `paused: true` marks PAUSE and the server derives the effective rate (set rate / 4). The server responds with the resulting rhythm and sets the snapshot flag `pacingCaptured` (true exactly when the pulses capture the heart); the device draws the captured wide QRS with T wave only while `pacingCaptured` is true, otherwise only the pace marker without capture. |
| L15-PAC-017 | While the pacer is on with a current above 0, the HR area shows dashes (L15-SCR-032), also when pulses are inhibited. At 0 mA the HR stays numeric; the dashes start with the next HR update after the current is first raised (OQ-160). The HR bell stays in its normal state. HR alarms are disabled while pacing (deferred). When the ECG source is lost the area shows `PR (SpO2)` and its value instead (L15-PAC-015). After CHARGE stops pacing (L15-PAC-022) the HR number returns within about 1 s. |
| L15-PAC-018 | PAUSE held: the pacer paces at the set rate divided by 4 (rounding OQ-169) and the centre field of the pacer line reads `Paused <n> PPM` (for example `Demand Paused 80 PPM 70 mA`); `<n>` stays the set rate. Releasing PAUSE restores the set rate and the field at once. PAUSE with the pacer off has no effect. The device sends `pacingChanged` with the set rate and `paused: true` (L15-PAC-016). Event `Pacing X Paused`. |
| L15-PAC-019 | Stop: PACER pressed while the pacer is on turns it off: the PACER LED goes dark at once, the dialog and the pacer line are removed (OQ-151), event `Pacing X Stopped`. Reducing the current to 0 does not turn the pacer off (OQ-073); the line then reads `0 mA`. |
| L15-PAC-020 | Pads removed during pacing: the current is reset to 0 mA, the rate is kept, `Pacing Stopped` is shown in the lower message row and the Manual panel `Connect electrodes` (L15-MAN-019) opens, with an alarm tone (OQ-153, OQ-159). The tone (`tone-priority3`) plays once and then every 30 s from the moment the pads came off while the current is 0 mA, whether the pads are on or off again. Reattaching the pads closes the panel and silences only the sequence that is playing; the current stays 0 mA until it is raised. The repeat stops when the current is raised above 0 or the pacer is turned off. |
| L15-PAC-021 | ON pressed (or held) while the pacer is on: the device stays on, `tone-alert` sounds and `Pacing in Progress` (`derived`) is shown for 3 s (L15-PWR-003). SYNC: L15-SYN-002. CPR: L15-PAC-033. |
| L15-PAC-022 | CHARGE while pacing: pacing stops at the press, then the Manual charge starts as in L15-MAN-010. At the press the pacer line and the PACER LED go off, the `Manual Mode` charging panel opens and `Pacing Stopped` appears centred in the lower message row (yellow); the HR number returns within about 1 s; charging to 200 J takes about 5.5 s. If the charge is refused (L15-MAN-011, L15-MAN-017) pacing is still stopped (OQ-159). PACER while charging or charged: disarm, then pacing starts (M16). |
| L15-PAC-023 | Sync and pacing are mutually exclusive (see L15-SYN-002, L15-SYN-012). |
| L15-PAC-024 | VF/VT alarm is suspended while the pacer is on (deferred, L15-ALM-016). |
| L15-PAC-025 | Events: pacing started (current first increased from 0), set (stable 10 s), changed, stopped, paused; text form `Pacing X Started`, `Pacing X Set`, `Pacing X Changed`, `Pacing X Stopped`, `Pacing X Paused` (L15-REP-011); `X` is OQ-333. The Event Summary is in the project backlog (L15-REP-010..015). |

## Display

| ID | Behaviour |
| --- | --- |
| L15-PAC-026 | Pacing dialog (panel of L15-SCR-129, frame and title bar colours of L15-SCR-112): x 164..632, y 157..425; it covers channels 2-3, the status bar, vital column and channel 1 stay visible. Header bar y 157..187 with three yellow fields in the text of the pacer line (L15-PAC-028): mode left from x about 176, rate (or `Paused <n> PPM`) centred at x about 400, current right-aligned at x about 625. Body: label `Rate` or `Current` centred, y 238..255, dark text; below it a white value box x 281..522, y 260..322 holding a blue box (list highlight colour of L15-SCR-112) that is as wide as its text, with the value in white bold digits (`60 PPM`, `0 mA`, `150 mA`). Body colour: OQ-144. |
| L15-PAC-027 | Dialog behaviour: the dialog opens on `Rate` (L15-PAC-010). RATE up/down steps the rate by 10 and the header field and the value box change in the same frame (`60 PPM` -> `70 PPM` -> `80 PPM`). The first CURRENT press switches the label to `Current` and shows `0 mA`; each following press steps by 10 mA (`10 mA`, `20 mA`, `30 mA`); whether that first press already steps is OQ-152. RATE switches the label back to `Rate`. The new rate or current applies to the next pulse. The dialog closes to the pacer line after 30 s without input and on HOME SCREEN, a speed dial press, OPTIONS, EVENT, LEAD, SIZE and 12-LEAD (OQ-150); the pressed key's menu then opens (OPTIONS: the `Options` menu, EVENT: the `Not Implemented` panel of L15-OPT-008, LEAD: the lead menu, SIZE: the `Size` menu); 12-LEAD closes the dialog and then starts the 12-lead as on the pacer line (X16). PRINT while the dialog is open has no effect and the dialog stays open (L15-OPT-008). |
| L15-PAC-028 | Pacer line: while the pacer is on and the dialog is closed, one message row (L15-SCR-020, x 164..632) shows three yellow fields: the mode `Demand` or `Non-Demand` at the left, `<n> PPM` (or `Paused <n> PPM`) in the centre, `<n> mA` at the right, for example `Demand 60 PPM 0 mA`. It is the only item in the lower row; when another message is shown the line takes the upper row and the message the lower row. It is removed when pacing stops (L15-PAC-019, L15-PAC-022). |
| L15-PAC-029 | Sense marker: a short horizontal bar about 8 px wide, white-green, centred on the R peak, drawn for each QRS sensed on channel 1 as soon as the pacer is on (also at 0 mA) while channel 1 shows an ECG source; it scrolls with the trace. It differs from the down-pointing triangle of Sync mode (L15-SYN-003). Placement follows the server beat events (L15-ECG-007); sensing does not depend on ECG size and T-wave height. |
| L15-PAC-030 | PACER with the therapy cable not connected or faulty: the pacer does not turn on and the PACER LED stays off; the panel `Connect cable` (L15-MAN-017, without `Cannot Charge`) is shown with `tone-alert`, and closes when the cable is connected (OQ-134). |
| L15-PAC-031 | SIZE with the pacing dialog open: the dialog disappears (about 0.2 s) and the `Size` menu opens (L15-ECG-003) with the pacer line staying in the lower row; the sense markers follow the new size. Pacing is not interrupted by the menu. |
| L15-PAC-032 | LEAD while the pacer is on: the lead menu opens (L15-ECG-002); `Paddles` is not selectable (OQ-161). |
| L15-PAC-033 | CPR while the pacer is on is refused with `tone-alert` and `Pacing in Progress` (OQ-162); the metronome state does not change. |
| L15-PAC-034 | Message rows while pacing: the pacer line alone uses the lower row; with one other message the line is in the upper row (for example the lead-off message of L15-PAC-015 or `Pacing Stopped`). With more items the precedence of L15-MSG-003 applies (OQ-110, OQ-159). |
| L15-PAC-035 | Pacing has no sound of its own: no pulse click, no PACER tone and no beep at changes of rate, current or mode (OQ-153). The QRS beep of L15-ECG-008 continues if QRS volume is above 0. `tone-alert` accompanies the refusals of L15-PAC-021, L15-PAC-030 and L15-PAC-033; the electrodes-off alarm of L15-PAC-020 uses `tone-priority3`. |

## Texts

| Text                                  | Where                                       | Source |
| ------------------------------------- | ------------------------------------------- | ------ |
| `Demand`, `Non-Demand`                | mode field of header and pacer line         | -      |
| `<n> PPM`                             | rate field                                  | -      |
| `Paused <n> PPM`                      | rate field while PAUSE is held              | -      |
| `<n> mA`                              | current field                               | -      |
| `Rate`, `Current`                     | dialog label                                | -      |
| `Pacing Stopped`                      | lower message row after CHARGE              | -      |
| `PR (SpO2)`                           | HR area header when ECG is lost             | -      |
| `Pacing in Progress`                  | refusal of ON, SYNC, CPR (`derived`)        | OQ-149 |
| `Switching Primary to Lead II`        | PACER with channel 1 on `Paddles` (derived) | OQ-149 |
| `Connect ECG Leads`                   | PACER with no ECG source (`derived`)        | OQ-149 |
| `Connect electrodes`, `Connect cable` | Manual panels                               | -      |

## Control matrix

ON: pressed or held it never turns the device off while the pacer is on (`tone-alert`, `Pacing in Progress`, L15-PAC-021). ALARMS: no effect in every state (alarm system deferred). RATE, CURRENT and PAUSE have no effect while the pacer is off. Manual states with the pacer off are in 07-manual-therapy.

| State | ON | ENERGY SELECT | CHARGE | SHOCK | ANALYZE | CPR | SYNC | LEAD | SIZE | ALARMS | OPTIONS | EVENT | HOME SCREEN | PACER | RATE | CURRENT | PAUSE | Speed dial rotate | Speed dial press | Pads on | Pads off | Cable off | ECG lead off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `pacing.dialog` (rate or current, pacer on) | refused | energy dialog (OQ-171) | stops pacing, charges (P20) | no effect | AED mode, pacing off (OQ-171) | refused (OQ-162) | refused (L15-SYN-002) | closes dialog, lead menu (L15-PAC-032) | closes dialog, Size menu (P10) | no effect | closes dialog, `Options` menu | closes dialog, `Not Implemented` panel (L15-OPT-008) | closes dialog (OQ-150) | pacing off (P19) | step rate (P06) | step current (P07, P08) | pause (P13) | value +-5 (P09) | closes dialog (OQ-150) | as pads on (P23) | current 0, `Connect electrodes` (P22) | current 0, `Connect cable` (P27, OQ-171) | Non-Demand (P15) |
| `pacing.on` (dialog closed, demand or non-demand) | refused | energy dialog (OQ-171) | stops pacing, charges (P20) | no effect | AED mode, pacing off (OQ-171) | refused (OQ-162) | refused (L15-SYN-002) | lead menu (L15-PAC-032) | ECG size menu | no effect | Options menu | `Not Implemented` panel (L15-OPT-008) | closes menus | pacing off (P19) | opens dialog (P12) | opens dialog (P12) | pause (P13) | home navigation | opens outlined area menu | as pads on (P23) | current 0, `Connect electrodes` (P22) | current 0, `Connect cable` (P27, OQ-171) | Non-Demand (P15) |
| `pacing.on`, PAUSE held | refused | energy dialog (OQ-171) | stops pacing, charges (P20) | no effect | AED mode, pacing off (OQ-171) | refused (OQ-162) | refused (L15-SYN-002) | lead menu | ECG size menu | no effect | Options menu | `Not Implemented` panel (L15-OPT-008) | closes menus | pacing off (P19) | step rate; stays paused | step current; stays paused | release resumes (P14) | as `pacing.on` | as `pacing.on` | as `pacing.on` | as `pacing.on` | as `pacing.on` | as `pacing.on` |
| `pacing.noElectrodes` (pads off, current 0) | refused | energy dialog (OQ-171) | stops pacing, `Connect electrodes` | no effect | AED mode, pacing off (OQ-171) | refused (OQ-162) | refused (L15-SYN-002) | lead menu | ECG size menu | no effect | Options menu | `Not Implemented` panel (L15-OPT-008) | closes menus | pacing off (P19) | step rate | no effect | pause (P13) | home navigation | opens outlined area menu | panel closes (P23) | no effect | current 0, `Connect cable` (P27, OQ-171) | Non-Demand (P15) |
| `pacing.menu` (Size, Lead or Options menu or the `Not Implemented` panel open) | refused | energy dialog (OQ-171) | stops pacing, charges (P20) | no effect | AED mode, pacing off (OQ-171) | refused (OQ-162) | refused (L15-SYN-002) | next lead (L15-ECG-002) | next size (L15-ECG-003) | no effect | Options menu | `Not Implemented` panel (L15-OPT-008) | closes menu | pacing off (P19) | opens dialog (menu closes) | opens dialog (menu closes) | pause (P13) | moves highlight | selects entry | as `pacing.on` | as `pacing.on` | as `pacing.on` | as `pacing.on` |

With the dialog open EVENT SUMMARY acts as EVENT (closes the dialog, `Not Implemented` panel) and TRANSMIT closes the dialog and opens the `Transmit` menu (TX01, OQ-334); PRINT has no effect (L15-OPT-008). On cable loss the pacer stays on at 0 mA in `pacing.noElectrodes` (P27, OQ-171).

## Transitions

`pulse` = an escape interval ends (60 / effective rate s). `qrs` = a QRS of the server rhythm sensed on channel 1 (L15-ECG-007). Every row that changes rate, current, mode, PAUSE or the on/off state sends `pacingChanged` (L15-PAC-016).

| # | From | Event | Guard | To | Actions |
| --- | --- | --- | --- | --- | --- |
| P01 | Manual state, pacer off | PACER | cable on, pads on | `pacing.dialog` (rate) | PACER LED lit; dialog with header `Demand 60 PPM 0 mA`, label `Rate`, value `60 PPM`; sense markers from the next `qrs`; channel 1 `Paddles` -> `II` with `Switching Primary to Lead II` (3 s); no ECG: `Connect ECG Leads`, `Non-Demand` |
| P02 | Manual state, pacer off | PACER | cable off or faulty | unchanged (`manual.connectCable`) | `tone-alert`; panel `Connect cable` without `Cannot Charge`; PACER LED stays off |
| P03 | Manual state, pacer off | PACER | cable on, pads off | `pacing.noElectrodes` | as P01 but the panel `Connect electrodes` (L15-MAN-019) replaces the dialog; `tone-alert` (OQ-159) |
| P04 | AED state | PACER | - | Manual mode | as L15-AED-060 (A29, A30); PACER's own action is not performed |
| P05 | `manual.charging`, `manual.charged` | PACER | - | `manual.disarming` + `pacing.dialog` | as M16: disarm (07), then P01 |
| P06 | `pacing.dialog` | RATE up / down | - | same | label `Rate`; rate +-10 clamped 40..170; header centre and value box in the same frame; next pulse at the new rate; log `Pacing X Changed` |
| P07 | `pacing.dialog` (current) | CURRENT up / down | label already `Current` | same | current +-10 clamped 0..200; header right field and value box in the same frame; `Pacing X Started` when raised from 0 mA, `Pacing X Changed` otherwise |
| P08 | `pacing.dialog` (rate) | CURRENT up / down | - | `pacing.dialog` (current) | label `Current`, value box `<n> mA`; first press does not step (OQ-152) |
| P09 | `pacing.dialog` | speed dial rotate | - | same | shown value +-5 per detent, clamped |
| P10 | `pacing.dialog` | SIZE | - | `pacing.menu` (Size) | dialog removed within 0.2 s; `Size` menu opens; pacer line in the lower row |
| P11 | `pacing.dialog` | 30 s without input, HOME SCREEN, speed dial press, OPTIONS, EVENT, LEAD, 12-LEAD | - | `pacing.on` | dialog closes; pacer line stays; the pressed key's menu opens (`Options` menu, `Not Implemented` panel, lead menu); 12-LEAD closes the dialog and then starts the 12-lead as on the pacer line (X16); SIZE: P10 (OQ-150) |
| P12 | `pacing.on`, `pacing.menu` | RATE or CURRENT | - | `pacing.dialog` | dialog opens on the pressed parameter at its current value; menu closes (OQ-152) |
| P13 | `pacing.dialog`, `pacing.on` | PAUSE pressed | pacer on | same, paused | effective rate = rate / 4; rate field `Paused <n> PPM`; log `Pacing X Paused` |
| P14 | paused | PAUSE released | - | same, not paused | set rate at once; rate field `<n> PPM` |
| P15 | `pacing.dialog`, `pacing.on` | ECG source lost on channel 1 | mode setting `Demand` | same, `Non-Demand` | within 0.6 s: mode field `Non-Demand`; line to the upper row, second message in the lower row (OQ-148); HR `PR (SpO2)`; channel 1 dashed; pulses continue regardless of rhythm |
| P16 | `Non-Demand` after P15 | ECG source sensed again | - | same, `Demand` | mode field `Demand`; second message removed; HR from ECG |
| P17 | pacer on, current > 0 | `pulse` | demand, no `qrs` within the escape interval, or non-demand | same | pace marker; PACER LED dark 80 ms; capture if current >= threshold (wide QRS, T wave) |
| P18 | pacer on, demand | `qrs` | within the escape interval | same | pulse inhibited; sense marker only; escape interval restarts |
| P19 | any pacer-on state | PACER | - | Manual idle state, pacer off | PACER LED dark; dialog and pacer line removed; log `Pacing X Stopped` (OQ-151) |
| P20 | any pacer-on state | CHARGE | - | pacer off, then M05, M06 or M07 of 07 | pacer line and LED off; lower row `Pacing Stopped`; `Manual Mode` charging panel; HR number within 1 s; charge about 5.5 s at 200 J |
| P21 | any pacer-on state | ON pressed or held | - | same | `tone-alert`; `Pacing in Progress` for 3 s; device stays on |
| P22 | any pacer-on state | pads off | - | `pacing.noElectrodes` | current 0 mA; `Pacing Stopped` in the lower row; panel `Connect electrodes`; alarm tone `tone-priority3` (OQ-153), repeated every 30 s from now while the current is 0 |
| P23 | `pacing.noElectrodes` | pads on | - | `pacing.on` | the playing tone is silenced; panel closes; current stays 0; the alarm tone keeps repeating every 30 s from pads off while the current is 0 |
| P24 | any pacer-on state | SYNC | - | same | refused, `tone-alert`, `Pacing in Progress` (L15-SYN-002, S03) |
| P25 | any pacer-on state | CPR | - | same | refused, `tone-alert`, `Pacing in Progress` (OQ-162) |
| P26 | any pacer-on state | ANALYZE | - | AED mode, pacer off | pacing stops (`Pacing Stopped`); as L15-AED-001 (OQ-171) |
| P27 | any pacer-on state | cable off | - | `pacing.noElectrodes` | as P22 with panel `Connect cable` (OQ-171); the pacer stays on at 0 mA |
| P28 | Manual state, Sync on | PACER | - | `pacing.dialog`, Sync off | as S15 and P01 |

## Timings

| Item | Value | Source |
| --- | --- | --- |
| PACER press to dialog | within one frame (about 0.1 s) | - |
| Value change per RATE / CURRENT press | same frame | - |
| Speed dial step in the pacing dialog | 5 | - |
| Dialog open without input | 30 s (OQ-150) | - |
| SIZE press to dialog gone | about 0.2 s | - |
| Pulse width | 20 ms | - |
| PACER LED dark per pulse | 80 ms | - |
| Pace marker height | about 40 px | - |
| Sense marker width | about 8 px | - |
| ECG source lost to `Non-Demand` and `PR (SpO2)` | within 0.6 s | - |
| PAUSE effective rate | set rate / 4 | - |
| CHARGE press to pacer line gone and `Pacing Stopped` | same frame | - |
| HR number back after CHARGE | about 1 s | - |
| Charge to 200 J | about 5.5 s (L15-MAN-012 uses 5.7 s) | - |
| Alarm repeat while the current is 0 | 30 s from pads off, pads on or off again | - |
| `Pacing in Progress` | 3 s (default timed message) | L15-MSG-002 |
| Pacing menu timeout | 30 s fixed | L15-SCR-052 |

## Sounds

Pacing adds no tone or voice of its own (OQ-153).

| Id | Sound | Duration / repeat | Trigger |
| --- | --- | --- | --- |
| `tone-alert` | defined in 12-messages-and-sounds | once | P02, P03, P21, P24, P25 |
| `tone-priority3` | defined in 12-messages-and-sounds (working choice, OQ-153) | once, then every 30 s from pads off while the current is 0 | P22, P23, P27 |
| `tone-qrs` | defined in 12-messages-and-sounds | per QRS when QRS volume > 0 | L15-ECG-008 |
