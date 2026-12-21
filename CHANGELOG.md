# Changelog

All notable changes to OpenResus. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

OpenResus lives at <https://github.com/david-sykora/openresus>.

## 1.4.0 - 2026-12-21

- **Shock artefact on the ECG.** MonitorC3, MonitorD3 and MonitorG1 now draw a short artefact on
  every ECG curve when they deliver a shock (manual, synchronised or AED): the curve saturates for a
  moment and returns to the baseline before the pause after the shock. MonitorC3 shows it in the
  12-lead record too, when the shock falls into the record. MonitorL15 already drew it. A device
  draws only the shocks it delivered itself, so MonitorB8, which gives no therapy, draws none.
- **Scenario format page.** `docs/scenarios/format.md` describes the scenario file for authors:
  every field with its type, default and limits, the rhythm ids, the validator codes, a minimal and
  a full example and a prompt for a language model. The reference section is written from the schema
  by `pnpm data:gen`, so `pnpm data:check` fails when the page is stale.
- **`pnpm scenario:check <file>...`** checks scenario files with the rules of the upload, prints
  one line per problem and exits 0, 1 or 2.
- **Links under the upload.** The block "Custom scenario" in the setup links to the format page, to
  the built-in scenarios as patterns and to the prompt for a language model.

## 1.3.1 - 2026-12-18

The first release of the public repository. It contains everything listed under 1.3.0, which was
published only as a container image, and the corrections below. The image of 1.3.1 replaces that of
1.3.0.

- **Licence texts.** The server build, the web app, the container image and the Raspberry Pi image
  now contain the licence texts: `LICENSE`, `THIRD-PARTY-NOTICES.txt` (the bundled packages, fonts
  and data) and `OFL.txt` (the screen fonts). The About dialog links the third-party licences.
- **Arrest scenarios.** ALS adult and ALS child: adrenaline and amiodarone are tasks after the third
  shock, a phase without drugs follows the second shock, and ROSC follows the fourth shock. Both
  scenarios have version 2; the debriefing of a training run with version 1 shows no checklist.
- **Scenario import.** A hostile file can no longer block the server: an imported file may have at
  most 30 000 YAML tokens, 32 levels of nesting and 50 items in one list, and no aliases; one
  address may import 10 files per minute. An alias and a file over the limits have their own
  message.
- **Dependencies.** The packages with known vulnerabilities are updated, in the product and in the
  development tools. The container image and the Raspberry Pi image run Node.js 24.24.0, a security
  release.
