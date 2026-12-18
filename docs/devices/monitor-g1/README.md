# MonitorG1 specification

MonitorG1 is the fifth simulated device of OpenResus and its fourth monitor/defibrillator. It is
a generic device of our own: one screen with no housing, no front drawing, no menu and no mode,
a very simple interface that suits every screen and is easy to operate.

- Four vital rows are always visible: ECG with the lead buttons `Pads` and `II`, SpO₂ with the
  pulse, CO₂ with the breathing rate, and NIBP measured on demand.
- Two control blocks stand beside or below them: `Defibrillation` with SYNC, and `Pacing`.
- The screen is drawn on two fixed stages, a landscape stage and a portrait phone stage
  ([ADR 0029](../../adr/0029-device-without-art-landscape-and-portrait-stages.md)).
- It is always on, silent and has no alarms.

The specification gives screen texts by their English catalogue label, verbatim in backticks; the
Czech and the Ukrainian texts are in the catalogues (G1-SCR-037).

Where the specification is silent, implement the smallest reasonable and safe behaviour and add an
entry with that working default and the status `open` to [`open-questions.md`](open-questions.md).

## Scope

In scope:

- one screen in the theme `led`
- ECG, SpO₂, CO₂ and on-demand NIBP with their numbers
- manual defibrillation with an energy stepper, charge, disarm and shock
- SYNC (synchronised cardioversion)
- non-invasive demand pacing
- the six device actions and the platform interface of [08](08-platform-interface.md)

Out of scope:

- sounds and alarms ([`docs/sounds.md`](../../sounds.md) states that the device is silent; tones and
  alarms are ideas in [`docs/ideas.md`](../../ideas.md))
- an optional 12-lead step for models without a 12-lead (an idea in `docs/ideas.md`)
- AED analysis, 12-lead, event log and trends (not part of this device)
- other themes, high-contrast and dark mode (ideas in `docs/ideas.md`)
- editable setup profile fields (an idea in `docs/ideas.md`)
- a power control (the device is always on, [03](03-power-and-setup.md))

## Modelling decisions

Choices of this specification. Each has an entry in [`open-questions.md`](open-questions.md) that
gives the question and the adopted answer.

