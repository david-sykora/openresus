# Physiology (patient model)

`@openresus/physiology` is the patient model, a pure library. The server runs one model per session
and ticks it with the injected clock (4 Hz).

## Patient state

| Group                   | Content                                                                                                                                                            |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Rhythm                  | `id` (catalogue key), `category`, `generator` (id and parameters, for example `rateVariability`), `rateBpm`, `amplitudeMv`, `shockAdvisory`, `seed`, `startedAtMs` |
| Vitals (current values) | `hr` (derived from rhythm), `spo2`, `systolic`, `diastolic`, `etco2`, `rr`, `temperatureC`, `perfusionIndex`, `cohb`, `methb`                                      |
| Targets                 | For each vital: target value, start value, start time, duration, easing (`linear`, `easeInOut`)                                                                    |
| Attachments             | `pads`, `ecgLeads` (`none`, `limb3`, `limb5`, `twelveLead`, per-electrode off list), `spo2Probe`, `nibpCuff`, `co2Line`, `tempProbe`                               |
| Flags                   | `cprInProgress`, `cprQuality` (0-1), `motion`, `ecgNoise`, `forceMeasurable`, `pulsePresent` (derived), `pacingCaptured` (derived)                                 |
| Pacing response         | `captureThresholdMa`, `mechanicalCapture` (boolean), `pacedVitals` (`systolic`, `diastolic`, `spo2`)                                                               |
| ECG pathology           | `ecgPathology`: `preset`, `stMm`, `stage`, `sinceMs` (session time of the last change), `previous` (the value before it); `none` for a new patient                 |
| Seeds                   | `seed` for waveform generation (changes only on rhythm change)                                                                                                     |

The snapshot sent to clients (`PatientSnapshot`) is this state evaluated at the current session time
(targets already interpolated), plus `seq`. Its `rhythm` field is self-contained: catalogue id, the
waveform `generator` descriptor, rhythm parameters, `seed`, the `shockAdvisory` descriptor and the
start time of the rhythm. Devices never need the rhythm catalogue (they may not import
`physiology`); the schemas for these descriptors live in `protocol`.

The rhythm catalogue and presets are authored as YAML. `tools/data-codegen` turns them into typed,
schema-validated TypeScript modules (`*.generated.ts`, checked for freshness in `pnpm verify`), so
the pure package never does I/O.

## Rhythm catalogue

Rhythms are data (`packages/physiology/data/rhythms/*.yaml`), validated by `RhythmDefinitionSchema`
(`packages/physiology/src/catalogue/rhythm-definition.ts`). Each entry:

| Field                         | Meaning                                                                                               |
| ----------------------------- | ----------------------------------------------------------------------------------------------------- |
| `id`, `labelKey`              | stable key, i18n label (`physiology.rhythm.<camelCaseName>`)                                          |
| `category`                    | `perfusing`, `nonPerfusing`                                                                           |
| `defaultRateBpm`, `rateRange` | for HR and beat schedule; both `null` for a rhythm without a rate                                     |
| `defaultAmplitudeMv`          | ECG amplitude when the command gives none                                                             |
| `generator`                   | waveform generator id and parameters (see [`waveforms.md`](waveforms.md))                             |
| `shockAdvisory`               | `{ peakToPeakMv, rateBpm, qrsMs, pulseless }` descriptors used by device-side shock advisory analysis |
| `defaultVitals`               | the vitals that apply with the rhythm                                                                 |
| `selectable`                  | whether the control panel offers the rhythm (`false` for `paced`)                                     |

