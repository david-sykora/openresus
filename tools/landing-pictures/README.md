# landing-pictures

Renders the pictures of the landing page from the running app and writes them as WebP into
`apps/web/src/landing/pictures/`. It adds no dependency: capture, cut-out, scaling and WebP encoding
use Playwright and the browser only.

## Run

```sh
pnpm landing:pictures
```

The command is `playwright test -c tools/landing-pictures/playwright.config.ts`. It builds the web
app and starts a session server and a preview server as the end-to-end setup does
(`e2e/support/global-setup.config.ts`, `e2e/fixtures/test.ts`: fake clock, fixed seed), so it needs
the same Chromium as `pnpm e2e`. It is not part of `pnpm verify` or `pnpm gate`.

A run takes about 13 minutes with the build of the web app and writes the whole set of 100 files: 90 view pictures
in three languages and 10 device pictures.

| Variable                   | Effect                                                                                                                                                                                                                                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `LANDING_PICTURES_OUT`     | The folder to write to instead of `apps/web/src/landing/pictures/`; it is created when it is missing. A scratch folder lives inside the repository: `test-results/` is ignored by git (AGENTS.md: no path outside the repository).                                                                           |
| `LANDING_PICTURES_LOCALES` | A comma separated list of `en`, `cs`, `uk`, for example `LANDING_PICTURES_LOCALES=uk`: only the views of those languages are rendered. With `LANDING_PICTURES_OUT` pointing at a folder that already holds the other files, the rest of the set stays as it is; the check at the end reads the whole folder. |

## The set

| Files                                                                                                                                   | Picture                                                                                                                                                                 |
| --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `session-setup-<theme>-<locale>-<width>.webp`                                                                                           | the setup page "Training setup" with the scenario `anaphylaxis` chosen and its preview open, no device connected, before the run                                        |
| `panel-patient-...`, `panel-devices-...`, `panel-scenario-...`                                                                          | the one run screen just after the first adrenaline (ventricular fibrillation, CPR running, phase after the shocks), the panel "Monitor" open and the panel "Tasks" open |
| `panel-debriefing-...`                                                                                                                  | the debriefing in the frame, opened with "More › Debriefing", at the end of the run, every key time filled                                                              |
| `monitor-c3-device-<width>.webp`, `monitor-l15-device-<width>.webp`, `monitor-b8-device-<width>.webp`, `monitor-d3-device-<width>.webp` | the device fronts, transparent around the device, one set for all themes and languages                                                                                  |
| `monitor-g1-device-<width>.webp`                                                                                                        | the screen of MonitorG1 (no front art): 16 to 9, opaque, not framed, the idle screen with the sweeps of a sinus rhythm                                                  |

`<theme>` is `light` or `dark`, `<locale>` is `en`, `cs` or `uk`.

Views are 640, 1280 and 1800 px wide and 16:10, so 400, 800 and 1125 px high; the 1800 px file is
only for the dialog. Devices are 640 and 1280 px wide. Limits, counted as 1000 bytes
per kB: views at most 35, 90 and 160 kB, devices at most 60 and 120 kB.

`src/picture-set.ts` holds the names and the limits; `src/committed-set.test.ts` checks the committed
files against them.

## The run

`capture/run-player.ts` plays one session of `als-adult` from the plan `src/run-plan.ts`, a pure,
ordered list of steps with the times of the run:

| Time                         | Step                                         |
| ---------------------------- | -------------------------------------------- |
| 0:00                         | start                                        |
| 0:10                         | CPR                                          |
| 1:05, 3:05, 5:05, 7:05, 9:05 | shocks                                       |
| 5:25, 9:25                   | adrenaline                                   |
| 5:30, 9:30                   | amiodarone 300 mg, then 150 mg               |
| 11:00                        | ROSC, found at the rhythm check, is recorded |
| up to 15:00                  | the tasks after ROSC                         |

The shocks are real: MonitorL15 is connected, booted with the profile `als-training`, and the player
selects the energy, charges and shocks on it as `e2e/journeys/scenario-als-full.spec.ts` does. The
clinical rules of the run are checked on the plan by `src/plan-rules.test-support.ts` and
`src/run-plan.test.ts`.

### The ask mode

In its automatic mode the scenario moves from the fourth shock to ROSC by itself, which cannot give
five shocks with ROSC at 11:00. The plan therefore switches the scenario to the ask mode one second
after the start: every shock leaves a proposal, which the instructor of the plan confirms, replaces
or rejects.

