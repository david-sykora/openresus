# 07 Manual defibrillation and CPR metronome

Conventions: exact screen texts are in backticks with their casing, voice prompts in double quotes, tones by the ids of 12-messages-and-sounds (see [Sounds](#sounds)). `MA01`... and `CP01`... are rows of the [transition tables](#transitions). Coordinates are on the 640x480 screen. "Dark palette (setup value `inverted`)" is the default of every built-in profile, "light palette (setup value `default`)" the other one. The therapy panel is shared with AED mode: its geometry and colours are owned by 06-aed (C3-AED-011..C3-AED-025) inside the screen grid of 02-screen (C3-SCR-006); this file owns its Manual variant, the CPR timer, the reminder and the CPR metronome. Synchronisation is in 08-sync, pacing in 09-pacing, the access-code prompt and the setup profile in 03-power-and-setup, the Not Implemented notice in 11-not-implemented. The alarm system is deferred. Context names in this file are descriptive; the names in the code can differ ([13-statechart](13-statechart.md#how-the-statechart-maps-to-the-code)).

## Entering Manual mode

| ID | Behaviour |
| --- | --- |
| C3-MAN-001 | The Manual key (`button_manual`) in monitoring mode, AED mode or pacer mode switches to Manual mode: the Manual variant of the therapy panel replaces the lower half of the screen (C3-MAN-005), and an open main menu, parameter or curve context menu or softkey context menu closes. Coming from AED mode, 06-aed decides what happens to a running analysis or charge (C3-AED-070, C3-AED-073). With the pacer active the prompt `Switch off pacer?` of 09-pacing comes first (C3-PAC-068); with the manual-mode authorisation enabled the access-code prompt follows, after the pacer prompt if there is one (C3-MAN-056, C3-PWR-085, OQ-558). |
| C3-MAN-002 | The Manual key while the device is off switches it on directly into Manual mode with the shortened start-up of 03-power-and-setup (C3-PWR-002). Every switch-on starts a new mission: shock counter, mode clock and CPR timer start from zero, the first energy is the Auto Energy level and the setup profile applies (C3-MAN-020, C3-MAN-045, C3-MAN-046, C3-MAN-049). Of the therapy keys only Manual and AED switch the device on; Charge and Shock do not. |
| C3-MAN-003 | The Charge key (`button_charge`) in monitoring, AED or pacer mode selects Manual mode exactly like the Manual key (same authorisation and pacer prompts) and does not start a charge; a further Charge press in Manual mode charges (C3-MAN-028). No hint text is shown (OQ-680). |
| C3-MAN-004 | The switch to Manual mode is not instantaneous: the previous screen stays until the panel is drawn about 1-2 s after the key press (working value 1.5 s, state `manual.entering`). Key presses during the switch are ignored except the On key (OQ-681). |
| C3-MAN-055 | Re-entering Manual mode within a mission keeps the selected energy (C3-MAN-020) and the sync mode (C3-SYN-015); the jog dial is assigned to the energy again at every entry (C3-MAN-021). |
| C3-MAN-056 | With setup `Authorisation` ► `Man. Defib.` enabled (C3-SET-120, factory disabled), every request for Manual mode (Manual key, Charge key, switch-on with the Manual key) first shows the access-code prompt `Enter code: _ _ _ _` of 03-power-and-setup (C3-PWR-081, C3-PWR-082). Manual mode opens only after the correct `MAN. DEFIB.` code; `Cancel` keeps the previous mode; the unlock scope is the one of 03. With the factory setting no code is asked. |
| C3-MAN-058 | Events: `Defibrillator activated (Man.)` when Manual mode is entered, `Defibrillator deactivated` when it is left. |

## Therapy panel, Manual variant

| ID | Behaviour |
| --- | --- |
| C3-MAN-005 | Panel area and divider as in the AED variant: x 0..639, y 264..479, opaque (C3-AED-011), with the divider at y 406 between the upper panel part and the instruction line (C3-AED-020); the softkey label row is part of the panel (C3-MAN-015). Above it stay the status/alarm line, the parameter area and the upper curve fields of the fixed monitoring view (02-screen, C3-SCR-006). |
| C3-MAN-060 | Channel 1 (upper curve field) shows the therapy-electrode ECG and cannot be configured in Manual mode: `DEauto` from the pads when they give a valid ECG, otherwise `IIauto` from the 4-lead ECG cable; the source switches only when a valid signal is present (not on plugging) and `DE` is preferred. Gain 10 mm/mV, automatic amplitude control off. Lead rendering, QRS detection and QRS markers belong to 04-monitoring (C3-ECG-008); their use for synchronisation is C3-SYN-008. |
| C3-MAN-006 | Title, two bold lines at the top left in the positions of C3-AED-012: `Defibrillator` and `Manual`. |
| C3-MAN-007 | Metronome line under the title in the position of C3-AED-013: `Metronome: off` (lower-case `off`) while the metronome is off, otherwise `Metronome: <mode>` with the menu text of the running mode, for example `Metronome: Adult 30:2`, `Metronome: Child 30:2`, `Metronome: Adult cont.`. The text keeps the mode name while the metronome pauses (C3-CPR-022). |
| C3-MAN-008 | Sync indicator under the metronome line: two boxes `ASYNC` (x about 13..82) and `SYNC` (x about 88..157), y about 368..384, capitals about 10 px high; in Auto Sync mode the caption `Auto Sync.` is centred under both boxes (y about 392..403). Which box is filled is specified in C3-SYN-006. |
| C3-MAN-009 | Energy box with the geometry, digits and looks of C3-AED-014, showing the selected energy (`200` + `J`): highlighted while the jog dial is assigned to the energy (C3-MAN-021), plain after the jog press. It always shows the selected energy, also while charging and ready; there is no running stored-energy value. |
| C3-MAN-010 | Impedance indicator as in C3-AED-015: boxes `LOW`, `OK`, `HIGH` with the caption `Impedance`; the current class is filled, the other two are outlined in the text colour. Pads on the patient: `OK`; pads plugged into the device but not on the patient: `HIGH`; no pads plugged into the device: no box filled. `LOW` has no trigger in this version (OQ-660). |
| C3-MAN-011 | Charge bar as in C3-AED-016. Empty when not charged; fills linearly from the bottom during charging (C3-MAN-029); full at ready; empties at once at the shock or at an internal discharge. |
| C3-MAN-012 | Pie chart as in C3-AED-017 (centre (485, 330), radius 55 px, outline in the text colour), interior in the panel colour. Before the CPR timer has started only the outline is drawn. While it runs, a radius line at 12 o'clock and a filled sector clockwise from 12 o'clock show the elapsed fraction of the CPR interval (setup `Algorithm` ► `Interval`, C3-SET-104, factory 2 min; `00:35` = 105°); at and beyond the interval the disc is completely filled while the timer counts on. Shown only while setup `CPR cycle` (C3-SET-105, factory enabled) is on; otherwise the area stays empty. |
| C3-MAN-013 | Counter column as in C3-AED-018, three rows: the mode clock `mm:ss ⧗` (C3-MAN-049), the shock counter `n ⚡` (`0 ⚡` before the first shock, C3-MAN-045) and the CPR timer `mm:ss ◔` (C3-MAN-046). Times use `mm:ss`, from 60 min `hh:mm:ss` (for example `01:06:08`). The CPR timer symbol is a small pie (OQ-668). |
| C3-MAN-014 | Instruction line as in C3-AED-021: one bold line in the text class of the message line, centred at x 320 in y 407..454; a new text replaces the old one without animation. While the jog dial is assigned to the energy, the jog-dial icon `◉` (circle about 30 px with a dot) stands about 10 px left of the text, icon and text centred together; it is not drawn with `Ready for shock` and not after the jog press. Texts and their priority: C3-MAN-062. |
| C3-MAN-015 | Softkey labels in positions 1-7 as in C3-AED-024 (slots of C3-SCR-041, cap 11 px at y 462..472, regular weight, text colour). Idle: `Metronome`, `Sync`, `100`, `200`, empty, `Connect`, `Cont.CPR`. While charging, ready, during a shock hold and during an abort, position 7 shows `Cancel` and the other positions stay. |
| C3-MAN-016 | Physiological alarms are neither shown nor stored in Manual mode. With the alarm system deferred the parameter fields keep the alarm-off look (crossed bell with the limits printed) and the technical information texts of 05-alarms stay as specified there. |
| C3-MAN-059 | Panel colours are those of the AED panel (C3-AED-025). Dark palette (setup value `inverted`, built-in default): panel `#E87B6E`; text and outlines `#000000`; filled boxes, pie sector and charge-bar fill `#0D1115` with the content of filled boxes in the panel colour. Light palette (setup value `default`): panel `#C50000`; text, outlines and pie sector white; filled boxes white with `#C50000` content. Unfilled sync and impedance boxes are outlined in the text colour with their text in the text colour (C3-AED-015). Holding Monitor 3 s switches the palette at run time (02-screen). |

## Energy selection

| ID | Behaviour |
| --- | --- |
| C3-MAN-017 | Selectable energies (J): 2, 3, 4, 5, 10, 15, 20, 25, ... 195, 200 (5 J steps from 5 J; 43 levels). Maximum 200 J. |
| C3-MAN-018 | Paediatric therapy electrodes are not simulated: the device always behaves as with adult pads. Not modelled: automatic detection of child pads, energy limit 100 J, softkeys `50`/`100` instead of `100`/`200`, Auto Energy `Child` (factory 50 J) (OQ-688). |
| C3-MAN-019 | The softkeys `100` (position 3) and `200` (position 4) set that energy at once; the energy box shows it immediately. |
| C3-MAN-020 | Energy at the first Manual entry of a mission: setup `Auto energy man.` ► `Adult` (C3-SET-080, factory 200 J). An energy selected later in the mission is kept for every further entry (C3-PWR-071); the AED energy (C3-AED-064) is separate and does not change it. With `Auto energy man.` set to `Off` the first energy is 2 J (OQ-687). |
| C3-MAN-021 | At every Manual entry the jog dial is assigned to the energy: energy box highlighted, `◉` before the instruction. Each detent steps one level of C3-MAN-017, clockwise = higher, anticlockwise = lower, and stops at 2 J and at 200 J (no wrap) (OQ-684); the box changes immediately. |
| C3-MAN-022 | A jog press while the jog dial is assigned to the energy confirms it: box plain, `◉` removed. Afterwards rotation highlights parameter and curve fields and a press opens the context menu of the highlighted field as in monitoring mode (04-monitoring, 02-screen); a press with no field highlighted has no effect. The energy can then only be changed with `100`/`200` or after the Manual key (C3-MAN-023). |
| C3-MAN-023 | The Manual key in Manual mode assigns the jog dial to the energy again (box highlighted, `◉` shown), removes a field highlight and closes an open parameter or curve context menu; the energy is unchanged. While charging, ready, holding or aborting it has no effect. |
| C3-MAN-024 | `100` or `200` pressed while the jog dial is confirmed sets the energy and also assigns the jog dial to the energy again (OQ-685). |
| C3-MAN-025 | Every energy change is logged as `Energy selection <n> J` (protocol text, for example `Energy selection 150 J`), once per jog detent or softkey press (OQ-696). |
| C3-MAN-026 | Charging needs no jog confirmation: Charge charges the energy shown, with the jog dial assigned or confirmed. Charge and shock do not change the jog assignment (OQ-685). |
| C3-MAN-027 | Energy change while charging or ready: `100`/`200` discharge internally as `Cancel` (C3-MAN-037, including the CPR timer restart) and then select the new energy; there is no automatic recharge. Jog rotation while charging with the jog dial assigned does the same with a one-level step. In ready state (no `◉`) jog rotation has no effect on the energy (OQ-686). (L15-MAN-005 analogy) |

## Charging and ready

| ID | Behaviour |
| --- | --- |
| C3-MAN-028 | Charge in Manual idle with pads plugged into the device (on or off the patient): charging starts at once. The instruction line shows `Charging` (with `◉` while the jog dial is assigned) and replaces a reminder or temporary text; position 7 changes to `Cancel`; the charge bar fills linearly from the bottom; the energy box keeps the selected energy. An open softkey context menu stays open. |
| C3-MAN-029 | Charge time model: t(E) = 0.5 s + 4.8 s × E / 200 J (2 J about 0.55 s, 50 J 1.7 s, 100 J 2.9 s, 200 J 5.3 s), the same model as in AED mode (OQ-689). A longer first charge after switch-on is not modelled. |
| C3-MAN-030 | Charging is silent with the factory setting. With setup `Charging tone` ► `Man. Defib.` enabled (C3-SET-096, factory disabled) the device plays `tone-charging`: a continuous tone that rises with the charge progress from about 495 Hz at about 190 Hz/s (about 1500 Hz at the end of a 200 J charge; tone table of 12, OQ-784); it ends at ready and is cut at a discharge. |
| C3-MAN-031 | Ready: when the charge completes, the instruction line shows `Ready for shock` without `◉`, the bar is full, position 7 stays `Cancel`, and `tone-ready` sounds: a continuous tone of about 1378 Hz (octave component about 2756 Hz) until the shock or an internal discharge. Nothing flashes in the panel. The 30 s discharge timer starts (C3-MAN-038). |
| C3-MAN-032 | Charge while charging or ready: no effect (OQ-690). (L15-MAN-015 analogy) |
| C3-MAN-033 | Charge starts the CPR timer at `00:00` if it is not running; a running CPR timer is not restarted by Charge. |
| C3-MAN-035 | Charge refusals: with no pads plugged into the device (instructor condition "therapy cable" off) Charge does nothing; the instruction line keeps `Connect therapy electrodes` (C3-MAN-063) and no tone sounds (OQ-691). Pads plugged in but not on the patient: charging is allowed, the impedance shows `HIGH` and the shock is aborted (C3-MAN-040) (OQ-698). A refusal because of overheating does not occur (no instructor condition). |
| C3-MAN-036 | With the therapy module battery at its low level and mains off (03-power-and-setup) the charge time is multiplied by 1.3 (OQ-692). (L15-MAN-013 analogy) |

## Shock, internal discharge, after the shock

| ID | Behaviour |
| --- | --- |
| C3-MAN-037 | `Cancel` (position 7) while charging, ready, holding or aborting: internal discharge at once; `tone-charging` or `tone-ready` stops; the bar empties; the instruction line returns to the idle text (C3-MAN-062); position 7 shows `Cont.CPR`; the CPR timer restarts at `00:00` (shock aborted by the user); a paused metronome resumes (C3-CPR-015). No message, no tone. |
| C3-MAN-038 | Without a shock the device discharges internally 30 s after reaching ready, also while Shock is held in Sync or Auto Sync mode; the effects are those of C3-MAN-037, including the CPR timer restart. No event text is written for this discharge or for `Cancel` (OQ-707). |
| C3-MAN-039 | Further internal discharges while charging, ready, holding or aborting (OQ-693): leaving Manual mode (AED, Analyse, Monitor or Pacer key) and switching off discharge without a message and leave the CPR timer running (as C3-AED-073); unplugging the pads from the device (`patient.cableOff`) discharges as C3-MAN-037 (technical abort, CPR timer restart) and then shows `Connect therapy electrodes`. Pads taken off the patient do not discharge: the impedance shows `HIGH` and a following Shock is aborted (C3-MAN-040). |
| C3-MAN-040 | Shock pressed in ready while the impedance is `HIGH` or `LOW` (outside > 15 Ω to ≤ 600 Ω): no energy reaches the patient; 0.5 s after the press the device discharges internally (`tone-ready` stops, bar empty, position 7 `Cont.CPR`); the instruction line shows `Shock aborted` for 3 s, then the idle text (OQ-694); no `defibrillate` action, the shock counter is unchanged; event `No shock <n> J (<n> J), <n> Ohm (<text>)` with the simulated impedance of OQ-672; the CPR timer restarts (shock aborted); a paused metronome resumes. |
| C3-MAN-041 | Shock (`button_shock`) pressed in ready in Async mode with impedance `OK`: the key must be held; the energy is delivered 0.2 s after the press if the key is still held, and a release within 0.2 s delivers nothing and leaves the device ready (OQ-695, same model as C3-AED-049). At delivery: action `defibrillate` with `synchronized: false` (C3-MAN-064); `tone-ready` stops; the bar empties; the shock counter +1; the CPR timer restarts at `00:00` (pie: outline and radius line); position 7 back to `Cont.CPR`; the instruction line shows `Shock performed - Perform CPR` (with `◉` while the jog dial is assigned) for 2.4 s, then the idle text; a paused metronome resumes. No screen dimming or blanking, no tone, no voice. Event `Shock <n> J (<n> J), <n> Ohm (<text>); sync mode selected: <text>, applied:<text>` with `Async` and `Async` and the simulated impedance of OQ-672 (75 Ohm). |
| C3-MAN-042 | Shock pressed when not ready (entering, idle, charging, during a temporary text): no effect, no tone. (L15-MAN-022 analogy) |
| C3-MAN-043 | After a shock the selected energy stays; Manual mode has no energy protocol. |
| C3-MAN-044 | The effect of the shock on the patient is decided by the server (scenario rules); the device only shows the resulting rhythm. (L15-MAN-025 analogy) |
| C3-MAN-045 | The shock counter `n ⚡` counts every delivered shock of the mission (AED and Manual together); mode changes do not reset it; it starts at `0` at every switch-on. |
| C3-MAN-064 | Device action at every delivered shock (Async, Sync, Auto Sync): `defibrillate { energyJ, synchronized, shockNumber }` with `energyJ` = the selected energy, `synchronized` = `true` only when the shock was released on a detected QRS (C3-SYN-012), `shockNumber` = the shock counter after the shock. Aborted shocks and internal discharges send nothing. (protocol `device-action.ts`) |

## CPR timer, reminder, mode clock

| ID | Behaviour |
| --- | --- |
| C3-MAN-046 | CPR timer (counter row 3 and the pie): one timer per mission, shared with AED mode (C3-AED-054). It starts at `00:00`, when it is not running, with the Analyse key, the start of an automatic analysis (C3-AED-054), Charge, `Cont.CPR` (C3-MAN-047) or the AED `Cancel` in an idle state (C3-AED-078, OQ-673); it restarts at `00:00` on `Cancel`, on `Cont.CPR`, after a negative analysis result (AED), after a delivered shock and after an aborted shock (30 s timeout, user, technical). It runs on in the background in every mode and stops only at switch-off. Before its first start it shows `00:00` with the bare pie outline (OQ-697). |
| C3-MAN-047 | `Cont.CPR` (position 7 when not charging, ready, holding or aborting) restarts the CPR timer at `00:00` (pie with the radius line only) and starts it if it was not running (OQ-697); it removes a reminder. No other effect. |
| C3-MAN-048 | Reminder: with setup `Reminder Man.` ► `Analyse` enabled (C3-SET-082, factory enabled), each time the CPR timer reaches a whole multiple of the CPR interval (C3-SET-104, factory 2 min) while Manual mode is idle, the instruction line shows `Assess heart rhythm` (with `◉` while the jog dial is assigned) and the voice "Assess heart rhythm." (`voice-assess-heart-rhythm`, 12, C3-SND-011) is spoken once. The text stays until any key, softkey or jog action in Manual mode, Charge, or a CPR timer restart. A multiple reached while charging, ready, holding, aborting or during a temporary text is skipped (OQ-683). |
| C3-MAN-061 | At every entry into Manual mode with `Reminder Man.` ► `Analyse` enabled the instruction line first shows `Assess heart rhythm` (with `◉`), text only, until the first key, softkey or jog action or Charge; then the idle text follows. With the reminder disabled the entry text is `Select energy / Charge energy` (OQ-682). |
| C3-MAN-049 | Mode clock `mm:ss ⧗` (the time since defibrillation mode was started): restarts at `00:00` when Manual or AED mode is entered from monitoring or pacer mode and at switch-on, counts once per second, and continues across a direct switch between AED and Manual mode (same rule as C3-AED-005, OQ-667). |
| C3-MAN-062 | Instruction-line texts in Manual mode, highest priority first: `Ready for shock` (ready, holding); `Charging` (charging); `Connect therapy electrodes` (no pads plugged into the device, C3-MAN-063); the temporary texts `Shock performed - Perform CPR` (2.4 s) and `Shock aborted` (3 s); `Assess heart rhythm` (C3-MAN-048, C3-MAN-061); otherwise `Select energy / Charge energy` (OQ-705). |
| C3-MAN-063 | No pads plugged into the device (instructor condition "therapy cable" off, event `patient.cableOff`): instruction `Connect therapy electrodes`, no impedance box filled, the energy box keeps the selected energy, Charge has no effect (C3-MAN-035), channel 1 falls back to `IIauto` or shows no signal (04-monitoring). When the pads are plugged in again the idle text returns and the impedance class follows the patient (OQ-691). The information text in the status/alarm line belongs to 05-alarms; the AED variant is C3-AED-026. |

## Other softkeys and mode interplay

| ID | Behaviour |
| --- | --- |
| C3-MAN-050 | `Connect` (position 6) shows the Not Implemented notice (11); the wireless link to an external chest-compression device is not modelled. Therapy state, charge and menus are unchanged. |
| C3-MAN-051 | Softkey 5 has an empty label in Manual mode and has no effect. (C3-CTL-031) |
| C3-MAN-052 | AED key or Analyse key in Manual mode: AED mode (06-aed); the Analyse key only selects AED mode and does not start the analysis with the same press (C3-AED-002, OQ-640). A charge is discharged internally first (C3-MAN-039). |
| C3-MAN-053 | Pacer key in Manual mode: pacer mode (09-pacing); the metronome is switched off (C3-CPR-017) and a charge is discharged (C3-MAN-039). The sync mode stays stored for the next Manual entry (C3-SYN-020). |
| C3-MAN-054 | Monitor key (short press, 01-controls) in Manual mode: monitoring mode, panel removed; a running metronome and the CPR timer keep running; a charge is discharged (C3-MAN-039). |
| C3-MAN-057 | Home (short press) closes an open softkey context menu without applying it and removes a field highlight; Back closes one menu level (C3-CPR-006, C3-SYN-005). Neither discharges nor changes the energy. Home held, Alarm, Event and Browser show the Not Implemented notice (11) without therapy effect. (C3-SCR-070) |
| C3-MAN-065 | On key in Manual mode: the `Power off?` prompt of 03-power-and-setup; the therapy state continues under the prompt; a confirmed switch-off discharges internally without a message and stops the metronome (C3-PWR-027). |

## CPR metronome

| ID | Behaviour |
| --- | --- |
| C3-CPR-001 | `Metronome` (position 1 in Manual and AED mode) opens the metronome softkey context menu standing on the softkey line above position 1: seven rows top to bottom `Volume <n>` (with the jog-dial icon at its right end), `Child cont.`, `Child 15:2`, `Child 30:2`, `Adult cont.`, `Adult 30:2`, `Off`; x about 6..150, rows of the generic softkey context menu (24 px pitch, bottom frame at y 455, so the top frame is at y 287; C3-SCR-057). The running mode is highlighted on opening (`Off` when stopped). Colours are the menu tokens of 02 (C3-SCR-055: `menuRow`, `menuText`, `menuHighlight`, `menuHighlightText`): light palette grey rows, black text, orange highlight; dark palette blue-grey rows, white text, orange highlight. |
| C3-CPR-002 | Each further `Metronome` press moves the highlight one mode row up, cyclic and skipping `Volume` (`Off`, `Adult 30:2`, `Adult cont.`, `Child 30:2`, `Child 15:2`, `Child cont.`, `Off`), and restarts the menu timeout (OQ-700). (repeated presses of `Metronome` step to the wanted mode) |
| C3-CPR-003 | In the menu, jog rotation moves the highlight one row per detent through all seven rows, cyclic (clockwise = down; from `Off` clockwise to `Volume <n>`), and restarts the timeout; a jog press on a mode row applies it and closes the menu. |
| C3-CPR-004 | The menu closes 3 s after the last softkey press or jog step (generic softkey context menu timeout, C3-SCR-059) and applies the highlighted mode; with `Volume <n>` highlighted it closes without a change. |
| C3-CPR-005 | Applying a mode other than `Off` while the metronome is off or in another mode starts it at once with compression 1 of a new cycle (first tone when the menu closes) and the panel line shows `Metronome: <mode>`. Applying the running mode changes nothing. Applying `Off` stops it at once, also in a ventilation phase; the line shows `Metronome: off`. |
| C3-CPR-006 | `Volume <n>`: a jog press on the row starts editing (edit look of the generic context menus, 02-screen); rotation changes `<n>` by 1 per detent within 3..10 (stops at the ends); a jog press confirms and closes the menu. The value sets the compression tone volume and, unless `Vent. tone` is `Off`, the ventilation tone volume for the rest of the mission; the row shows the compression tone volume (C3-SET-108, factory 10). Back leaves editing with the old value; the timeout closes the menu with the old value (OQ-701). |
| C3-CPR-007 | Compression rate: adult modes use setup `Adult` ► `Compress.` (C3-SET-100, 80-120/min in steps of 5, factory 100/min), child modes `Child` ► `Compress.` (C3-SET-102, 80-140/min in steps of 5, factory 100/min); one compression tone every 60/rate s (0.600 s at 100/min). |
| C3-CPR-008 | Ratio modes `Adult 30:2`, `Child 30:2`, `Child 15:2`: a cycle is 30 (or 15) compression tones, the last five high-pitched (`tone-metronome-high`), then a ventilation phase of the setup duration (`Adult` ► `Vent. 30:2`, C3-SET-101, 3-6 s; `Child` ► `Vent. 15:2` and `Vent. 30:2`, C3-SET-103 and C3-SET-112, 3-8 s; factory 4 s), then the next cycle. The ventilation phase starts one tone period after the last compression tone; the first tone of the next cycle sounds at the end of the phase. |
| C3-CPR-009 | Ventilation tone `tone-ventilation`: two ventilation cues per phase, the second 1.8 s after the first; each cue is a rising sweep of about 0.6 s (inhalation), a short pause and a falling sweep of about 0.6 s (exhalation) in the range of about 355-420 Hz, as defined in the tone table of 12 (OQ-785). Volume setup `Audio metronome` ► `Vent. tone` (C3-SET-109, `Off`, 3-10, factory 10); with `Off` the phase is silent but kept. |
| C3-CPR-010 | Compression tone `tone-metronome`: a short click centred at about 1.2 kHz, 50 ms with a fast decay (12, OQ-785); the high variant `tone-metronome-high` at about 2.4 kHz. Volume setup `Audio metronome` ► `Compress. tone` (C3-SET-108, 3-10, factory 10) or the menu volume (C3-CPR-006). |
| C3-CPR-011 | Continuous modes `Adult cont.` and `Child cont.`: compression tones at the rate without pause, without high tones and without ventilation tones. |
| C3-CPR-012 | The metronome does not mean that CPR is performed; CPR in progress stays a patient-side fact of the server. (L15-CPR-010 analogy) |
| C3-CPR-013 | While the metronome runs the QRS/pulse tone is silent; it returns with its set volume when the metronome stops (04-monitoring). |
| C3-CPR-014 | Switching to monitoring mode keeps the metronome running; there the softkey `Metr. off` stops it (C3-CPR-023). |
| C3-CPR-015 | At ready (Manual or AED) the metronome pauses: all tones stop, also in a ventilation phase. It resumes with compression 1 of a new cycle when the shock is delivered, when the charge is discharged internally before 10 s, or 10 s after ready without a shock (OQ-702). |
| C3-CPR-016 | AED mode uses the same menu and modes; the metronome also pauses during the ECG analysis and resumes when no shock is advised (06-aed, C3-AED-061). |
| C3-CPR-017 | Selecting pacer mode switches the metronome off; the next therapy panel shows `Metronome: off` and the action of C3-CPR-020 is sent. |
| C3-CPR-018 | Autostart: setup `Autostart metr.` ► `Man. Defib` (C3-SET-113, factory `Off`, or one of the five modes): at each entry into Manual mode while the metronome is off it starts in that mode as in C3-CPR-005; a running metronome is unchanged (OQ-703). `Autostart metr.` ► `AED` (C3-SET-110) works the same way in AED mode (06-aed). |
| C3-CPR-019 | Events: `Metronome adult <text>` or `Metronome child <text>` when the metronome is switched on, switched off or changes mode. |
| C3-CPR-020 | Device action `cprMetronome` at every start, mode change and stop: `{ on: true, ratio: "30:2", patient: "adult" }` for `Adult 30:2`, `{ on: true, ratio: "30:2", patient: "child" }` for `Child 30:2`, `{ on: true, ratio: "15:2", patient: "child" }` for `Child 15:2`, `{ on: true, continuous: true, patient: "adult" }` or `patient: "child"` for the continuous modes, and `{ on: false }` when it stops (`Off`, pacer mode, `Metr. off`, switch-off). Pauses at ready or during an analysis send nothing. The shape is the schema `CprMetronomePayloadSchema` in `packages/protocol/src/device-action.ts` (OQ-706). (protocol `device-action.ts`; L15-CPR-009 analogy) |
| C3-CPR-021 | Switch-off stops the metronome; the next switch-on starts with `Metronome: off` unless autostart applies (C3-CPR-018). (C3-PWR-027; L15 analogy) |
| C3-CPR-022 | The panel line keeps `Metronome: <mode>` while the metronome pauses (ready, analysis). The menu can be opened while charging or ready; a mode applied during the ready pause takes effect when the metronome resumes (OQ-704). (C3-AED-061) |
| C3-CPR-023 | In monitoring mode, while the metronome runs (C3-CPR-014), softkey 7 (empty otherwise, C3-SCR-044) reads `Metr. off`; a press stops the metronome as `Off` does (C3-CPR-005, C3-CPR-020) and the label disappears. The label is not shown while the metronome is off (OQ-716). (the softkey `Metr. off` switches the metronome off) |

## Panels

All rows are the Manual variant of the therapy panel (C3-MAN-005..015); only the parts that change are listed. Softkeys in positions 1-7, `-` = empty label.

| Panel state | Instruction line and other changes | Softkeys 1-7 | Timeout | Source |
| --- | --- | --- | --- | --- |
| `manual.idle`, jog on energy | `◉ Select energy / Charge energy`; energy box highlighted; impedance class filled; empty bar; pie; counters | `Metronome`, `Sync`, `100`, `200`, -, `Connect`, `Cont.CPR` | none | - |
| `manual.idle`, jog confirmed | `Select energy / Charge energy`; energy box plain | as above | none | - |
| entry or reminder | `◉ Assess heart rhythm` (without `◉` when confirmed) | as above | until input | - |
| no pads plugged | `Connect therapy electrodes`; no impedance box filled | as above | while the cable is off | OQ-691 |
| `manual.charging` | `Charging` (with `◉` when the jog dial is assigned); bar filling | `Metronome`, `Sync`, `100`, `200`, -, `Connect`, `Cancel` | t(E) | - |
| `manual.ready`, holding | `Ready for shock`; bar full; `tone-ready` | as charging | 30 s, then discharge | - |
| after a shock | `Shock performed - Perform CPR`; bar empty; shock counter +1; CPR timer `00:00` | idle set | 2.4 s | - |
| `manual.aborting`, then idle | `Ready for shock` for 0.5 s, then `Shock aborted`; bar empty | as charging, then idle set | 0.5 s, then 3 s | OQ-694 |
| metronome menu (`ui.softkeyMenu`) | seven rows over the left panel part (C3-CPR-001) | unchanged | 3 s | - |
| volume edit (`ui.softkeyMenu.volumeEdit`) | `Volume <n>` row in edit look | unchanged | 3 s, old value kept | - |

## Control matrix

States: `manual.entering` (switch delay, C3-MAN-004), `manual.idle` (with the jog dial assigned to the energy or confirmed; temporary texts and the reminder are texts of this state), `manual.charging`, `manual.ready`, `manual.shockHold` (Async, Shock held up to 0.2 s), `manual.syncHold` (Sync and Auto Sync, 08-sync), `manual.aborting` (0.5 s after a Shock press with impedance not `OK`). The softkey context menus are states of the region `ui` of 02: `ui.softkeyMenu` (metronome or sync menu) and `ui.softkeyMenu.volumeEdit` (the metronome `Volume` row in edit). Orthogonal regions: metronome (`met.off`, `met.compressions`, `met.ventilation`, `met.paused`), CPR timer (`stopped`, `running`), sync mode (08-sync). Rows with an open softkey context menu are in the [menu matrix](#softkey-context-menus) and in 08-sync.

| Input | `manual.entering` | `manual.idle`, jog on energy | `manual.idle`, jog confirmed | `manual.charging` | `manual.ready` | `manual.shockHold` / `manual.syncHold` | `manual.aborting` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| On | `Power off?` (03) | `Power off?` (03) | `Power off?` (03) | `Power off?`, charging continues | `Power off?`, ready continues | `Power off?`, hold continues | `Power off?` |
| Manual | ignored | no effect | jog dial to energy (MA09) | no effect | no effect | no effect | no effect |
| Charge | ignored | charge (MA11); no pads plugged: no effect (MA12) | charge (MA11); no pads plugged: no effect (MA12) | no effect | no effect | no effect | no effect |
| Shock press | ignored | no effect | no effect | no effect | Async: hold (MA18); Sync, Auto Sync: 08-sync; impedance not `OK`: abort (MA21) | - | no effect |
| Shock release | - | - | - | - | - | back to ready, nothing delivered | no effect |
| AED, Analyse | ignored | AED mode (MA27) | AED mode (MA27) | discharge, AED mode (MA27) | discharge, AED mode (MA27) | discharge, AED mode (MA27) | discharge, AED mode |
| Monitor (short) | ignored | monitoring mode (MA28) | monitoring mode (MA28) | discharge, monitoring mode (MA28) | discharge, monitoring mode (MA28) | discharge, monitoring mode (MA28) | discharge, monitoring |
| Pacer | ignored | pacer mode, metronome off (MA29) | pacer mode, metronome off (MA29) | discharge, pacer mode (MA29) | discharge, pacer mode (MA29) | discharge, pacer mode (MA29) | discharge, pacer mode |
| Back | ignored | no effect | removes field highlight or closes field menu (02) | no effect | no effect | no effect | no effect |
| Home (short) | ignored | no effect | removes field highlight, closes field menu (02) | no effect | no effect | no effect | no effect |
| Home held, Alarm, Event, Browser | ignored | Not Implemented notice (11) | Not Implemented notice (11) | Not Implemented notice (11) | Not Implemented notice (11) | Not Implemented notice (11) | Not Implemented notice |
| A1 `Metronome` | ignored | metronome menu (CP01) | metronome menu (CP01) | metronome menu (CP01) | metronome menu (CP01) | metronome menu (CP01) | metronome menu (CP01) |
| A2 `Sync` | ignored | sync menu (08-sync) | sync menu (08-sync) | sync menu, charge kept (08-sync) | sync menu, charge kept (08-sync) | sync menu (08-sync) | sync menu (08-sync) |
| A3 `100`, A4 `200` | ignored | energy 100 J or 200 J (MA10) | energy, jog dial to energy (MA10) | discharge, energy (MA15) | discharge, energy (MA15) | discharge, energy (MA15) | energy set |
| A5 (empty) | ignored | no effect | no effect | no effect | no effect | no effect | no effect |
| A6 `Connect` | ignored | Not Implemented notice (MA30) | Not Implemented notice (MA30) | Not Implemented notice (MA30) | Not Implemented notice (MA30) | Not Implemented notice (MA30) | Not Implemented notice |
| A7 `Cont.CPR` / `Cancel` | ignored | `Cont.CPR`: CPR timer restart (MA24) | `Cont.CPR`: CPR timer restart (MA24) | `Cancel`: discharge (MA14) | `Cancel`: discharge (MA14) | `Cancel`: discharge (MA14) | `Cancel`: discharge (MA14) |
| Jog rotate | ignored | energy one level (MA06, MA07) | field highlight (02) | jog assigned: discharge, step (MA16); confirmed: field highlight | jog assigned: no effect; confirmed: field highlight (02) | no effect | no effect |
| Jog press | ignored | confirm energy (MA08) | field context menu; no field: no effect (02) | jog assigned: confirm (MA08); confirmed: field menu | jog assigned: no effect; confirmed: field context menu (02) | no effect | no effect |
| `patient.padsOff` | `HIGH` when shown | impedance `HIGH` (MA31) | impedance `HIGH` (MA31) | `HIGH`, charging continues (MA31) | `HIGH`, charge kept (MA31) | `HIGH`; a release aborts (08-sync) | no change |
| `patient.padsOn` | `OK` when shown | impedance `OK` (MA32) | impedance `OK` (MA32) | impedance `OK` (MA32) | impedance `OK` (MA32) | impedance `OK` (MA32) | no change |
| `patient.cableOff` | applies on entry | `Connect therapy electrodes` (MA33) | `Connect therapy electrodes` (MA33) | discharge (MA34) | discharge (MA34) | discharge (MA34) | discharge (MA34) |
| `patient.cableOn` | applies on entry | idle text returns (MA35) | idle text returns (MA35) | - | - | - | - |
| Timer | panel drawn (MA05) | reminder due (MA25); temporary text ends (MA23) | reminder due (MA25); temporary text ends (MA23) | charge complete (MA13) | 30 s: discharge (MA17); 10 s: metronome resumes (CP19) | 30 s: discharge (MA17); hold timers | 0.5 s: discharge (MA22) |

### Softkey context menus

The metronome menus over any Manual or AED state (the therapy state continues underneath); the sync menu is in 08-sync. Only one softkey context menu is open at a time (C3-SCR-073).

| Input | `ui.softkeyMenu` (metronome) | `ui.softkeyMenu.volumeEdit` |
| --- | --- | --- |
| A1 `Metronome` | highlight one mode row up, cyclic, skipping `Volume` (CP03) | no effect |
| A2 `Sync` (Manual mode only) | applies the highlighted mode, opens the sync menu (08-sync) | no effect |
| A3-A7 | act as in the therapy state; the menu stays open (UI29, OQ-699); a softkey whose function changes the softkey labels (Manual mode: `Cancel`, or `100` or `200` while charging or ready) closes the menu without applying, then acts (UI35) | act as in the therapy state; edit stays; a label change closes with the old value, then the softkey acts (UI35) |
| Jog rotate | highlight one row, all seven rows, cyclic (CP04) | `<n>` ±1 within 3..10 (CP08) |
| Jog press | mode row: apply and close (CP05); `Volume` row: start editing (CP07) | confirm the volume and close (CP09) |
| Timeout 3 s | apply the highlighted mode and close; `Volume` highlighted: close only (CP06) | close with the old value (CP11) |
| Back | close without a change (CP12) | leave editing with the old value (CP10) |
| Home (short) | close without a change (CP12) | close with the old value (CP12) |
| Charge, Shock, Manual (Manual mode); Shock (AED mode) | act as in the therapy state; the menu stays open (UI36, C3-MAN-028, OQ-699) | act as in the therapy state; edit stays |
| Charge, Manual (AED mode) | select manual mode: close without applying, then the mode change (UI36) | close with the old value, then the change |
| On | close without applying, then `Power off?` (03; C3-CTL-011, UI36) | close with the old value, then `Power off?` |
| AED, Analyse, Monitor, Pacer | close without applying, then the mode change (OQ-699) | close with the old value, then the change |

## Transitions

`<E>` = selected energy; `t(E)` = charge time of C3-MAN-029; `C` = compressions of the cycle (30 or 15). Events and timers as in the conventions of the statechart (`press.*`, `release.*`, `dial.*`, `patient.*`, `timer.*`).

### Manual mode (MA)

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| MA01 | monitoring, AED or pacer mode | `press.manual`, `press.charge` | authorisation off or unlocked; pacer not active | `manual.entering` | close open menus; AED state ends as C3-AED-073; start `timer.manualEntry` 1.5 s | C3-MAN-001, C3-MAN-003 |
| MA02 | monitoring, AED or pacer mode | `press.manual`, `press.charge` | authorisation on and not unlocked; pacer not active | access-code prompt (03) | `Enter code: _ _ _ _`; correct code continues as MA01; `Cancel` keeps the previous mode | C3-MAN-056 |
| MA03 | monitoring or pacer mode, pacer active | `press.manual`, `press.charge` | - | prompt `Switch off pacer?` (09) | `OK`: pacer off, then MA02 when the code is required and not unlocked, otherwise MA01 (Charge: no charge; C3-PAC-092, OQ-558); `Cancel`: unchanged | C3-PAC-068 |
| MA04 | off | `press.manual` | - | start-up (03), then `manual.entering` | shortened start-up (C3-PWR-002); new mission (counters, timers, setup profile) | C3-MAN-002 |
| MA05 | `manual.entering` | `timer.manualEntry` | - | `manual.idle`, jog on energy | panel drawn; energy = mission energy, first entry `Auto energy man.`; sync mode as SY17; mode clock restarts unless coming directly from AED mode (C3-MAN-049); instruction `Assess heart rhythm` if the reminder is enabled; metronome autostart (CP21); log `Defibrillator activated (Man.)` | C3-MAN-061 |
| MA06 | `manual.idle`, jog on energy | `dial.rotate { delta }` | not at the list end in that direction | same | energy one level up (delta 1) or down (delta -1); box updated; log `Energy selection <E> J`; reminder removed | C3-MAN-021 |
| MA07 | `manual.idle`, jog on energy | `dial.rotate { delta }` | at 2 J (delta -1) or 200 J (delta 1) | same | no change (OQ-684) | L15-MAN-003 analogy (C3-MAN-021) |
| MA08 | `manual.idle` or `manual.charging`, jog on energy | `dial.press` | - | same, jog confirmed | energy box plain; `◉` removed; reminder removed | C3-MAN-022 |
| MA09 | `manual.idle`, jog confirmed | `press.manual` | - | `manual.idle`, jog on energy | field highlight removed, field context menu closed; energy box highlighted; `◉` shown; reminder removed | C3-MAN-023 |
| MA10 | `manual.idle` | `press.soft3`, `press.soft4` | - | `manual.idle`, jog on energy | energy 100 J or 200 J; log; reminder removed (OQ-685) | C3-MAN-019, C3-MAN-024 |
| MA11 | `manual.idle` | `press.charge` | pads plugged into the device | `manual.charging` | text `Charging` (+`◉` if jog on energy); A7 `Cancel`; bar fills; `tone-charging` if enabled; CPR timer starts if stopped; start `timer.charge` t(E) (× 1.3 at low battery) | C3-MAN-028 |
| MA12 | `manual.idle` | `press.charge` | no pads plugged into the device | same | nothing; `Connect therapy electrodes` stays (OQ-691) | C3-MAN-035 |
| MA13 | `manual.charging` | `timer.charge` | - | `manual.ready` | text `Ready for shock` without `◉`; bar full; `tone-charging` ends; `tone-ready` starts; metronome pauses (CP18); start `timer.readyTimeout` 30 s and `timer.metResume` 10 s | C3-MAN-031 |
| MA14 | `manual.charging`, `manual.ready`, `manual.shockHold`, `manual.syncHold`, `manual.aborting` | `press.soft7` (`Cancel`) | - | `manual.idle` | internal discharge; tones stop; bar empty; idle text; A7 `Cont.CPR`; CPR timer restart; metronome resumes (CP19) | C3-MAN-037 |
| MA15 | `manual.charging`, `manual.ready`, `manual.shockHold`, `manual.syncHold` | `press.soft3`, `press.soft4` | - | `manual.idle`, jog on energy | as MA14, then energy 100 J or 200 J (OQ-686) | L15-MAN-005 analogy (C3-MAN-027) |
| MA16 | `manual.charging`, jog on energy | `dial.rotate { delta }` | not at the list end | `manual.idle`, jog on energy | as MA14, then energy one level in the rotation direction (OQ-686) | C3-MAN-027 |
| MA17 | `manual.ready`, `manual.syncHold` | `timer.readyTimeout` | - | `manual.idle` | as MA14 | C3-MAN-038 |
| MA18 | `manual.ready` | `press.shock` | sync mode Async; impedance `OK` | `manual.shockHold` | start `timer.shockHold` 0.2 s; panel and `tone-ready` unchanged | C3-MAN-041 |
| MA19 | `manual.shockHold` | `release.shock` | `timer.shockHold` not elapsed | `manual.ready` | nothing delivered; `timer.readyTimeout` continues (OQ-695) | C3-AED-049 analogy (C3-MAN-041) |
| MA20 | `manual.shockHold` | `timer.shockHold` | impedance `OK` | `manual.idle` | deliver `<E>`; `defibrillate { energyJ, synchronized: false, shockNumber }`; `tone-ready` stops; bar empty; shock counter +1; CPR timer restart; A7 `Cont.CPR`; text `Shock performed - Perform CPR`, start `timer.instrMsg` 2.4 s; metronome resumes (CP19); log `Shock ...` | C3-MAN-041 |
| MA21 | `manual.ready` | `press.shock` | impedance `HIGH` or `LOW` | `manual.aborting` | start `timer.shockAbort` 0.5 s; `tone-ready` continues | C3-MAN-040 |
| MA22 | `manual.aborting` | `timer.shockAbort` | - | `manual.idle` | internal discharge; `tone-ready` stops; bar empty; A7 `Cont.CPR`; text `Shock aborted`, start `timer.instrMsg` 3 s; log `No shock ...`; CPR timer restart; metronome resumes (CP19) | C3-MAN-040 |
| MA23 | `manual.idle` | `timer.instrMsg` | - | same | temporary text removed; text by C3-MAN-062 | C3-MAN-062 |
| MA24 | `manual.idle` | `press.soft7` (`Cont.CPR`) | - | same | CPR timer restart at `00:00` (starts it if stopped); pie outline and radius line; reminder removed | C3-MAN-047 |
| MA25 | `manual.idle` | `timer.cprInterval` (CPR timer at k × interval) | reminder enabled; no temporary text, no cable-off text | same | text `Assess heart rhythm` (+`◉` if jog on energy); `voice-assess-heart-rhythm` once (OQ-683) | C3-MAN-048 |
| MA26 | `manual.idle`, reminder shown | any `press.*` or `dial.*` in Manual mode | - | per that input | reminder removed before the input's own action | C3-MAN-048 |
| MA27 | any Manual state | `press.aed`, `press.analyse` | - | AED mode (06) | close menus; internal discharge if charging, ready, holding or aborting (no message, CPR timer kept); log `Defibrillator deactivated` | C3-MAN-039, C3-MAN-052 |
| MA28 | any Manual state | `release.monitor` (short press, C3-CTL-054) | - | monitoring mode (04) | as MA27 for a charge; panel removed; metronome and CPR timer continue; log `Defibrillator deactivated` (C3-MAN-058) | C3-MAN-054 |
| MA29 | any Manual state | `press.pacer` | - | pacer mode (09) | as MA27 for a charge; metronome off (CP20); sync mode stored; log `Defibrillator deactivated` (C3-MAN-058) | C3-MAN-053 |
| MA30 | any Manual state except `manual.entering` | `press.soft6` (`Connect`) | - | same | Not Implemented notice (11) | C3-MAN-050 |
| MA31 | any Manual state except `manual.aborting` | `patient.padsOff` | pads plugged into the device | same | impedance `HIGH`; no discharge | C3-MAN-010, C3-MAN-039 |
| MA32 | any Manual state except `manual.aborting` | `patient.padsOn` | pads plugged into the device | same | impedance `OK` | C3-MAN-010 |
| MA33 | `manual.idle` | `patient.cableOff` | - | same | text `Connect therapy electrodes`; no impedance box filled; channel 1 source per 04 | C3-MAN-063 |
| MA34 | `manual.charging`, `manual.ready`, `manual.shockHold`, `manual.syncHold`, `manual.aborting` | `patient.cableOff` | - | `manual.idle` | as MA14 (CPR timer restart), then MA33 (OQ-693) | C3-MAN-039 |
| MA35 | `manual.idle` | `patient.cableOn` | - | same | idle text by C3-MAN-062; impedance `OK` or `HIGH` from the patient | OQ-691 (C3-MAN-063) |
| MA36 | any Manual state | `Power off?` confirmed (03) | - | off | internal discharge without a message; metronome off (CP20); `Defibrillator deactivated` | C3-PWR-027 (C3-MAN-065) |

### CPR metronome (CP)

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| CP01 | Manual or AED state, `ui.idle` or `ui.highlight` | `press.soft1` | - | `ui.softkeyMenu` (metronome) | seven rows; running mode (or `Off`) highlighted; start `timer.softkeyMenu` 3 s | C3-CPR-001 |
| CP02 | `ui.softkeyMenu` (sync) | `press.soft1` | - | `ui.softkeyMenu` (metronome) | the sync menu applies its highlighted mode (08-sync), then as CP01 (OQ-699) | C3-SCR-073 (C3-CPR-001) |
| CP03 | `ui.softkeyMenu` (metronome) | `press.soft1` | - | same | highlight one mode row up, cyclic, skipping `Volume`; restart `timer.softkeyMenu` (OQ-700) | C3-CPR-002 |
| CP04 | `ui.softkeyMenu` (metronome) | `dial.rotate { delta }` | - | same | highlight one row down (delta 1) or up (delta -1), all seven rows, cyclic; restart `timer.softkeyMenu` | C3-CPR-003 |
| CP05 | `ui.softkeyMenu` (metronome) | `dial.press` | mode row highlighted | `ui.idle` | apply the mode (CP13, CP14 or CP22) | C3-CPR-003 |
| CP06 | `ui.softkeyMenu` (metronome) | `timer.softkeyMenu` | - | `ui.idle` | mode row highlighted: apply (CP13, CP14 or CP22); `Volume` highlighted: no change | C3-SCR-059 (C3-CPR-004) |
| CP07 | `ui.softkeyMenu` (metronome) | `dial.press` | `Volume <n>` highlighted | `ui.softkeyMenu.volumeEdit` | row in edit look; restart `timer.softkeyMenu` | C3-CPR-006 |
| CP08 | `ui.softkeyMenu.volumeEdit` | `dial.rotate { delta }` | result within 3..10 | same | `<n>` ±1; restart `timer.softkeyMenu` | C3-CPR-006 |
| CP09 | `ui.softkeyMenu.volumeEdit` | `dial.press` | - | `ui.idle` | volume stored for the mission (compression and ventilation tones, OQ-701) | C3-CPR-006 |
| CP10 | `ui.softkeyMenu.volumeEdit` | `press.back` | - | `ui.softkeyMenu` (metronome) | old value kept | C3-SCR-070 (C3-CPR-006) |
| CP11 | `ui.softkeyMenu.volumeEdit` | `timer.softkeyMenu` | - | `ui.idle` | old value kept (OQ-701) | OQ-701 (C3-CPR-006) |
| CP12 | `ui.softkeyMenu` (metronome), `ui.softkeyMenu.volumeEdit` | `press.back` (metronome menu only), `release.home` (short press) | - | `ui.idle` | nothing applied; volume unchanged | C3-MAN-057 |
| CP13 | `met.off` or running in another mode | mode `<m>` other than `Off` applied (CP05, CP06) | not `met.paused` | `met.compressions`, compression 1 | first tone at once; line `Metronome: <m>`; log `Metronome adult/child <text>`; `cprMetronome` (C3-CPR-020); QRS/pulse tone silent | C3-CPR-005 |
| CP14 | `met.compressions`, `met.ventilation`, `met.paused` | `Off` applied (CP05, CP06) | - | `met.off` | tones stop; line `Metronome: off`; log; `cprMetronome { on: false }`; QRS/pulse tone returns | C3-CPR-005 |
| CP15 | `met.compressions`, compression n | `timer.tock` (60/rate s) | continuous mode, or n < C | same, compression n + 1 | ratio mode: `tone-metronome-high` if n + 1 > C - 5, otherwise `tone-metronome`; continuous mode: `tone-metronome` | C3-CPR-008, C3-CPR-011 |
| CP16 | `met.compressions`, compression C | `timer.tock` | ratio mode | `met.ventilation` | `tone-ventilation` cue 1 at once, cue 2 at +1.8 s; start `timer.ventilation` (setup duration) | C3-CPR-008, C3-CPR-009 |
| CP17 | `met.ventilation` | `timer.ventilation` | - | `met.compressions`, compression 1 | `tone-metronome` at once | C3-CPR-008 |
| CP18 | `met.compressions`, `met.ventilation` | `metronome.pause` (raised at ready, MA13 and C3-AED-045, and at the start of an AED analysis or Autostart warning, C3-AED-061) | - | `met.paused` | all tones stop; line keeps the mode | C3-CPR-015, C3-CPR-016 |
| CP19 | `met.paused` | `metronome.resume` (raised at a delivered shock, an internal discharge, `timer.metResume` 10 s, an AED no-shock decision or a stopped AED analysis, C3-AED-061) | - | `met.compressions`, compression 1 | `tone-metronome` at once, in the mode valid now (OQ-702) | C3-CPR-015 |
| CP20 | `met.compressions`, `met.ventilation`, `met.paused` | `metronome.stop` (raised when pacer mode is entered, MA29, AE47, PA01, PA02, PA46), `Metr. off` (C3-CPR-023), switch-off | - | `met.off` | tones stop; `cprMetronome { on: false }`; log | C3-CPR-017, C3-CPR-021 |
| CP21 | `met.off` | Manual entry (MA05) | `Autostart metr.` ► `Man. Defib` not `Off` | `met.compressions`, compression 1 | as CP13 with the autostart mode (OQ-703) | C3-CPR-018 |
| CP22 | `met.paused` | mode `<m>` applied (CP05, CP06) | - | `met.paused`, mode `<m>` | line `Metronome: <m>`; log; `cprMetronome`; tones start at CP19 (OQ-704) | OQ-704 (C3-CPR-022) |

## Timings

| Item | Value | Source |
| --- | --- | --- |
| Switch to the Manual panel | 1-2 s, working value 1.5 s | - |
| Charge time 2 / 50 / 100 / 200 J | 0.55 / 1.7 / 2.9 / 5.3 s (model C3-MAN-029) | - |
| Low-battery charge factor | × 1.3 | OQ-692 |
| Shock key hold before delivery (Async) | 0.2 s | OQ-695 |
| `Shock performed - Perform CPR` | 2.4 s | - |
| Internal discharge without a shock | 30 s after ready | - |
| Discharge after a Shock press at bad impedance | 0.5 s after the press | - |
| `Shock aborted` | 3 s | OQ-694 |
| Metronome resume without a shock | 10 s after ready | - |
| Softkey context menu timeout | 3 s after the last input | C3-SCR-059 |
| Compression tone period | 60/rate s, 0.600 s at 100/min | - |
| Ventilation phase | setup, factory 4 s; second cue 1.8 s after the first | - |
| Reminder interval | 2 min (factory) or 3 min | - |

## Sounds

| Id | Sound | Duration / repeat | Trigger |
| --- | --- | --- | --- |
| `tone-charging` | continuous tone rising from about 495 Hz at about 190 Hz/s (about 1500 Hz at the end of a 200 J charge; 12, OQ-784) | the charge time; only with `Charging tone` ► `Man. Defib.` enabled | charging (C3-MAN-030) |
| `tone-ready` | continuous tone about 1378 Hz with an octave component about 2756 Hz, constant level | from ready until the shock or an internal discharge | ready (C3-MAN-031) |
| `tone-metronome` | click centred at about 1.2 kHz, 50 ms with a fast decay (12, OQ-785) | every 60/rate s while the metronome runs and is not paused | compressions (C3-CPR-010) |
| `tone-metronome-high` | click at about 2.4 kHz, 50 ms with a fast decay (12, OQ-785) | the last five compressions of a ratio cycle | ratio modes (C3-CPR-008) |
| `tone-ventilation` | rising sweep 355 to 410 Hz over 0.6 s, 0.06 s pause, falling sweep 420 to 355 Hz over 0.6 s (12, OQ-785) | two cues per ventilation phase, 1.8 s apart | ventilation phase (C3-CPR-009) |
| `voice-assess-heart-rhythm` | "Assess heart rhythm." | once per interval reminder; not at the entry text | interval reminder (C3-MAN-048, C3-MAN-061) |

The shock, `Cancel`, the 30 s discharge, the abort, energy changes, sync changes and menu navigation have no tone or voice of their own: the ready tone just ends. Manual mode has no voice prompts for charging, ready, shock or cancel. There is no key tone in this version (12-messages-and-sounds).

## Differences to MonitorL15

One permanent panel whose instruction line changes, instead of the `Manual Mode` dialog sequence; energies 2-200 J (not up to 360 J); the charge bar has no running joule value; ready is `Ready for shock` with a continuous 1378 Hz tone (no flashing symbol, no pulsed tone); the internal discharge comes after 30 s (L15: 60 s) without `Disarming...`; no screen dimming or blanking at the shock; CPR timer with pie chart, `Cont.CPR` and the `Assess heart rhythm` reminder; the metronome is selected in a softkey context menu with six modes, configurable rate and ventilation time, five high tones before each ventilation and tone-only ventilation cues (no voice); three sync modes (08-sync).
