# Device SDK

`@openresus/device-sdk` defines what a device is and provides the shared building blocks. A new
device (monitor, syringe pump, ventilator) is a new folder under `devices/` that implements
`DeviceDefinition`. Outside that folder it needs its entries in the per-model registries of
`@openresus/protocol`, a few per-model tables of the control panel, its line in the web app's device
registry and its texts; [Adding a device (checklist)](#adding-a-device-checklist) lists every place.
Most of them are `Record<DeviceId, ...>` tables or exhaustive switches, so the compiler names what
is missing.

## Contract

The blocks show the shape; the exact generic and signal types are defined in code.

```ts
export interface DeviceDefinition<TSetup, TStatus, TCommand = DeviceCommand> {
  readonly manifest: DeviceManifest;
  readonly setupProfileSchema: z.ZodType<TSetup>;
  readonly setupProfiles: Readonly<Record<string, TSetup>>; // includes "factory"
  readonly statusSchema: z.ZodType<TStatus>;
  readonly commandSchema: z.ZodType<TCommand>; // the model's entry of DEVICE_COMMAND_SCHEMAS
  readonly setupFields: readonly SetupFieldDescriptor<TSetup>[];
  readonly derivedSetupValues: readonly DerivedSetupValue<TSetup>[];
  readonly setupLabels?: SetupLabelLookups; // option, group and derived-result texts of the settings form
  readonly ecgLeads?: EcgLeadsDescription; // leads per lead set and the electrodes of each lead
  readonly batterySlotLabelKeys?: Readonly<Record<string, TranslationKey>>; // label of each battery slot
  readonly profileHintKey?: TranslationKey; // hint under the profile select: what applies at once, what at the next power-on (FD-04)
  readonly createDevice: (context: DeviceContext<TSetup, TCommand>) => DeviceInstance<TStatus>;
}

export interface EcgLeadsDescription {
  // names of the leads the model offers for each server lead set ("none", "limb3", "limb5", "twelveLead")
  readonly offeredLeads: Readonly<Record<EcgLeadSet, readonly string[]>>;
  // the electrodes each offered lead is made from
  readonly electrodesOfLeads: readonly EcgLeadElectrodes[]; // { lead: string; electrodes: readonly ElectrodeId[] }
}

export interface DeviceManifest {
  readonly id: DeviceId; // "monitor-l15"
  readonly kind: DeviceKind; // "monitor" | "pump" | "ventilator"
  readonly titleKey: TranslationKey; // i18n key for the display name
  readonly stage: StageSize; // the art rectangle of the device, from its generated layout (ADR 0026); the landscape stage of a device without art
  readonly portraitStage?: StageSize; // the portrait stage of a device without art (ADR 0029); absent: `stage` at every size
  readonly parameters: readonly PatientParameterKey[]; // what the device displays
  readonly actions: readonly DeviceActionType[]; // what it may send
}

export interface DeviceContext<TSetup, TCommand = DeviceCommand> {
  readonly clock: Clock;
  readonly rng: Rng;
  readonly audio: AudioService;
  readonly i18n: Translator;
  readonly setup: TSetup;
  readonly setupProfileId: SetupProfileId; // id of setup; factory, or ?profile= in development
  readonly deviceInstanceId: DeviceInstanceId; // the identity the server gave this device at the join
  readonly patient: ReadonlySignal<PatientSnapshot | undefined>;
  readonly sendAction: (action: DeviceAction) => void;
  readonly logEvent: (entry: EventLogEntry) => void;
  readonly reportStatus: (status: unknown) => void;
  readonly commands: DeviceCommands<TCommand>; // commands of the server
}

export interface DeviceCommands<TCommand = DeviceCommand> {
  readonly subscribe: (listener: (command: TCommand) => void) => () => void;
}

export interface DeviceInstance<TStatus> {
  readonly View: Component; // Solid root component rendered inside FixedStage
  readonly status: ReadonlySignal<TStatus>;
  readonly twelveLead?: TwelveLeadPublication; // 12-lead records and open requests
  readonly dispose: () => void;
}
```

```ts
export interface TwelveLeadPublication {
  readonly records: ReadonlySignal<readonly TwelveLeadRecord[]>; // oldest first
  readonly openRequest: ReadonlySignal<TwelveLeadOpenRequest | undefined>;
}

export interface TwelveLeadOpenRequest {
  readonly recordId: ReportId;
  readonly seq: number; // a new seq asks again for the same record
}
```

Type details fixed by the code:

- `ReadonlySignal<T>` is Solid's `Accessor<T>`.
- `DeviceKind` is `"monitor" | "pump" | "ventilator"`.
- `PatientParameterKey` is `keyof Vitals` from `@openresus/protocol`.
- `reportStatus` takes `unknown` because the context does not know the device's status type (the
  device checks it against its `statusSchema`).

The setup profile schema, the built-in setup profiles and the device command schema of each model
live in `@openresus/protocol` under `src/devices/<device-id>/`, registered in
`SETUP_PROFILE_SCHEMAS`, `BUILTIN_SETUP_PROFILES` and `DEVICE_COMMAND_SCHEMAS` (ADR 0012). The
device package re-exports them, so device code keeps its imports; field descriptors and the machine
stay in the device package.

### `defineDevice`

`defineDevice(definition)` is the one way to build a device definition. It accepts a typed
`DeviceDefinition<TSetup, TStatus, TCommand>` and returns an `AnyDeviceDefinition`
(`DeviceDefinition<unknown, unknown, unknown>`), so definitions with different setup, status and
command types fit in one registry list. The returned `createDevice` first validates `context.setup`
with the definition's `setupProfileSchema` and throws a `ContractError` with code `INVALID_SETUP`
when it does not match; the device then receives the parsed setup. It validates every command with
`commandSchema` in the same way (`INVALID_COMMAND`).

### Fields the control panel reads

The control panel may not import a device package, so it reads the optional `setupLabels`,
`ecgLeads`, `batterySlotLabelKeys` and `profileHintKey` from the definition.

- `ecgLeads` tells the ECG dialog which leads a model offers for each lead set of the server and
  which electrodes each lead needs (MonitorL15: L15-ECG-001, L15-ECG-012), so the dialog explains
  the leads of an electrode without a copy of the table.
- `batterySlotLabelKeys` maps each battery slot key of the model's conditions view (see
  "Model-neutral views" in `protocol.md`) to the translation key of its label (MonitorL15: `well1`
  and `well2` are "Battery 1" and "Battery 2"). The power column of the panel "Monitor" shows one
  battery select per slot, in slot order.

### Commands and identity

`commands` delivers the commands the server sends to this device as validated values of that model's
schema in `DEVICE_COMMAND_SCHEMAS` (`setBattery { well, levelPercent }`, `setAuxPower { on }`,
`setTherapyCable { connected }`, `setNextAnalysisOverride { decision }`,
`applySetupProfile { profileId, profile }`; see "Device commands" in `protocol.md`).

- `subscribe(listener)` returns the function that stops the subscription.
- The host gives the first subscriber the commands that arrived before it subscribed (the server
  sends `applySetupProfile` if the instance has a snapshot, then the current conditions, right after
  the join), then every later command, so a device subscribes once when it is created.
- A device that has no use for commands, such as the template, never subscribes.
- MonitorL15 applies `applySetupProfile` as `setup.changed`: while the device is on, the fields in
  `IMMEDIATE_SETUP_PATHS` take effect at once and every other field waits for a power-on after 30 s
  (L15-SET-001, OQ-319, OQ-320).

`deviceInstanceId` is the identity the server gave the device at the join; the host fills it from
the session client. A device that creates 12-lead records puts it in the record (TL-01).

### Setup

- `setupFields` describes each leaf of the setup profile for a settings form. Choice lists are not
  stored on the descriptor; the form reads them from the Zod schema with `schemaChoiceValues`.
- `derivedSetupValues` are values the form computes. Their shortcuts are a convenience of that form,
  not device behaviour: the device never applies them.
- The host creates the device with the `factory` profile, or with the profile named by the device
  page query parameter `profile`. That parameter is for development and tests. After creation the
  device follows `applySetupProfile` from the server.

### Rules