| Time  | The instructor                                            | Effect                                                                                                                                                                                                        |
| ----- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1:20  | confirms the proposal of the first shock                  |                                                                                                                                                                                                               |
| 3:20  | confirms the proposal of the second shock                 | the phase "after the second shock", without drugs, is entered                                                                                                                                                 |
| 5:12  | confirms the proposal of the third shock                  | the phase "after the third shock" is entered a few seconds after the third shock, so its countdown ("5 minutes in this phase without ROSC") and age agree with the shock on the screen (`phaseAgeViolations`) |
| 7:12  | fires the transition "Fibrillation persists" by its index | the refractory phase is entered; the proposal of ROSC that the fourth shock left is replaced                                                                                                                  |
| 9:09  | rejects the proposal of the fifth shock                   | the team has not seen ROSC; the monitor transition is suppressed until the phase is left                                                                                                                      |
| 11:02 | fires the transition to ROSC by its index                 |                                                                                                                                                                                                               |

The task "adrenaline" (two minutes from the entry of the phase) is on time at 5:27. Every task of a
phase the run enters is ticked. `src/scenario-model.test-support.ts` plays the plan through the
scenario file (its phases, transitions, times and tasks); `src/run-plan.test.ts` finds a command
with nothing to act on, a task that is not done and a proposal that stands at the moment of a
picture.

### The three moments

The pictures are taken from that session at three moments: the setup page before the start, the run
screen and its two panels at 5:40 and the debriefing in the frame at 15:20.

At each moment the page is opened once per look (two themes in three languages, so six times), with
the theme and the language stored as a visitor stores them (`openresus.theme`, `openresus.locale`),
at 1440 x 900 CSS pixels and density 2, with the page clock paused (the setup page has no clock to
pause).

The control panel has one screen and no views (ADR 0030, MX-110).
`capture/panel-pictures.ts` opens it with its page objects: `PatientTabPage.showScreen`,
`DeviceTabPage.openPanel` with the monitor chip, `ScenarioViewPage.openPanel` with the button
"Tasks" and `DebriefingPage.openFrame` with "More › Debriefing". The panel "Monitor" is closed with
Escape before the button "Tasks" is pressed, because its layer covers the strip. The file names
`panel-patient`, `panel-devices` and `panel-scenario` are kept, so the landing selector
(`PANEL_VIEWS`) and the committed set do not change names.

### The setup picture

The setup picture is the page "Training setup" in its desktop layout (one centred 720 px
column), scrolled to the top and taken as it is, without a zoom.

- The scenario `anaphylaxis` is chosen in the browser the way an instructor does it, through the
  inline list of the section "Scenario" (search, one tap on the row, `PreparationPage.chooseScenario`).
  It is chosen once, in the first look, and the session keeps it for the others. The picture shows
  the page as it stands after the pick, with the card "Chosen scenario" and its "Scenario preview"
  open.
- No device is connected, so the device section holds the code, the QR code and the link of the
  participants ("Connect a device"). There are no model cards and no instructor choice of the
  model: the participant chooses the model (ADR 0028).
- The capture runs on the loopback address, so the page would show the warning that a tablet cannot
  open it. A visitor who opens the setup from a network address never sees it, so the picture hides
  that line before the capture (`hideLoopbackWarning`).
- With no monitor connected every scenario is available, so no row is greyed. The
  scenario stays `anaphylaxis` (`SETUP_SCENARIO_ID`), which every model can run
  (`src/scenes.test.ts`), so the picture would not change if a monitor joined.

The run then plays `als-adult`.

### Checks before a file is written

The tool checks the run before it writes a file (`capture/verify-run.ts`, the pure rules in
`src/moment-checks.ts`):

- at 5:40 the phase, coarse ventricular fibrillation, CPR running and no proposal that stands;
- the debriefing tiles hold the times of the plan and none says "not yet" or "not done", and the
  log has no removed device;
- the patient of the device pictures is the patient of the first phase of `post-rosc-adult`.

The five shocks are checked against the plan (within 1.5 s) before the debriefing is taken, so a
wrong run writes no debriefing file. Each check runs before the first file of its moment; the setup
pictures come before the run and cannot be covered.

## The device sessions