- **Clinical corrections.** Several scenarios, the patient model and the alarms of the devices
  follow the 2025 resuscitation guidelines more closely:
  - Below 30 °C the hypothermia scenario gives adrenaline once and the next doses after
    rewarming, and in the bradycardia scenario atropine is no longer a key task: the pacing
    decision with a second-line drug is. Both scenarios have version 2.
  - Pacing has no mechanical capture in ventricular fibrillation, polymorphic VT and pulseless VT;
    in asystole and PEA it has one only when the instructor switches it on.
  - The shock advisory analysis decides from the ECG only, not from the pulse of the patient.
  - MonitorB8 and MonitorD3 raise the apnoea alarm during CPR without ventilation and still show the
    EtCO2 of the compressions. On MonitorD3 the apnoea time goes on after the sampling line is
    disconnected.
  - MonitorG1 paces only with the therapy electrodes attached: it asks for them, and taking them
    off stops the pacing.
  - The menu `Arrh. Threshold` of MonitorD3 shows the paediatric factory values for the category
    Ped.
  - The phases of ALS adult, ALS child and the hypothermic arrest that wait for a shock show a
    coarse VF, for which the shock advisory analysis advises a shock.
  - In the arrest in pregnancy the hysterotomy is prepared at once and decided as soon as
    possible. The seizure and the stroke scenarios have a phase of care after an arrest. The
    tachycardia, trauma, stroke and child trauma scenarios correct doses, targets and notes.
  - Every phase with a pulse sets its own oxygen saturation, pressure, breathing rate and EtCO2
    for the age and state of the patient, so no phase falls back to the values of a healthy adult.
  - A transition by time says how long the phase has lasted ("5 minutes in this phase without
    ROSC") instead of what the team failed to do, and ten phases that could be left only by time
    or by hand also end when their treatment tasks are done.
  - The scenarios with new transitions have version 2: acute dyspnoea, arrest in pregnancy, head
    injury, poisoning, post-ROSC adult and child, seizure, sepsis, the sick child, stroke and
    tachycardia with a pulse.
  - Without breathing EtCO2 is 0. During CPR without a pulse a lower EtCO2 of the scenario is
    kept (10 mmHg in the pulmonary embolism), and compressions without breaths draw small pulses
    on the capnogram instead of full waves. MonitorL15 shows a respiratory rate of 0 after 20 s
    without a breath.
  - A fast sinus rhythm has a shorter PR interval, so it no longer looks like an SVT. The ST
    value of the STEMI patterns keeps the depression and the T wave of each stage in proportion,
    and the range of the lateral NSTE depression ends at 2 mm.
  - While pacing captures, a phase can set the pressure and the saturation of the paced patient;
    the paced phases of the bradycardia scenario do, so the instructor no longer types them, and
    show the low pressure of the block when the pacer loses the capture.
  - For 15:2 the metronome of MonitorD3 pauses for one beat and a ventilation phase of 4 s, no
    longer for the pause of 30:2.
- **Clock of the devices.** MonitorL15, MonitorC3, MonitorB8 and MonitorD3 show the real local time
  and date.
- **Texts.** The Ukrainian scenarios are translated again, and the Czech abbreviations of the
  rhythms and of CPR are the same everywhere. The Czech and Ukrainian texts of the control panel
  call the defibrillation pads electrodes.
- **Transmission.** The built-in destinations of a 12-lead report on MonitorL15 and MonitorC3 are
  "Cardiac centre" and "Dispatch" in every language.
- **Setup profiles.** A custom setup profile belongs to the training in which you made it; no other
  training shows or changes it. Custom profiles stored by an earlier version, also by 1.3.0, no
  longer show.
- **Data of earlier versions.** Trainings and settings of a version before 1.3.0 are no longer
  supported: nothing is converted, and the server goes on. A stored training that this version
  cannot read does not open, or it opens and the run screen says that its record could not be
  loaded. Start a new training.
- **Renamed vital signs.** The vital signs for carboxyhaemoglobin and methaemoglobin are `COHb` and
  `MetHb` on the screens, and their keys `cohb` and `methb` in the protocol and in scenario files. A
  scenario file of your own has to use these two keys. The record of a training stored by 1.3.0 in
  which one of the two was set cannot be read.
- **Protocol.** The version of the protocol is 31: reload the pages that are still open after the
  upgrade. A preset sends the rhythm it sets, so the debriefing timeline shows it; drugs can be
  given into the muscle and the nose, and doses are written in the language of the viewer, while a
  dose typed by hand stays as it was typed. The drug catalogue no longer has a single dose of 3 mg
  atropine (bradycardia: 0.5 mg, repeated), and bicarbonate names the strength of its solution.
- **Training setup.** The open list of scenarios no longer closes when a monitor joins before a
  scenario is chosen.
- **Run screen.** The connection dialog shows the QR code of the training. Every fine step of a
  pressure or EtCO2 fader in kPa changes the value. The reason of a transition names the vital sign
  and its unit, for example "systolic pressure below 60 mmHg for 3:00". After the end of the run
  the hint about the bottom bar is gone, and before "End training" the confirmation says that the
  debriefing cannot be opened afterwards. The scenario preview no longer shows "ERC 2025", and when
  it could not be loaded it says so and offers Try again. A number typed into a stepper counts also
  when the field loses the focus, not only on Enter. The event sheet offers the routes i.v., i.o.,
  i.m. and i.n.; a dose with a route of its own (adrenaline 0.5 mg i.m.) is recorded with it, and
  the doses of a drug that is not given by the chosen route are disabled. The tile of a key task
  says that its deadline counts from the start of the phase, and the hint of the electrode RL says
  which monitors report it.
- **Connection.** After a restart of the server, or when a join is refused, the monitors join the
  training again by themselves. Only refused joins count against the join limit of an address, so
  a room that reconnects after a network outage is no longer locked out. The control panel does the
  same: it joins again after a restart, waits longer after each refused join, says when the
  training already has as many control panels as it allows, and offers a reload once its link is
  lost. The server limits the messages of one connection and what it writes to its log about
  refused messages; a monitor keeps a message refused for the rate and sends it again a second
  later.
- **Devices.** MonitorL15 clears the charge when it goes back to advisory monitoring, stops a voice
  prompt when it is switched off and has the neutral factory device ID `SIM-0000`. MonitorD3 ends
  its alarms when a depleted battery switches it off. The alarm volume preview of MonitorB8 no
  longer stops a running alarm, and its heart rate starts afresh after a pause with a rate of 0.
- **Browser storage.** The app starts also when the browser blocks the storage of sites.
- **Sound.** An alarm that started before the first tap on the page sounds once the sound is
  unlocked.
- **Scenario files.** The validator warns about a phase with a pulse that leaves out one of its
  vitals and sets no `hemodynamics`, and the import preview names that phase.
- **No clinical review.** No clinician has reviewed the built-in scenarios. The README, the
  scenario library and the open questions say so: check the scenarios against your local protocol
  before you teach with them.
- **Raspberry Pi image.** `rpi/build.sh` refuses the placeholder name and password of
  `rpi/local.env.example`, and the release steps no longer suggest publishing an image: it holds
  the Wi-Fi password and the administrator's key. The kiosk shows the app in a proportional font
  instead of a monospace one.
- **Container image.** The build context no longer contains the folder `rpi/`, which holds the
  Wi-Fi password and the custom files of a Raspberry Pi build. If you built both images on one
  machine with an earlier version, clear the build cache with `docker builder prune --all`. The
  compose example rotates the logs of the container.
- **Documentation.** The device specifications, the list of assets and the list of sounds are
  shorter and state the behaviour of the simulator only ([ADR
  0035](docs/adr/0035-public-files-state-the-product-only.md)). Every working default of the device
  open questions is adopted. The README says how many built-in scenarios each model runs and which
  sounds of MonitorB8 are silent. `SECURITY.md` and the code of conduct name a second contact.
  `pnpm links:check` replaces the former check of the published files. The disclaimer says that
  short screen texts follow the wording of the device class. The user guide says how a monitor
  screen gets its language and what the optional measurement records, and the About dialog states
  only what that measurement always does. The recorder hides what is typed into fields; training
  codes, the instructor link, every QR code and other shown texts are left out of a recording only
  with the replay settings of `docs/deployment.md`, which needs Umami 3.2.0 for replay. A rhythm
  with a pulse chosen on the run screen brings the vitals of a healthy adult, and the user guide
  says so.

## 1.3.0

Published only as a container image, which 1.3.1 replaces. A fifth simulated monitor, one run screen
for the instructor, a participant who chooses the monitor model on their own device, scenario
import, a production build with a container image and a Raspberry Pi appliance image, and a refined
look of MonitorD3 and MonitorB8. The app now has five devices.

### MonitorG1

- A fifth device, a generic monitor/defibrillator of our own: one
  touch screen with no housing, drawn on a landscape stage and on a portrait phone stage.
- Four vital rows that are always visible (ECG with the lead choice, SpO2 with the pulse, CO2 with
  the breathing rate, NIBP on demand) and two control blocks: manual defibrillation with an energy
  stepper, charge and SYNC, and non-invasive demand pacing.
- It has no sounds, no alarms, no AED analysis, no 12-lead ECG and no editable setup, so a
  training with it offers the 10 scenarios that need none of these.
- Open questions about its behaviour are listed in
  [`docs/devices/monitor-g1/open-questions.md`](docs/devices/monitor-g1/open-questions.md).

### Running a training

- **The participant chooses the model.** The instructor no longer picks a monitor model. The
  participant opens the code or the link, chooses MonitorL15, MonitorC3, MonitorB8, MonitorD3 or
  MonitorG1 on their device, and a scenario is offered when a connected monitor can do what it
  needs. The "Connect a device" field also accepts a pasted or scanned device link.
- **One run screen.** The instructor's control panel is one screen without views to switch: the
  phases of the scenario with their tasks, the rhythm column, the vital signs as faders with the
  sensor switches, and a dock with CPR, the time since the last analysis, the run time and "Record
  an event". Changes can be made at once or prepared and sent together; the debriefing opens over
  the screen and by itself when the run ends.
- **Scenario import.** An instructor can import a scenario from a YAML file into one training; the
  server validates it, shows the problems with line and column, and selects a valid file at once.
  The preview of every scenario now shows its phases and transitions. The authoring guide is
  [`scenarios/README.md`](scenarios/README.md).
- **Touch input and the device menu.** The device pages hold a press with a finger without the
  browser's long-press gestures, and every device page has a menu button with the sound switch,
  "Change device", the main page and "Leave the training". MonitorG1's portrait stage leaves a
  free bar for it.
- **Device pictures in the picker.** Every model on the participant's choose-a-device page is a
  card with a picture of the device next to its name.
- **Devices fit any display.** A device renders on the rectangle of its own art, so on displays
  narrower than 16:9 (16:10, 4:3, a portrait tablet) it is larger; on 16:9 and wider displays
  nothing changes.

### Landing page and setup

- A new landing page with two actions, "New training" and "Connect", the "How it works" section
  and new pictures; a new training setup on one page with the connection QR code and link, the
  scenario list with its preview, the transitions between phases and a "More" page.
- Every text says "training" instead of "session".
- The About dialog shows the copyright line and a link to the repository.
- The bottom row of the landing page has text links "Instagram" and "Facebook", opened in a new tab.
- The page header of the landing page, the participant's picker, the setup and the gallery fits a
  320 px window; the page no longer scrolls sideways.

### Optional analytics

- An operator can measure the use of their own instance with their own [Umami](https://umami.is/)
  installation. It is **off by default**: the container image sets nothing, the Raspberry Pi image
  never turns it on, and it starts only when the operator sets `ANALYTICS_SCRIPT_URL` and
  `ANALYTICS_WEBSITE_ID` (and, for session replay, `ANALYTICS_RECORDER_URL`). OpenResus bundles no
  analytics code and sends nothing to any other server; with the variables unset nothing changes
  ([`docs/deployment.md`](docs/deployment.md), "Optional analytics").
- When it is on, the measurement covers page views, the events of a training (commands and device
  actions, with the role of the sender and a reference to the training).
  Addresses are masked before they are sent: no query, no fragment, and session codes and instructor
  tokens are not part of the measurement. A session recording, which the recorder makes by itself,
  holds the address of the page as the browser shows it, with the code in `/d/<code>`.
- Session replay runs by default when a recorder is configured. The recorder hides what is typed
  into fields; training codes, the instructor link, every QR code and other shown texts are left out
  only with the replay settings of `docs/deployment.md`. A visitor can switch the recording off with
  the switch "Screen recording" in the About dialog, which also says that the instance measures
  visits and the use of the app and records the screen. This stops the recording, not the
  measurement.
- While analytics is on, the server sends `Cross-Origin-Resource-Policy: same-site` instead of
  `same-origin`, so that the replay player of an instance on the same site can load the device
  pictures of a recording, and the Content Security Policy gains only the origin of the tracker
  script ([ADR 0034](docs/adr/0034-optional-third-party-analytics.md)).

### Look of MonitorD3 and MonitorB8

- The fronts and the screens of the two devices have a refined look. Behaviour
  does not change.

### Platform

- A production build: the server bundle serves the web app, `/api` and Socket.IO from one process
  without the source tree and without `node_modules` ([ADR
  0025](docs/adr/0025-raspberry-pi-appliance-image.md)).
- A container image for `linux/amd64` and `linux/arm64` that runs it, with its database in a
  volume. It is published on Docker Hub as `openresus/openresus` and is the preferred way to run
  OpenResus ([`docker/README.md`](docker/README.md)).
- An offline Raspberry Pi 4 appliance image with its own access point and a kiosk browser,
  optional local customisation (touch calibration, sound output) and a calibration helper
  ([`rpi/README.md`](rpi/README.md)).
- Protocol version 28: the session has no monitor model of its own any more.
- The web app no longer reports an `eval` violation of the content security policy.

### Documentation

- ADRs 0023, 0024, 0025, 0027, 0030, 0031, 0032 and 0034 are accepted; the documentation has an
  index with a glossary of its identifiers ([`docs/README.md`](docs/README.md)).

### Not in 1.3

The alarm systems of MonitorL15 and MonitorC3, trends, invasive pressures and printing, recorded
voice prompts for MonitorD3, and a library or an export of imported scenarios. The full list of
ideas is in [`docs/ideas.md`](docs/ideas.md).

**The built-in scenarios have not had a clinical review.** They are training content written from
the 2025 resuscitation guidelines, not clinical guidance; their open clinical questions are listed
in [`docs/scenarios/open-questions.md`](docs/scenarios/open-questions.md). Never use them for
clinical decisions.

## 1.2.0 - 2026-11-25

A fourth device: MonitorD3, a compact monitor/defibrillator with its own alarm system. The whole
app now has four devices.

### MonitorD3

- A 7-inch 800 x 480 screen with three soft keys, a navigation knob, a mode knob that also
  switches the device on and off, and a therapy column with energy keys, Charge and Shock, drawn
  as vector artwork. Every function outside the modelled basics shows the Not Implemented
  notice.
- Monitoring: ECG over pads or the lead cable with arrhythmia detection, SpO2 and pulse rate,
  CO2, and NIBP (manual and interval), with their menus and settings.
- Manual defibrillation with the charge model and the impedance indicator, synchronised
  cardioversion, a CPR metronome, an AED mode with the shock advisory analysis and its prompts,
  and demand or fixed non-invasive pacing.
- A full alarm system built from the shared alarm blocks: limits and priorities, physiological,
  arrhythmia, technical and pacer alarms, the alarm areas, symbols and lamp, alarm
  tones, alarm pause and reset, and the `Alarm Setup` menu.
- The AED voice prompts are shown as text on the screen and are silent; recorded prompts are later
  work. Tones whose form is an open question are marked unsure in
  [`docs/sounds.md`](docs/sounds.md).
- MonitorD3 has no 12-lead ECG, so a session with it offers only the scenarios that do not wait
  for a 12-lead.
- Built-in setup profiles `factory`, `als-training` and `aed-training`; the settings editor covers
  every MonitorD3 setting.
- Open questions about its behaviour, each with the working default in force, are listed in
  [`docs/devices/monitor-d3/open-questions.md`](docs/devices/monitor-d3/open-questions.md).

### Platform

- MonitorD3 in the protocol and the server, with an energy minimum of 1 J. Protocol version 25.
- Landing page, session setup, model pickers, README and documentation name four devices; new
  landing pictures of MonitorD3 and of the session setup with four model cards.
- Steadier screenshot tests of MonitorD3: the page clock is aligned to the frame grid before
  each picture.

### Not in 1.2

The alarm systems of MonitorL15 and MonitorC3, recorded voice prompts, paddles, trends, the
recorder, events review and data export on MonitorD3, and alarms in the run record or the
debriefing. The full list of ideas is in [`docs/ideas.md`](docs/ideas.md).

## 1.1.0 - 2026-11-22

A third device: MonitorB8, a bedside patient monitor without therapy and the first model of
OpenResus with an alarm system. The whole app now has three devices.

### MonitorB8

- A 19-inch touch display with a rotary knob and one on/standby button, drawn as vector
  artwork; a 1280 x 1024 screen with waveform rows, parameter windows, the main menu bar and menu
  panels. Every function outside the modelled basics shows the Not Implemented notice.
- ECG, SpO2, NIBP (manual, cycling and STAT, with failures set by the instructor), CO2 with the
  respiration rate and temperature, with their menus and settings.
- A full alarm system: limits and priorities, physiological, arrhythmia and technical alarms, the
  alarm area and windows, the alarm light, alarm tones, audio pause, audio-off groups,
  latching and the `Alarms Setup` menu with the parameter alarm tabs, auto and default limits.
- The 12-lead analysis on the device and in the shared 12-lead view, with saved reports.
- Built-in setup profiles `factory`, `als-training` and `alarm-training`; the settings editor
  covers every MonitorB8 setting.
- Open questions about its behaviour, each with the working default in force, are listed in
  [`docs/devices/monitor-b8/open-questions.md`](docs/devices/monitor-b8/open-questions.md).

### Platform

- Models without therapy: the control panel shows only the controls a model supports, and a
  session offers only the scenarios the chosen model can run (ADR 0023). Protocol version 24.
- Shared alarm building blocks in `@openresus/device-sdk/alarms` (ADR 0024); MonitorL15 and
  MonitorC3 keep their deferred alarm state.
- The settings editor steps, shows and accepts typed decimal values for fields with a decimal step.
- Landing page, session setup, model pickers, README and documentation name three devices; new
  landing pictures of MonitorB8 and of the session setup with three model cards.

### Not in 1.1

The alarm systems of MonitorL15 and MonitorC3, trends, invasive pressures, printing, patient data
and networks on MonitorB8, and alarms in the run record or the debriefing. The full list of ideas
is in [`docs/ideas.md`](docs/ideas.md).

## 1.0.0 - 2026-11-08

The first release of the rewritten OpenResus.

### Sessions and the web app

- Landing page with pictures of the app, session setup in two steps (monitor model, setup profile,
  scenario or manual mode) and a connection step with QR codes and links for the monitor and a
  second control panel.
- Instructor tokens, crypto-random session codes, strict CORS, rate limits, session retention and
  Zod validation at every REST and Socket.IO boundary; SQLite storage.
- Several monitors of either model per session; a monitor can be added or its model changed during
  a run, which resets the device but never the patient.
- Automatic reconnection with an authoritative server snapshot.
- One design system with a light and a dark theme; layouts from phone to TV.
- English, Czech and Ukrainian in the app, on the device screens and in the scenarios.

### Patient and waveforms

- Server-owned patient model: 23 rhythms with default vitals, vitals with instant or trended
  changes, the hemodynamic state, sensors attached to the patient, CPR with its artefacts, and the
  effect of pacing capture.
- Phase-continuous waveform engine on a 3-D heart vector: ECG in every lead, pleth and capnogram,
  CPR and shock artefacts.
- Acute coronary syndrome: fifteen presets with stages for the 12-lead ECG.

### Control panel

- Controls for the patient, the monitors and the scenario with a stable dock: run timer with pause, the analysis row
  and the CPR switch.
- Event sheet with a medication catalogue and notes; units dialog (EtCO2, temperature, blood
  pressure).
- Debriefing from the append-only run record, also readable from a second control panel.

### MonitorL15

- Power, self-test and setup profiles; monitoring of ECG, SpO2, EtCO2 and NIBP with area menus and
  the channel dialog.
- AED with voice prompts, manual defibrillation, synchronised cardioversion, pacing and the CPR
  metronome.
- 12-lead ECG with the shared 12-lead view, and its transmission.

### MonitorC3

- The second monitor/defibrillator, keyed with a jog dial and seven softkeys, with the same
  functions as MonitorL15, including OVERDRIVE pacing and
  the 12-lead ECG.

### Sounds

- Voice prompts (English) and a metronome sound for both monitors.

### Device artwork

- Both monitor/defibrillators show vector artwork of the front panel with its controls. The key
  labels are outlines, so they look the same in every browser.

### Scenarios

- Scenarios as the story of one patient in phases: each phase sets the patient, describes the
  situation, lists the team's tasks (ticked by hand or by device actions, with deadlines) and
  names what can follow, automatically or after the instructor confirms.
- 26 built-in scenarios in English, Czech and Ukrainian, among them `motorcycle-impalement`: a
  motorcyclist with multiple trauma, a gurgling airway, shock with a cuff that measures nothing, a
  stick impaled from behind that the fire brigade cuts, an unstable femur, the HEMS decision and
  every point of the ATMIST pre-alert scored on its own.
- **The built-in scenarios have not had a clinical review.** They are training content written
  from the 2025 resuscitation guidelines, not clinical guidance; their open clinical questions are
  listed in [`docs/scenarios/open-questions.md`](docs/scenarios/open-questions.md). Never use them
  for clinical decisions.

### Repository

- Figure tests compare pixels instead of PNG bytes, the documentation and the device specifications
  follow the code, dead code and unused images are removed, and the contributor guide and
  `tools/README.md` describe how to start and what each tool does.

### Not in 1.0

The alarm system of both monitors, invasive pressures, temperature, device trends, printing, the
EVENT key and Event Summary, archives and most `Options` rows of MonitorL15. The full list of ideas
is in [`docs/ideas.md`](docs/ideas.md).