A rhythm has no fields of its own for the 12-lead ECG, the pleth or the
capnogram. The devices derive the 12-lead from the generator and the ECG
pathology of the patient ([`twelve-lead.md`](twelve-lead.md)), and the pleth,
the pressures and the capnogram from the rhythm, the vitals, the flags and
`respiration` ([`waveforms.md`](waveforms.md), "Pleth, pressure and capnogram
sampling").

Initial catalogue: sinus (normal, brady, tachy), AF, flutter, SVT, junctional, monomorphic VT (with
and without pulse), polymorphic VT / torsades, VF coarse, VF fine, bundle branch blocks (left and
right), first-degree AV block, Mobitz I, Mobitz II, third-degree AV block, asystole, PEA,
idioventricular, paced rhythm (generated, not selectable).

## Derived rules

| Rule       | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pulse      | `pulsePresent = category == perfusing && (systolic >= 50 \|\| forceMeasurable)`. The threshold is configurable per scenario; `forceMeasurable` is the instructor's override (VO-01). Pacing capture replaces the rule: no pulse for electrical capture without mechanical capture, and with both the pulse follows `pacingResponse.pacedVitals.systolic`; VF, polymorphic VT and pulseless VT never capture mechanically, asystole and PEA only when the instructor switches it on (PM-03). Without pulse: SpO2 pleth flat, NIBP fails, IP shows CPR-driven pressure only.                                                                                                                                                                      |
| CPR        | While `cprInProgress`: CO2 = `cprQuality`-driven value (10-20 mmHg typical), IP/pleth show compression waveforms, ECG gets artefact (device side).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Pacing     | On `pacingChanged` with current >= threshold and rate > intrinsic rate: electrical capture; HR (patient) = pacing rate; if `mechanicalCapture`, SpO2 and BP are the `pacedVitals` of the pacing response and the pulse follows them (see "Derived rules (at snapshot time)"). The device draws paced complexes at its own pulse times (see `waveforms.md`).                                                                                                                                                                                                                                                                                                                                                                                     |
| Shock      | `defibrillate` is passed to the scenario runtime. Without a scenario nothing converts automatically and nothing is random: the instructor arms the outcome of the next shock in advance (`setNextShockOutcome`: nothing, a preset or a rhythm) and the next accepted shock applies it once (preset at once, rhythm with the vitals kept), see `protocol.md` "Shock outcome". An outcome that changes the rhythm id starts with 2 s of asystole; the pause, what drops the pending outcome and what a restart rebuilds are in "Post-shock isoelectric pause" below. A scenario has no shock rules of its own (no outcome, delay or probability): after a shock it moves on through its own transitions and the patient values of the next phase. |
| Medication | A drug is recorded with `recordEvent` (event sheet) and only noted in the run record: it changes nothing on the patient. A scenario that wants an effect moves to a phase with other patient values.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Trends     | Every vital change is a target with duration; the model never jumps unless duration is 0.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

## Presets

Presets are data (`packages/physiology/data/presets/*.yaml`): a named combination
of rhythm, vitals and flags (Normal, PEA, pVT, VF, asystole, ROSC; worsening and
improving steps).

**Vitals only (US-01).** `applyPreset` has an optional `vitalsOnly`. When
it is `true`, only the preset's `vitals` are applied, without `hr`, as vital
trends over `transitionMs`: the rhythm, the rhythm rate, the `vitalSteps` and
the flags are not touched. It is refused for a preset without vitals besides
`hr` (`worsening`, `improving`). The panel's "Stable | Unstable" control
sends `setHemodynamics`, which moves the same
vitals (see "Hemodynamic state" below): "Stable" applies the vitals of
the preset `normal` (SpO2 98,
systolic 120, diastolic 80, EtCO2 38, RR 16), "Unstable" those of the preset
`rosc` (SpO2 92, systolic 90, diastolic 60, EtCO2 35, RR 20), both for a
perfusing rhythm only and without changing the rhythm or the heart rate. The
values come from the generated preset data (`catalogue/presets.generated.ts`),
never from a copy in the web app. This is a workaround for
the missing per-rhythm default vitals (OQ-111).

**Forced measurement (VO-01).** The state flag `forceMeasurable`
(default `false`, set by `setFlags`) makes a perfusing rhythm have a pulse
whatever the systolic pressure, so the snapshot carries SpO2, systolic,
diastolic and mean and the monitor measures them without a device change. For a
non-perfusing rhythm it has no effect (the server refuses to set it to `true`
there, see `protocol.md`) but the flag is kept. One flag serves SpO2 and blood
pressure together.

## Determinism

- No `Date.now`, no `Math.random`. The model gets `Clock` and `Rng`.
- Given the same initial state, seed and command sequence with the same
  timestamps, the snapshots are identical (property-tested).

## Patient model

The package exports a pure model. The catalogue is injected through the `PatientCatalogue` interface
(`rhythm(id)`, `preset(id)`); its content is described in "Catalogue data"
below.

| Function                                    | Behaviour                                                                                                                                                                                                                                                |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createPatientState(init)`                  | First state: every vital holds its value (a steady target), no flag set, no ECG pathology (unless the init states one), no pacing report, `seq` 0.                                                                                                       |
| `evaluateVital(target, atMs)`               | Before `startMs` the value is `from`; from `startMs + durationMs` on it is `to`; in between it is interpolated (`linear`, or `easeInOut` as the smooth step `3p^2 - 2p^3`) and never leaves the range of `from` and `to`. Duration 0 jumps at `startMs`. |
| `createSnapshot(state, atMs)`               | `PatientSnapshot` of the state at a session time: targets interpolated, temperature rounded to 0.1, perfusion index to 0.01, MetHb to 0.1, every other vital to an integer, derived rules applied, `seq` of the state.                                   |
| `applyCommand(state, command, context)`     | `setRhythm`, `setVitals`, `applyPreset`, `setAttachment`, `setFlags`, `setPacingResponse`, `setEcgPathology`; returns a new state with `seq` + 1. Unknown rhythm or preset: `PhysiologyError` (`UNKNOWN_RHYTHM`, `UNKNOWN_PRESET`), state unchanged.     |
| `applyDeviceAction(state, action, context)` | `pacingChanged` stores the device's report and increases `seq`; every other action returns the same state.                                                                                                                                               |

The `context` is `{ catalogue, clock, rng }`. The clock's `now()` is the
session time in milliseconds (rounded down); the model reads no other time.

**Commands.** A command changes the state at the context clock's time.

- `setRhythm`: the rhythm starts now. Its seed is drawn from the `rhythm` fork of the `Rng`, further
  forked by the number of the command (a fork does not advance its parent, so the number keeps the
  seeds of different commands apart). `rateBpm` and `amplitudeMv` replace the catalogue defaults,
  and the shock advisory descriptor follows them: its `rateBpm` is the effective rate (the catalogue
  value stays for a rhythm without a rate), and its `peakToPeakMv` scales with the amplitude
  relative to the catalogue's default amplitude, at most 30 mV (unchanged when the default amplitude
  is 0). Unless `keepVitals` is `true`, the default vitals of the rhythm apply at once: `hr` is the
  rhythm rate for a perfusing rhythm, and for a non-perfusing rhythm the default `hr` of the
  catalogue entry or 0. With `keepVitals: true` the heart rate and the rate of a perfusing rhythm
  follow each other (see "Heart rate and rhythm rate").
- `setVitals`: each named vital starts a new target from the value it has now to
  the new value over `transitionMs` (linear); 0 changes it at once. A new `hr`
  also moves the rhythm rate (see "Heart rate and rhythm rate").
- `applyPreset`: switches to the preset's rhythm if it has one (the vitals are
  kept, the preset states its own), moves the preset's vitals over
  `transitionMs` (with the preset's easing, linear by default) and sets its
  flags at once. With `vitalsOnly: true` it moves only the vitals without `hr`
  (see "Presets"; `PRESET_WITHOUT_VITALS` for a preset that has none). A relative step of `hr` also moves the rhythm rate (see
  "Heart rate and rhythm rate"); the preset's own `vitals` and rhythm do not.
- Mean pressure: when `setVitals`, a preset or the default vitals of a rhythm
  give `systolic` and `diastolic` but no `mean`, the model derives
  `mean = round((systolic + 2 * diastolic) / 3)` mmHg. An explicit `mean` wins;
  with only one of the two pressures nothing is derived.
- `setPacingResponse` (PM-06): replaces the given fields of the pacing response
  (`captureThresholdMa`, `mechanicalCapture`, `pacedVitals` as a whole) and keeps the others, at once
  and without a trend; what `mechanicalCapture` does during an arrest is in "Pacing" below.
  The capture decision and the pulse rule below use the new values from the next snapshot on.
- `setEcgPathology` (PX-05): sets the pathology to the command's value at once, without a trend, with the command's
  session time as `sinceMs` and the value before it (`preset`, `stMm`, `stage`) as `previous`, also when the new value equals the
  old one. It is a patient property (ADR 0017): `setRhythm`, `applyPreset`, `setVitals`, `setAttachment`, `setFlags` and
  `setPacingResponse` never change it, and the snapshot carries the state's value unchanged. The command's rules are in the
  schema (`protocol.md`), so the model checks nothing.
- `setAttachment`, `setFlags`: replace the named attachment or flags at once
  (`forceMeasurable` included).

**Derived rules (at snapshot time).**

- **Pulse.** `pulsePresent` when the rhythm is perfusing and the rounded systolic pressure is at
  least the pulse threshold (50 mmHg unless the state says otherwise) or `forceMeasurable` is set
  (VO-01). While pacing captures the heart this changes (PM-03): with mechanical capture the
  pulse is present when the rounded `pacedVitals.systolic` reaches the threshold, without any
  effect of `forceMeasurable`; without mechanical capture there is no pulse.
  Without a pulse SpO2, systolic, diastolic and mean are `null`.
- **CPR.** While `cprInProgress`, EtCO2 is `10 + 10 * cprQuality` mmHg. `cprQuality` is 0.8 unless
  the state is created with another value (a model default; no
  command sets it). A patient without a pulse whose own EtCO2 target is above 0 and lower than
  that keeps the lower value during CPR: a phase can so teach a low EtCO2 despite good compressions
  (a pulmonary embolism sets 10 mmHg). The rule reads the end value of the EtCO2 trend, so a trend
  towards 0 (an arrest preset with a transition) shows the compressions all the way and never the
  falling values in between. A higher own value is not shown during CPR without a pulse.
- **No breathing.** Without CPR, a patient whose rounded `rr` is 0 has EtCO2 0, whatever the EtCO2
  target says: nothing is exhaled. Every monitor therefore shows the same value over a flat
  capnogram.
- **Pacing.** The model stores the last `pacingChanged` report.
  - Capture. The heart is captured when the therapy pads are attached (the current reaches the heart
    only through them), pacing is on, `currentMa` is at least `captureThresholdMa` and the pacing
    rate (a quarter of the set rate while paused) is above the intrinsic rate; then `hr` is the
    pacing rate. The device reports `rateBpm` as the set rate with `paused: true` during PAUSE; the
    model derives the quarter rate itself.
  - Mechanical capture. If the patient does not capture mechanically, a captured heart has no pulse.
    If it does (`mechanicalCapture`), the snapshot shows the `pacedVitals` instead of the patient's
    own SpO2 and blood pressure (PM-03): SpO2, systolic and
    diastolic rounded as every vital, mean `round((systolic + 2 * diastolic) / 3)` of the rounded
    pressures, and the pulse rule above. Every other vital stays. The default `pacedVitals` of a new
    session are 90/55 mmHg and 94 %, an author-tunable default.
  - Rhythms without mechanical capture (PM-03). Ventricular fibrillation, polymorphic VT and
    pulseless VT never capture mechanically, whatever the pacing response says, and
    `mechanicalCapture` of a `setPacingResponse` during them is ignored. Asystole and PEA do
    not capture mechanically by default; `setPacingResponse` with `mechanicalCapture: true` during
    that rhythm switches it on, and the next change to another rhythm switches it off again. This
    switch is separate from the pacing response of the perfusing rhythms, which keeps its value
    through the arrest. `pacingResponse.mechanicalCapture` of the snapshot is the value that applies
    to the rhythm of now, so it is `false` in these rhythms until it is switched on.
  - Snapshot flag. `flags.pacingCaptured` is `true` exactly when the heart is captured by this rule
    (`isPacingCaptured`), also when there is no pulse. A device draws captured complexes only while
    it is `true` and otherwise pace markers without capture.
  - The numbers and the curves agree: the waveform engine draws paced pleth and pressure pulses only
    when `flags.pulsePresent` is set (see `waveforms.md`).

## Heart rate and rhythm rate (SR-10)

The heart rate `hr` is a vital and the rhythm rate is the rate of the drawn beats. For a perfusing
rhythm with a `rateRange` they are kept together. For every other rhythm (non-perfusing, or without
a range) they stay separate. A change of `hr` moves the rhythm rate. A rhythm change of the control panel does
not change the vitals: the panel always sends `keepVitals: true`.

- **`setVitals` and preset steps.** A command that gives a new `hr` (`setVitals`, or a preset's
  relative `hr` step) also moves the rhythm rate to the same value over the same `transitionMs` and
  easing, rounded to whole bpm. The rate starts from the rate the rhythm has now, also when an
  earlier change is still moving it.
  - The rate is not clamped to the `rateRange` (RP-06): it follows the heart rate outside
    the range and only the bounds of the protocol hold (1 to 300 bpm). A rhythm rate of 125 on a
    rhythm with the range 60 to 100 reaches the devices as 125.
  - `rateRange` stays in the catalogue and in `GET /api/rhythms` (the panel shows it and warns
    outside it) and, with the category `perfusing`, decides whether the rate follows at all. An
    explicit `rateBpm` of `setRhythm` is still checked against the range.
  - A preset's own `vitals` and rhythm do not move the rate, so the presets of the catalogue and
    their baselines do not change.
- **`setRhythm` with `keepVitals: true`** to such a rhythm: with `rateBpm` the rhythm rate is
  `rateBpm`; without it the rate is the heart rate the patient has now (a trend that is still moving
  counts at its current value), rounded and held inside 1 to 300, instead of the catalogue default.
  In both cases `hr` becomes that rate at once, and every other vital stays. For any other rhythm
  `keepVitals: true` changes nothing but the rhythm. `keepVitals` absent or `false` applies the
  default vitals of the rhythm; presets that switch the rhythm keep their own rate.
- **Moving the rate.** With a transition of 0 the new rate applies at once. Otherwise the state
  holds the moving rate (`rateFollow`: a vital target from the old rate to the new one) and
  `updateRhythmRate(state, context)` steps the rhythm to the whole-bpm rate the target has reached
  at most once per second and at the end of the transition (`seq` + 1 for each step). The runtime
  calls it before every snapshot, like `updateRespiration`. A `setRhythm` drops a moving rate.
- **Phase.** A step does not move the beats the rhythm has already drawn. The new rhythm keeps its
  id, seed and amplitude, and its beat grid starts on the last beat of the old grid at or before the
  time of the step (`startedAtMs`), so the next beat follows one new beat interval after it. After a
  run pause the gateway shifts every anchor by the whole paused time, so the grids the devices draw
  stay the runtime's grids and this still holds (`protocol.md`, "Run pause, rhythm analysis and
  hemodynamic state"). The beat-to-beat variability is seeded by the beat number and so starts again
  with the new grid. Devices handle a step like any rhythm change (`waveforms.md`, "Rhythm change"):
  the old rhythm continues to its next QRS and the signal crosses over within one beat or 500 ms, so
  a step of a few bpm makes no visible jump.

## Hemodynamic state (RP-05, RP-07)

The state holds `hemodynamics` (`stable`, `unstable` or `null`), copied into the snapshot. `setHemodynamics { value,
transitionMs }` moves the vitals of the preset `normal` (`stable`: `hr` 80, `spo2` 98, `systolic` 120,
`diastolic` 80, `etco2` 38, `rr` 16) or `rosc` (`unstable`: `hr` 100, `spo2` 92, `systolic` 90, `diastolic`
60, `etco2` 35, `rr` 20) without the heart rate, as `applyPreset` with `vitalsOnly` does, and sets the field. A `setRhythm`
to a rhythm that is not perfusing sets it back to `null`. `GET /api/presets` lists these vitals unchanged.

## Respiration

The state holds the breath schedule of the patient: a `seed`, a `startedAtMs` and the bookkeeping `breathing` and
`restarts`. `createSnapshot` copies `seed` and `startedAtMs` into `PatientSnapshot.respiration`, which devices pass to
`sampleCapnogram` (see `protocol.md`). `createPatientState` takes an optional `respirationSeed` (the rhythm `seed` when absent); the schedule starts at the start
time of the patient.

`updateRespiration(state, context)` is called at the context clock's time before a snapshot is taken. While the displayed
respiratory rate (rounded) is above 0 it changes nothing, so the seed and the start stay the same through any change of
rhythm, rate or other vitals. When the rate goes from 0 (or `null`) to above 0 it starts a new schedule: the start is the
session time of that evaluation, the seed is `rng.fork("respiration").fork(String(restarts)).int(0, 0xffffffff)` with
`restarts` counted from 0 (`respirationSeed`), and `seq` + 1. Entering apnoea changes only the bookkeeping, nothing a client
sees. The same state and generator always give the same schedule.

## Server runtime

`PatientSessionRuntime` (`apps/server/src/runtime/`) runs this model for one session.

- **Time and generator.** The model's clock reads the session time (0 is the session's `created_at`); its timers are those of
  the injected clock. The generator is `createSeededRng(sessionSeed).fork("patient")`, so two sessions with the same seed
  and the same commands at the same session times give the same snapshots.
- **First patient.** The `normal` preset is applied at once, nothing is attached, no flag is set and `seq` is 0. The first
  rhythm seed comes from the generator like any other; the first breath schedule starts at the session time of the start.
- **Tick.** Every 250 ms the runtime calls `updateRespiration` and `updateRhythmRate`, takes a snapshot of the state at the session time and
  publishes it with `seq` + 1 when it differs from the last published one in any displayed value (the snapshot is already
  rounded), or when 2 s have passed since the last publication. `seq` and the evaluation time alone are not a change.
- **Commands.** A command is checked against the catalogue first (`notFound` for an unknown rhythm or preset, `invalidPayload`
  for a rhythm that is not selectable or a rate outside its range); a refused command changes nothing. An accepted one is
  applied with `applyCommand` at the session time of the call, `setPacingResponse` and `setEcgPathology` included (the tick publishes the new snapshot; `ecgPathology` is displayed content). `pacingChanged` goes through `applyDeviceAction`.
- **Pacing capture tracking.** The runtime keeps the capture it saw last: `captured` is
  `flags.pacingCaptured`, and mechanical capture is defined as captured with a pulse
  (`flags.pacingCaptured` and `flags.pulsePresent`, so never without `captured`).
  - After every published snapshot the runtime compares both values with the previous ones. When
    either differs it tells its capture listeners once with the new values, the session time of that
    snapshot and the device instance whose `pacingChanged` was applied last, which the runtime
    remembers for this purpose. The gateway writes the log entry `pacingCaptureChanged` from it
    (`protocol.md`). Nothing is reported when nothing changed, and the initial state (no pacing) is
    not a change.
  - All causes go through the snapshot, so they need no separate code: `pacingChanged` (on, off, a
    current across the threshold, a rate across the intrinsic rate, PAUSE), `setPacingResponse`
    (threshold, mechanical capture, paced vitals), a rhythm or preset change of the intrinsic rate
    and the pads being removed or attached.
  - A restart builds a new runtime from the initial patient and passes in the values of the newest
    `pacingCaptureChanged` entry and its device. The first snapshot that differs from them is one
    more entry (a "Capture lost" after a restart is expected), and a restarted patient that
    shows the logged capture writes none.
  - The capture rule itself is unchanged (`isPacingCaptured`).
- **Post-shock isoelectric pause.** A shock that changes the rhythm does not jump to the new
  rhythm: the patient shows asystole first, then the outcome. The length is
  `POST_SHOCK_ISOELECTRIC_PAUSE_MS` = 2000 ms (`@openresus/physiology`). This is a model default of
  the simulator, and it is fixed:
  there is no setting for the length and no per-outcome switch.
  - **Which outcomes pause.** `isRhythmChanging(currentRhythmId, outcome, catalogue)` decides: `unchanged` never changes the rhythm;
    a `rhythm` outcome changes it when its rhythm id differs from the current one (a new rate alone is not a change); a `preset`
    outcome changes it when the preset has a rhythm whose id differs from the current one (`worsening` and `improving` have none).
    An outcome that does not change the rhythm id is applied at once, with no pause and no pause field in the log entry.
  - **What happens.** The runtime sets the rhythm `asystole` with the vitals kept, at the session time of the shock (it is an
    internal step: not logged and not an instructor command), remembers the outcome and applies it itself 2000 ms after the
    shock. The due time is checked at the start of every tick: the first tick whose session time is at or after it applies
    the outcome with that tick's time (so the shock should fall on a tick boundary when an exact moment matters). The log entry
    `shockOutcomeApplied` is written at the shock with `isoelectricPauseMs: 2000`; the deferred step writes nothing.
  - **One entry point.** On the server, `schedulePostShockOutcome(session, outcome, atMs)` does this for an outcome and returns the
    pause length used (0 or 2000), or the failure when the catalogue refuses the outcome. The armed outcome of a device's shock
    uses it; it is the only caller (a scenario moves on after a shock with its own transitions and patient values).
  - **Cancellation.** The outcome that waits is dropped, without a log entry of its own, by an accepted `setRhythm`, `applyPreset`
    (also `vitalsOnly`) or `setVitals`, and by an accepted, non-duplicate `defibrillate` of any device; the later command wins. The
    patient values a scenario applies at a phase change cancel it the same way, because the rule sits in the patient command path. Refused
    commands, `setFlags`, `setAttachment`, `setPacingResponse`, `setNextShockOutcome` and other device actions do not cancel it. A
    second shock during the pause therefore leaves the patient in asystole unless a new outcome is armed for it (that outcome then
    starts its own pause). Ending the session drops the outcome.
  - **Restart.** The runtime is built from the initial patient, so the pause is not shown again. The outcome is rebuilt from the
    newest `shockOutcomeApplied` entry that has an `isoelectricPauseMs` when the end of the pause (shock time plus pause) lies
    after the restored session time and no `setRhythm`, `applyPreset`, `setVitals` or `defibrillate` entry has a higher `seq`. It is
    applied at its original due time; after the due time nothing is applied or logged.
  - **Pacing capture entries.** They follow the published snapshots, so an entry written during the pause is the change
    its snapshot shows (a paced pulse ends with the asystole of the pause, PM-03) and the change the outcome causes is written
    at the tick that applies it.
- **Failures.** A failing tick or a failing listener is logged and does not stop the runtime. After `dispose` the timer is
  gone, listeners are forgotten and commands answer `sessionEnded`.

## Catalogue data

`tools/data-codegen` (`pnpm data:gen`, checked by `pnpm data:check` in `pnpm verify`) builds the
catalogue:

1. It reads `packages/physiology/data/rhythms/*.yaml` and
   `packages/physiology/data/presets/*.yaml`. Each file is a list of entries, in file name order,
   with a comment block citing the sources of its values. YAML is parsed without custom tags.
2. It validates every entry with `RhythmDefinitionSchema` and `PresetDefinitionSchema`. Physiology
   exports them; the subpath `@openresus/physiology/catalogue` has them without the generated data.
3. It checks that ids and label keys are unique, that each preset names a rhythm of the catalogue,
   and that every `labelKey` exists in `packages/i18n/locales/<locale>/physiology.json` of every
   locale.
4. It writes `packages/physiology/src/catalogue/rhythms.generated.ts` and `presets.generated.ts`.

`createPatientCatalogue()` validates the generated entries again and implements `PatientCatalogue`.
It also lists all rhythms and presets (`rhythms`, `presets`) for the control panel and the server
route. Invalid data throws `PhysiologyError` `INVALID_CATALOGUE`.

**Rhythm entry.** The fields are those of the table in "Rhythm catalogue", with these rules:
`rateRange` is `{ minBpm, maxBpm }`, and `defaultRateBpm` and `rateRange` are both `null` for a
rhythm without a rate, otherwise the default is inside the range; `generator` is `{ id, params }`;
`pulseless` of `shockAdvisory` is true exactly for a `nonPerfusing` rhythm. The rate of an entry is
the mean ventricular (QRS) rate.

There are 23 rhythms: 19 base rhythms (with VT in its two forms and VF in its three forms), sinus
bradycardia, sinus tachycardia, `paced` and
`right-bundle-branch-block`. The right block comes after `bundle-branch-block`, which is the
left bundle-branch block (label "Left bundle branch block").
It has QRS 130 ms, label "Right bundle branch block".

**Generators and parameters.** A rhythm's generator must give exactly these
parameters (checked by the schema; implemented by `waveforms`).
Durations in ms, rates in bpm, amplitude in mV, variability as the standard
deviation of the beat interval relative to its mean.

| Generator             | Parameters                                                                                                             | Used by                                                                                          |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `sinus`               | `prMs`, `qrsMs`, `rateVariability`, `morphology` (`normal`, `bundle-branch-block` = left, `right-bundle-branch-block`) | sinus, sinus-bradycardia, sinus-tachycardia, bundle-branch-block, right-bundle-branch-block, pea |
| `atrial-fibrillation` | `qrsMs`, `rateVariability`                                                                                             | atrial-fibrillation                                                                              |
| `atrial-flutter`      | `qrsMs`, `atrialRateBpm`, `conductionRatio` (atrial waves per QRS)                                                     | atrial-flutter                                                                                   |
| `svt`                 | `qrsMs`, `rateVariability`                                                                                             | svt                                                                                              |
| `junctional`          | `qrsMs`, `rateVariability`, `pWave` (`inverted`, `absent`)                                                             | junctional                                                                                       |
| `av-block-1`          | `prMs`, `qrsMs`, `rateVariability`                                                                                     | av-block-1                                                                                       |
| `wenckebach`          | `prStartMs`, `prIncrementMs`, `pWavesPerCycle`, `qrsMs`                                                                | av-block-2-mobitz-1                                                                              |
| `mobitz-2`            | `prMs`, `pWavesPerCycle`, `qrsMs`                                                                                      | av-block-2-mobitz-2                                                                              |
| `av-block-3`          | `atrialRateBpm`, `qrsMs`                                                                                               | av-block-3                                                                                       |
| `ventricular`         | `qrsMs`, `rateVariability`                                                                                             | vt-pulse, vt-pulseless, idioventricular                                                          |
| `polymorphic-vt`      | `qrsMs`, `twistCycleBeats`                                                                                             | polymorphic-vt                                                                                   |
| `fibrillation`        | `amplitudeMv` (equals the entry's `defaultAmplitudeMv`)                                                                | vf, vf-coarse, vf-fine                                                                           |
| `asystole`            | none                                                                                                                   | asystole                                                                                         |
| `paced`               | `qrsMs`                                                                                                                | paced                                                                                            |

**PR interval of a fast sinus rhythm.** The `prMs` of a `sinus` generator is the catalogue value
up to 120 bpm. Above it the rhythm the model builds (`createRhythm`, also when the rate follows
the heart rate) shortens it on a straight line to 80 ms at 180 bpm, which also holds above
(`sinusPrMs`); a catalogue value of 80 ms or less stays. With a fixed 160 ms the P wave in lead II
merged with the T wave of the beat before from about 150 bpm, so a sinus tachycardia of a child
looked like an SVT. The other generators keep their `prMs`. The line is a model choice that keeps
a separate P peak over the whole range of sinus tachycardia; no referenced document gives the
rate dependence (OQ-392 of the monitor L15). A test of the server samples lead II from 101 to
180 bpm and checks that the signal rises again to a P peak after the T wave of the beat before.

**Shock advisory descriptors** are data only; the device decides
(`docs/devices/monitor-l15/06-aed.md`) from the ECG alone, so `pulseless` does not change the
decision. VT with a pulse, pulseless VT and polymorphic VT have a rate of at least 120 bpm and a QRS
of at least 160 ms by default (OQ-047), so a shock is advised for all three; a VT with a lower rate
is an intermediate rhythm, for which no shock is advised by default. VF has a
peak-to-peak amplitude of 0.5 mV (default), 0.8 mV (coarse) and 0.15 mV (fine),
on the sides of the 0.20 mV threshold. Asystole has 0 mV, no rate and no QRS.

**Default vitals.** A perfusing rhythm applies the "Normal" vitals (SpO2 98,
EtCO2 38, RR 16, 120/80), a non-perfusing rhythm 0 (PEA keeps `hr` 80). No
referenced document states rhythm-specific vitals (OQ-111). This is a known limitation: an
idioventricular rhythm at 30/min or an SVT at 180/min chosen in the control panel also shows
120/80 and SpO2 98 until the instructor sets the vitals (or "Unstable"), and a scenario phase with
a pulse writes its own vitals (the validator warns otherwise, `perfusingPhaseWithoutVitals`).

**Presets.** `PresetDefinition` (the model's view) has two additions. `rateBpm`
starts the preset's rhythm at that rate, so the rhythm and the `hr` vital agree
(the Normal preset is sinus 80, ROSC sinus 100). `vitalSteps` are signed
relative changes: after the preset's own `vitals`, each named vital moves by its
step from the value it is heading to (not from its current value, so quick
repeated presses add up), kept inside the vital's range, over the command's
transition; a derived mean pressure follows systolic and diastolic. The six
quick presets (`normal`, `pea`, `pvt`, `vf`, `asystole`, `rosc`) state their
vitals in their data file; `worsening` and `improving`
have steps HR 5, RR 2, BP 5 with opposite signs (the signs are OQ-112).