The device fronts come from sessions of their own with `post-rosc-adult` selected and its run
started: all five monitors show the first phase of that scenario (sinus 98, SpO2 89,
EtCO2 46, respiratory rate 9), so the log of the run has no trace of the tool. MonitorL15 and
MonitorC3 share one session. For MonitorB8, MonitorD3 and MonitorG1 the patient is checked again
before the file is written.

The device pages run in English, because one set serves every language, and the round menu button of
the device page is hidden before the capture, because it belongs to the app and not to the monitor
(`capture/device-look.ts`).

### The late-join lock

The server refuses (`scenarioNeedsMonitor`, MP-06, ADR 0028) the join of a new instance
of a model that cannot run the scenario the session has. MonitorD3 and MonitorG1 cannot run
`post-rosc-adult` (they have no 12-lead, `twelveLeadAcquired`), but a known instance that rejoins is
admitted.

The tool derives the models that cannot run `DEVICE_SCENARIO_ID` with `lockedDevicesOf`
(`modelsLockedOutOf` and `PRE_JOIN_MODELS` in `src/scenes.ts`). `src/scenes.test.ts` fixes the list
`["monitor-d3", "monitor-g1"]`, so a scenario or device change that locks another model, or unlocks
one of these two, fails a test before a picture run fails. The session of such a model runs in this
order:

1. Before the scenario is chosen, a device page opens with the pinned client id of `newDevicePage`
   and the profile of the model (`als-training` for MonitorD3, `factory` for MonitorG1, whose
   `als-training` is identical), joins, and is closed (`joinBeforeScenario` in
   `capture/device-pictures.ts`; `preJoinOf` in `src/scenes.ts` gives a session the one model of its
   picture).
2. The tool polls the `session:state` of the instructor until the instance is listed as connected
   and then as not connected (no sleep, no clock step).
3. The scenario is chosen, the sensors attached and the run started as for the other models.
4. The capture opens the page with the same client id, which the server admits as the known
   instance.

Nothing between the first join and the capture moves the server clock or a page clock. The lock
itself is not changed and not worked around: the pre-join is the use of the rule MP-06 states.

### MonitorB8

MonitorB8 comes from a third session of the same kind, because its picture is taken 90 s after the
switch-on and the first phase must not have been left by then. It runs with the profile
`als-training` (it starts at once), the server clock and the page clock moving together in steps of
one second.

SpO2 89 % is below the low limit of the profile, so `SpO2 low` is raised as soon as the SpO2 alarms
are armed (60 s of displayed values, B8-ALM-051), and `EtCO2 high` follows the arming of the CO2
alarms (EtCO2 46 against the limit 45, B8-ALM-054). After the 90 s the tool steps the clocks by
100 ms until the SpO2 window shows the filled box of its alarm (the rising edge of the flash,
B8-ALM-091) and takes the picture 150 ms later: at least 150 ms from every edge of the flash and of
the colon of the time (the blink edge rule of the baselines).

### MonitorD3

MonitorD3 comes from a fourth session of the same kind, with the pre-join above. It runs with the
profile `als-training`, the mode knob turned to `Monitor` after a wait of 500 ms
(`D3_TURN_DELAY_MS`), and both clocks move together in steps of 400 ms for 42 s: the ECG has
relearned, the SpO2 shows its value and the CO2 module has started, zeroed and shown the first
breath.

SpO2 89 % is below the low limit 90 of the profile, so `** SpO2 Too Low` is raised without a delay
(D3-ALM-005), the numeric flashes (500 ms drawn, 500 ms not drawn) and the medium lamp flashes
(800 ms lit, 800 ms dark). The flash, the lamp and the seconds of the top row repeat together every
8000 ms. The tool samples the numeric, the lamp and the seconds every 25 ms over such a period,
takes the sample with the numeric drawn and the lamp lit that is farthest from every edge
(`pictureStepOf` in `src/flash-phase.ts`, at least 120 ms from each edge with the 25 ms of the step)
and runs to the same moment of the next period. The wait before the knob moves the alarm against
the seconds of the session clock; when no moment keeps the distance the tool stops and names the
constant.

### MonitorG1

MonitorG1 comes from a fifth session of the same kind, with the pre-join above
(`capture/screen-pictures.ts`). It has no front art, so its picture is its screen.

- The device page is opened at 1920 x 1080, where the landscape stage of 1280 x 720 px fills the
  viewport at the scale 1.5.