- The device validates every incoming snapshot with the protocol schema before use (the session
  client already does; devices may assume validated data).
- Devices send only actions listed in their manifest; the server rejects others.
- All device logic that decides behaviour lives in a pure statechart (`createMachine`). The View
  only renders machine snapshots and forwards input events.

## Building blocks provided by the SDK

| Module                       | Purpose                                                                                                                                                                                                                                                                                                                                                                                              |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FixedStage`                 | Scales the stage of the device (its art rectangle, 1920x1080 by default) uniformly into the viewport (see `ui-rendering.md`, ADR 0026); with a `portraitStage` it chooses the stage by the orientation of the host (ADR 0029).                                                                                                                                                                       |
| `SubStage`                   | Places a fixed-size logical surface (e.g. 640x480 screen) into a rectangle of the scene: with one uniform scale and a letterbox by default (`fit="contain"`), with one scale per axis and no letterbox for `fit="fill"` (MonitorD3, D3-SCR-003); the pure `computeSubStagePlacement` and `surfacePointOf` (stage px to surface px, one scale per axis) do the arithmetic.                            |
| `Hotspot`                    | Invisible interactive element positioned from generated layout data; emits `down`/`up`/`click`, keyboard accessible.                                                                                                                                                                                                                                                                                 |
| `RotaryControl`              | Speed-dial style control (subpath `/controls`): wheel, drag and keyboard rotation in 30 degree detents, press in the centre.                                                                                                                                                                                                                                                                         |
| `SweepCanvas`                | Canvas renderer for erase-bar sweep waveforms at a physical speed (mm/s), DPR-aware.                                                                                                                                                                                                                                                                                                                 |
| `Clock`, `FakeClock`         | Re-exported from `@openresus/kernel`: injected time source (`now()`, `setTimeout`, `clearTimeout`, `setInterval`, `clearInterval`; compatible with the XState actor `clock` option) and test double. `@openresus/kernel` also holds `WallClock` (`nowEpochMs()`, `nowIso()`; real calendar time for stored timestamps, not for timers), `systemWallClock` and the test double `createFakeWallClock`. |
| `Rng`, `createSeededRng`     | Re-exported from `@openresus/kernel`: injected deterministic random source (mulberry32), forkable by label.                                                                                                                                                                                                                                                                                          |
| `AudioService`               | Web Audio wrapper: tone synthesis from `ToneDefinition` data, sample playback, volume, unlock. `createWebAudioService` is the real implementation, `createRecordingAudioService` the test double that records calls.                                                                                                                                                                                 |
| `menu`                       | Data-defined menu model (`MenuDefinition`, `MenuState`) and the pure `menuReducer` used by device menus.                                                                                                                                                                                                                                                                                             |
| `layout` codegen output type | `LayoutElement { id, x, y, width, height, shape }` in stage px.                                                                                                                                                                                                                                                                                                                                      |

### Sweep markers

`SweepConfig` has an optional `markers: SweepMarkerSource`, a function
`(fromMs, toMs) => readonly SweepMarker[]` beside the sample function. It returns the markers with
`fromMs <= atMs < toMs` (like `beatsBetween`) and is built from recorded event times, never from the
current state, so the same range always gives the same markers and a full redraw reproduces them.

A `SweepMarker` is `{ atMs, glyph, colour }`; the glyph is one of
`triangleDown { widthPx, heightPx, offsetAboveTracePx }`,
`verticalLine { heightPx, centredOnTrace }` and `bar { widthPx, heightPx }`. The SDK has no default
sizes; the device gives them. A channel without a source draws the trace alone.

- **Units.** All glyph sizes are whole logical `px` (width and height at least 1, the offset at
  least 0). `atMs` is on the time line of `originMs`, the injected clock. Colours are CSS colours,
  as for the trace.
- **Anchoring in time.** A marker is drawn once, `markerDelayMs(config)` after its `atMs`, and never
  ahead of the write point. The delay is the time the trace needs to pass everything the glyph can
  touch: `eraseGapPx` (the widest allowed reach), two line widths and one sample interval, and at
  least the 40 ms of the peak window below. It is the same for every marker and every frame, so the
  planner asks the source for the markers that became due,
  `[previous.nowMs - delay, nowMs - delay)`, and a marker exactly on a frame boundary belongs to the
  frame that starts there. The sample function is never asked past the time of the frame (the delay
  is at least 40 ms) and never before `originMs`.
- **Position.** The x of a marker is the x of the trace at `atMs` (`travelledPx`), snapped down to a
  whole px; a glyph is centred on it. Its y follows the trace (the line through the sample points,
  clamped as the trace is, not its edge):
  - `triangleDown` puts its tip `offsetAboveTracePx` above the highest point of the trace within 40
    ms before and after `atMs`;
  - `bar` and `verticalLine { centredOnTrace: true }` are centred on the trace at `atMs`
    (interpolated between its two samples);
  - `verticalLine { centredOnTrace: false }` runs from `mapping.baselineY` upward by `heightPx`, one
    px wide.
- **Layering.** A glyph is always on top of the trace under it. Because it is drawn only after the
  trace has passed it, and the trace of the next sweep does not reach it before the erase bar has
  removed it, no trace is drawn over a glyph in any frame schedule, so a marker colour that differs
  from the trace colour looks the same at every frame rate.
- **Drawing.** Each glyph is one `fill` command, a polygon in the rectangle's coordinates, run by
  `drawSweepCommands` with `fillStyle`, `beginPath`, `closePath` and `fill` (a `SweepContext` has
  them). Glyphs are clipped at the edges of the rectangle (the canvas edges), never wrapped. Markers
  before `originMs` are not asked for. A `fill` may carry `fromX`: the part left of it is not
  painted (the part the erase bar has cut; `fromX` is rounded to a whole backing px like the end of
  an erase).
- **Erase.** The erase bar removes markers with the trace: it cuts a marker column by column on the
  next sweep, because it is drawn on the same canvas and nothing else clears it. The half-width of a
  glyph must be smaller than `eraseGapPx`, so it never reaches the trace of the next sweep (the
  marker source is checked on every call, `INVALID_MARKER`); a marker whose time is outside the
  range it was asked for, or whose sizes are not whole px, is the same error.
- **Frame independence.** The pixels (and their colours) after a session time are the same at 30, 60
  and 144 frames per second, with irregular frame gaps, after a long jump and for a first frame at a
  late time. With markers an incremental frame may move the write point less than without them (a
  sweep minus the gap, the glyph reach and the delay), because a glyph is drawn after the erase of
  its frame and must not lie in what that erase reaches; a longer frame redraws the sweep.
- **Full redraw.** It asks for the markers of the last sweep that are due, draws the trace and the
  gap erase, and then the markers on top: the ones of the sweep before the head's with
  `fromX` at the right edge of the gap (what the erase bar left of it has cut), the ones of the
  head's sweep with `fromX` at the part of the gap that wrapped round to the left edge.
- **Not in the SDK.** Which markers a device draws, their sizes and timing (the sense triangle, the
  pace marker, the sense bar of MonitorL15); text labels on the trace.

## Package entries

| Entry                                  | File                          | Contents                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| -------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@openresus/device-sdk`                | `src/index.ts`                | JSX-free exports only: the device contract and `defineDevice`; the audio service; the menu model; the kernel re-exports; the layout types (`DeviceLayout`, `LayoutElement`, `LayoutRect`, `LayoutShape`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `@openresus/device-sdk/stage`          | `src/stage/index.ts`          | The Solid components `FixedStage`, `SubStage`, `Hotspot`; the contexts `useFixedStage`, `useSubStage`; the pure helpers `chooseStageOrientation`, `computeStageTransform`, `computeReservedStageTransform`, `normaliseStageReserve`, `computeSubStagePlacement`, `surfacePointOf`, `fixedStageSize`, `STAGE_WIDTH`, `STAGE_HEIGHT`; `StageError`; and their types (among them `SubStageFit`, `SubStagePlacement`).                                                                                                                                                                                                                                                                   |
| `@openresus/device-sdk/controls`       | `src/controls/index.ts`       | The Solid component `RotaryControl` and its props; the pure geometry helpers `angleOf`, `shortestTurn`, `isWithinRadius`, `createDragTracker`, `DETENT_DEGREES`, `DEFAULT_CENTRE_RATIO`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `@openresus/device-sdk/sweep`          | `src/sweep/index.ts`          | The Solid component `SweepCanvas`; the pure planner `planSweep`, `drawSweepCommands`, `createSweepPainter`, `computeBackingSize`, the sweep math helpers, the dash patterns `disconnectedDash` and `zeroLineDash`, `createBrowserFrameScheduler`, `SweepError`; and their types (including the marker types `SweepMarker`, `SweepGlyph`, `SweepMarkerSource`).                                                                                                                                                                                                                                                                                                                       |
| `@openresus/device-sdk/twelve-lead`    | `src/twelve-lead/index.ts`    | The signal history (`createSignalHistory`), the record id (`recordIdFrom`), the re-sampler (`resampleSignal`, `resampleRecord`), the heart rate (`heartRateOf`, `qrsOnsetsOf`), the constants `TWELVE_LEAD_WINDOW_MS`, `MIN_HISTORY_RETENTION_MS`, `PULSE_LOOKBACK_MS`, `SHOCK_LOOKBACK_MS`, `RECORD_SAMPLE_RATE_HZ`, the error `TwelveLeadError`, the sheet tokens `SHEET_COLOURS`, `SHEET_STROKES`, the Solid components `TwelveLeadView`, `TwelveLeadSheet`, `RecordsButton`, the fixed records of the developer route (`fixtureRecords`, `fixturePublication`) and their types.                                                                                                  |
| `@openresus/device-sdk/shock-advisory` | `src/shock-advisory/index.ts` | The pure shared shock advisory decision of the AED modes, which looks at the ECG only (a VT from 120 bpm with a QRS of 160 ms or more is advised, with or without a pulse): `classifyRhythm`, `decideShock`, `isShockable`, `DEFAULT_DECISION_SETTINGS`, the thresholds `COARSE_VF_MIN_MV`, `FINE_VF_MIN_MV`, `SHOCKABLE_VT_MIN_RATE_BPM`, `SHOCKABLE_VT_MIN_QRS_MS`; and the types `DecisionOverride`, `DecisionSettings`, `DecisionBasis`, `RhythmClass`, `ShockDecision`.                                                                                                                                                                                                         |
| `@openresus/device-sdk/alarms`         | `src/alarms/index.ts`         | The pure alarm building blocks of a device (ADR 0024): `limitViolation`, `evaluateAlarms`, `acknowledge`, `restore`, `clearLatched`, `deactivate`, `rankAlarms`, `highestPriority`, `startAudioPause`, `cancelAudioPause`, `isAudioPaused`, `remainingMs`, `remainingWholeSeconds`, `selectAlarmTone`, `alarmToneChange`, `blinkPhase`, `priorityUrgency`, `isMoreUrgent`, `instanceOf`, `AlarmError`, the constants `ALARM_PRIORITIES`, `EMPTY_ALARM_STATE`, `NO_AUDIO_PAUSE`; and the types `AlarmPriority`, `AlarmStatus`, `AlarmInstance`, `AlarmSetState`, `AlarmDefinition`, `AlarmInput`, `AlarmEvaluation`, `AlarmLimit`, `AlarmLimits`, `AudioPauseState`, `RankableAlarm`. |

The root entry stays free of JSX on purpose: tools such as `tools/layout-codegen` import the layout
types from it and are type-checked without a `jsx` setting, so re-exporting a `.tsx` module from the
root would break them. Code that renders (devices, the web app) imports the components from
`@openresus/device-sdk/stage`, `@openresus/device-sdk/controls` and `@openresus/device-sdk/sweep`.
Further SDK modules that contain components follow the same rule: a subpath entry
`src/<name>/index.ts` listed in `exports`, never the root.

Notes on the stage entry:

- `FixedStage` fills its nearest positioned ancestor and observes it with a `ResizeObserver`;
  `SubStage` and `Hotspot` are rendered inside it with stage px coordinates.
- Its host switches off the browser's touch gestures (double-tap zoom, text selection, long-press
  callout, context menu) for the whole scene (TI-01..TI-04, `ui-rendering.md`).