| ID    | Decision                                                                                                                                                                                                                                                                                      | Open question    |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| MD-1  | The landscape layout is a set of fixed rectangles in whole px on a stage of 1280 x 720 (the tables L0 to L6 of 01).                                                                                                                                                                           | OQ-2501          |
| MD-2  | The portrait layout is a set of fixed rectangles on a stage of 390 x 844 with the same controls and texts; the vertical sizes, the margins, some font sizes and the gaps are smaller than in landscape so that everything fits 844 px and the 104 px value block (the tables P0 to P6 of 01). | OQ-2502          |
| MD-3  | Controls and texts have fixed widths and line boxes (`Pads` 64, `II` 48, the NIBP button 164, the SYNC toggle 120 px), and the texts of every locale are shortened to fit.                                                                                                                    | OQ-2503          |
| MD-4  | Sweep speeds: one trace width is about 4 s for ECG and pleth (25 mm/s) and about 8 s for the capnogram (12.5 mm/s); `pxPerMm` is 6.4 in landscape and 2.3 in portrait and never derived from the window (ADR 0029 point 5).                                                                   | OQ-2504          |
| MD-5  | Orientation: portrait when the host is taller than wide, a square host is landscape (ADR 0029 point 3).                                                                                                                                                                                       | OQ-2505          |
| MD-6  | Art: no front art, no `layout.config.json`, no hotspots, no entry on the layout developer page (ADR 0029 point 1).                                                                                                                                                                            | OQ-2506          |
| MD-7  | Themes: only theme `led`; no high-contrast mode, no dark theme, no setting.                                                                                                                                                                                                                   | OQ-2510          |
| MD-8  | Texts: English is the reference language of the catalogue, Czech and Ukrainian have the same keys; the screen has no live regions.                                                                                                                                                            | OQ-2511, OQ-2512 |
| MD-9  | Start state: the same at every start, no retention; the status `setupProfileId` is `factory` until an `applySetupProfile` command names another profile.                                                                                                                                      | OQ-2520          |
| MD-10 | Lead signals: `Pads` and `II` draw the same waveform (the waveform engine's lead II), as the other monitors draw their pads source and lead II.                                                                                                                                               | OQ-2530          |
| MD-11 | Availability of a source: pads attached for `Pads`; ECG cable connected with `RA` and `LL` on for `II`; probe on, a pulse and an `spo2` value for the pleth (a missing pulse draws a dashed baseline); sampling line attached for the capnogram.                                              | OQ-2531          |
| MD-12 | Values: `HR` is the snapshot heart rate while the source in use is available, `PR` the snapshot heart rate while the pleth is available, `RR` the snapshot respiration rate; no demo value is ever shown.                                                                                     | OQ-2532          |
| MD-13 | Waveform drawing: erase-bar sweeps of the platform; the vertical scales (ECG 10 mm/mV with the baseline at 60 %, pleth 82 % to 16 %, capnogram 0 mmHg at 88 % and 1.6 % per mmHg) and clipping to the band; no artefacts are drawn.                                                           | OQ-2533          |
| MD-14 | NIBP failures: no pulse at the end is `weakPulse`; a cuff detached during the cycle is `airLeak`; an armed instructor failure wins over a missing pulse; the result is the snapshot at the end with the mean from the snapshot or computed.                                                   | OQ-2550          |
| MD-15 | NIBP memory: a failure clears the stored result, so a later cancel returns to idle; the status `Attach the cuff` wins over the phase text.                                                                                                                                                    | OQ-2551          |
| MD-16 | Charged state: no automatic disarm after a time; the charge stays until `SHOCK`, `Disarm` or the removal of the pads.                                                                                                                                                                         | OQ-2560          |
| MD-17 | SYNC: off at the start, switchable in every phase, stays on after a shock.                                                                                                                                                                                                                    | OQ-2561          |
| MD-18 | Status texts of the defibrillation block: the precedence of G1-DEF-011.                                                                                                                                                                                                                       | OQ-2562          |
| MD-19 | Sync detection: a QRS is detected at its R peak (delay 0 ms) by the waveform engine's sensing; the marker is a downward triangle of 16 x 10 px in the SYNC colour, not stretched.                                                                                                             | OQ-2563          |
| MD-20 | Pads removed while charging, charged or waiting for a synchronised shock remove the charge and the status line reads `Attach the pads`.                                                                                                                                                       | OQ-2564          |
| MD-21 | A second press of `SHOCK` while a synchronised shock waits is ignored; `Disarm` and a SYNC toggle cancel the wait; the notice `No QRS – shock not delivered` lasts until the next press, toggle, disarm or shock.                                                                             | OQ-2565          |
| MD-22 | The energy stepper buttons stay enabled at the ends of the list.                                                                                                                                                                                                                              | OQ-2566          |
| MD-23 | The pacing stepper buttons stay enabled at the ends of their ranges and while pacing runs.                                                                                                                                                                                                    | OQ-2580          |
| MD-24 | Pacing needs the pads: it cannot start without them, the device asks for them, and their removal stops pacing. A charge or a shock does not touch pacing, and pacing does not touch a charge.                                                                                                 | OQ-2581          |
| MD-25 | Picker: the kind "Monitor / defibrillator" from the capabilities, registry order after MonitorD3.                                                                                                                                                                                             | OQ-2590          |
| MD-26 | The shared status view names the mode `manual` while pacing is off and `pacer` while it runs (the words that already have labels in the control panel); the NIBP interval is `null`.                                                                                                          | OQ-2591          |
| MD-27 | Before the first snapshot the vitals are missing and the sources are not available.                                                                                                                                                                                                           | OQ-2592          |
| MD-28 | Open question numbers: MonitorG1 uses `OQ-2501` to `OQ-2699`.                                                                                                                                                                                                                                 | OQ-2593          |
| MD-29 | The shock count stops at 999, the highest `shockNumber` of the protocol.                                                                                                                                                                                                                      | OQ-2567          |

## Files

Every file except `README.md`, `conformance.md` and `open-questions.md` is read by
`pnpm conformance:check` for requirement IDs. The specification has 164 requirements.

| File                                                   | Areas                                                               | Requirements |
| ------------------------------------------------------ | ------------------------------------------------------------------- | ------------ |
| [`01-stage-and-layout.md`](01-stage-and-layout.md)     | `G1-STG`: the two stages, orientation, `pxPerMm`, the layout tables | 29           |
| [`02-screen.md`](02-screen.md)                         | `G1-SCR`: tokens, typography, states, screen texts, accessibility   | 33           |
| [`03-power-and-setup.md`](03-power-and-setup.md)       | `G1-PWR` (always on), `G1-SET` (profiles, fixed defaults)           | 9            |
| [`04-monitoring.md`](04-monitoring.md)                 | `G1-ECG`, `G1-SPO`, `G1-CO2`                                        | 18           |
| [`05-nibp.md`](05-nibp.md)                             | `G1-NBP`                                                            | 16           |
| [`06-defibrillation.md`](06-defibrillation.md)         | `G1-DEF`, `G1-SYN`                                                  | 24           |
| [`07-pacing.md`](07-pacing.md)                         | `G1-PAC`                                                            | 12           |
| [`08-platform-interface.md`](08-platform-interface.md) | `G1-PLT`                                                            | 23           |
| [`conformance.md`](conformance.md)                     | one row per requirement                                             | -            |
| [`open-questions.md`](open-questions.md)               | 50 entries: the questions and their adopted answers                 | -            |

## Requirement format

Every testable behaviour has an ID `G1-<AREA>-<NNN>`: `G1` is the device prefix (it collides with
no other prefix in use, `L15`, `C3`, `B8`, `D3`), `<AREA>` the capital code of the topic from the
file table and `<NNN>` a three-digit number.

- A requirement is a table row whose first cell is the ID.
- IDs are never reused or renumbered; a retired requirement is marked `RETIRED` in place.
- Every requirement has a row in [`conformance.md`](conformance.md) and, once
  implemented, a test whose name starts with the ID.
- Patient-side facts come from the server; device-side facts (the lead choice, the phases, the
  pressure, the charge) are owned by the device.

## Shared vocabulary

| Term        | Meaning                                                                                                                               |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Stage       | the fixed `px` surface of one orientation: landscape 1280 x 720 or portrait 390 x 844 (01)                                            |
| Region      | a named rectangle of a layout table (`ecg.trace`, `defi.charge`, `pace.button`); the contract of the layout                           |
| Vital row   | one of the four cards (ECG, SpO₂, CO₂, NIBP) with its name, trace band or button and value block                                      |
| Value block | label, number and small line at the right of a vital row                                                                              |
| Source      | what a trace and its numbers need: pads or ECG cable for the ECG, the probe, the sampling line (04)                                   |
| Available   | a source that satisfies the table of 04; a source that is not available shows `–` and a dashed baseline                               |
| Phase       | the state of the defibrillation block (`idle`, `charging`, `charged`) or of NIBP (`idle`, `inflating`, `deflating`, `done`, `failed`) |
| Snapshot    | the patient snapshot the device reads (08)                                                                                            |

## Platform interface (overview)

The details are in [08](08-platform-interface.md).

- Patient facts read: the rhythm descriptor, the vitals `hr`, `spo2`, `etco2`, `rr`, `systolic`,
  `diastolic`, `mean`, the attachments `pads`, `ecgLeads`, `spo2Probe`, `co2Line`, `nibpCuff`, the
  flags `pulsePresent` and `pacingCaptured` and the seed and start time of `respiration`.
- Device actions sent: `defibrillate`, `syncChanged`, `pacingChanged`, `nibpMeasured`,
  `nibpFailed`, `powerChanged`. Charging, disarm and the lead choice are local.
- Commands received: `applySetupProfile`, `setNextNibpFailure`, `failNibpNow`. Conditions: the
  armed NIBP failure only.
- Capabilities: shock, pacing and sync; no analysis, metronome, therapy cable or batteries.
- Scenarios: the 10 of the 26 built-in scenarios that need neither a 12-lead nor an analysis.

## Who owns what

| Topic                                                                                 | Owner |
| ------------------------------------------------------------------------------------- | ----- |
| Stages, orientation, `pxPerMm`, every rectangle                                       | 01    |
| Colours, faces, sizes, states, every screen text and its catalogue key, accessibility | 02    |
| Always-on power, start state, profiles and defaults                                   | 03    |
| Lead buttons, sources, traces and numbers of ECG, SpO₂ and CO₂                        | 04    |
| NIBP cycle, result, failure and the missing cuff                                      | 05    |
| Energy, charge, disarm, shock, pads lock, status line, SYNC and its markers           | 06    |
| Pacing steppers, start and stop, spikes and capture                                   | 07    |
| Actions, limits, status, commands, conditions, capabilities and scenarios             | 08    |