- The pads, the probe and the sampling line are attached. `Pads` is pressed, nothing is charged, SYNC
  and pacing are off, so nothing on the screen blinks or pulses and no edge in time lies near the
  picture.
- Both clocks move together in steps of 400 ms for 2.8 s, as the monitoring baselines of the device,
  so the three traces show the wave, the erase bar and the part the previous sweep has not yet
  cleared.
- The sound hint of the host is dismissed with a click in a corner.
- `PictureCodec.saveScreen` takes the whole page and writes `monitor-g1-device-640.webp` (640 x 360)
  and `monitor-g1-device-1280.webp` (1280 x 720), opaque, under the same limits as the fronts. The
  check is 16 to 9, nothing is cut out and no backdrop is made transparent, which would eat the
  light page of the screen.

## How a picture is made

1. Playwright takes a PNG screenshot.
2. A blank browser page decodes it (`capture/browser-steps.ts`). A view is scaled as it is; the
   browser halves it in steps until it is near the width, then draws it at the width
   (`imageSmoothingQuality` high), so small text stays sharp.
3. It is encoded with `toBlob("image/webp")` at quality 0.85. When the file is larger than the limit
   of its width the tool tries 0.825, 0.8, 0.775 and 0.75 (`src/encode-within-limit.ts`); when even
   0.75 is too large the run fails and says so, the limit is not relaxed. At present every file fits
   at 0.85.
4. The bytes are checked (`src/picture-check.ts`: WebP, the exact width and, for a view, the exact
   16:10 height, the limit of its width) and written.

### The device fronts

The page background and the stage background are cleared with an injected style and the screenshot
omits the background. The picture is cut to the pixels that are not transparent. Then the backdrop
is removed:

1. The browser reads how far each pixel is from the colour of the backdrop: the average of the four
   corners, taken only when they are light and alike (`src/key-colour.ts`).
2. The tool floods the area that is connected to the edge (`src/background-fill.ts`, a pure function
   on that mask, tested on synthetic masks). Colours within 14 of the backdrop are backdrop, the
   2 px of the art next to it are cut (they still carry the backdrop colour, so there is no halo),
   and the edge is soft over 2 px.
3. An enclosed area of the backdrop of at least 1000 pixels, the opening of the handle and of the
   carry rings, is backdrop too; smaller ones, the white of a letter, stay. Nothing farther inside
   is touched.
4. The picture is cut to the art again.

The fronts are SVG drawings without a backdrop: they are transparent around the device, so the first
cut to the opaque pixels already gives the device, and the backdrop fill only acts when the corners
of that cut are light and alike.

The device pages show the crop of the art that the view box of `layout.svg` gives (the drawing clips
itself to it, `docs/assets.md`), and the pictures are that view.

## Run twice and the check of a change

The first run writes the committed set. A second run writes to another folder inside the repository
(`test-results/` is ignored by git), and the two are compared for names and dimensions; the bytes
may differ by pixel noise.

```sh
pnpm landing:pictures
mkdir -p test-results/landing-second
LANDING_PICTURES_OUT=test-results/landing-second pnpm landing:pictures
pnpm exec tsx tools/landing-pictures/src/main.ts compare apps/web/src/landing/pictures test-results/landing-second
pnpm exec tsx tools/landing-pictures/src/main.ts list apps/web/src/landing/pictures
```

`compare` exits with 1 and prints one line per difference when the names or dimensions differ.

To prove that a change of the tool, or of what it captures, keeps the committed set:

1. Write a full run into an empty scratch folder and compare it with `compare` as above.
2. Compare every file byte for byte (`cmp apps/web/src/landing/pictures/<name> <scratch>/<name>`)
   and open every file that differs.
3. Accept the change when the files are byte-identical or when the differing pictures show the same
   content (for a device front: the patient and the alarm text of its capture). Only then
   are the committed files kept.
4. Regenerate a picture whose content differs alone, in a commit of its own, within the limits of
   `src/picture-set.ts` and LN-27.

## Layout

- `src/` holds the pure parts with Vitest tests: the plan and its rules, the set and its limits, the
  flood fill, the key colour, the quality ladder, WebP and PNG headers, checks, set comparison and
  the command line. `committed-set.test.ts` guards the committed files.
- `capture/` holds the Playwright scene (page objects and helpers of `e2e/` are imported, not
  changed), the player of the plan and the browser-side steps. It runs a browser, so like `e2e/` it
  is not measured by Vitest coverage.