- The stage context of `useFixedStage` has `transform`, `stage` (the stage in force) and
  `orientation` (`StageOrientation`, `"landscape" | "portrait"`).
- The optional prop `portraitReserveBottom` (px) keeps a bar free at the bottom of the host while
  the portrait stage is in force (DM-20..DM-22, `ui-rendering.md` "A free bar under the portrait
  stage"); the transform of the context then includes it, and the pure helpers are
  `computeReservedStageTransform` and `normaliseStageReserve`.
- `Hotspot` reports separate `down` and `up` events (L15-CTL-060) besides `click`; a hotspot's
  accessible name comes from its `label` prop.

## Root exports

- Contract, for example: `DeviceDefinition`, `AnyDeviceDefinition`, `DeviceManifest`,
  `DeviceContext`, `DeviceCommands`, `DeviceInstance`, `DeviceKind`, `PatientParameterKey`,
  `ReadonlySignal`, `TwelveLeadPublication`, `defineDevice`, `ContractError`, the setup descriptor
  types (`SetupFieldDescriptor`, `DerivedSetupValue`, `SetupLabelLookups`) and the schema helpers
  (`schemaAt`, `schemaChoiceValues`, `schemaLeafPaths`). The full list is
  `packages/device-sdk/src/contract/index.ts`.
- Kernel re-exports: `createFakeClock`, `createSeededRng` and the types `Clock`, `FakeClock`, `Rng`.
  A device imports time and randomness from the SDK and never reads the real clock or `Math.random`.
- Errors: `StageError` (subpath `/stage`), `AudioError`, `MenuError` and `ContractError` all extend
  `AppError` from `@openresus/kernel`, so they carry a stable `code` and are matched with
  `instanceof AppError`.

## Audio service

`AudioService` has `isUnlocked`, `unlock()`, `playTone(definition)`, `stopTone(id)`,
`playSample(url, options)`, `stopSample(id)` and `setVolume(volume)`. Browsers allow audio only
after a user gesture: until `unlock()` has run inside one, playback calls do nothing (no error).
`unlock()` rejects with `AudioError` (`CONTEXT_UNAVAILABLE`) when the browser refuses to start the
audio context.

A `ToneDefinition` is data: an `id`, `segments` (`tone` bursts with a start and end frequency and a
duration, or `silence`), an optional `waveform` (`sine` or `square`), optional `partials` (extra
frequencies with a gain), an overall `gain` and `repeat` (a count of passes or `"continuous"`).
Definitions are validated; a bad one throws `AudioError` (`INVALID_TONE`).

- The web service builds oscillators from the definition. A repeating tone is created one pass at a
  time: the next pass is scheduled `TONE_LOOKAHEAD_MS` before the previous one ends, using the
  injected `Clock`, so `stopTone` never has to cancel more than one pending pass.
- `createWebAudioService` takes an `AudioContextFactory` (structural Web Audio interfaces), the
  `Clock` and optional settings (`loadSample`), so it runs against a fake context in tests.
- `createRecordingAudioService(clock)` records every call with `atMs`.

### Sound status (FD-01, FD-02)

Every sound of a device is listed in [`docs/sounds.md`](../sounds.md) with a `SoundStatus`
(`verified`, `placeholder` or `unsure`, from the SDK). A device keeps the same ids and statuses in a
typed table (`SOUND_STATUS` in its `src/sound/sound-status.ts`) and its sound player sends only
`verified` sounds to the `AudioService` (`isAudible`); a muted sound keeps its timing in the device,
so the audio service never sees it. A test per device compares the typed table with the manifest.

## Menu model

A `MenuDefinition` is plain data: an `id`, a `titleKey`, `items`, and optional `wrap` and
`initialIndex`. Every item has an `id`, a `labelKey` and an optional `disabled`. An item is an
`action`, a `submenu` (holding a nested `MenuDefinition`), a `valueChoice` (a list of `MenuChoice`
and an `initialValue`), a `numericRange` (`min`, `max`, `step`, `initialValue`) or `back`.

`createMenuState(definition)` validates the structure and throws a `MenuError` (`INVALID_MENU`) when
it is malformed. `MenuState` holds the `status`, the stack of `levels`, the current `editing` value
and the committed `values`, a map keyed by the item's address (`menuAddress`).

`menuReducer(state, event)` is pure and returns the new state and at most one intent.

- Events are `rotate`, `press`, `home` and `timeout`.
- Intents are `select` (an action item was pressed, or a value was committed) and `close` (with a
  `MenuCloseReason`).
- Selectors: `currentLevel`, `highlightedItem`, `menuPath`, `menuTitlePath`, `menuValue`.
- Rotation skips disabled items; it wraps only where the menu (or a `valueChoice` item) sets `wrap`.

## Alarm building blocks

`@openresus/device-sdk/alarms` holds the parts of a device alarm system that do not depend on the
device ([ADR 0024](../adr/0024-shared-alarm-building-blocks.md)). Every function is pure and takes
the time as a `nowMs` parameter that the caller reads from the injected `Clock`; none reads a clock
or holds a timer. A device supplies its catalogue (ids, texts, priorities, delays, tones, colours).
MonitorB8 is the first user and MonitorD3 the second; MonitorL15 and MonitorC3 do not import the
subpath.

- **Limit check** (`limitViolation`): `"high"` at or above a numeric high limit, `"low"` at or below
  a numeric low limit, `undefined` otherwise; a limit `"off"` and a value that is not displayed
  never trigger; no hysteresis.
- **Evaluator** (`evaluateAlarms(definitions, inputs, previous, nowMs)`): one `AlarmInstance` per
  alarm that is not inactive, with the status `pending` (the condition has not held for
  `onsetDelayMs` yet), `active`, `acknowledged`, `latched` or `deactivated`. An input with
  `enabled: false` removes the alarm in any state; an active alarm of a latching definition whose
  condition ends is `latched`; the priority of an instance is the priority of its latest input and
  the ids whose priority rose are returned as `escalated`.
- **Acknowledgement** (`acknowledge`, `restore`, `clearLatched`, `deactivate`): pure state
  transformations for an audio pause key.
- **Ranking and tone** (`rankAlarms`, `highestPriority`, `selectAlarmTone`, `alarmToneChange`):
  priority, then an optional device kind order, then newest first, then id; the tone follows the
  highest audible priority and `switch` tells the sound engine to restart its pattern.
- **Audio pause** (`AudioPauseState`, `startAudioPause`, `cancelAudioPause`, `isAudioPaused`,
  `remainingMs`, `remainingWholeSeconds`) and **blink** (`blinkPhase`, true before its start like
  the flash of MonitorL15).
- **Errors**: invalid arguments (a negative onset delay, a blink `onMs` of 0 or less, a pause
  duration of 0 or less) throw `AlarmError`, an `AppError` subclass with the code
  `INVALID_ONSET_DELAY`, `INVALID_BLINK` or `INVALID_PAUSE`.

## Twelve-lead records and view

The subpath `@openresus/device-sdk/twelve-lead` holds what the three monitors with a 12-lead
(MonitorL15, MonitorC3 and MonitorB8; MonitorD3 has none, MD-24) need to keep and show a 12-lead
record (ADR 0018, `twelve-lead.md` sections 8 and 9).
All three create the records: MonitorL15 at the end of `Analyzing 12-Lead`, MonitorC3 at
the end of the 12-lead ECG analysis and MonitorB8 at the end of its short analysis. They
ask the host for the view through the contract fields and the host mount below.

### Signal history

`createSignalHistory({ retentionMs, mainsHz, cprRateCpm, motionIntensity, mainsAmplitudeMv })`
returns the recorder of a monitor's ECG inputs. The retention is at least 60 000 ms
(`MIN_HISTORY_RETENTION_MS`); less throws `TwelveLeadError` `INVALID_RETENTION`. The last four
options are the device's own values for the overlays, so the SDK holds no device value.

- `applyInputs(atMs, { rhythm, ecgPathology, cpr { inProgress, quality }, motion, ecgNoise, ecgLeads })`
  starts a segment; consecutive identical inputs (compared by content) are one segment, a time
  before the latest segment's start counts as that start, and a second call at the same time
  replaces the first.
- `setRefractoryMs(atMs, ms)` also starts a segment, so the pacing of a past time uses the
  refractory period of that time; `addPacePulse({ atMs, captured })` keeps the capture a pulse had
  when it was delivered; `addShock(atMs)`.
- `setLeadsOff(atMs, leads)` states which of the twelve standard leads are unusable from a time on.
  The device maps its own electrodes and cable to leads (TL-08); a lead of a cable that is not
  attached is off for the whole window, which the view draws dashed. `ecgLeads` of the inputs is
  kept with the segment and takes no part in the drawing.
- `prune(nowMs)` drops what ended before `nowMs - retentionMs` and keeps the segment in force at the
  cut, the pulses from 2 000 ms before it and the shocks from 10 000 ms before it.
- `freeze(windowStartMs)` returns the `TwelveLeadSignal` of the 10 000 ms window
  (`TWELVE_LEAD_WINDOW_MS`): the segments in force in it, clipped and contiguous, the pulses from 2
  000 ms before the window, the shocks from 10 000 ms before it, the lead-off intervals clipped to
  it and the device values of the options. A window the history does not cover (it starts later or
  was pruned) throws `TwelveLeadError` `WINDOW_NOT_COVERED`.

### Record

`TwelveLeadRecord` is `id` (a `ReportId`, made by `recordIdFrom(rng)` as a UUID version 4 from the
device's injected `Rng`, and sent as `reportId` of `twelveLeadAcquired`), `deviceInstanceId`,
`deviceId`, `windowStartMs`, `windowMs` (10 000), `acquiredAtMs`, `acquiredClockText` (HH:MM:SS as
the device clock shows it), `ageYears`, `ageDefaulted`, `sex`, `sexDefaulted` and the frozen
`signal`.

A device publishes its records and its requests to open one through `DeviceInstance.twelveLead`
(`records`, oldest first, and `openRequest { recordId, seq }`; publish a record before or together
with the request that names it). The records live in the memory of the device page only (TL-02).

### Re-sampler

`resampleSignal(signal, { t0Ms, count, sampleRateHz })` draws any part of the signal's window in the
twelve leads with the waveform engine's `sampleEcgLeads`, segment by segment with the input in force
at each time (no `previousRhythm`), the pathology, the pace pulses with spikes and their recorded
capture, the shocks, the mains frequency, compressions, motion and noise of the device.

- Lead II equals `sampleEcg` for the same inputs within 1e-6 mV, and a window with a change equals
  the concatenation of the calls per segment.
- A range outside the window throws `TwelveLeadError` `INVALID_RANGE`.
- `resampleRecord(record)` is it over the record window at 500 Hz, 12 leads of 5 000 samples.
- Each lead carries the `dashed` intervals (lead off, session time) the view draws as a dashed
  baseline.

### Heart rate

`heartRateOf(signal)` is `round(60 000 x (n - 1) / (last - first))` from the QRS onsets of the
window as `sensedQrsBetween` gives them per segment (paced complexes included), and `undefined`
(shown as `---`) for fewer than two onsets (TL-07).

### View

`TwelveLeadView` shows the records button, its list and the sheet over the device page, outside
every device stage (ADR 0026), the same for every model (TL-10). It holds only view state (list
open, record shown) and never touches the device. Its layer fills the host of the page (it takes no
`stage` prop).

- **Button and list.** They sit in CSS px at the bottom right of the page: 24 px from the edges, the
  button 44 px high and at least 180 px wide, the list 420 px wide and at most 600 px high.
- **Sheet overlay.** An open record shows a scrim over the whole page and the sheet in its own
  transparent overlay `FixedStage` of 1920 x 1080 stage px, so the sheet has the same size on every
  model and scales with the viewport independently of the device (TL-03, TL-11). The scrim is black
  at an opacity of 0.5.
- **Sheet.** It is centred in that overlay stage, 260 x 132 mm at 7 px per mm (1820 x 924 stage px):
  a header band of 12 mm with the texts of TL-06, then a grid of four rows at 30 mm pitch with the 1
  mm and 5 mm lines (`#f6c4cf` 1 px, `#e48a9f` 2 px), the trace in black 2 px at 25 mm/s and 10
  mm/mV, a calibration pulse of 1 mV x 200 ms at the start of each row, three rows of four 2.5 s
  columns (`I aVR V1 V4` / `II aVL V2 V5` / `III aVF V3 V6`) and the lead II strip of 10 s. The
  colours are `SHEET_COLOURS`.
- **Open request.** An open request with a new `seq` shows its record at once in the same sheet (the
  same `recordId` and `seq` is not a new request).
- **Keyboard and focus.** Escape closes the sheet, or the list when no sheet is open, unless a
  device control already took the key (`defaultPrevented`). Tab and Shift+Tab stay on the controls
  of the open sheet, or of the button and the list. Focus that lands outside the open sheet (a
  device key pressed with the pointer takes it just after the sheet opened) goes back to its close
  button. The close button and the records button are 44 px high and take the focus.
- **Texts.** The keys are `common.deviceHost.twelveLead.*`; numbers use the translator's number
  format.

### Host mount

`apps/web/src/device-host/twelve-lead-mount.tsx` mounts the view in the device host after the device
`FixedStage` and before the connection, sound-off and audio-hint elements (outside the stage, ADR
0026), when the running instance has `twelveLead`. It numbers the records `#1..#n` in the order they
appear on the page (a record keeps its number), passes the model name from the manifest's `titleKey`
and the translator of the device page. Nothing is sent to the server. A new page starts with no
record and no number.

### Developer route

`/dev/twelve-lead?state=empty|list|sheet` shows a 1920 x 1080 stage with a plain placeholder for the
device art and, outside that stage like in the host, the mount fed with two fixed records
(`fixtureRecords`): record #2 is `sinus` at 60 per minute with `stemiInferiorRca` in the acute stage
at the default ST value, V4 off for one second inside the V4 cell, age 50 and sex male both
defaulted. The visual spec `e2e/visual/dev-twelve-lead.spec.ts` guards the three states.

## Layout codegen

`tools/layout-codegen` reads a device's `assets/layout.svg`, finds elements whose IDs match the
device's declared hotspot IDs, converts their bounding boxes from SVG user units to stage px, and
writes `src/layout.generated.ts`. Hotspot positions are never typed by hand.

`pnpm layout:gen` writes the generated file of every device that has a
`devices/<id>/layout.config.json`. `pnpm layout:check` compares in memory and fails when a generated
file is missing or stale or when a declared element cannot be measured; it is part of `pnpm verify`.

### Configuration

The configuration is validated with Zod; unknown fields are rejected.

```json
{
  "svg": "assets/layout.svg",
  "output": "src/layout.generated.ts",
  "stage": { "x": 0, "y": 0, "width": 1744.17 },
  "centredInWidth": 1920,
  "imageElementId": "image1",
  "elements": ["power_button_outline", "display_area"]
}
```

- `svg` and `output` are relative to the device folder and must stay inside it.
- `stage` is the rectangle the SVG view box is mapped onto, in stage px; the height follows from the
  aspect ratio of the view box. The devices map the view box onto the origin of their own stage, so
  the stage is the art rectangle (ADR 0026) and the manifest takes its size from the generated
  layout.
- `centredInWidth` (optional) is the width of the 16:9 viewport at which the layout must keep the
  positions it has in a 1920 x 1080 stage. The four monitors with art set it.
  - The codegen then measures in that viewport (the stage shifted by its centring offset, rounded to
    0.01 px) and writes every x, of the elements and the image, as that old absolute x minus the
    centring offset rounded to a whole pixel. That is where `FixedStage` places the stage box
    (`roundStageOffset`: the browser places a transformed box on a whole pixel). y, widths and
    heights are unchanged.
  - A box then lands on the same layout unit as in the old stage, and a transformed layer in it (the
    sub-stage of the screen) is rasterised with the same phase.
- `imageElementId` names the `<image>` element with the device picture.
- `elements` lists the declared hotspot IDs (not the image).

### Measuring and output

- The view box maps uniformly onto the stage rectangle (scale `stage.width / viewBox.width`, the
  `viewBox` origin maps to `stage.x`, `stage.y`). For each declared element the exact geometric
  bounding box is computed after applying all ancestor and own transforms (`translate`, `scale`,
  `rotate`, `skewX`, `skewY`, `matrix`) from `path` (lines, curves and arcs), `rect`, `circle`,
  `ellipse`, `polygon`, `polyline` and `line`. Strokes are not included. Values are rounded to 0.01
  px.
- `shape` is `ellipse` for an `ellipse` or `circle` whose total transform has no rotation or skew,
  else `rect`. The `<image>` box is written as `image` (the x, y, width and height attributes after
  transforms) and may extend beyond the stage rectangle.
- Errors (exit code 1, the message starts with the element ID): ID not found, duplicate ID,
  unsupported element type (for example `text` or `g`), degenerate box (zero width or height after
  rounding), element entirely outside the stage. Malformed SVG is reported as one problem. Invalid
  or missing configuration or a missing SVG file exit with code 2.
- Output: `src/layout.generated.ts` imports `DeviceLayout` from `@openresus/device-sdk`, exports the
  union `LayoutElementId` and the constant `deviceLayout`, and ends with
  `satisfies DeviceLayout<LayoutElementId>`. Elements are sorted by ID. The device package entry
  re-exports both.
- `@openresus/device-sdk` defines `LayoutRect { x, y, width, height }`, `LayoutShape`
  (`"rect" | "ellipse"`), `LayoutElement` (a `LayoutRect` plus `id` and `shape`) and
  `DeviceLayout<TElementId>` (`stage`, `image`, `elements`).

## Device registry (web app)

```ts
// apps/web/src/devices/registry.ts
export const deviceRegistry: readonly AnyDeviceDefinition[] = [
  monitorL15,
  monitorC3,
  monitorB8,
  monitorD3,
  monitorG1,
];
```

The landing page, session creation and control panel read the list from the registry and the
server's list of allowed device IDs (from `protocol`). The same file holds `devLayoutEntries` for
the layout developer page.

The participant chooses the model on the device (`/d/<code>`, ADR 0028); the session has no monitor
model. The control panel:

- reads the models of the connected monitors;
- finds the monitor it controls by kind (`sessionMonitorOf`: the first connected one, else the first
  one, else none);
- opens the add-monitor sheet with `defaultMonitorDeviceId(registry)` (the first registry entry of
  kind `monitor`);
- shows model names from the `titleKey` of the definition (`modelName`).

The registry is not the only place that knows the models; the checklist names each of the others.

- `@openresus/protocol` has a `Record<DeviceId, ...>` entry per model (step 3 below), including the
  capability table `MONITOR_CAPABILITIES` that the control panel reads for everything a model may
  lack (therapy, batteries, the kind label of its card).
- The control panel has two per-model tables that do not compile without an entry: `readerOf(model)`
  in `apps/web/src/control-panel/device/profile-summary.ts` (the chips of the profile card) and
  `LEVEL_HINTS` in `apps/web/src/control-panel/device/battery-levels.ts` (whether the battery level
  texts carry hint words).
- Three places name the models by hand: the landing pictures (`landing/pictures.ts` and
  `DevicePicture.tsx` with their alt texts, and the picture tool in `tools/landing-pictures`), the
  i18n entry plan (`tools/i18n-codegen/src/entry-plan.ts`: the model names the landing page shows)
  and the key-usage plan of the same tool (`DYNAMIC_PREFIXES`: the keys a
  device builds at run time).
- Each registry entry of `devLayoutEntries` carries the logical screen surface of its own model
  (`screenSurface`: 640 x 480 for MonitorL15 and MonitorC3, 800 x 480 for MonitorD3, 1280 x 1024 for
  MonitorB8), so the layout developer page and the end-to-end journeys place every screen from it.
  MonitorG1, a device without art, has no `devLayoutEntries` entry.

## A device without art (ADR 0029)

A device that is only a screen (MonitorG1) needs no art: no `layout.config.json`, no `layout.svg`,
no generated layout, no hotspots, no `SubStage` and no `devLayoutEntries` entry. The host and the
SDK render it without any of them (`defineDevice` takes a definition with none). Its manifest has
two stage sizes, `stage` for landscape and `portraitStage` for portrait, both fixed in stage `px`:

```ts
manifest: {
  id: "monitor-g1",
  // ...
  stage: { width: 1280, height: 720 },
  portraitStage: { width: 390, height: 844 },
}
```

- `DeviceHost` hands both to `FixedStage`, which picks the portrait stage when the host is taller
  than wide (`chooseStageOrientation`, a square host is landscape) and scales it like any stage. In
  portrait it scales it into the host minus the free bar of the menu button that `DeviceHost` passes
  as `portraitReserveBottom` (68 px, DM-23).
- The view reads `useFixedStage().orientation()` and renders the fixed layout of that stage
  (coordinates from the device specification, UI-03); it never reads the viewport (UI-04) and is not
  created again when the orientation changes.
- A device with art stays as described in the checklist below and passes no `portraitStage`;
  `devices/_template/` stays a device with art.
- Rules and the orientation rule are in `ui-rendering.md` ("A device without art").

## Adding a device (checklist)

`devices/_template/` is a minimal working device: one setup profile, one status field, a two-state
machine (`off`/`on`) with tests, a view with one hotspot and a sub-stage, a layout configuration and
a layout SVG made of plain rectangles. `docs/devices/_template/` holds the matching specification
folder. The template is a workspace package (`@openresus/device-template`), so it is type-checked,
linted and tested in CI, but it is not registered in the web app, and its source is excluded from
the coverage thresholds in `vitest.config.ts` (its tests still run in `pnpm test`).

1. Copy the template and rename it. Set `ID` (the device ID, kebab-case), `CAMEL` and `PASCAL`
   first. Run the commands from the repository root:

   ```sh
   ID=syringe-pump CAMEL=syringePump PASCAL=SyringePump
   cp -r devices/_template devices/$ID
   rm -rf devices/$ID/node_modules
   cp -r docs/devices/_template docs/devices/$ID
   cd devices/$ID
   grep -rlE 'emplate' src package.json vitest.config.ts | xargs sed -i \
     -e "s/template-machine/$ID-machine/g" \
     -e "s/device-template/device-$ID/g" \
     -e "s/template/$CAMEL/g" \
     -e "s/Template/$PASCAL/g"
   mv src/machine/template-machine.ts src/machine/$ID-machine.ts
   for f in $(find src -name 'Template*'); do
     mv "$f" "$(dirname "$f")/$(basename "$f" | sed "s/^Template/$PASCAL/")"
   done
   cd ../..
   pnpm install
   pnpm --filter @openresus/device-$ID typecheck
   pnpm --filter @openresus/device-$ID test
   ```

   - `pnpm install` links the new workspace package and adds it to `pnpm-lock.yaml`; commit the
     lockfile with the device.
   - Replace the layout SVG and the device image in `assets/`, list your hotspot IDs in
     `layout.config.json`, and run `pnpm layout:gen`.
   - A device lists in its `package.json` every `@openresus/*` package that its source imports. The
     one way for all devices is to import `Clock`, `Rng` and the other kernel types from
     `@openresus/kernel` and to declare `"@openresus/kernel": "workspace:*"` (MonitorL15, MonitorC3,
     MonitorB8 and MonitorD3 do). The template imports nothing from the kernel, takes its test clock
     from `@openresus/device-sdk` and so declares no kernel dependency.
   - `pnpm deps:check` does not see an undeclared workspace package, so the reviewer checks the
     dependency list of the device.

2. Write `docs/devices/<id>/` (specification files, the conformance matrix and `open-questions.md`)
   first. See `docs/devices/_template/README.md` for the requirement format. Tests of a requirement
   start with its ID.
3. Add the device to `@openresus/protocol`. Every registry that is a `Record<DeviceId, ...>` fails
   to compile until it has an entry for the new ID, so the compiler lists what is missing:
   - `DeviceIdSchema` (the new ID) and `PROTOCOL_VERSION` + 1 (a new model is a breaking change of
     the wire schemas; the pinned value in `packages/protocol/src/identifiers.test.ts`, the history
     table of `protocol.md` and the stale-record test change with it),
   - `MONITOR_CAPABILITIES` (what a monitor model can do: shock, pacing, sync, analysis, metronome,
     therapy cable, batteries; a drift test ties every flag to `ALLOWED_DEVICE_ACTIONS`, the
     conditions schema and the battery slots, ADR 0023); the control panel hides what a model lacks
     and disables the scenarios it cannot run from this table (see step 5),
   - `ALLOWED_DEVICE_ACTIONS` (the action types the model may send),
   - `DEVICE_STATUS_SCHEMAS` and its view entry in `MONITOR_STATUS_VIEWS` (the mapper to
     `MonitorStatusView`; add the model to the `DeviceStatusEnvelopeSchema` union, which is the type
     `monitorStatusViewOf` reads; a model with mains power fills the optional `mains` field of the
     view, which the control panel reads through `reportedPowerOf`: no per-model reader of the mains
     state is left),
   - `DEVICE_ACTION_LIMITS` (the ranges the server checks the model's actions against; a range is
     `null` for a model that sends no action it limits, such as the pacing and shock ranges of a
     model without therapy),
   - `DEVICE_KINDS` (`monitor`, `pump` or `ventilator`; the server tells a monitor by it),
   - `DEVICE_COMMAND_SCHEMAS` (and `AnyDeviceCommandSchema`),
   - `DEVICE_CONDITION_SCHEMAS` and its view entry in `CONDITIONS_VIEWS` (battery slot keys, wire to
     view, view to the envelope; add the model to the `DeviceConditionsEnvelopeSchema` union),
   - `SETUP_PROFILE_SCHEMAS` and `BUILTIN_SETUP_PROFILES`. A monitor model needs a built-in profile
     `als-training`: the control panel sends that id as the default training profile of every
     monitor model, and a model without it fails at run time with `notFound`, without a compile
     error and without a failing test of the model. The name key of a built-in is
     `controlPanel.setupProfiles.builtin.<camelCaseId>` in every language, built from the profile id
     at run time, so the key-usage plan lists its prefix.

   Then, outside `protocol`:
   - the `devLayoutEntries` entry in `apps/web/src/devices/registry.ts` (the device id, its layout
     and front image, the `screenElementId` of the screen element and the logical `screenSurface` of
     that device),
   - the `@openresus/device-<id>` dependency in `apps/web/package.json`,
   - the device's texts (title key, control names) in the i18n catalogues: its own namespace
     `device.<id>` in every language of `packages/i18n/locales/` (see `i18n.md`),
   - the commitlint scope of the device in `commitlint.config.js`.

   The template borrows what already exists, because `DeviceManifest.id` and `titleKey` are typed to
   the closed `DeviceId` and `TranslationKey` unions and a template cannot extend them without
   editing `protocol` and `i18n`. It keeps these values only as the placeholders of this checklist:
   - `manifest.id` is `"monitor-l15"`,
   - `manifest.titleKey` is `"common.app.name"`,
   - the hotspot name is `common.dev.layout.hotspotLabel`,
   - `manifest.actions` is `[]` (no action is allowed for the borrowed ID).

   Replace all four placeholders in `src/definition.ts` and the view file (named after your device
   by step 1) once your own IDs and keys exist. The template does not borrow the command schema of
   MonitorL15: its own `command.ts` accepts no command (`z.never()`), and a real device uses the
   entry of its own model in `DEVICE_COMMAND_SCHEMAS`.

4. Implement machine, view, setup profile and layout in `devices/<id>/src/`; keep the behaviour in
   the machine (`src/machine/`) and only rendering in the view.
5. Register the definition in `apps/web/src/devices/registry.ts`
   (`export const deviceRegistry: readonly AnyDeviceDefinition[] = [monitorL15, monitorC3, monitorB8, monitorD3, monitorG1, <camelId>];`)
   and import it from `@openresus/device-<id>`. A monitor model also supplies `ecgLeads` and
   `batterySlotLabelKeys` on its definition (see "Contract"). Then add the model to the control
   panel's per-model tables and to the other places that name the models:
   - `readerOf(model)` in `apps/web/src/control-panel/device/profile-summary.ts` (a reader that maps
     a loaded profile to the chips of the profile card),
   - `LEVEL_HINTS` in `apps/web/src/control-panel/device/battery-levels.ts`,
   - `resolveDeviceLocale` in `apps/web/src/device-host/device-locale.ts` reads the device language
     from a top-level `language`, `general.language` or `system.language` of the setup profile; a
     profile that keeps it elsewhere needs a line there; a model whose profile has no language field
     at all (MonitorG1, OQ-2601) shows its screen in the language of the participant's UI,
   - the capability-driven parts of the control panel need no line of their own, but the model must
     be checked against them: the kind label of its card follows `hasTherapy` ("Monitor /
     defibrillator" or "Patient monitor", `deviceHost.picker.kind` in the catalogue), the profile
     chips follow the capabilities, and a scenario whose automatic matchers need an action the model
     cannot send is disabled for it by `unsupportedActions` (ADR 0023). `builtin.test.ts` of the
     scenario engine iterates `DeviceIdSchema.options` and lists the built-in scenarios a
     model without therapy cannot run (NT-11), so both tests change with a new model,
   - the landing page names every model:
     `LandingDevice`, `DEVICES` and `deviceSize` in `apps/web/src/landing/pictures.ts`, the
     `deviceName` and `deviceAlt` switches in `DevicePicture.tsx` (the alt text key is
     `landing.steps.pictures.device<Pascal>` in every language) and the two files
     `monitor-<id>-device-640.webp` and `-1280.webp` of the picture set, made by the tool:
     `DEVICE_IDS` in `tools/landing-pictures/src/picture-set.ts`, a `capture<Model>` function in
     `tools/landing-pictures/capture/device-pictures.ts`, the model in the session of
     `landing-scene.ts`, and `pnpm landing:pictures` (`tools/landing-pictures/README.md`); a device
     without art (MonitorG1) is listed in `SCREEN_DEVICE_IDS` and its picture is its whole screen
     (`capture/screen-pictures.ts`, `saveScreen`),
   - the i18n tool lists the names the landing page shows (`ENTRY_PLAN.keys` in
     `tools/i18n-codegen/src/entry-plan.ts`, sorted: `device.<camelId>.name`) and every key a device
     builds at run time (`DYNAMIC_PREFIXES` in
     `tools/i18n-codegen/src/key-usage-plan.ts`); `pnpm i18n:gen` and `pnpm i18n:check` say what is
     missing,
   - `docs/sounds.md` gets the section of the device and its `SOUND_STATUS` table (a test of the
     device ties the table to the document), the device gets its row in the device table of
     `README.md`, and `docs/devices/<id>/conformance.md` maps every requirement to its tests.

   The server needs no change of its own: it reads every per-model rule from `protocol`.

6. Add e2e journey and screenshot tests: the journeys of the device, its baselines, and the cases of
   the shared journeys that iterate over the models (the setup cards, the landing tabs, the
   Ukrainian journey, `ALL_MONITOR_MODELS` of `e2e/support/monitor-b8-steps.ts`; the cleanup loop of
   `DeviceSettingsPage`).
7. Run `pnpm verify`, and at the end `pnpm gate`.

### Places the compiler does not list

Gaps the fourth device (MonitorD3) found in the checklist; a later device visits each of them
as well.

- **The terms of the new device for the brand guard.** The glossary row of
  `docs/standards/naming-and-legal.md` and the scope of `commitlint.config.js` are edited with the
  device; the denylist itself stays with the maintainer, who adds the terms of a new device
  to it.
- **New values in `packages/protocol/src/device-action.ts`.** A model that reports an action with a
  value the schema has no word for adds the word (the sync mode `SyncModeSchema`, the pacer pause
  kind and the pacing mode of `pacingChanged`), and the ranges of `DEVICE_ACTION_LIMITS` are checked
  against the new model: MonitorD3 lowered the energy minimum `MIN_SHOCK_ENERGY_J` to 1 J, which
  moved the tests of the scenario engine that named 2 J.
- **Two tests that name models.** The capability test PR-10
  (`packages/protocol/src/device-capabilities.test.ts`) and the scenario test NT-11
  (`packages/scenario-engine/src/builtin.test.ts`) list the models and what each can run; both
  change with a new model.
- **The sync-mode label of the panel "Monitor".** `syncModeLabel` in
  `apps/web/src/control-panel/device/DeviceRow.tsx` names the sync modes the status can carry; a new
  mode needs its text in every language.
- **Voice packs and the silent path.** A device may come without voice files. Then every
  voice prompt is shown as text on the screen, stays `unsure` and silent, has an open question, and
  the section of the device in `docs/sounds.md` lists it under "Recordings to deliver" with its
  wording; `docs/assets.md` states that the device has no voice files.
- **The Latin words of the Ukrainian journey.** `LATIN_ALLOW_LIST` of `e2e/pages/ukrainian.page.ts`
  lists the Latin words that a Ukrainian screen may show (parameter names, unit symbols, the device
  name); the screen texts of a new device add their Latin words there or the journey fails.
- **The frame phase of the baselines.** The page clock of a visual test runs in real time between
  `install` and `pauseAt`, so the ticks of a page start at 1 to 3 ms while the wall time is fixed,
  the frames fall on the ticks and the device reads the wall time: the sweeps of two runs differed
  by a frame. The page object of a device with sweeps aligns the clock before the device page loads:
  it opens a blank document, reads the ticks (`performance.now()`), runs the clock (`clock.runFor`)
  to the next multiple of the 16 ms frame period and sets the wall time to a fixed distance from the
  ticks (`clock.setSystemTime`), as `alignFrameGrid` in `e2e/pages/monitor-d3.page.ts` does.
- **Anti-aliased corners of the art.** A layer of the device scene that is as large as the art (an
  overlay) can also change the anti-aliased corners of the art from one page load to the next.
  MonitorD3 gives it `will-change: transform` through a style tag that the page object injects in
  the tests only, because in the device the hint softens the overlay at stage scales other than 1.

### Worked example: MonitorC3

Notes of the second device:

- **No own command schema.** It is a copy of `devices/_template` without `src/command.ts`: the
  definition uses the entry of its model in `DEVICE_COMMAND_SCHEMAS`
  (`defineDevice<MonitorC3SetupProfile, MonitorC3Status, MonitorC3DeviceCommand>`), and its setup
  profiles, status schema and action list come from `@openresus/protocol` (ADR 0012).
- **A stage that is not 16:9.** The view box of `layout.svg` (586 x 416 SVG units of the 679.77 x
  474.13 units of the front drawing, whose glass has the aspect 4:3 of the screen, OQ-503) is not
  16:9, so `layout.config.json` maps it onto a stage rectangle of full height at the origin
  (`"stage": { "x": 0, "y": 0, "width": 1521.35 }`), and `manifest.stage` is that 1521.35 x 1080
  (`deviceLayout.stage`, ADR 0026), so `FixedStage` fits the art and not a 1920 x 1080 box. The
  MonitorL15 crop (604 x 374 units) is mapped the same way (1744.17 x 1080).
- **The screen element is not always `display_area`.** The C3 art names it `monitor_area`. The entry
  of `devLayoutEntries` states it with `screenElementId` and the logical `screenSurface`, and the
  layout developer page places the screen from them.
- **Package exports.** `layout` and `deviceFrontUrl` for `devLayoutEntries`, the definition for
  `deviceRegistry`, and the descriptors and label lookups of its setup profile.
- **Battery labels.** `batterySlotLabelKeys` uses the slot keys of the model's conditions view
  (`slot1` to `slot3`) with labels in the device's own catalogue (`device.monitorC3.battery.*`).
- **No model cards.** The Training setup page has no model cards (ADR 0028): one profile select
  sets the default of every monitor model (`prep-profile`), and the participant picks the model on
  `/d/<code>`; the page object of the e2e tests addresses the select (`profile`).
- **Tests (checklist item 6).** The journeys `e2e/journeys/monitor-c3-shell.spec.ts`,
  `monitor-c3-therapy.spec.ts` and `monitor-model-change.spec.ts`, and the device-page baselines
  `e2e/visual/monitor-c3-*.spec.ts`. The page object `MonitorC3Page` and
  `e2e/support/monitor-c3-steps.ts` hold the steps; both open a session that allows the model with
  `serverControl.createSession`.

### Worked example: MonitorB8

The third device, a bedside patient monitor, followed the checklist. What it needed beyond MonitorC3:

- **A model without therapy and without batteries** (ADR 0023).
  - `MONITOR_CAPABILITIES["monitor-b8"]` has no flag set.
  - `ALLOWED_DEVICE_ACTIONS` lists four actions (`nibpMeasured`, `nibpFailed`, `twelveLeadAcquired`,
    `powerChanged`).
  - The three ranges of `DEVICE_ACTION_LIMITS` are `null` and the server's checks skip a `null`.
  - The conditions schema has no battery slots and no therapy cable, so `batterySlotLabelKeys` is
    left out.
  - The device command schema has four commands (`setAuxPower`, `setNextNibpFailure`, `failNibpNow`,
    `applySetupProfile`) and the other instructor commands are skipped for it.
  - The control panel hides the therapy rows, the pads row, the battery select and the chips of a
    profile it cannot show, names the kind of its card by capability and disables the scenarios
    whose matchers need an action it cannot send (nine built-in scenarios, NT-11).
- **Its own `als-training`** (B8-SET-040 to B8-SET-042). The control panel asks for `als-training`
  as the default profile of every monitor model; the compiler does not catch a model without it (a
  run-time `notFound`). So the built-in profiles of the model are `factory`, `als-training` (starts
  at once) and `alarm-training`, and the name key `controlPanel.setupProfiles.builtin.alarmTraining`
  exists in every language.
- **A screen of 1280 x 1024.** The view box of the art (1000 x 936 units) is not 16:9, so
  `layout.config.json` maps it onto the stage rectangle of full height (origin 0, 0, width 1153.85,
  which is `manifest.stage`, ADR 0026), and the `devLayoutEntries` entry has its own `screenSurface`
  (1280 x 1024) next to the 640 x 480 of the other two. A 1280 x 1024 screen is drawn as SVG text
  with advance tables of the bundled faces (the layout does not depend on what a browser measures),
  and its language is the profile field `general.language`, which `resolveDeviceLocale` reads
  without a new line.
- **A touch screen with a rotary knob** (no hard keys, B8-CTL-007). The statechart takes
  `touch.press`, `touch.release`, `knob.rotate`, `knob.press` and `press.power`; the host maps a
  pointer inside `display_area` to logical px of the screen (B8-CTL-020), the arrow keys, Enter and
  Space of the focused stage are the knob, and the focus highlight follows the touch before anything
  else happens (B8-CTL-021).
- **The alarm subpath** `@openresus/device-sdk/alarms` (ADR 0024): the pure limit check,
  evaluator, acknowledgement, ranking, audio pause and blink. MonitorB8 supplies the catalogue of
  05, the tones and the look, and is the first user (MonitorL15 and MonitorC3 stay without alarms).
- **Power without batteries.** The device reports mains power in the status view (`mains`), the
  instructor's `setAuxPower` is the mains condition, and a mains loss leads to the power failure
  state with its alarm (B8-PWR-040); the sound status table (`SOUND_STATUS`) and the section of
  `docs/sounds.md` are tied by a test as for the other two.
- **Scenarios.** A scenario reacts only to the device actions a model reports; MonitorB8 reports no
  therapy action, so scenario availability (`unsupportedActions`) is part of the picture, and the
  12-lead journeys run against the shared view of TL-01 to TL-13.
- **Three devices everywhere**. The third model went into every place that names or
  counts the models: the landing tab with its picture and alt text, the picture tool (three fronts), the entry plan, the model counts in README and the
  architecture documents, and the tests that iterate over the models. Two-model rules stay pairs:
  the 12-lead lockstep of TL-10, the transmission journey and the tests of the model change.
- **Tests (checklist item 6).** The journeys `e2e/journeys/monitor-b8-*.spec.ts`, the device-page
  baselines `e2e/visual/monitor-b8-*.spec.ts` and the page object `MonitorB8Page` with
  `e2e/support/monitor-b8-*.ts`.

### Worked example: MonitorD3

The fourth device, a compact monitor/defibrillator, followed the checklist. What it needed
beyond MonitorB8:

- **A screen of 800 x 480.** The view box of the art (1000 x 830 units) is not 16:9, so
  `layout.config.json` maps it onto the stage rectangle of full height (width 1301.20, which is
  `manifest.stage`, ADR 0026), and the `devLayoutEntries` entry has its own `screenSurface` (800 x
  480, the element `screen`) next to the 640 x 480 of MonitorL15 and MonitorC3 and the 1280 x 1024
  of MonitorB8. The screen is drawn in SVG with the bundled faces (no new font), and `pxPerMm` is
  5.25 (`ui-rendering.md`).
- **The mode knob as the only power control.** There is no power button: the position `Off` is off,
  every other position is on, a turn to `Off` starts the switch-off countdown that a turn to another
  mode cancels, and the mode (`Monitor`, `Manual Defib`, `AED`, `Pacer`) decides the layout of the
  screen, the therapy keys and the alarm state. The navigation knob and three soft keys operate the
  menus (arrow keys, Enter and Space of the focused stage are the navigation knob).
- **Energies from 1 J and `eventMarked`**. The protocol minimum `MIN_SHOCK_ENERGY_J` went
  down to 1 J and the model's own list is `shockEnergiesJ` of `DEVICE_ACTION_LIMITS`
  (`D3_ENERGIES_J`); the Event key sends `eventMarked`, the second model to do so, so the action is
  allowed for MonitorD3 in `ALLOWED_DEVICE_ACTIONS`.
- **The alarm subpath on a defibrillator**. MonitorD3 is the second user of
  `@openresus/device-sdk/alarms` and the first on a device with therapy: the alarm states follow the
  modes and the sync state (`normal` in Monitor and Pacer mode, `off` in Manual Defib mode and after
  an exit from sync, `aed` in AED mode, D3-ALM-130..139), and the device compares a limit strictly
  (a value equal to a limit holds no alarm, D3-ALM-004) in its own code, because `limitViolation` of
  the SDK is inclusive.
- **Silent voice prompts shown as text** (MD-20). See "Voice packs and the silent path"
  above.
- **No 12-lead** (MD-24, ADR 0023). MonitorD3 never sends `twelveLeadAcquired` or
  `reportTransmitted`, so the scenarios that wait for a 12-lead acquisition are not offered with it
  (`unsupportedActions`), and the 12-lead lockstep of TL-10 and the transmission journey stay pairs
  of MonitorL15 and MonitorC3.
- **`als-training` and `aed-training`** (D3-SET-051, D3-SET-052). The built-in profiles are
  `factory`, `als-training` and `aed-training` (Manual Defib and Pacer mode behind a password); the
  control panel asks for `als-training` as the default profile of every model.
- **Four devices everywhere**. The fourth model went into the same places (four fronts in the picture tool), and the tests that iterate over the models iterate over
  all four where the rule is not a rule of exactly two models.
- **Tests (checklist item 6).** The journeys `e2e/journeys/monitor-d3-*.spec.ts`, the device-page
  baselines `e2e/visual/monitor-d3-*.spec.ts` and the page object `MonitorD3Page` with
  `e2e/support/monitor-d3-*.ts`.

### Five devices everywhere (MonitorG1)

The fifth device, a device without art, found the places the compiler does not catch once more:

- the landing page has a fifth option (the selector stands in rows of three and two below `--wide`
  and in one row of five from it, and the picture is the screen of the device, not a front);
- the picture tool captures the screen of MonitorG1 (`SCREEN_DEVICE_IDS`);
- the entry plan carries its name;
- the add-monitor sheet and the picker list the registry;
- the model counts in README and the architecture documents are five;
- `ALL_MONITOR_MODELS`, the cleanup loop of `DeviceSettingsPage`, the stage-scaling journey and the
  Ukrainian journey iterate over all five.

The two cases where the other models do not fit are decided by the platform from the protocol: the
control panel shows no `Mains` switch for a model whose conditions have no mains field
(`hasMainsConnection`, OQ-2600), and a model whose setup profile has no language field shows its
screen in the language of the participant's UI (`resolveDeviceLocale`, OQ-2601).
