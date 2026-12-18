# 0030 The run screen on one screen: phase strip, rhythm column, mixing desk and dock

Status: accepted (2026-12-13)

Supersedes: points 3 and 4 of ADR 0021 (the control panel layout by width with the navigation and
the run log, and the three dock slots). Points 1, 2 and 5 of ADR 0021 stand: one design system,
the viewer's theme, modals over the dock.

## Context

ADR 0021 gave the run screen of the control panel:

- a navigation (a row below `--split`, a rail from it) with three or four views: Patient,
  Device, Scenario and Debriefing;
- a run log in a right column from `--split`;
- a dock of three slots (CPR, the run timer with its "since analysis" row, "+ Event").

During a run the patient's vitals, the sensors that decide what the monitor shows and the
scenario's phases are used together, but they sit on three views, and every switch hides the
others. A "mixing desk" layout shows them together:

- vertical faders that fill a channel per vital sign, the sensor switch on top of each channel;
- the two modes "Immediate" and "Prepare and send" with a visible, resettable list of unsent
  changes;
- exact entry by a tap on the value;
- the pads card beside the channels;
- the "since last analysis" tile in the dock;
- a sliders icon for a channel's advanced settings.

It is designed for a phone (390 px), portrait (820 px), landscape (1180 px) and wide screens
(1440 px, the same layout as 1920 px).

The protocol already has a command for every control: `setVitals` carries several vitals and a
`transitionMs`, `goToPhase` and `fireTransition` move the scenario, `setAttachment` switches a
sensor. The client already has the scenario definition (`findBuiltinScenario`), so the phase
summaries can be derived without a new message.

## Decision

1. **One screen, no navigation.** The run screen has no navigation row, no rail and no views to
   switch. From the top:
   - the header (scenario title and patient line, or "Free run"; the monitor chip; the training
     code; the "More" menu);
   - the phase strip of the scenario (with the "Tasks m/n" button; absent without a scenario);
   - at most one bar under it (a pending transition, a proposal, a manual override, an ended run,
     a lost connection);
   - the content;
   - the dock.
2. **Content by width.**
   - From `--split`: two columns, the rhythm column (300 px, 360 px from `--wide`) and the vitals
     ("mixing desk"). The desk does not scroll, and its faders shrink with the window height down
     to 80 px, below which the vitals section scrolls.
   - Between 700 px and `--split`: the rhythm card stands across the width above the desk.
   - Below 700 px: one scrolling column; the vitals are rows with a horizontal slider each.

   No third column at any width; 1920 px is the wide layout. The widths are the existing `--split`
   and `--wide` and the 700 px container query of ADR 0021 (UI-22); no new breakpoint.

3. **No run log on the run screen.** The chronology is read and corrected in the debriefing
   (chronological), which opens over the area between the header and the dock with "Back to the
   run", from the "More" menu during the run and by itself after "End run"; the dock stays active
   under it. The settings editor of a monitor opens in the same frame.
4. **Panels and dialogs instead of views.** The tasks of the scenario (formerly the Scenario view)
   open in the panel "Tasks" from the phase strip; the monitors of the session, power and profile
   (formerly the Device view) in the panel "Monitor" from the monitor chip. Panels come from the
   right from 700 px and cover the screen below it; dialogs are centred from 700 px and bottom
   sheets below it. Sensors, pads, artefacts, NIBP failures and the ECG cable move to the channels
   they belong to.
5. **A stable dock.** The dock keeps three places that never move:
   - CPR;
   - one card with "since last analysis" (a tap records an analysis), the run time and its start,
     pause and resume button;
   - "+ Record an event".

   It is hidden after the run ended.

6. **Prepared changes stay in the client.** "Prepare and send" collects numeric vitals in the
   browser tab and sends them as one `setVitals` with the chosen change time. Nothing of a draft is
   stored or sent before "Send"; no protocol message, entry type or REST payload changes.

## Consequences

- The `MX` requirements in `docs/architecture/ui-rendering.md` replace the requirements of the views
  that go away.
- `openresus.controlPanel.tab.v1` is no longer read or written; a new key stores the desk mode
  ("Immediate" by default). The other storage keys stay.
- The page objects, journeys and visual baselines of the run screen are
  rewritten.
- The instructor texts of scenarios that name a view or a card are reworded with a scenario version
  bump; the landing pictures of the control panel are captured again.
