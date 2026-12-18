# Protocol

`@openresus/protocol` holds every message and payload that crosses a process boundary, as Zod
schemas. Types are inferred from the schemas (`z.infer`) and re-exported as interfaces and types.
Server and clients validate at the boundary; inside a process, data is trusted.

| To look up                                              | Section                                                                    |
| ------------------------------------------------------- | -------------------------------------------------------------------------- |
| The protocol version                                    | [Protocol version](#protocol-version)                                      |
| Socket events, device actions, instructor commands      | [Socket.IO](#socketio)                                                     |
| HTTP routes, limits and error codes                     | [REST (Fastify)](#rest-fastify)                                            |
| Join checks, session time, refusals, broadcasts         | [Socket gateway](#socket-gateway)                                          |
| The run, its pause and the instructor's record          | [Run and run record](#run-and-run-record)                                  |
| Scenario commands, entries, routes and import           | [Scenario](#scenario)                                                      |
| Device commands, per-model schemas, model-neutral views | [Devices](#devices)                                                        |
| The shape of a schema                                   | [Transport schemas](#transport-schemas), [Domain schemas](#domain-schemas) |

## Conventions

- Schema names end with `Schema` (`PatientSnapshotSchema`); inferred types drop the suffix
  (`PatientSnapshot`).
- All timestamps are `sessionTimeMs`, integer milliseconds since the session was created (session
  time 0 is the session's `created_at`), unless the field name says `wallClock` (ISO string).
  Session time never goes backwards, also not across a server restart (see "Session time" under
  Socket gateway).
- Discriminated unions use a `type` field.
- Every socket event has a schema for its payload and, if acknowledged, for its acknowledgement
  (`{ ok: true, ... } | { ok: false, error: ErrorCode }`).

## Protocol version

`PROTOCOL_VERSION` is `31`. Every breaking change of a schema bumps it. All schemas are strict, so a
client of another version cannot parse them: clients send their version on join and the server
refuses another one with `protocolMismatch`.

The server reads no data of an older shape: a stored row the schemas do not accept is a corrupt row
where it is read (see "Run record"). The request that reads it is refused and the server goes on.

### Reserved values

Some values parse but are reserved: nothing sends them yet (docs/ideas.md). They stay so that the features
of `docs/ideas.md` need no breaking change:

- the session status `paused` (`SessionStatusSchema`);
- the MonitorL15 mode `archives` (`MonitorL15ModeSchema`);
- the device action `eventMarked`;
- the phase field `findings` of the scenario schema (`scenarios.md`).

## Socket.IO

One namespace, `/session`. Each session is a room. A socket joins exactly one session with one role.

### Join

| Event          | Direction  | Payload                                                                                                                                                                                                                  | Notes                                                                                              |
| -------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `session:join` | C->S (ack) | `{ protocolVersion, role: "device", sessionCode, deviceId, clientId }` or `{ protocolVersion, role: "instructor", sessionId, instructorToken, locale? }` (`locale` is a language of `TEXT_LOCALES`, English when absent) | Ack returns session info, initial snapshot, server time and, for a device, its `deviceInstanceId`. |
| `time:sync`    | C->S (ack) | `{ clientSentAt }`                                                                                                                                                                                                       | Ack `{ clientSentAt, sessionTimeMs }`; client estimates offset (median of 5).                      |

### Server to clients

| Event               | Audience    | Payload                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `patient:snapshot`  | all         | `PatientSnapshot` with `seq`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `session:state`     | all         | `SessionState` `{ status, run, devices, nextAnalysisOverride, checklistId, defaultSetupProfiles, scenario }`: the session status (`idle`, `running`, `paused`, `ended`), the run (see "Run"), the devices the instructor has not removed (with their `label` and `setupProfileId`), the pending override of the next analysis, the selected checklist (`ChecklistId` or `null`, see "Run record"), the session default setup profile per device model, and the small summary of the scenario (`scenario`, `null` in the manual mode, see "Scenario") |
| `device:status`     | instructors | `DeviceStatusEnvelope` `{ deviceInstanceId, deviceId, status }` (device-defined status schema, e.g. mode, energy, charge state)                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `event:logged`      | instructors | `EventLogEntry`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `device:conditions` | instructors | `DeviceConditionsEnvelope` `{ deviceInstanceId, deviceId, conditions }` (per-model conditions the instructor set, see "Instructor state after a join")                                                                                                                                                                                                                                                                                                                                                                                               |
| `patient:trends`    | instructors | `PatientTrends` `{ trends: { vital, to, endsAtMs }[] }`: the numeric vitals that are still moving (devices never receive it)                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `shock:state`       | instructors | `ShockState` `{ nextOutcome }`: the outcome the next accepted shock applies (`ShockOutcome`), `null` when nothing is armed (devices never receive it, SO-04)                                                                                                                                                                                                                                                                                                                                                                                         |
| `scenario:progress` | instructors | `ScenarioProgress`: the view model of the running scenario with its texts already in the language of the receiving instructor (one emission per language in use), see "Scenario"                                                                                                                                                                                                                                                                                                                                                                     |
| `device:command`    | devices     | `DeviceCommand` (per-model discriminated union, see "Device commands" below): a condition of the device, the next-decision override, or `applySetupProfile`                                                                                                                                                                                                                                                                                                                                                                                          |
| `device:removed`    | devices     | `DeviceRemoved` `{ deviceInstanceId }`: the instructor removed this instance; only the sockets of that instance get it, just before the server closes them (see "Device management")                                                                                                                                                                                                                                                                                                                                                                 |

### Clients to server

Each event below is acknowledged with `{ ok: true }` or `{ ok: false, error, message? }`, so a
sender learns when the server rejects a message.

| Event                | Sender     | Payload                                                                                                                                                                                                                                                                                                                                        |
| -------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `device:action`      | device     | `DeviceAction` (discriminated union, see below)                                                                                                                                                                                                                                                                                                |
| `device:status`      | device     | `DeviceStatusEnvelope` (`status` validated with the device's status schema from protocol)                                                                                                                                                                                                                                                      |
| `device:event`       | device     | `EventLogEntry` (event summary entries)                                                                                                                                                                                                                                                                                                        |
| `instructor:command` | instructor | `InstructorCommand` (discriminated union)                                                                                                                                                                                                                                                                                                      |
| `instructor:locale`  | instructor | `{ locale }` (SL-06): the language the instructor sees the scenario in; acknowledged (`{ ok: true }` or a failure). A device socket gets `unauthorized`, a language outside `TEXT_LOCALES` `invalidPayload`. The server answers with the whole `scenario:progress` in the new language at once; the language is not written to the run record. |

### Device actions (v1)

`DeviceAction` is discriminated by `type`; every schema is strict. `at` is `SessionTimeMs`
(non-negative integer).

| `type`               | Fields (type, range)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `defibrillate`       | `energyJ` (integer, 1-360 J, the union; the server checks the energy list of the sending model), `synchronized` (boolean), `shockNumber` (integer, 1-999), `at`                                                                                                                                                                                                                                                                                                                                                                                          |
| `pacingChanged`      | `on` (boolean), `rateBpm` (integer, 30-300 ppm, the union of the models; always the set rate, also during a pause), `currentMa` (integer, 0-200 mA, the union), `mode` (`demand`/`nonDemand`), `paused` (boolean; MonitorL15: PAUSE is held, the server derives the effective rate of a quarter of the set rate), `overdrive?` (boolean; OVERDRIVE is selected, MonitorC3; the server ignores it), `pauseKind?` (`quarterRate`/`stopped`; absent means `quarterRate`; `stopped` delivers no pulse, so the server lets nothing capture, C3-PAC-099), `at` |
| `syncChanged`        | `on` (boolean; Sync was switched on or off), `mode?` (`sync`/`autoSync`, MonitorC3; absent with `on: true` means `sync`), `at`                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `analysisStarted`    | `at` (a new shock advisory analysis began)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `analysisDecided`    | `decision` (`shock`/`noShock`), `at`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `nibpMeasured`       | `systolic` (0-250 mmHg), `diastolic` (0-150 mmHg), `mean` (0-250 mmHg), `at` (values the device displayed)                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `nibpFailed`         | `kind` (`NibpFailureKind`: `weakPulse`, `motion`, `timeOut`, `overpressure`, `airLeak`; never `null`), `at` (a NIBP measurement ended with a failure)                                                                                                                                                                                                                                                                                                                                                                                                    |
| `twelveLeadAcquired` | `reportId` (UUID, the record id of TL-01 on the device page), `at`, `windowStartMs` (`SessionTimeMs`, start of the 10 s window), `ageYears` (integer, 0-120), `ageDefaulted` (boolean), `sex` (`male`/`female`), `sexDefaulted` (boolean); all required (the flags say the device defaulted age or sex)                                                                                                                                                                                                                                                  |
| `reportTransmitted`  | `reportKind` (`twelveLead`/`eventSummary`/`vitalSigns`/`snapshot`/`continuous`), `site` (string, 1-14 characters, OQ-214; the run record stores it as sent), `at`                                                                                                                                                                                                                                                                                                                                                                                        |
| `eventMarked`        | `eventKey` (string, 1-64 characters, letters, digits, `.`, `_`, `-`, starting with a letter), `at`. MonitorL15 is allowed to send it (its EVENT key is not built, docs/ideas.md); MonitorD3 sends it with its Event key (D3 MD-19)                                                                                                                                                                                                                                                                                                                       |
| `cprMetronome`       | `on` (boolean), `ratio?` (string `C:V`, one or two digits each, e.g. `30:2`), `continuous?` (`true`: continuous compressions, MonitorC3), `patient?` (`adult`/`child`, MonitorC3), `at`. A running metronome states `ratio` or `continuous: true`, never both; a metronome that stops may state neither (C3-CPR-020)                                                                                                                                                                                                                                     |
| `powerChanged`       | `on` (boolean), `at`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

`ALLOWED_DEVICE_ACTIONS` lists, per device id, the action types it may send. Every other action is
refused, as `device:action` and as `device:event` entry.

| Model      | Action types it may send                                                                                                           |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| MonitorL15 | all of them                                                                                                                        |
| MonitorC3  | all except `eventMarked` (CP-01, FD-10); the `Send` softkey reports `reportTransmitted`                                            |
| MonitorB8  | only `nibpMeasured`, `nibpFailed`, `twelveLeadAcquired` and `powerChanged`: a monitor without therapy (PR-02, ADR 0023 decision 5) |
| MonitorD3  | every type except `twelveLeadAcquired` and `reportTransmitted` (it has no 12-lead and no report), including `eventMarked` (PR-02)  |
| MonitorG1  | only `defibrillate`, `syncChanged`, `pacingChanged`, `nibpMeasured`, `nibpFailed` and `powerChanged` (G1-PLT-010)                  |

`twelveLeadAcquired` is allowed for MonitorL15 and MonitorC3 and for
MonitorB8; MonitorD3 and MonitorG1 may not send it.

#### Limits per model (CP-06)

The action schemas accept the union of the models, so a MonitorL15 payload without the new fields
stays valid. The server then checks `pacingChanged` and `defibrillate` against the limits of the
model that sent them (`DEVICE_ACTION_LIMITS`, read with `deviceActionLimitsOf`) and answers
`invalidPayload` for a value outside them, without logging or applying the action. The same check
covers a `pacingChanged` or `defibrillate` entry a device logs with `device:event`.

The three ranges of `DeviceActionLimits` are nullable (PR-04, ADR 0023 decision 2): `null` means
that the model sends no action the range limits, and the checks skip it. A test ties the ranges to
`ALLOWED_DEVICE_ACTIONS`: the pacing ranges are non-null exactly for the models that may send
`pacingChanged`, the energies exactly for those that may send `defibrillate`.

| Model      | `rateBpm`  | `currentMa` | `energyJ`                                                                                    |
| ---------- | ---------- | ----------- | -------------------------------------------------------------------------------------------- |
| MonitorL15 | 40-170 ppm | 0-200 mA    | the 25 energies of L15-MAN-001 (2 to 360 J)                                                  |
| MonitorC3  | 30-300 ppm | 0-150 mA    | 2, 3, 4, 5, 10, then 15 to 200 J in steps of 5 J (C3-SET-080)                                |
| MonitorB8  | `null`     | `null`      | `null` (no therapy)                                                                          |
| MonitorD3  | 30-210 ppm | 0-200 mA    | 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 30, 50, 70, 100, 150, 170, 200, 300, 360 J (D3 MD-10) |
| MonitorG1  | 30-180 ppm | 0-200 mA    | 50, 75, 100, 120, 150, 170, 200, 360 J (G1-PLT-020)                                          |

### Instructor commands (v1)

`InstructorCommand` is discriminated by `type`; every schema is strict. Keys (`rhythmId`,
`presetId`, `scenarioId`, `phaseId`, `profileId`) are kebab-case strings of at most 64 characters;
the server checks that they exist. `transitionMs` is an integer from 0 (at once) to 3 600 000 (one
hour).

| `type`                    | Fields (type, range)                                                                                                                                                                                                                                                                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `setRhythm`               | `rhythmId`, `rateBpm?` (0-300 bpm), `amplitudeMv?` (0-30 mV), `keepVitals?` (boolean; `true` leaves the vitals as they are instead of applying the rhythm's default vitals; for a perfusing rhythm with a rate range `hr` and the rhythm rate then follow each other, see `physiology.md`, "Heart rate and rhythm rate") |
| `setVitals`               | `vitals` (any subset of `hr`, `spo2`, `systolic`, `diastolic`, `mean`, `etco2`, `rr`, `temperatureC`, `perfusionIndex`, `cohb`, `methb`, each within its range below, never `null`), `transitionMs`                                                                                                                      |
| `applyPreset`             | `presetId`, `transitionMs`, `vitalsOnly?` (boolean; `true` applies only the preset's vitals without `hr` and leaves the rhythm, the rate, the steps and the flags, refused with `invalidPayload` for a preset without vitals, see `physiology.md`, "Presets")                                                            |
| `setAttachment`           | `attachment` (`pads`, `spo2Probe`, `nibpCuff`, `co2Line`, `tempProbe`), `value` (boolean); or `attachment: "ecgLeads"`, `value` (`{ set, off }` as in `Attachments`)                                                                                                                                                     |
| `setFlags`                | `flags` (any subset of `cprInProgress`, `motion`, `ecgNoise`, `forceMeasurable`, booleans; `forceMeasurable: true` is refused with `conflict` while the rhythm is not perfusing)                                                                                                                                         |
| `setPacingResponse`       | `captureThresholdMa?` (0-200 mA), `mechanicalCapture?` (boolean), `pacedVitals?` (`{ systolic (0-250), diastolic (0-150), spo2 (0-100) }`, always the whole object); at least one field, otherwise `invalidPayload`; see below                                                                                           |
| `setEcgPathology`         | `preset` (`none` or one of the 15 preset ids), `stMm` (number or `null`), `stage` (`hyperacute`/`acute`/`evolved`/`old`/`reperfused` or `null`); all three required; `stMm` within the range and on the step grid of the preset, a stage exactly for the STEMI presets, otherwise `invalidPayload`; see below            |
| `selectScenario`          | `scenarioId` (`ScenarioId` or `null` for the manual mode; only in the run phase `preparation`, see "Scenario")                                                                                                                                                                                                           |
| `confirmTransition`       | none (ask mode: fires the proposed transition)                                                                                                                                                                                                                                                                           |
| `rejectTransition`        | none (ask mode: drops the proposal; auto mode: the same as cancelling the pending transition)                                                                                                                                                                                                                            |
| `fireTransition`          | `transitionIndex` (0-5, a listed transition of the current phase; fires at once and replaces a pending or proposed one)                                                                                                                                                                                                  |
| `goToPhase`               | `phaseId` (any phase of the scenario, also an earlier one; the panel asks for a confirmation first)                                                                                                                                                                                                                      |
| `setTransitionMode`       | `mode` (`auto` or `ask`)                                                                                                                                                                                                                                                                                                 |
| `endScenario`             | none (ends the scenario; the run goes on manually)                                                                                                                                                                                                                                                                       |
| `setPatientFromPhase`     | none (applies the patient values of the current phase again)                                                                                                                                                                                                                                                             |
| `setNextAnalysisOverride` | `decision` (`shock`/`noShock`/`auto`)                                                                                                                                                                                                                                                                                    |
| `setNextShockOutcome`     | `outcome` (`ShockOutcome` or `null`, see "Shock outcome")                                                                                                                                                                                                                                                                |
| `setNextNibpFailure`      | `deviceInstanceId`, `kind` (`NibpFailureKind` or `null`; `null` clears the armed failure; the field is required, see "NIBP failures")                                                                                                                                                                                    |
| `failNibpNow`             | `deviceInstanceId`, `kind` (`NibpFailureKind`, never `null`; see "NIBP failures")                                                                                                                                                                                                                                        |
| `setDeviceSetupProfile`   | `deviceInstanceId`, `profileId` (the profile must exist for the instance's model; the server stores a snapshot and sends `applySetupProfile`)                                                                                                                                                                            |
| `setDefaultSetupProfile`  | `deviceId`, `profileId` (session default for that model; a joining instance with no profile of its own gets it)                                                                                                                                                                                                          |
| `setBattery`              | `deviceInstanceId`, `well` (`1`, `2` or `3`: the slot of the device's model; a model with fewer slots refuses a higher well with `invalidPayload`), `levelPercent` (0-100 %, or the string `"absent"` when the slot has no battery)                                                                                      |
| `setAuxPower`             | `deviceInstanceId`, `on` (boolean; auxiliary power connected)                                                                                                                                                                                                                                                            |
| `setTherapyCable`         | `deviceInstanceId`, `connected` (boolean; `true` connected and sound, `false` faulty)                                                                                                                                                                                                                                    |
| `startRun`                | none (`preparation` to `running`, see "Run")                                                                                                                                                                                                                                                                             |
| `endRun`                  | none (`running` to `ended`)                                                                                                                                                                                                                                                                                              |
| `restartCycle`            | none (starts a new 2-minute cycle of a `running` run and also writes the entry `rhythmAnalysed`, see "Run pause, rhythm analysis and hemodynamic state")                                                                                                                                                                 |
| `pauseRun`                | none (`running`, not paused: the whole simulation stands still, see "Run pause, rhythm analysis and hemodynamic state")                                                                                                                                                                                                  |
| `resumeRun`               | none (a paused `running` run continues from the frozen time)                                                                                                                                                                                                                                                             |
| `recordAnalysis`          | none (the instructor records a rhythm analysis; accepted in every phase)                                                                                                                                                                                                                                                 |
| `setHemodynamics`         | `value` (`stable` or `unstable`), `transitionMs` (0-3 600 000 ms): the vitals of the preset `normal` or `rosc` without the heart rate, see "Run pause, rhythm analysis and hemodynamic state"                                                                                                                            |
| `setDeviceLabel`          | `deviceInstanceId`, `label` (string, 1-40 characters after trimming)                                                                                                                                                                                                                                                     |
| `removeDevice`            | `deviceInstanceId` (see "Device management")                                                                                                                                                                                                                                                                             |
| `recordEvent`             | `catalogueItemId?`, `doseText?` (1-40 characters), `route?` (`iv`/`io`/`im`/`in`), `text?` (1-500 characters), `occurredAtMs?` (`SessionTimeMs`); a catalogue item, or a `text` without item, dose and route (a free note); see "Run record"                                                                             |
| `amendEvent`              | `targetSeq`, `occurredAtMs?`, `doseText?`, `text?` (at least one of the three); see "Run record"                                                                                                                                                                                                                         |
| `retractEvent`            | `targetSeq`                                                                                                                                                                                                                                                                                                              |
| `annotateEvent`           | `targetSeq`, `text` (1-500 characters)                                                                                                                                                                                                                                                                                   |
| `markCriterion`           | `criterionId`, `mark` (`met`/`notMet`/`clear`), `atMs?` (`SessionTimeMs`)                                                                                                                                                                                                                                                |
| `setCategoryNote`         | `categoryId` (a category of the checklist of the selected scenario), `text` (0-2000 characters; empty clears)                                                                                                                                                                                                            |
| `endSession`              | none                                                                                                                                                                                                                                                                                                                     |

#### `forceMeasurable` and `vitalsOnly` in the log

`setFlags` with `forceMeasurable` and `applyPreset` with `vitalsOnly` are logged like every other
instructor command (source `instructor`, the fields as payload, append-only, ADR 0011); a refused
command (`conflict`, `invalidPayload`) is not logged. The control panel shows them in the debriefing
as "Forced SpO2 and NIBP measurement on / off" and, for `vitalsOnly` with the presets `normal` or
`rosc`, as "Stable (vitals of the normal state)" or "Unstable (vitals of ROSC)".

#### `setPacingResponse`

`setPacingResponse` changes how the patient responds to pacing (PM-06).

- The fields that are given replace the same fields of the snapshot's `pacingResponse` and the
  others stay; `pacedVitals` is replaced as a whole. During an arrest the rhythm limits
  `mechanicalCapture` (PM-03, `physiology.md`): VF, polymorphic VT and pulseless VT ignore it, and
  in asystole and PEA it holds for that rhythm only.
- It is a patient command: the model applies it at once, without a trend. The next snapshot (the 250
  ms tick, published because `pacingResponse` is displayed content) carries the new response, and
  the capture decision and the pulse rule use it from then on (`physiology.md`).
- The payload is validated like every command (strict, bounds as in `PacingResponse`, at least one
  field); the server adds no check of its own.
- An accepted command is logged as its own entry type `setPacingResponse` (source `instructor`, the
  fields that were sent as payload). The control panel shows it in the debriefing as "Pacing
  response: threshold 70 mA, mechanical capture yes, BP 90/55, SpO2 94 %", listing only the fields that
  were sent.
- The control panel sends it from the card "Pacing" (`use-pacing-form.ts`).

#### `setEcgPathology`

`setEcgPathology` sets the ECG pathology of the acute coronary syndrome, a property of the patient
that a rhythm change keeps (ADR 0017). The payload is `EcgPathologyValue`,
`{ preset, stMm, stage }`, with all three fields required and one rule set
(`EcgPathologyValueSchema`, PX-02):

- `none` has neither an ST value nor a stage;
- a preset with an ST range has an `stMm` within `[minMm, maxMm]` on the step grid counted from
  `minMm` (`ECG_PATHOLOGY_PRESETS`);
- a fixed preset (`hyperacuteT`, `wellensA`, `wellensB`) has `stMm: null`;
- a STEMI preset (`STEMI_PRESETS`) has a stage and every other preset has `stage: null`.

A value that would be ignored is refused too. The schema holds every rule, so the server adds no
check of its own.

- The ST value is the elevation in the preset's reference lead, or the depth of the depression for
  `stemiPosterior`, `deWinter` and the three NSTE presets (`direction`).
- It is a patient command: the model sets it at once, without a trend, with the session time of the
  command as `sinceMs` and the value before it as `previous`, and the next snapshot (`ecgPathology`
  is displayed content) carries it (`physiology.md`).
- An accepted command is logged as its own entry type `setEcgPathology` (source `instructor`, the
  three fields as payload); the control panel shows it in the debriefing as "Ischemia: STEMI anterior,
  proximal LAD, 4.5 mm, acute".
- The control panel sends it from the card "Myocardial ischemia" (`patient-commands.ts`); the
  devices draw it in the ECG and the 12-lead (`twelve-lead.md`).

### NIBP failures, Sync, analysis start and pacing capture

The protocol shapes of these entries and commands. The isoelectric pause is in "Shock outcome".

#### NIBP failure commands

- `NibpFailureKind` is `weakPulse`, `motion`, `timeOut`, `overpressure` or `airLeak` (L15-NBP-006).
  A failure comes only from the instructor; the device never fails a measurement by itself
  (L15-NBP-007).
- `setNextNibpFailure { deviceInstanceId, kind }` arms (`kind` set) or clears (`kind: null`) the
  failure of that device's next completed measurement.
- `failNibpNow { deviceInstanceId, kind }` fails the measurement that is running on that device.
- `kind` is required in both: a missing `kind` is `invalidPayload`, `null` is valid only for
  `setNextNibpFailure`.
- Both are logged with their payload like every instructor command (source `instructor`, entry types
  of the same names).
- The armed failure is kept per device, in the conditions of every model (`nextNibpFailure`, see
  "Device commands"), not for the session.
- The device reports a failure as the action `nibpFailed { kind, at }`, which clears the armed
  failure.

#### The NIBP failure flow

1. `setNextNibpFailure` has the same checks as the other device commands: a `deviceInstanceId` the
   session has not seen (or removed) is `notFound` before anything changes (every model accepts the
   command, so no other refusal exists). The server logs the command, keeps the kind in that
   device's conditions (`kind: null` removes it), sends the device command
   `setNextNibpFailure { kind }` to that instance only and sends the instructors `device:conditions`
   for it. A device that joins or re-joins gets the armed failure in the replay (see "Device
   commands").
2. `failNibpNow` is logged and sent as the device command `failNibpNow { kind }` to that instance
   only. Nothing is kept, no conditions are sent and the server does not check whether the device is
   measuring: the device ignores the command when idle.
3. When the device reports `nibpFailed { kind }`, the action is accepted and logged like the other
   device actions, and when that device has an armed failure the server clears it and sends the
   instructors `device:conditions`. Any `nibpFailed` of a device with an armed failure does this,
   also one caused by `failNibpNow`; the device clears its own copy, so the server sends it
   no command. A `nibpFailed` of a device without an armed failure changes no condition, and
   `nibpMeasured` never clears an armed failure. A `nibpFailed` the device sends again after a lost
   acknowledgement counts once (the action dedupe), so it cannot clear a failure armed in between.

#### Device actions of Sync, the analysis start and NIBP failures

- `syncChanged`, `analysisStarted` and `nibpFailed` are accepted from MonitorL15 devices like every
  other action (device role, `ALLOWED_DEVICE_ACTIONS`, strict Zod validation), logged with the
  sending device instance and the payload of the action, and broadcast to the instructors as
  `event:logged`; the patient model ignores them.
- The extended MonitorL15 status (`syncOn`, `pacer`, `nibp`) is validated by `DEVICE_STATUS_SCHEMAS`
  and relayed to the instructors unchanged, and kept for joining instructors, like every status.
- `syncChanged { on, at }` is sent when Sync is switched on or off (L15-SYN-011).
- `analysisStarted { at }` is sent once per new shock advisory analysis, not when an analysis
  resumes after motion (L15-AED-077). Both are logged as entries of the same names with the payload
  of the action.
- `pacingChanged` is unchanged. `rateBpm` is always the set rate, also during PAUSE; `paused` marks
  PAUSE and the server derives the effective rate (a quarter of the set rate, `physiology.md`).

#### Pacing capture

`snapshot.flags.pacingCaptured` is `true` exactly when the server's pacing rule holds
(`isPacingCaptured` in `physiology.md`); the device draws captured complexes only while it is
`true`, otherwise pace markers without capture.

`pacingCaptureChanged { deviceInstanceId, captured, mechanical }` is a `server` entry of the event
log, written when the derived capture of a device's pacing changes (`captured`: the pacing pulses
capture the heart; `mechanical`: the captured beats also give a pulse), so the scenario engine can
replay it. It is not a device action and not an instructor command: a client cannot send it
(`device:action` and `instructor:command` refuse it as an unknown type, and `device:event` refuses a
source other than `device`).

The patient runtime writes it (`physiology.md` "Pacing capture tracking"):

- After every published snapshot it compares `pacingCaptured` and "mechanical" (`pacingCaptured` and
  `pulsePresent`) with the previous values. On a change, the gateway appends the entry at the
  snapshot's session time with the device instance whose `pacingChanged` was applied last, and sends
  it to the instructors as `event:logged`.
- It is appended the way `sessionStarted` is (source `server`, no `sessions.touch`: it is not client
  activity).
- No entry is written when nothing changed, and the initial state (no pacing) writes none.
- After a restart the last values and the device are rebuilt from the newest `pacingCaptureChanged`
  entry, so an unchanged state writes no duplicate. The restarted patient starts from the initial
  patient, so when it differs from the log (the usual case: pacing is gone) one entry is written,
  for example a loss of capture.
- Entries written during the post-shock pause are correct.

### Shock outcome

Without a scenario a shock changes nothing by itself. The instructor arms the outcome of the next
shock in advance (`setNextShockOutcome`); the next accepted `defibrillate` from any device of the
session applies it once. Nothing is random and nothing is automatic.

#### Arming

- `ShockOutcome` (`kind` discriminates) is `{ kind: "unchanged" }`, `{ kind: "preset", presetId }`
  or `{ kind: "rhythm", rhythmId, rateBpm? }` (`rateBpm` 0-300 bpm). The server checks the ids
  against the catalogue with the rules of `applyPreset` and `setRhythm` (see "Refused commands").
- `setNextShockOutcome { outcome }` arms (`ShockOutcome`) or disarms (`null`); arming `unchanged` is
  the same as `null` (the server keeps nothing armed and `shock:state` says `null`). Arming again
  replaces the earlier outcome. The accepted command is logged like every instructor command.
- Arming is never refused for the state of the session: `setNextShockOutcome` is accepted with or
  without a scenario (SO-06); only an outcome the catalogue does not have is refused.
- `shock:state { nextOutcome }` goes to the instructors only (devices never receive it) after every
  accepted `setNextShockOutcome` and after a shock that consumed an outcome, and to an instructor
  after its join (see "Instructor state after a join").

#### Applying

One server function applies the outcome the instructor armed (`schedulePostShockOutcome`):
`unchanged` does nothing, `preset` applies the preset (`transitionMs` 0), `rhythm` sets the rhythm
with `keepVitals: true`. It runs in the handler of the shock, after the `defibrillate` entry was
logged, so the patient changes at the session time of the shock.

When the outcome changes the rhythm id (`physiology.md` "Post-shock isoelectric pause"), the patient
shows asystole at that time instead, with the vitals kept, and the outcome itself is applied 2000 ms
later on the session clock; any other outcome takes effect at once. The 2 s are a model default of
the simulator.

#### The entry `shockOutcomeApplied`

- It is a `server` entry of the event log,
  `{ shockSeq, outcome, via: "preset", isoelectricPauseMs? }`, logged at the session time of the
  shock when a shock consumed an armed outcome; `shockSeq` is the `seq` of the `defibrillate` entry
  of that shock. `isoelectricPauseMs` is optional: an integer, 0-10 000 ms, absent means 0.
- Nothing is logged for a shock without an armed outcome. The outcome is disarmed with the shock.
- The entry is written once, at the shock, also when the outcome takes effect after a pause: the
  deferred application writes nothing, and a pending outcome that a later command or shock drops is
  not logged as dropped.
- `isoelectricPauseMs` is the length of the asystole between the shock and the outcome: 2000
  (`POST_SHOCK_ISOELECTRIC_PAUSE_MS`) when the outcome changed the rhythm id, and absent when it did
  not (the outcome took effect at once). The server never writes 0.
- The outcome takes effect at the shock time plus this length (at the first tick at or after it),
  unless it was dropped in between (`physiology.md`). The patient's asystole during the pause has no
  log entry of its own.

#### Restart

- The armed outcome is rebuilt from the log: the newest `setNextShockOutcome` counts when no
  `shockOutcomeApplied` entry came after it.
- An outcome that waits for the end of the pause is rebuilt from the newest `shockOutcomeApplied`
  entry with an `isoelectricPauseMs` when its end (the entry's session time plus the pause) lies
  after the restored session time and no `setRhythm`, `applyPreset`, `setVitals` or `defibrillate`
  entry has a higher `seq`. It is applied at its original due time and the asystole is not applied
  again (the patient is not rebuilt). After the due time nothing is applied or logged.

## REST (Fastify)

| Method + path                                               | Auth                             | Purpose                                                                                                                                           |
| ----------------------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/sessions`                                        | none (rate limited)              | Create session; returns `{ sessionId, sessionCode, instructorToken }`                                                                             |
| `GET /api/sessions/:code/public`                            | none                             | Public info for devices: allowed devices, status, `lockedDevices` (the allowed models the chosen scenario locks, MP-07); unknown code: `notFound` |
| `GET /api/sessions/:id`                                     | instructor                       | Full session info                                                                                                                                 |
| `GET /api/sessions/:id/events`                              | instructor                       | Event log history, paged by `seq` (see below)                                                                                                     |
| `GET /api/sessions/:id/setup-profiles?deviceId=`            | instructor                       | Named setup profiles of that model (built-ins first, then custom by name)                                                                         |
| `GET /api/sessions/:id/setup-profiles/:profileId?deviceId=` | instructor                       | One profile of that model: the summary plus `profile` (FD-03)                                                                                     |
| `POST /api/sessions/:id/setup-profiles`                     | instructor                       | Create a custom profile; `201` with the summary                                                                                                   |
| `PUT /api/sessions/:id/setup-profiles/:profileId`           | instructor                       | Rename and/or replace the values of a custom profile                                                                                              |
| `DELETE /api/sessions/:id/setup-profiles/:profileId`        | instructor                       | Delete a custom profile; `204`                                                                                                                    |
| `POST /api/sessions/:id/scenario-import`                    | instructor                       | Import a scenario from the text of a YAML file into this training and select it (SI-01, see "Scenario import")                                    |
| `GET /api/sessions/:id/imported-scenarios`                  | instructor                       | The scenarios this training imported, each id once, newest first (SI-11)                                                                          |
| `GET /api/scenarios?locale=`                                | instructor of any active session | Built-in scenario list for the picker (SR-07, see "Scenario routes")                                                                              |
| `GET /api/scenarios/:id?locale=`                            | instructor of any active session | One built-in scenario with every text in one language (SR-07)                                                                                     |
| `GET /api/rhythms`                                          | none (rate limited)              | Selectable rhythms of the catalogue: `{ rhythms }`                                                                                                |
| `GET /api/presets`                                          | none (rate limited)              | Presets of the catalogue: `{ presets }`                                                                                                           |
| `GET /api/health`                                           | none                             | Liveness                                                                                                                                          |

### Sessions

- `POST /api/sessions` answers `201` and is limited to 10 requests per minute and IP.
- `GET /api/sessions/:code/public` is limited to 30 per minute and IP.
- `GET /api/sessions/:id` expects `Authorization: Bearer <instructorToken>`; a missing or wrong
  token and an unknown session are both `unauthorized` (401).
- Responses that carry or depend on the token have `Cache-Control: no-store`.

### Rhythms and presets

`GET /api/rhythms` and `GET /api/presets` are public, limited to 30 requests per minute and IP, and
answer in catalogue order. Both lists are built once at startup because the catalogue is fixed while
the server runs.

- `RhythmListResponse` is `{ rhythms: RhythmSummary[] }` with `RhythmSummary`
  `{ id, labelKey, category, defaultRateBpm, rateRange, defaultHrBpm? }`:
  - `labelKey` is the catalogue key `physiology.rhythm.<id>`, `category` is `perfusing` or
    `nonPerfusing`;
  - `defaultRateBpm` is a rate in bpm or `null` and `rateRange` is `{ minBpm, maxBpm }` or `null`
    (asystole has neither);
  - `defaultHrBpm` is the heart rate vital the rhythm's default vitals set: the rhythm
    rate for a perfusing rhythm, the catalogue's own `hr` (0, PEA 80) for one without perfusion. The
    control panel shows it in "Patient rhythm" and guesses nothing;
  - only rhythms an instructor may select are listed: the generated `paced` rhythm, which the model
    uses while pacing, is left out.
- `PresetListResponse` is `{ presets: PresetSummary[] }` with `PresetSummary`
  `{ id, labelKey, rhythmId?, vitals?, vitalSteps? }` and `labelKey` `physiology.preset.<id>`.
  `rhythmId` is the rhythm the preset switches to, absent for a preset that keeps the current
  rhythm (the trend presets); the debriefing timeline reads it to show the rhythm after an
  `applyPreset`. The server also sends `vitals` (the partial numeric vitals the preset
  moves to, `{}` for a trend preset) and, for a preset that has them, `vitalSteps` (signed steps,
  -300 to 300, of the vitals named). The control panel reads them as data (default vitals of a
  rhythm, captions of the trend buttons) and keeps no copy of the catalogue.

### Event history

`GET /api/sessions/:id/events?afterSeq=<n>&limit=<m>` answers
`{ entries: EventLogEntry[], nextAfterSeq: number | null }` (`EventHistoryResponse`).

- It expects `Authorization: Bearer <instructorToken>` and gives the same `unauthorized` answers as
  `GET /api/sessions/:id` (missing or wrong token, unknown session).
- `afterSeq` is a whole number, default 0 (from the start); `limit` is 1 to 500, default 200; any
  other value is `invalidPayload`.
- The entries come in `seq` order, those with `seq` above `afterSeq`.
- `nextAfterSeq` is the `seq` of the last entry returned when the log has more entries after it, and
  `null` when it has not (also for an empty page), so a client pages until it is `null`.
- An ended session that has not been purged can be read too.
- The answer is `Cache-Control: no-store` and the route is limited to 120 requests per minute and
  IP.

### Setup profiles

`GET|POST /api/sessions/:id/setup-profiles` and `GET|PUT|DELETE .../setup-profiles/:profileId`
expect `Authorization: Bearer <instructorToken>` (same `unauthorized` answers as
`GET /api/sessions/:id`).

- A custom profile belongs to the session in which it was made and is deleted with it. The
  instructors of that session may create, edit and delete custom profiles while it is active. For
  every other session the profile does not exist: the list leaves it out, and reading, copying,
  changing or deleting it, `setDeviceSetupProfile` and `setDefaultSetupProfile` answer `notFound`.
- Built-ins cannot be changed or deleted (`conflict`); a duplicate name for the model in the session
  is `conflict`;
  unknown ids are `notFound`; invalid content is `invalidPayload` with field paths.
- Mutations on an ended session are `sessionEnded` (`409`); listing and detail remain readable.
- The list query and the detail query (FD-03) require `deviceId`. The detail resolves
  a built-in of that model, else a custom profile of the session and model; a profile of another model is
  `notFound` (built-in ids such as `als-training` exist in every model).
- Built-ins are first in their fixed order (`factory` first), then custom profiles by name. The
  response carries `name` only for custom profiles and `nameKey` for built-ins.
- Rate limit 60 requests per minute and IP; bodies use the existing 64 KiB limit; answers are
  `Cache-Control: no-store`.

### Errors

Errors use one schema: `{ error: ErrorCode, message?: string }`, where `ErrorCode` is a closed union
(`notFound`, `unauthorized`, `invalidPayload`, `protocolMismatch`, `rateLimited`, `sessionEnded`,
`conflict`, `scenarioNeedsMonitor`, `internal`).

- Status codes of errors: `invalidPayload` 400, `unauthorized` 401, `notFound` 404,
  `conflict` 409 (no free session code), `rateLimited` 429, `internal` 500.
- `scenarioNeedsMonitor` is the refusal of `session:join` of a device whose model cannot run the
  scenario of the session (MP-06); no other message answers with it.

## Socket gateway

The gateway is Socket.IO attached to the Fastify HTTP server. It is typed with
`ClientToServerEvents` and `ServerToClientEvents`. Every session has two rooms:
`session:<sessionId>` (all its sockets) and `session:<sessionId>:instructors` (the audience of
`device:status` and `event:logged`).

### Connection

Only the origins in `PUBLIC_ORIGIN` (a comma-separated list) are accepted (CORS and a check of the
`Origin` header); a request without an `Origin` header (a native client) is let through. A message
larger than 64 KiB (`maxHttpBufferSize`, the same as the HTTP body limit) closes the connection. An
event the server does not know is answered with `invalidPayload`.

Limits of one socket (SE-11, `socket-guard.ts`), checked before any handler:

- Message rate: 20 messages a second for a device and for a socket that has not joined, 40 for an
  instructor. The budget refills with the time and holds three seconds of the rate, so an idle
  socket may send a burst of 60 (instructor 120) messages. A message over the budget is answered
  with `rateLimited`, message `Too many messages`, and not read.
- Log lines: one socket writes at most 5 `warn` lines about refusals in 10 seconds; the next line
  counts the refusals left out in `suppressed`. An event name and a field path are cut to 64
  characters, at most 10 field paths are written and the others are counted in `moreFields`.
- Misuse: more than 20 refusals with `invalidPayload`, `unauthorized` or `protocolMismatch` in a
  minute close the socket after the answer (log line `socket closed after repeated refusals`).
  Refusals of state, such as `conflict`, do not count, and neither does `rateLimited`: the rate
  bounds the cost already, and a client keeps a message refused with `rateLimited` and sends it
  again after about a second.

When the server shuts down it closes only the transports: a client sees a lost connection and joins
again when the server is back, as after a crash, and the restored session goes on.

### Join checks

The checks run in this order; the first that fails answers.

| Order | Check                                                                         | Ack error                                                 |
| ----- | ----------------------------------------------------------------------------- | --------------------------------------------------------- |
| 1     | 10 refused join attempts of the client IP in the current minute               | `rateLimited`                                             |
| 2     | the socket has already joined                                                 | `conflict`                                                |
| 3     | the payload is not a valid join request                                       | `invalidPayload`                                          |
| 4     | `protocolVersion` is not the server's                                         | `protocolMismatch`                                        |
| 5     | device: no active session with this code                                      | `notFound`                                                |
| 6     | device: `deviceId` not in the session's devices                               | `unauthorized`                                            |
| 6a    | device: its `(clientId, deviceId)` is a removed instance                      | `conflict`, message `removed from the session`            |
| 6b    | device: a new instance of a model that cannot run the scenario of the session | `scenarioNeedsMonitor` (MP-06, see "No session model")    |
| 7     | instructor: unknown session or wrong token                                    | `unauthorized` (the same answer, so ids cannot be probed) |
| 8     | instructor: the session has ended                                             | `sessionEnded`                                            |
| 9     | `MAX_DEVICES_PER_SESSION` / `MAX_INSTRUCTORS_PER_SESSION` reached             | `conflict`                                                |

- Only a refused attempt counts for the rate limit (a refusal with `rateLimited` itself does not),
  so the devices of a room that all join again from one address after a network outage are not
  locked out, while guessing session codes still is. The client IP is the socket address, or with
  `TRUST_PROXY` the address the trusted proxy appended to `X-Forwarded-For`.
- A device that reconnects (the same `(clientId, deviceId)` in the session) does not count twice
  against the device limit.
- After the ack, the server sends `session:state` to the whole session.

### `deviceInstanceId`

It is derived, not stored: the first 128 bits of the SHA-256 of
`<sessionId>\n<clientId>\n<deviceId>`, written as a UUID with version nibble 8 and the RFC 4122
variant. The same tab (same `clientId`) gets the same id after a reconnect or reload; another tab
gets another id.

### Session time

Session time 0 is the session's `created_at`, so it survives a server restart.

- When the server creates the runtime of a session (the first accepted join since the process
  started), it computes the time base once: the wall clock (`WallClock.nowEpochMs()`) minus the
  creation time, and never lower than the largest `session_time_ms` already in the session's event
  log.
- From then on `sessionTimeMs` advances with the monotonic `Clock` only, rounded down. The wall
  clock is not read again, so it cannot make the time jump.
- If the wall clock moved back across a restart, the time continues from the log's latest time
  instead, so event log times never decrease.
- All sockets of the session share the base. `time:sync` is answered at once with
  `{ ok: true, clientSentAt, sessionTimeMs }`.

### Session status

A session starts `idle`. Its first accepted join, of a device or an instructor, sets it to
`running`, appends one `sessionStarted` entry (source `server`, session time of the join), sends it
to the instructors as `event:logged` and announces the status in `session:state` (the join ack
already carries `running`).

- Later joins, other roles and reconnects change nothing, and a session that is already `running` or
  `paused` (for example after a restart) logs no second start. A refused join starts nothing.
- The status change and the `sessionStarted` entry are stored in one transaction: if either write
  fails, neither is stored and the join is answered `internal`.
- `paused` is reserved (docs/ideas.md): nothing sets it, a paused run keeps the
  session `running` (see "Run pause").

### Messages after the join

A refused message gets `{ ok: false, error, message }` and a `warn` log entry (event, error, socket,
role, session, and the paths of invalid fields, never values); a failure inside the server gets
`internal` and an `error` log entry. Only the limits of a socket (see "Connection") close it.

| Case                                                                                                                                   | Ack error        |
| -------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| not joined yet, or the role may not send the event                                                                                     | `unauthorized`   |
| the payload does not match the schema                                                                                                  | `invalidPayload` |
| `device:action` or `device:event` of a type not in `ALLOWED_DEVICE_ACTIONS` for the device                                             | `unauthorized`   |
| `device:action` or `device:event` with a rate, a current or an energy outside the limits of the sending model (see "Limits per model") | `invalidPayload` |
| `device:status` or `device:event` for another device instance                                                                          | `unauthorized`   |
| `device:event` with a source other than `device`                                                                                       | `unauthorized`   |
| `instructor:command` the patient runtime refuses (see below)                                                                           | the runtime's    |

An accepted `device:action`, `device:event` or `instructor:command` is appended to the event log,
counts as activity (`touch`, which the 12 hour idle expiry reads; it is written at most once a
minute per session) and is sent to the instructors as `event:logged`.

- Once a session's log holds 50 000 entries (`MAX_LOG_ENTRIES`), `device:action`, `device:event`
  and every `instructor:command` except `endSession` are refused with `conflict`, message
  `The session log is full`. Of the client messages only `endSession` is still logged, so the
  session can be ended. The entries the server writes itself, such as the phases, transitions and
  patient commands of a running scenario or the shock outcome of an accepted device action, are
  not counted against the cap: a scenario bounds them, not a client.
- One entry takes at most 50 amendments and comments together (`MAX_CORRECTIONS_PER_ENTRY`); a
  further `amendEvent` or `annotateEvent` of it is refused with `conflict`.

- A `device:action` entry has source `device`; an `instructor:command` entry has source
  `instructor`; both carry the server's session time.
- A `device:event` is stored with the server's session time and the sender's `deviceInstanceId`,
  whatever the client wrote (`seq` is always assigned by the log).

### Refused commands

The runtime checks a command before it changes anything and answers with a `CommandResult`:
`{ ok: true }` or `{ ok: false, error, message }`. The gateway sends a refusal as the ack of the
`instructor:command` (with the usual `warn` log entry). The command is then neither appended to the
event log nor counted as activity, nothing is published, and the patient is untouched.

| Command                                                                                                                                                                                                                                    | Ack error        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------- |
| `setRhythm` with a `rhythmId` that is not in the catalogue                                                                                                                                                                                 | `notFound`       |
| `setNextShockOutcome` with a preset or rhythm that is not in the catalogue                                                                                                                                                                 | `notFound`       |
| `applyPreset` with a `presetId` that is not in the catalogue                                                                                                                                                                               | `notFound`       |
| `setPacingResponse` without a field, with a value out of bounds or with an unknown field (refused by the schema before the runtime)                                                                                                        | `invalidPayload` |
| `setEcgPathology` with an ST value out of range or off the step grid, a stage for a preset that is not a STEMI preset, no stage for a STEMI preset, or an ST value for `none` or a fixed preset (refused by the schema before the runtime) | `invalidPayload` |
| `setRhythm` with a rhythm that is not selectable (`paced`)                                                                                                                                                                                 | `invalidPayload` |
| `setRhythm` with a `rateBpm` outside the `rateRange` of the rhythm (both ends allowed)                                                                                                                                                     | `invalidPayload` |
| `setBattery`, `setAuxPower`, `setTherapyCable`, `setNextNibpFailure` or `failNibpNow` for a `deviceInstanceId` that is not a device of the session                                                                                         | `notFound`       |
| `setBattery` with a `well` the model of the device has no slot for (`well` 3 for a MonitorL15)                                                                                                                                             | `invalidPayload` |
| `startRun` when the run is not in `preparation`                                                                                                                                                                                            | `conflict`       |
| `restartCycle`, `endRun` or `pauseRun` when the run is not `running`                                                                                                                                                                       | `conflict`       |
| `pauseRun` when the run is already paused, `resumeRun` when it is not paused                                                                                                                                                               | `conflict`       |
| `setDeviceLabel` or `removeDevice` for an instance that is unknown or removed                                                                                                                                                              | `notFound`       |
| `setBattery`, `setAuxPower`, `setTherapyCable`, `setNextNibpFailure` or `failNibpNow` for an instance that was removed                                                                                                                     | `notFound`       |
| `recordEvent` with a `catalogueItemId` that the catalogue does not have                                                                                                                                                                    | `notFound`       |
| `recordEvent` with a `route` the item does not list, or no `text` for an item that needs one                                                                                                                                               | `invalidPayload` |
| `recordEvent`, `amendEvent` (`occurredAtMs`) or `markCriterion` (`atMs`) with a time after the session time, or before `startedAtMs` once the run has started                                                                              | `invalidPayload` |
| `amendEvent`, `retractEvent` or `annotateEvent` with a `targetSeq` the session has no entry for                                                                                                                                            | `notFound`       |
| `amendEvent` of an entry that is not a `recordEvent`; `retractEvent` of one that is neither a `recordEvent` nor a `markCriterion`                                                                                                          | `invalidPayload` |
| `amendEvent` or `retractEvent` of an entry that has been retracted                                                                                                                                                                         | `conflict`       |
| `amendEvent` or `annotateEvent` of an entry that has 50 amendments and comments already                                                                                                                                                    | `conflict`       |
| `markCriterion` while no checklist is selected                                                                                                                                                                                             | `conflict`       |
| `markCriterion` with a criterion the selected checklist does not have                                                                                                                                                                      | `notFound`       |
| `setCategoryNote` with a category the selected checklist does not have (or no checklist selected)                                                                                                                                          | `notFound`       |
| any command after the runtime was released                                                                                                                                                                                                 | `sessionEnded`   |

A rhythm without a `rateRange` (asystole) accepts any `rateBpm`, which the model ignores. The
commands that are not about the patient (`endSession` and the rest) are accepted by the patient
runtime without a change.

### Broadcasts

The runtime of a session owns the snapshots and their `seq`; the gateway has no timer of its own and
only forwards what the runtime publishes to the session's room.

- The runtime ticks every 250 ms of the injected clock (4 Hz) and advances the patient to the
  session time. It publishes a snapshot, `seq` + 1, when something a client displays differs from
  the last published snapshot (rhythm, vitals after rounding, attachments, flags, pacing response,
  respiration, hemodynamic state) and in any case when 2 s have passed since the last one.
- A command or a device action is applied at once but shows in the next tick, so there are never
  more than 4 snapshots per second, and a trended `setVitals` produces one snapshot per tick while a
  value moves.
- The first snapshot has `seq` 1. The snapshot in a join ack is exactly the last published snapshot,
  unchanged, so one `seq` always means one content; before the first tick it is the initial patient
  with `seq` 0. A change that happened since the last tick reaches the joining client with the next
  broadcast.
- `session:state` goes to the whole session after a join and after a disconnect. A device is listed
  as connected while at least one of its sockets is open, and `session_devices.connected` follows
  it.

### Ended sessions

A session ends when the expiry job ends it or when an instructor sends the `endSession` command;
both use the same path. For the command, the gateway appends the `endSession` entry (source
`instructor`), sets the status to `ended` and acknowledges `{ ok: true }` first; only after that is
the session closed. The closing step appends a `sessionEnded` entry (source `server`), sends it to
the instructors, sends `session:state` with status `ended` to the room, disconnects the room's
sockets and releases the session's runtime.

### Instructor state after a join

An instructor who joins (or joins again after a reconnect or a restart) gets what the others already
know, in this order:

1. the join ack (session info, snapshot, server time);
2. `session:state` (to the whole session, as for every join), with the run, the labels and
   `nextAnalysisOverride`;
3. `device:status` once for every kept status: the server keeps the last accepted `device:status`
   envelope of each device instance in memory (dropped on removal and with the session's runtime);
4. `device:conditions` once for every device instance that is not removed, `{}` for `conditions`
   when the instructor never set any;
5. `patient:trends`, also when it is empty;
6. `shock:state`, `{ nextOutcome: null }` when nothing is armed.

Devices receive none of 3 to 6.

**`device:conditions`.** The envelope `{ deviceInstanceId, deviceId, conditions }` is validated by
`DEVICE_CONDITION_SCHEMAS` (a registry like `DEVICE_STATUS_SCHEMAS`).

| Model      | `conditions`                                                                                                                                                                          |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MonitorL15 | `{ well1?, well2?, auxPower?, therapyCable?, nextNibpFailure? }` with the value types of `setBattery`, `setAuxPower` and `setTherapyCable`, and `nextNibpFailure` a `NibpFailureKind` |
| MonitorC3  | `{ slot1?, slot2?, slot3?, mains?, therapyCable?, nextNibpFailure? }` (CP-04, see "Conditions view")                                                                                  |
| MonitorB8  | `{ mains?, nextNibpFailure? }` (PR-07)                                                                                                                                                |
| MonitorD3  | `{ slot1?, mains?, therapyCable?, nextNibpFailure? }` (PR-07)                                                                                                                         |
| MonitorG1  | `{ nextNibpFailure? }` (G1-PLT-050)                                                                                                                                                   |

A key that is absent was never set by the instructor (the device keeps the value of its setup
profile) or, for `nextNibpFailure`, is not armed. The envelope goes to the instructors after every
accepted `setBattery`, `setAuxPower` or `setTherapyCable`, after
`setNextNibpFailure` and after a `nibpFailed` that cleared an armed failure.

**`nextAnalysisOverride`.** `auto`, `shock` or `noShock`. It follows the pending override that the
server keeps (`setNextAnalysisOverride` sets it; `analysisDecided` clears it back to `auto`), and
`session:state` is broadcast after each change.

**`patient:trends`.** `{ trends: { vital, to, endsAtMs }[] }`: one entry per numeric vital whose
target is still moving (`to` within the range of the vital, `endsAtMs` a session time), in the order
of `TrendVital`; empty when every vital rests. The runtime compares the set at every tick and sends
it to the instructors when a vital starts or stops moving or when its `to` or `endsAtMs` changes, at
most once per tick. The value in a join replay is computed at that moment.

## Run and run record

### Run

A session has a training run besides its status. `RunState` is
`{ phase, startedAtMs, endedAtMs, cycleStartedAtMs }` (and the pause fields, see "Run
pause, rhythm analysis and hemodynamic state"). `phase` is one of `preparation` (the default:
devices can join and the instructor prepares), `running` and `ended`; the times are session times,
`null` until the phase reaches them. `session:state.run` carries it.

| Command        | Allowed in    | Effect                                                                              |
| -------------- | ------------- | ----------------------------------------------------------------------------------- |
| `startRun`     | `preparation` | `running`; `startedAtMs` and `cycleStartedAtMs` are the session time of the command |
| `restartCycle` | `running`     | `cycleStartedAtMs` is the session time of the command (a new 2-minute cycle)        |
| `endRun`       | `running`     | `ended`; `endedAtMs` is the session time of the command                             |

- A command in another phase is refused with `conflict` and is not logged, counted as activity or
  broadcast.
- An accepted one is logged like every instructor command (source `instructor`, type `startRun`,
  `restartCycle` or `endRun`) and followed by a `session:state` to the whole session.
- The run does not touch the patient, the session time base or the session status; `endSession` is
  allowed in every phase and ends the session.
- A new `ended` run does not start again: there is one run per session.

The run is held in memory with the session's runtime. When the runtime is created (the first join
after a start of the process), the run is rebuilt from the event log: the newest `startRun`,
`restartCycle` and `endRun` entries come from one repository query (`latestRunEntries`) and give the
phase and the three times; there is no column for it. A restart between commands therefore keeps the
run.

### Run pause, rhythm analysis and hemodynamic state

#### Pause (RP-01..RP-03, RP-08)

`RunState` is
`{ phase, startedAtMs, endedAtMs, cycleStartedAtMs, paused, pausedTotalMs, pauseStartedAtMs }`.

- `paused` is `true` while the whole simulation stands still.
- `pauseStartedAtMs` is the session time the pause began (`null` when not paused).
- `pausedTotalMs` is the length of the pauses that are over, in milliseconds.
- The run time of a running run is `now - startedAtMs - pausedTotalMs`; while paused it stands at
  `pauseStartedAtMs - startedAtMs - pausedTotalMs`, so a client can draw a frozen clock.
- A payload without the three fields reads as a run that was never paused.

| Command     | Allowed in            | Effect                                                                                                               |
| ----------- | --------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `pauseRun`  | `running`, not paused | `paused`, `pauseStartedAtMs` is the session time of the command                                                      |
| `resumeRun` | `running`, paused     | the pause joins `pausedTotalMs`; `cycleStartedAtMs` moves forward by the length of the pause (the cycle clock stood) |

A command in another state is refused with `conflict` (the protocol has no separate error code for a
wrong phase) and is not logged. `restartCycle` during a pause starts the cycle at the time the pause
stands at; `endRun` during a pause ends the pause with the run (the paused time joins
`pausedTotalMs`, no `runResumed` entry is written). Both commands are for instructors only; a device
cannot send them.

The log entries are `runPaused` and `runResumed` (source `instructor`, payload none); the commands
`pauseRun` and `resumeRun` are not entry types. After a restart the run is rebuilt from the newest
`startRun`, `restartCycle` and `endRun` entries and every `runPaused` and `runResumed` entry
(`pauseEntries`), replayed in `seq` order with the rules of the commands, so the paused time and a
pause that goes on survive it. The timeline folds the two entries as items; `keyTimes` and the
length of the run exclude the paused time (`timeline.md`).

#### Simulation time

The patient runs on the simulation time, the session time without the paused time:
`now - pausedTotalMs`, and `pauseStartedAtMs - pausedTotalMs` while paused.

- Vital transitions, the rhythm rate that follows the heart rate, respiration, the post-shock pause
  and every other evaluation of the patient read it, so nothing moves while paused. The post-shock
  pause that a shock arms is counted on the simulation time too.
- The runtime keeps ticking: it publishes a snapshot when something changed and at least every 2 s,
  with the frozen `sessionTimeMs`, so the devices hold their last state.
- A command or device action that changes the patient while paused is applied at the frozen time and
  shows in the next snapshot.
- Everything else (the event log, `time:sync`, the idle expiry) keeps the session time.

The simulation time stays inside the runtime. Every time that reaches a client is on the session
clock:

- The gateway adds the whole paused time of the run that is over (`RunState.pausedTotalMs`;
  `SimulationTime.toSessionTime`) to `patient:trends[].endsAtMs` and to the snapshot anchors
  `rhythm.startedAtMs`, `respiration.startedAtMs` and `ecgPathology.sinceMs`, in every snapshot, in
  the join ack and in the replay of the trends.
- A pause that goes on is not counted, so these values stand still during it.
- At the resume every one of them moves by the length of the pause, an anchor from before the pause
  and one set during it alike, and the server publishes a snapshot and the trends again. The beat
  grid a device draws from the anchor is then the grid of the runtime shifted as a whole, so the
  waveform continues from the phase it had when the pause began, and a re-anchor of the rhythm rate
  after a pause lands on a beat the devices draw (`physiology.md`, "Phase").
- The log entries `pacingCaptureChanged` are written at the session time of the report.
- Only the snapshot's own `sessionTimeMs` is the simulation time, so it is frozen while paused. A
  client freezes a trend countdown with `run.paused`.

#### What the devices show

A device draws its waveforms from the snapshot anchors on its own session clock.

- During a pause the anchors stand still while that clock runs on, so the device keeps drawing the
  frozen rhythm on the same grid, with no jump.
- At the resume every anchor moves by the length of the pause, so the ECG and the pleth step once,
  in phase (by the pause modulo the beat interval), and the capnogram step once by the pause modulo
  the breath interval. The detectors may read one irregular interval, so the rates can change for a
  few beats.
- A rhythm or rate change made during a pause is anchored at the pause start (in the past for the
  device) and steps again with everything else at the resume.
- MonitorC3 evaluates `Auto` gain again at a resume, because its evaluation key carries the anchors
  (OQ-848).

#### Rhythm analysis (RP-04)

The entry `rhythmAnalysed { source, deviceInstanceId? }` with `source` `device` or `instructor` says
that the rhythm was analysed.

- The server writes it with the entry source `device` (and the monitor's instance, in the entry and
  in the payload) right after it logged `analysisStarted` (MonitorL15 L15-AED-077, MonitorC3
  C3-AED-081) or `defibrillate` (L15-AED-018, L15-MAN-021, L15-SYN-008, C3-AED-083, C3-MAN-064) of a
  device, and after the entries that shock causes itself (so `shockOutcomeApplied` still follows its
  `defibrillate` directly).
- It writes it with the source `instructor` for `recordAnalysis` (accepted in every phase, no field)
  and, besides its own entry, for `restartCycle`. `recordAnalysis` is not an entry type.
- The panel's "since analysis" counts from the last `rhythmAnalysed` at or after the start of CPR.
- A device cannot log `rhythmAnalysed` itself: it is not in `ALLOWED_DEVICE_ACTIONS`.

#### Hemodynamic state (RP-05, RP-07)

`PatientSnapshot.hemodynamics` is `stable`, `unstable` or `null` (not set yet, and again after a
`setRhythm` to a rhythm that is not perfusing; a snapshot without the field reads as `null`).

`setHemodynamics { value, transitionMs }`:

- applies the vitals of the preset `normal` (`stable`) or `rosc` (`unstable`) over `transitionMs`, without the heart rate and without changing the rhythm, the
  flags or the steps, as `applyPreset` with `vitalsOnly` does;
- sets the field;
- drops a shock outcome that waits for the isoelectric pause (like `applyPreset`);
- writes the entry `hemodynamicsChanged { value }` (source `instructor`; the command is not an entry
  type).

The vitals of the two states are those `GET /api/presets` already lists for `normal` (`hr` 80,
`spo2` 98, `systolic` 120, `diastolic` 80, `etco2` 38, `rr` 16) and `rosc` (`hr` 100, `spo2` 92,
`systolic` 90, `diastolic` 60, `etco2` 35, `rr` 20); only the other vitals than `hr` are applied. A
snapshot is published when the state alone changed.

#### Replay and export (RP-08)

The new entries are stored and listed like every other (`GET /api/sessions/:id/events` returns them
unchanged). A client that joins gets the hemodynamic state with the snapshot in the join ack and the
run, paused or not, with `session:state`.

After a server restart the run, with its paused time and a pause that goes on, is rebuilt from the
log. The patient is not: it starts again from the `normal` preset and `hemodynamics` is `null`
although the log ends with `hemodynamicsChanged`. A state label without its vitals would be wrong,
and the instructor sets it again.

### Run record

The event log is the single record of a run, also of what the instructor writes by hand. Every
change is a new entry: a correction or an undo never edits or deletes an earlier row, and the stored
entry stays as it was written. The timeline of a run is the pure fold of the log
(`@openresus/timeline`, see `docs/architecture/timeline.md`); no score is stored.

Six instructor commands write to the record. A device cannot send them: `instructor:command` is for
instructors, and a `device:event` of such a type is refused because `ALLOWED_DEVICE_ACTIONS` does
not list it. An accepted command is logged like every instructor command (source `instructor`, the
type of the command, the fields as payload, the session time of the command) and sent to the
instructors as `event:logged`.

| Command           | Entry and rules                                                                                                                                                                                                                                                                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `recordEvent`     | An item of the event catalogue (a drug with dose and route, a call, a procedure, a state) or a free note. The entry keeps the fields as sent; the dose is free text, not one of the offered doses. `occurredAtMs` says when it happened (the session time of the entry when absent). A `freeText` item (`other-drug`) needs a `text`. |
| `amendEvent`      | New time, dose or text for an earlier `recordEvent`. The later amendment wins field by field; the earlier values stay in the log.                                                                                                                                                                                                     |
| `retractEvent`    | Takes back a `recordEvent` or a `markCriterion`. The entry stays in the log and in the timeline, flagged as retracted.                                                                                                                                                                                                                |
| `annotateEvent`   | A comment on any entry, an automatic one (device action, other command, server entry) and a retracted one included.                                                                                                                                                                                                                   |
| `markCriterion`   | The instructor marks a criterion of the selected checklist `met` or `notMet`, or takes the mark back with `clear`; `atMs` says when (the session time of the entry when absent). The fold keeps every mark; there is no score.                                                                                                        |
| `setCategoryNote` | The debrief note of a checklist category; the latest text of a category counts and the empty text clears it. The category must belong to the checklist of the selected scenario; without a scenario there is none (`notFound`).                                                                                                       |

The checks of the server are in the table of "Refused commands". A refused command is not logged,
not counted as activity and not broadcast.

- The server checks a stated time against its own session time, never the client's. An amended time
  follows the same rule as `occurredAtMs`: not after the session time and, once the run has started,
  not before `startedAtMs`.
- A target that has been retracted is a `conflict` (the request is valid but the state of the record
  does not allow it), a missing target is `notFound` and a target of a type the command cannot
  concern is `invalidPayload`. The check reads the stored log, so a restart changes nothing.

#### Schemas of the run record

All are in the package entry and strict.

- Keys: `CatalogueItemId`, `EventCatalogueId`, `CriterionId` and `ChecklistCategoryId` are branded
  kebab-case strings like the other catalogue keys, `ChecklistId` is described below. `MessageKey`
  is a dotted path of camelCase segments (at most 128 characters), the key of a text in the
  catalogues of `@openresus/i18n`.
- `EventCatalogue` is `{ id, version, items }` with 1 to 200 items. An item is
  `{ id, category, labelKey, doses, routes, freeText?, pairWith? }`:
  - `category` is `drug`, `call`, `procedure` or `state`;
  - `labelKey` is `controlPanel.events.item.<camelCaseId>`;
  - `doses` are 0 to 4 `{ amount, unit, concentrationPercent?, route? }`, the first is the default:
    a positive amount up to 10 000, a unit `mg`, `g`, `µg` or `ml`, the strength of a solution in
    percent (`50 ml` of `8.4` %) and the route this dose is always recorded with, one of the item's
    routes (without it the dose takes the route chosen in the control panel). `formatDose` of `@openresus/timeline` writes a dose in a language (`0.5 mg`,
    `0,5 mg`, `0,5 мг`); a `recordEvent` stores the English form as `doseText` (`doseTextOf`), and
    `localizeDoseText` writes such a text again in the language of the viewer; any text that
    `formatDose` does not write in one of the languages (a typed text, `1,000 ml`, `0.50 mg`) stays
    as it is;
  - `routes` (`iv`, `io`, `im`, `in`) only for a drug;
  - `pairWith` only for a call and never itself;
  - ids are unique and every `pairWith` names an item.
- `Checklist` is `{ id, version, title, categories, items }` with a `LocalizedText` as the `title`:
  - `categories` is a list of 1 to 24 `{ id, label }` with a kebab-case id and a `LocalizedText`
    label (`{ en, cs? }`, each 1 to 200 characters, English required and the fallback of every other
    language).
  - An item is `{ id, category, label, matcher?, deadline? }` (a `LocalizedText` as the `label`; up to 160 items, the list may be empty).
  - `matcher` is `{ entryType, payloadEquals?, payloadAtLeast?, catalogueItemIds?, nth? }`:
    `payloadAtLeast` is 1 to 4 numeric payload fields that must be at least a bound (a 200 J shock
    meets `{ energyJ: 150 }`).
  - `deadline` is `{ kind: "withinMs", ms, from: "runStart" }` (only shown) or
    `{ kind: "withinMs", ms, from: "phaseEntry", phaseId }` (measured from the entry
    `scenarioPhaseEntered` of that phase, in run time; an item met later is `late`, see
    `timeline.md`).
  - Ids are unique per checklist, category ids are unique and every item names a category of the
    list.
  - A `ChecklistId` is the id of a checklist compiled from a scenario,
    `scenario:<scenario id>:v<version>`.
  - The schema has no points, weights, bands or roles.

#### Selected checklist and catalogue

- The selected checklist is held in memory with the session's runtime and rebuilt from the log when
  the runtime is created: the newest `selectChecklist` entry (`latestEntryOfType`) gives
  `checklistId`, or `null` when there is none.
- The only checklist is the one the selected scenario compiles to; without a scenario the run has
  none, and there are no custom checklists (`docs/ideas.md`).
- The event catalogue is the built-in one of `@openresus/timeline` (`BUILTIN_EVENT_CATALOGUE`);
  medication is recorded with `recordEvent`.
- A stored row the schemas no longer accept is reported as a corrupt row where it is read
  (`StorageCorruptionError`): the join or the history request that reads it is answered `internal`
  and logged, the server goes on.

## Scenario

A scenario is the story of one patient split into phases (`scenarios.md`).

### Commands

Every schema is strict. A command that does not apply is refused with one of the reasons of the
table, which the engine (`step` of `@openresus/scenario-engine`) returns as `refusal` and which the
server passes on. The acknowledgement is `{ ok: false, error, message }` with the reason as the
`message` and an `error` from the closed set of codes: `conflict` for `noScenario`, `wrongPhase`,
`notPending`, `scenarioEnded` and `unsupportedMonitor`, `notFound` for `unknownTransition` and
`unknownPhase`. An unknown id of `selectScenario` is `notFound` with the message "Unknown scenario".

The commands are not entries of the run record (they have no entry type); what they change is
recorded by the entries below.

The fields of the eight commands are in "Instructor commands (v1)". In the auto mode
`rejectTransition` is the same as "Cancel".

| `type`                | Refusal reasons                                                                                            |
| --------------------- | ---------------------------------------------------------------------------------------------------------- |
| `selectScenario`      | `wrongPhase` (the run has started), `unsupportedMonitor`; an id the server does not know is its `notFound` |
| `confirmTransition`   | `wrongPhase`, `notPending` (no proposal), `scenarioEnded`                                                  |
| `rejectTransition`    | `wrongPhase`, `notPending` (nothing pending or proposed), `scenarioEnded`                                  |
| `fireTransition`      | `wrongPhase`, `unknownTransition`, `scenarioEnded`                                                         |
| `goToPhase`           | `wrongPhase`, `unknownPhase`, `scenarioEnded`                                                              |
| `setTransitionMode`   | `scenarioEnded`                                                                                            |
| `endScenario`         | `scenarioEnded` (it was stopped already; a scenario that finished can still be ended)                      |
| `setPatientFromPhase` | `wrongPhase`, `scenarioEnded`                                                                              |

The reasons (`ScenarioRefusalReasonSchema`):

| Reason               | Meaning                                                                                                                                                    |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `noScenario`         | the session has no scenario (the server's; the engine has a scenario by definition)                                                                        |
| `wrongPhase`         | the run or the scenario is not in the state the command needs: a run that has started for `selectScenario`, a scenario that has not started for the others |
| `notPending`         | nothing to confirm or reject                                                                                                                               |
| `unknownTransition`  | the index is not a transition of the current phase                                                                                                         |
| `unknownPhase`       | the id is not a phase                                                                                                                                      |
| `scenarioEnded`      | the scenario has ended                                                                                                                                     |
| `unsupportedMonitor` | no connected monitor of the session can send a device action the scenario waits for (NT-12, MP-04; the server's, the engine never returns it)              |

`selectScenario` checks, in this order: the phase (`wrongPhase`), the id (`notFound`), the connected
monitors (`unsupportedMonitor`; with none connected every scenario is accepted). Nothing is stored
or logged for a refusal.

The checklist comes with the scenario:

- No client sends `selectChecklist`. The server writes that entry (source `instructor`,
  `{ checklistId }`) next to `scenarioSelected` with the compiled id, and with `null` when
  `selectScenario null` takes the scenario back.
- `markCriterion` and `setCategoryNote` are checked against the checklist the scenario compiles to
  (its phases and extra groups as categories, its tasks as criteria).
- The panel gets the compiled checklist with `scenario:progress`.

### Entries

The server writes them (source `server`), never a client; each has `scenarioMs`, the scenario time
in milliseconds (the simulation time of the run, counted from the start of the scenario, so a pause
does not count). The timeline fold turns each into an item of the source `server` (`timeline.md`); a
record without them folds the same way. The engine decides, the server appends.

| Entry type                    | Payload                                                                                                                                                                                 |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scenarioImported`            | source `instructor`, written by the import route (SI-08): `scenarioId` (`import-<8 hex digits>`), `fileName`, `sha256`, `languages`, `warnings`, `definition` (the normalised scenario) |
| `scenarioSelected`            | `scenarioId`, `checklistId` (`scenario:<id>:v<version>`), `title?` (the title of the scenario, a `LocalizedText`)                                                                       |
| `scenarioPhaseEntered`        | `fromPhaseId` (`null` for the first phase), `toPhaseId`, `toTitle?`, `cause` (`start`, `auto`, `confirmed`, `forced`, `jump`)                                                           |
| `scenarioTransitionProposed`  | `transitionIndex` (0-5), `toTitle?`, `source` (`monitor`, `task`, `patient`, `time`, `instructor`), `reason` (a `LocalizedText`), `mode` (`auto` pending for 5 s, `ask` proposal)       |
| `scenarioTransitionDismissed` | `transitionIndex`, `toTitle?`, `cause` (`cancelled`, `rejected`, `replaced`)                                                                                                            |
| `scenarioModeChanged`         | `mode`                                                                                                                                                                                  |
| `scenarioPatientOverridden`   | `command` (`setRhythm`, `setVitals`, `setHemodynamics`, `applyPreset`): the instructor changed the patient by hand in the phase                                                         |
| `scenarioPatientReapplied`    | none (the patient values of the phase were applied again)                                                                                                                               |
| `scenarioEnded`               | `cause` (`finished`, `stopped`)                                                                                                                                                         |

- The server adds the titles (`title`, `toTitle`) when it writes the entries, so the chronology of
  the debriefing shows "Phase: <title>" without the definition.
- The titles and the `reason` are a `LocalizedText` `{ en, cs?, uk? }` that the server fills with
  every language of the scenario (a reason is built in every language when it is written). It is
  resolved for the viewer (`resolveLocalizedText`).
- The patient commands of a phase are logged as `setRhythm`, `setVitals`, `hemodynamicsChanged`
  and `setPacingResponse` (the phase's `pacedVitals`) with the source `server`; the same entries
  with the source `instructor` are manual changes.

### State

`session:state.scenario` is
`{ scenarioId, phaseId, phaseIndex, phaseCount, mode, ended, overridden }` or `null` in the manual
mode; the devices receive it and nothing else of the scenario.

`scenario:progress` (instructors only) carries `ScenarioProgress`:

- `scenarioId`, `title`, `clockName`, `scenarioMs`, `status` (`selected`, `running`, `ended`),
  `mode`, `overridden`;
- `phases[]` (`id`, `title`, `index`, `state` past/current/future, `deterioration`, `taskCount`,
  `metCount`);
- `current` (`id`, `title`, `description`, `enteredMs`, `inPhaseMs`, `isEnd`, `deterioration`,
  `tasks[]` and `transitions[]` with what holds, what a task transition waits for, the countdown and
  the progress of a time transition, `suppressed` and `proposed`);
- `pending` (`transitionIndex`, `toTitle`, `reason`, `remainingMs`), `proposal`,
  `extraCategories[]`, `summary` (`met`, `total`, `late`) and `endText` (`finished`, `branchEnd` or
  `null`).

The texts are already in the language of the receiving instructor (English where a text has
no version in it), so the panel renders it without the definition. The server sends one
`scenario:progress` per language in use, to the instructors of that language only.

### Runtime

`scenario:progress` is sent to the instructors when the view changes (not for the scenario time and
the countdowns, which the panel ticks itself) and right after `session:state` when an instructor
joins. A device never receives it.

### Scenario routes (SR-07)

- `GET /api/scenarios` answers a JSON array of
  `{ id, version, title, summary, category, patientGroup, patient { sex, ageYears, weightKg, history? }, estimatedMinutes, phaseCount, taskCount, autoTaskCount, phaseTitles[], deteriorationPhaseTitles[], deviceActions[] }`:
  the built-in scenarios in file order.
- `deviceActions` are the device actions the monitor has to send for the scenario to run, sorted
  (NT-10): derived from the matchers of its tasks, extra tasks and `monitor` transitions,
  `pacingCaptured` counting as `pacingChanged`.
- `GET /api/scenarios/:id` answers the scenario with every text in one language (`localizeScenario`
  of `@openresus/scenario-engine`; `404 notFound` for an unknown id).
- Both take `?locale=en` (default) or `?locale=cs` (a text without a version in the language is
  English).
- Both expect `Authorization: Bearer <instructorToken>` of **any** session that has not ended (a
  missing or wrong token, or one of an ended session, is `unauthorized` 401).
- Both send `Cache-Control: no-store`, read the built-in scenarios only (no storage) and are limited
  to 60 requests per minute and IP address.

### Scenario import (SI-01 to SI-12, ADR 0032)

`POST /api/sessions/:id/scenario-import` takes `{ fileName, source }`
(`ScenarioImportRequestSchema`, strict) with `Authorization: Bearer <instructorToken>` of that
session. `fileName` is 1 to 255 characters, stored without a path and cut to 120; `source` is the
text of the YAML file, at most 256 KiB in UTF-8. The route has its own body limit of 384 KiB
(`SCENARIO_IMPORT_BODY_LIMIT_BYTES`; the other routes keep 64 KiB) and is limited to 10 requests per
minute and IP address. `PROTOCOL_VERSION` went to 28 for the new entry type and routes.

| Case                                                                           | Answer                                                                                |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| a missing or wrong token                                                       | `unauthorized` (401)                                                                  |
| an unknown session                                                             | `notFound` (404, unlike the other instructor routes; the list route answers the same) |
| an ended session                                                               | `sessionEnded` (409)                                                                  |
| a body that fails the schema (the text of more than 256 KiB in UTF-8 included) | `invalidPayload` (400, before the token is checked)                                   |
| a larger body                                                                  | 413                                                                                   |

The answer is `ScenarioImportAnswerSchema`, discriminated by `status`:

- `{ status: "invalid", problems, more }`: status 200, an expected outcome, nothing is stored.
  `problems` has at most 20 entries `{ code, path, params, line?, column? }`, `more` counts the rest.
  A YAML error has `code: "yaml"`, an empty `path`, `params.yamlCode` (the code of the
  library, or `EMPTY_DOCUMENT`, `MULTIPLE_DOCUMENTS`, `ROOT_NOT_MAP`, `ALIAS_NOT_ALLOWED`,
  `TOO_MANY_TOKENS`, `TOO_DEEP`, `PARSE_FAILED`) and the 1-based `line` and `column`. The limits are
  in [`scenarios.md`](scenarios.md), section "Import". The other problems are the issues of
  `validateScenario` (`SCENARIO_ISSUE_CODES`) as the validator returns them, the path joined by
  dots. The message of the YAML library is never sent.
- `{ status: "imported", scenarioId, fileName, languages, warnings }`: status 200. `languages` are
  the languages that occur in the file before the normalisation, in `TEXT_LOCALES` order; `warnings`
  are the validator's warnings without `deteriorationWithoutRecovery`.

After a valid parse the server checks, in this order, the run phase (`409 conflict`, message
`wrongPhase`: only `preparation`) and the connected monitors (`409 conflict`, message
`unsupportedMonitor`, as `selectScenario`); nothing is stored or logged for a refusal. An accepted
import writes `scenarioImported`, `scenarioSelected` and `selectChecklist` in one transaction (the
entry above) and sends `event:logged`, `scenario:progress` and `session:state` as a selection does.

`GET /api/sessions/:id/imported-scenarios` answers
`{ imports: [{ scenarioId, fileName, languages, warnings, definition }] }`
(`ImportedScenariosResponseSchema`): each imported id of the session once, from its newest entry,
newest first. It sends `Cache-Control: no-store`, is limited to 60 per minute and IP address and
also answers for an ended session.

## Devices

### Device management

#### Label

`setDeviceLabel { deviceInstanceId, label }` stores the trimmed label (1 to 40 characters) in
`session_devices.label` in the same transaction as its log entry. `SessionDevice.label` is `null`
for a device without one; the client then shows its own default
(`<model name> <first 4 hex digits of the instance id>`). The label is kept when the device joins
again and across a restart, and every accepted change is broadcast in `session:state`.

#### Removal

`removeDevice { deviceInstanceId }` stamps `session_devices.removed_at` (in the transaction of the
log entry), forgets the kept conditions and the last status of the instance, and leaves it out of
`session:state.devices`, which is broadcast. The patient is not changed.

- After the instructor has its ack, the server sends `device:removed { deviceInstanceId }` to the
  sockets of the instance only and then disconnects them (the notice is queued before the close, so
  the transport delivers it first).
- A session client that gets the notice for its own instance closes for good
  (`SessionClient.removed` is `true`) and the device page shows the translated removal text instead
  of the device; the disconnect that follows is not taken for a lost connection, so nothing joins
  again. A notice for another instance or an invalid one is logged and dropped.
- The row stays, so the same `(clientId, deviceId)`, which gives the same instance id, is refused
  when it joins again: `conflict` with the message `removed from the session`
  (`DEVICE_REMOVED_MESSAGE`); the device page shows a translated text and does not try again.
  Another tab has another `clientId` and joins as a new instance.
- Removing or labelling an unknown or already removed instance is `notFound`, as are `setBattery`,
  `setAuxPower` and `setTherapyCable` for a removed instance.

### No session model (ADR 0028)

A session has no monitor model. The participant chooses the model on the device (`/d/<code>`); the
connected monitors decide what a scenario can use.

- **Availability.** `unsupportedActions(definition, models)` of the scenario engine returns the
  actions that no model of the set can send (an empty set: none). `selectScenario` passes the models
  of the joined, not removed devices that have a connected socket and answers `unsupportedMonitor`
  for a scenario none of them can run; with no connected monitor every scenario is accepted (MP-04).
- **Join refusal.** While the session has a scenario (the stored `scenarioId` is not `null`,
  whatever its status), `session:join` of a device whose model cannot send an action the scenario
  needs is refused with `scenarioNeedsMonitor` and joins nothing: no device row, no presence
  (MP-06). `allowedDevices` is checked first. The scenario stays chosen. A known, not removed
  instance that rejoins (a reload or a lost connection; the server derives the same instance id) is
  admitted without the lock, a new `clientId` of such a model is refused.
- **Locked models.** `GET /api/sessions/:code/public` carries `lockedDevices`:
  `{ deviceId, missingActions }` for each allowed model that cannot run the chosen scenario, the
  actions in the order shock, sync, pacing, analysis, 12-lead (`SCENARIO_DEVICE_ACTIONS`); empty
  without a scenario. The same function decides the join refusal and the list (MP-07).
- **Storage.** `sessions.monitor_model` stays in the database, unread and unwritten (no
  destructive migration).

### Device commands

A device command is a condition of a device that is not part of the patient, the override of the
next shock advisory decision, or a setup-profile snapshot. The server sends it to devices as the
event `device:command` (no acknowledgement). Each model has its own schema in
`DEVICE_COMMAND_SCHEMAS` (ADR 0012); the session client validates with the schema of the model it
joined as. The command carries no `deviceInstanceId`: the socket it arrives on already names the
device.

MonitorL15 (`DEVICE_COMMAND_SCHEMAS["monitor-l15"]`):

| `type`                    | Fields (type, range)                                                                                 | Sent to                            |
| ------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `setBattery`              | `well` (`1` or `2`), `levelPercent` (0-100 %, or the string `"absent"` when the well has no battery) | the named device instance only     |
| `setAuxPower`             | `on` (boolean)                                                                                       | the named device instance only     |
| `setTherapyCable`         | `connected` (boolean; `false` is a faulty cable)                                                     | the named device instance only     |
| `setNextAnalysisOverride` | `decision` (`shock`, `noShock` or `auto`)                                                            | every device socket of the session |
| `setNextNibpFailure`      | `kind` (`NibpFailureKind` or `null`; `null` clears the armed failure)                                | the named device instance only     |
| `failNibpNow`             | `kind` (`NibpFailureKind`)                                                                           | the named device instance only     |
| `applySetupProfile`       | `profileId`, `profile` (values validated by the MonitorL15 setup profile schema)                     | the named device instance only     |

MonitorC3 (`DEVICE_COMMAND_SCHEMAS["monitor-c3"]`, CP-05) has the same seven commands.

- Its `setBattery` takes `well` `1`, `2` or `3` (display module, patient module, therapy module)
  and `applySetupProfile` carries a profile validated by the MonitorC3 setup profile schema.
- `setNextAnalysisOverride` is included because 06-aed specifies the instructor override
  (C3-AED-085).
- The MonitorL15 device command keeps `well` `1` or `2` in its own schema; the instructor's `well`
  is wider and the server refuses a `setBattery` before routing when
  `batterySlotOfWell(model, well)` is undefined for the model of the named device
  (`invalidPayload`).

#### Routing

After an instructor command was accepted and logged, the gateway sends the matching device
command.

- `setBattery`, `setAuxPower`, `setTherapyCable`, `setNextNibpFailure` and `failNibpNow` go to the
  sockets of the instance their `deviceInstanceId` names and to no other socket.
- `setNextAnalysisOverride` goes to every device socket of the session, never to an instructor. The
  override is not shown on the device and the instructors get it only as the usual `event:logged`
  entry (L15-AED-045).
- `setDeviceSetupProfile` stores `{ profileId, profile }` on that instance (a snapshot: a later edit
  of the named profile does not change the device) and sends `applySetupProfile` to that instance
  only.
- A `deviceInstanceId` that is not a device the session has seen, or a `profileId` that does not
  exist for the session and the instance's model, is refused with `notFound` before anything changes (see "Refused
  commands").
- `setDefaultSetupProfile` is stored on the session (`sessions.default_setup_profiles`) and
  broadcast as `SessionState.defaultSetupProfiles`; it sends no `device:command` until a device of
  that model joins without a profile of its own.

A device command goes only to the device instances whose model accepts it: the command must pass the
model's entry of `DEVICE_COMMAND_SCHEMAS`. A device whose model does not accept it is skipped, the
skip is logged at debug level (event, command type, model and instance, never the payload) and the
instructor gets no error. This holds for the commands to one instance, for the commands to every
device and for the replay to a joining device. MonitorL15, MonitorC3 and MonitorD3 have the same
seven commands, so a command is skipped for them only when its fields do not fit the model's schema.
MonitorB8 has four (see "MonitorB8 in the protocol"), so `setBattery`, `setTherapyCable` and
`setNextAnalysisOverride` are skipped for it (PR-06). MonitorG1 has three (see "MonitorG1 in the
protocol"), so `setAuxPower`, `setTherapyCable` and `setNextAnalysisOverride` are skipped for it and
its `setBattery` is refused (G1-PLT-040).

#### Kept conditions

The server keeps, per session and in memory only (not across a restart), only the conditions the
instructor set:

- for every device instance the last value of each battery slot of its model (two for MonitorL15,
  three for MonitorC3, one for MonitorD3), auxiliary power and the therapy cable that an accepted
  `setBattery`, `setAuxPower` or `setTherapyCable` gave it;
- the failure of the next NIBP measurement that an accepted `setNextNibpFailure` armed (until a
  `nibpFailed` of that device or `kind: null` clears it);
- the pending override (`auto` until an accepted `setNextAnalysisOverride` replaces it).

A condition the instructor never set is not kept and has no default, so the device keeps the value
of its setup profile (OQ-280). The conditions are dropped with the session's runtime when the
session ends.

#### Replay after the join

After the acknowledgement of a successful device `session:join`, the server sends to the joining
socket only, in this order:

1. `applySetupProfile` when the instance has a stored snapshot (its own, or the session default of
   its model applied just before the acknowledgement when it had none);
2. a `device:command` for each condition kept for its instance: `setBattery` for well 1,
   `setBattery` for well 2, `setAuxPower`, `setTherapyCable`, `setNextNibpFailure` when a failure is
   armed for the instance;
3. `setNextAnalysisOverride` when the pending override is not `auto`.

That is between zero and seven events; a device without a snapshot and without instructor changes
gets none. A device that joins or re-joins thus gets the profile the server last stored for it, then
the conditions the instructor set.

#### One decision per override

A device action `analysisDecided` from any device of the session sets the pending override back to
`auto` (the override applies to one decision, L15-AED-045). When an override was pending, the server
then sends `setNextAnalysisOverride` with `decision: "auto"` as a `device:command` to every device
socket of the session except the sockets of the device instance that decided, so no other device
keeps a forced decision (OQ-278); it sends nothing when the pending override was already `auto`. The
device that decided clears its own override when it decides.

#### Repeated actions and event entries

- The server ignores a `device:action` that repeats an earlier one of the same device instance in
  the session with the same `type` and `at`: the repeat is acknowledged with `{ ok: true }`, but it
  is not applied to the patient runtime, not logged and not counted as activity, so a resent shock
  counts once. The server remembers the last 2048 `(deviceInstanceId, type, at)` keys of a session.
- In the same way the server logs a `device:event` entry once: an entry that repeats an earlier one
  of the same device instance in the session with the same `type`, `sessionTimeMs`, `seq` and
  `payload` (as the device wrote them, before the server replaces the time and the instance) is
  acknowledged with `{ ok: true }` but not logged and not counted as activity. A refused entry is
  not remembered. The server remembers the last 2048 such keys of a session.

#### Session client (web)

- The client keeps its `device:action` and `device:event` messages in one ordered queue until the
  server acknowledges them. A refusal with an error code also ends the wait, with a logged warning;
  no answer within the acknowledgement timeout counts as not sent, and the message is sent again.
  A refusal with `rateLimited` keeps the message at the head of the queue and sends it again after
  a second (`RATE_LIMIT_RETRY_MS`), so a long queue drains at the rate the server accepts. One
  message is in flight at a time.
- While the client is not joined (before the first join, and from a lost connection until the
  re-join has been acknowledged) the queue holds its messages. After each (re-)join it sends them in
  order, and a message that was sent but not acknowledged before the disconnect is sent again first.
- The queue holds at most 512 messages; when it is full the oldest message is dropped and a warning
  is logged.
- `device:status` is not queued: a status sent while not connected is dropped.
- The client hands every valid `device:command` to the device through `DeviceContext.commands`;
  commands that arrive before the device has subscribed are held (at most 64) and given to its first
  subscriber.

### MonitorC3 in the protocol

With the second model `DeviceIdSchema` was `monitor-l15` or `monitor-c3` (CP-01); MonitorB8,
MonitorD3 and MonitorG1 follow in their own sections. Every `Record<DeviceId, ...>` registry has an
entry for the model, and a `DeviceId` without one does not compile: `ALLOWED_DEVICE_ACTIONS`,
`DEVICE_STATUS_SCHEMAS` with its status view entry, `DEVICE_COMMAND_SCHEMAS`,
`DEVICE_CONDITION_SCHEMAS` with its conditions view entry, `SETUP_PROFILE_SCHEMAS`,
`BUILTIN_SETUP_PROFILES`, `DEVICE_ACTION_LIMITS`, `DEVICE_KINDS`, and the envelope unions
`DeviceStatusEnvelopeSchema` and `DeviceConditionsEnvelopeSchema`. The schemas of the model are in
`packages/protocol/src/devices/monitor-c3/`.

- **Setup profile (CP-02).** `MonitorC3SetupProfileSchema` has one field for every profile-field row
  of the factory-defaults tables of `03-power-and-setup` (C3-SET-005), with the field names of that
  file, in the groups `system`, `display`, `ecg`, `qrsPulseTone`, `oximetry`, `co2`, `nibp`,
  `defib`, `metronome`, `voice`, `access`, `alarms` and `simulation`. Units are part of the names,
  choices are closed unions, stepped ranges (for example the adult compression rate 80 to 120 in
  steps of 5) accept only the values on the step, and every alarm limit is a value or `off` with the
  lower limit below the upper one. The settings of "Device settings that are not profile fields"
  (mains filter, brightness, the pacer start values and ranges, the child energies and the rest) are
  not fields (C3-SET-006).
- **Built-in profiles.** `factory` (exactly the factory values, with the dark palette
  `display.colours = inverted`), `aed-training` (manual-mode code required) and
  `als-training` (metronome autostart `adult30to2` in manual mode, automatic NIBP enabled); the two
  training profiles list only their differences from `factory`. Built-in profile ids are per model:
  `findBuiltinSetupProfile(deviceId, profileId)` and `builtinSetupProfilesOf(deviceId)` read the
  registry of one model, so every model may have a profile called `factory`.
- **Device actions (CP-06).** See "Device actions (v1)": `pacingChanged` takes rates of 30 to 300
  with `overdrive?` and `pauseKind?`, `syncChanged` has `mode?`, `cprMetronome` has `continuous?`
  and `patient?` with `ratio` optional (a running metronome states a ratio or `continuous: true`,
  never both, `hasMetronomePattern`), and the server checks the ranges of the sending model. The
  shared limits `MIN_PACING_RATE_PPM` and `MAX_PACING_RATE_PPM` are the union of the models (30 and
  300); the MonitorL15 ranges are `MONITOR_L15_MIN_PACING_RATE_PPM` and
  `MONITOR_L15_MAX_PACING_RATE_PPM` (40 and 170).
- **Pacing capture on the server (CP-08).** The capture rule is in `@openresus/physiology`
  (`isPacingCaptured`). A pacer that is paused with `pauseKind: "stopped"` delivers no pulse: it
  never captures and the patient keeps its own rhythm. A pause without a kind or with `quarterRate`
  keeps today's rule (a quarter of the set rate must still be above the intrinsic rate). `overdrive`
  changes nothing on the patient side, and a rate of up to 300 per minute is accepted;
  capture still follows the capture threshold of the patient.

### MonitorB8 in the protocol

MonitorB8 is the third model of `DeviceIdSchema` (`monitor-l15`, `monitor-c3` or `monitor-b8`,
PR-01). It is a bedside patient monitor without therapy and
without batteries (`docs/devices/monitor-b8/`, MD-2, MD-6) and has an entry in every
`Record<DeviceId, ...>` registry and in both envelope unions; the schemas are in
`packages/protocol/src/devices/monitor-b8/`. The device package `devices/monitor-b8` has an
entry in the registry of the web app, so every model choice offers it.

- **Actions and limits (PR-02, PR-04).** `ALLOWED_DEVICE_ACTIONS["monitor-b8"]` is the four actions
  of the table in "Device actions (v1)"; `DEVICE_ACTION_LIMITS["monitor-b8"]` has three `null`
  ranges; `DEVICE_KINDS` says `monitor` (PR-03).
- **Status (PR-05).** `MonitorB8StatusSchema`, see "Event log and device status".
- **Commands (PR-06).** `MonitorB8DeviceCommandSchema` has `setAuxPower { on }` (mains),
  `setNextNibpFailure { kind | null }`, `failNibpNow { kind }` and
  `applySetupProfile { profileId, profile }`. The instructor's `setTherapyCable` is accepted and
  stored but never sent to a MonitorB8, as are `setNextAnalysisOverride` and, refused
  before routing, `setBattery`.
- **Conditions (PR-07).** `MonitorB8ConditionsSchema` is `{ mains?, nextNibpFailure? }`.
- **Setup profile (PR-08).** `MonitorB8SetupProfileSchema` has one field for every profile-field row
  of the configuration tables of 03, 04, 05, 10 and 12 (B8-SET-005), in the groups `general`, `ecg`,
  `spo2`, `nibp`, `co2`, `temperature`, `alarms`, `sounds`, `twelveLead` and `simulation`, strict at
  every level; there is no `display` group (B8-SET-007). An alarm limit object is
  `{ enabled, high, low }` with each limit a stepped number or `off`; a numeric low limit stays
  below a numeric high limit, and a numeric critical limit stays outside its basic limit
  (`hrCritical` against `hr`, `spo2Critical` against `spo2`, B8-ALM-187; equal is allowed, OQ-1420).
  Temperature limits have steps of 0.1 degrees Celsius. The profile name is 1 to 16 characters
  (OQ-1421).
- **Built-in profiles (PR-09).** `factory`, `als-training` and `alarm-training`, in this order
  (B8-SET-040 to B8-SET-042); the name key of the last is
  `controlPanel.setupProfiles.builtin.alarmTraining`. `als-training` must exist because the control
  panel asks for it as the default profile of every monitor model.
- **Capabilities (PR-10, ADR 0023 decision 1).**
  `MONITOR_CAPABILITIES: Record<DeviceId, MonitorCapabilities>` states per model whether it can
  `shock`, `pacing`, `sync`, `analysis`, `metronome`, has a `therapyCable` and `batteries`;
  MonitorL15 and MonitorC3 have every flag, MonitorB8 none. `monitorCapabilitiesOf(deviceId)` reads
  it (`undefined` for an unknown model) and `hasTherapy(capabilities)` is `shock || pacing`. A drift
  test derives every flag from the registries the server enforces (`ALLOWED_DEVICE_ACTIONS`, the
  conditions schema, the battery slots of `CONDITIONS_VIEWS`).

### MonitorD3 in the protocol

MonitorD3 is the fourth model of `DeviceIdSchema` (`monitor-l15`, `monitor-c3`, `monitor-b8` or
`monitor-d3`, PR-01). It is a compact monitor/defibrillator with one
battery, mains, a pads cable, manual defibrillation with energies from 1 J, synchronised
cardioversion, an AED, pacing, a CPR metronome, NIBP and event marking (`docs/devices/monitor-d3/`,
MD-2, MD-8 to MD-14, MD-19, MD-24, MD-26). It has an entry in every `Record<DeviceId, ...>` registry
and in the three envelope unions (`DeviceStatusEnvelopeSchema`, `DeviceConditionsEnvelopeSchema`,
`AnyDeviceCommandSchema`); the schemas are in `packages/protocol/src/devices/monitor-d3/`. The
device package `devices/monitor-d3` has an entry in the registry of the web app, so every
model choice offers it.

- **Actions and limits (PR-02, PR-04).** `ALLOWED_DEVICE_ACTIONS["monitor-d3"]` is every action type
  except `twelveLeadAcquired` and `reportTransmitted` (MD-2, MD-24), which are refused as
  `device:action` and as `device:event` entry. The limits are `pacingRateBpm` 30 to 210,
  `pacingCurrentMa` 0 to 200 and the 21 energies of `D3_ENERGIES_J` (see "Limits per model").
  `DEVICE_KINDS` says `monitor` (PR-03).
- **Energy minimum.** The protocol minimum of `defibrillate.energyJ` (`MIN_SHOCK_ENERGY_J`) is 1 J
  (MD-10) and the scenario matcher `minEnergyJ` follows it. This changes nothing for
  the other models: each model's own energy list in `DEVICE_ACTION_LIMITS` decides, so MonitorL15 (2
  to 360 J) and MonitorC3 (2 to 200 J) still refuse 1 J.
- **Status (PR-05).** `MonitorD3StatusSchema`, see "Event log and device status" and "Model-neutral
  views".
- **Commands (PR-06).** `MonitorD3DeviceCommandSchema` has the seven commands of MonitorC3
  (`setBattery`, `setAuxPower`, `setTherapyCable`, `setNextAnalysisOverride`, `setNextNibpFailure`,
  `failNibpNow`, `applySetupProfile`); the `applySetupProfile` profile is validated by the MonitorD3
  setup profile schema.
- **Conditions (PR-07).** `MonitorD3ConditionsSchema` is
  `{ slot1?, mains?, therapyCable?, nextNibpFailure? }`;
  `CONDITIONS_VIEWS["monitor-d3"].batterySlots` is `["slot1"]`, so the server refuses `setBattery`
  with well 2 or 3 with `invalidPayload`.
- **Setup profile (PR-08).** `MonitorD3SetupProfileSchema` has one field for every profile-field row
  of the configuration tables of 03 to 09 and 12 (98 fields, D3-SET-005), in the groups `general`,
  `display`, `ecg`, `spo2`, `nibp`, `co2`, `alarms`, `sounds`, `manual`, `aed`, `pacer`, `cpr` and
  `simulation`, strict at every level, ordered by the SET row IDs inside a group. Two-valued choices
  are booleans, code values keep their literal (`threeLead`, `x0.25`, `monitor`, `therapy`), and a
  choice written as a display label has a lower-case code (`manual.monitorPara` `spo2`, `nibp`,
  `co2`, `off`; `cpr.modeAdu` `30:2`, `15:2`, `compressionOnly`).
- **Cross-field rules of the profile.**
  - With `threeLead` the ECG1 lead is I, II or III, and ECG2 differs from ECG1.
  - An alarm limit row is `{ enabled, level, adu: { high, low }, ped: { high, low } }` (FiCO2 has a
    high limit only, the SpO2 desaturation limit is `{ adu, ped }`) with the range and the smallest
    distance of its table row per category. The levels of the limit rows are those of the table row
    (`high`, `medium`; the PR row also `low`), OQ-2400.
  - The SpO2 low limit stays at or above its desaturation limit, and the HR row and the PR row are
    never both on (D3-ALM-030).
  - The AED energies of a series do not fall.
  - `manual.therapyPassword` is four digits with every access value.
- **Built-in profiles (PR-09).** `factory`, `als-training` and `aed-training`, in this order
  (D3-SET-050 to D3-SET-052); the name keys are the existing
  `controlPanel.setupProfiles.builtin.factory`, `.alsTraining` and `.aedTraining`. `als-training`
  must exist because the control panel asks for it as the default profile of every monitor model.
- **Capabilities (PR-10).** `MONITOR_CAPABILITIES["monitor-d3"]` has every flag.
- **Scenarios (PR-11, ADR 0023).** MonitorD3 sends no `twelveLeadAcquired`, so `unsupportedActions`
  refuses exactly the 16 built-in scenarios with a 12-lead matcher (`als-adult` among them) and the
  session refuses them with `unsupportedMonitor`; it can run the other 10. Making the 12-lead step
  optional for a model without a 12-lead would change ADR 0023 and the scenario engine.

### MonitorG1 in the protocol

`DeviceIdSchema` ends with `monitor-g1`. MonitorG1
is an own generic monitor/defibrillator with no battery, no mains, no therapy cable and no mode
(`docs/devices/monitor-g1/`, G1-PLT-010 to G1-PLT-080). It has an entry in every
`Record<DeviceId, ...>` registry and in the three envelope unions; the schemas are in
`packages/protocol/src/devices/monitor-g1/`. The device package `devices/monitor-g1` has an entry in
the registry of the web app, so every model choice offers it.

- **Actions and limits (G1-PLT-010, G1-PLT-020).** `ALLOWED_DEVICE_ACTIONS["monitor-g1"]` is the six
  actions of the table in "Device actions (v1)"; every other action is refused as `device:action`
  and as `device:event` entry. The limits are `pacingRateBpm` 30 to 180, `pacingCurrentMa` 0 to 200
  and the eight energies of `G1_ENERGIES_J` (see "Limits per model"). The pacing mode of the action
  keeps both values in its schema; the device sends `demand`. `DEVICE_KINDS` says `monitor`.
- **Status (G1-PLT-030).** `MonitorG1StatusSchema` is
  `{ powered, setupProfileId, pendingSetupProfileId?, selectedEnergyJ, shockCount, sync: { on }, pacer: { on, rateBpm, currentMa, mode: "demand", paused: false }, nibp: { measuring } }`;
  there is no battery, mains, mode or interval field.
- **Status view (G1-PLT-035).** It reports the mode `manual` while the pacer is off and `pacer`
  while it is on, both as the model's word and as the model-neutral one, `demand: true`,
  `paused: false` and `nibp.intervalMin: null`, without `batteries` and `mains`.
- **Commands (G1-PLT-040).** `MonitorG1DeviceCommandSchema` has `setNextNibpFailure`, `failNibpNow`
  and `applySetupProfile`. The server accepts the instructor's `setAuxPower`, `setTherapyCable` and
  `setNextAnalysisOverride` for a MonitorG1 and never sends them to it (they do not fit its command
  schema); `setBattery` is refused with `invalidPayload` because the model has no battery slot.
- **Conditions (G1-PLT-050).** `MonitorG1ConditionsSchema` is `{ nextNibpFailure? }`;
  `CONDITIONS_VIEWS["monitor-g1"].batterySlots` is empty.
- **Setup profile (G1-SET-001).** `MonitorG1SetupProfileSchema` is an empty strict object; the
  built-in profiles `factory` and `als-training` are identical and empty (the name keys are the
  existing ones).
- **Capabilities (G1-PLT-060).** `shock`, `pacing` and `sync` are true, the other four flags false.
- **Scenarios (G1-PLT-070, ADR 0023).** MonitorG1 sends neither `twelveLeadAcquired` nor
  `analysisStarted`, so `unsupportedActions` refuses the 16 built-in scenarios that wait for a
  12-lead (`twelveLeadAcquired`, with `analysisStarted` for `als-adult`, `als-child`,
  `arrest-pregnancy`, `drowning`, `hypothermic-arrest` and `pulmonary-embolism`) and it can run the
  other 10.

### Model-neutral views

Consumers outside a device package do not narrow on the status or the conditions of one model. The
protocol package maps the wire shape of each model to two model-neutral views. The wire schemas are
unchanged, and so is `PROTOCOL_VERSION`.

#### Monitor status view

`monitorStatusViewOf(envelope)` turns a validated `device:status` envelope of any model into a
`MonitorStatusView`. The mappers are a registry `MONITOR_STATUS_VIEWS: Record<DeviceId, ...>` next
to `DEVICE_STATUS_SCHEMAS`; a `DeviceId` without an entry does not compile.

| Field              | Meaning                                                                                                                                                                                             |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `powered`          | Whether the device is on.                                                                                                                                                                           |
| `setupProfileId`   | The active setup profile; `pendingSetupProfileId?` waits for the next power-on.                                                                                                                     |
| `mode?`            | `{ name, therapyMode }`: the model's own mode string and a model-neutral word, one of `monitoring`, `aed`, `manual`, `pacer`, `other`.                                                              |
| `selectedEnergyJ?` | Selected energy in joules.                                                                                                                                                                          |
| `shockCount?`      | Shocks delivered in the current patient record.                                                                                                                                                     |
| `sync?`            | `{ on, mode? }`; `mode` is the model's synchronisation mode when it has more than one.                                                                                                              |
| `pacer?`           | `{ on, rateBpm, currentMa, demand, overdrive?, paused, pauseKind? }`; `demand` is `true` when pulses are inhibited on sensed beats; `pauseKind` is `quarterRate` or `stopped` when the model tells. |
| `nibp?`            | `{ measuring, intervalMin }`; `intervalMin` is `null` for off.                                                                                                                                      |
| `batteries?`       | The battery slots in the model's slot order, each `{ slot, level }` with `level` a `BatteryLevelView` (`charged` with a percent, `unrecognised`, `faulty` or `absent`).                             |
| `mains?`           | Whether mains power is connected, for a model that reports it at all times (MonitorC3, MonitorB8, MonitorD3; PR-05). MonitorL15 reports none.                                                       |

A field the status does not carry is absent from the view. The mapping per model:

- **MonitorL15** maps its fields one to one: `syncOn` becomes `sync.on`, the pacer `mode` becomes
  `demand` (`demand` is `true`, `nonDemand` is `false`), `batteries.well1` and `batteries.well2`
  become the slots `well1` and `well2`, and the modes map as `manual` to `manual`, `aed` and
  `advisory` to `aed`, `archives` to `other`.
- **MonitorC3** (CP-03): the mode words (`monitoring`, `aed`, `manual`, `pacer`) are already the
  model-neutral ones; `sync` (`async`, `sync`, `autoSync`) becomes `sync.on` with `sync.mode` while
  on; the pacer `mode` (`fix`, `demand`) becomes `demand` (`fix` is `false`), `overdrive` and
  `pauseKind` are copied; the three battery slots become the slots `slot1` (display module),
  `slot2` (patient module) and `slot3` (therapy module), a percent becoming `charged` and
  `"absent"` `absent`; `mains` is copied.
- **MonitorB8** (PR-05): `powered`, the profile ids, `mains` and `nibp` are copied; `mode` is
  `{ name: "monitoring", therapyMode: "monitoring" }` while powered (the wire status has no mode);
  there are no `batteries`, `selectedEnergyJ`, `shockCount`, `sync` or `pacer`.
- **MonitorD3** (PR-05): `mode` is `{ name, therapyMode }` with `monitor` mapped to `monitoring` and
  `manual`, `pacer`, `aed` to the same word; `sync` becomes `{ on }`; the pacer `mode` (`demand`,
  `fixed`) becomes `demand`, `pauseKind` is copied and there is no `overdrive`; slot 1 becomes the
  one battery slot `slot1`; `mains` is copied.

#### Conditions view

`conditionsViewOf(envelope)` turns a validated `device:conditions` envelope into a
`MonitorConditionsView`: `batteries` (the battery slots in slot order, each `{ slot, level? }` with
a level in percent or `"absent"`), `mains?`, `therapyCable?` and `nextNibpFailure?`. The registry
`CONDITIONS_VIEWS: Record<DeviceId, ...>` holds, per model, the slot keys, the wire to view mapping
(control panel) and the view to envelope mapping (server, `conditionsEnvelopeFromView`). The
instructor's `well` n names slot n of the model (`batterySlotOfWell`).

- **MonitorL15**: the slots are `well1` and `well2`, and `auxPower` is `mains`.
- **MonitorC3** (CP-04): the slots are `slot1`, `slot2` and `slot3` and its `mains` is `mains`.
- **MonitorD3** (PR-07): the one battery slot `slot1`.
- **MonitorB8** (PR-07): no battery slot (`batterySlots` is empty, so `batterySlotOfWell` is
  `undefined` and the server refuses `setBattery` for it with `invalidPayload`) and no therapy
  cable: `toEnvelope` drops `therapyCable` and the batteries.

The control panel's view lists every slot of the model, a slot the instructor never set has no
`level`; the server keeps only the slots that were set and sends the envelope built from them.

## Transport schemas

These schemas live in `packages/protocol/src` and are exported from the package entry. All object
schemas are strict (unknown fields are rejected). The domain payloads (patient snapshot, device
actions, instructor commands, event log entries, device status) are in "Domain schemas" below.

| Schema                                                                               | Shape and rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ProtocolVersionSchema`                                                              | positive integer; `PROTOCOL_VERSION` is `31` (see "Protocol version"). Any positive integer parses so the server can answer a mismatch with `protocolMismatch`.                                                                                                                                                                                                                                                                                                                                                                                              |
| Identifiers                                                                          | `SessionId`, `DeviceInstanceId`, `ClientId` (UUID), `SessionCode` (6 characters of `SESSION_CODE_ALPHABET`; the letters a-z are accepted and upper-cased when parsed, so `ab3k9q` is `AB3K9Q`, in REST and in `session:join`), `InstructorToken` (43 base64url characters), `SessionTimeMs` (non-negative integer) are branded; `DeviceId` is `monitor-l15`, `monitor-c3`, `monitor-b8`, `monitor-d3` or `monitor-g1` (`DeviceIdSchema`).                                                                                                                    |
| `ApiErrorSchema`                                                                     | `{ error, message? }`, strict.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `ackResultSchema(payload)`, `ackSuccessSchema(payload)`                              | `{ ok: true, ...payload } \| { ok: false, error, message? }`, discriminated by `ok`, both branches strict. The payload must not declare `ok`. `ackSuccessSchema` builds only the success branch, for acknowledgements whose success part is a union.                                                                                                                                                                                                                                                                                                         |
| `SessionJoinSchema`                                                                  | discriminated by `role` (not `type`, as in the join table above): `device` or `instructor`; both carry `protocolVersion`; the instructor join may carry `locale` (a `TextLocale`).                                                                                                                                                                                                                                                                                                                                                                           |
| `SessionJoinAckSchema`, `SessionJoinAckResultSchema`                                 | Success payload discriminated by `role`: `{ role: "device", session: SessionInfo, sessionTimeMs, deviceInstanceId }` or `{ role: "instructor", session: SessionInfo, sessionTimeMs }`. The server assigns `deviceInstanceId`; the same `(sessionId, clientId, deviceId)` always gets the same id, so a reconnecting tab keeps its identity. The result schema is the full ack: the success payload with `ok: true`, or the shared failure. The success payload of both roles also carries the initial `snapshot` (`PatientSnapshot`).                        |
| `TimeSyncRequestSchema`, `TimeSyncAckSchema`                                         | `{ clientSentAt }` (finite number, opaque to the server) and `{ clientSentAt, sessionTimeMs }`.                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `estimateClockOffset(samples)`                                                       | median of `sessionTimeMs - (clientSentAt + clientReceivedAt) / 2`; mean of the two middle values for an even count; `undefined` without samples. Session time is `clientClock + offset`.                                                                                                                                                                                                                                                                                                                                                                     |
| `SessionStatusSchema`, `SessionStateSchema`, `RunStateSchema`, `SessionDeviceSchema` | `idle`, `running`, `paused`, `ended` (`paused` is reserved, docs/ideas.md); state is `{ status, run: { phase, startedAtMs, endedAtMs, cycleStartedAtMs, paused, pausedTotalMs, pauseStartedAtMs }, devices: { deviceInstanceId, deviceId, connected, label, setupProfileId }[], nextAnalysisOverride, checklistId, defaultSetupProfiles, scenario }`; `scenario` is the small summary `{ scenarioId, phaseId, phaseIndex, phaseCount, mode, ended, overridden }` or `null` in the manual mode (see "Run", "Run record" and "Instructor state after a join"). |
| `AllowedDevicesSchema`                                                               | non-empty array of distinct `DeviceId`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `CreateSessionRequestSchema`, `CreateSessionResponseSchema`                          | `{ allowedDevices }` and `{ sessionId, sessionCode, instructorToken }`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `SessionInfoSchema`, `SessionPublicInfoSchema`                                       | `{ sessionId, sessionCode, status, allowedDevices }` (never the token) and `{ allowedDevices, status, lockedDevices: { deviceId, missingActions }[] }`; an unknown code is a `notFound` `ApiError`.                                                                                                                                                                                                                                                                                                                                                          |
| `HealthResponseSchema`                                                               | `{ status: "ok", protocolVersion, uptimeMs }`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `SOCKET_EVENTS`, `ClientToServerEvents`, `ServerToClientEvents`                      | `SOCKET_EVENTS.clientToServer` / `.serverToClient` map event names to `{ payload, ack? }` schemas; the two event interfaces are derived from it. Events: `session:join`, `time:sync`, `device:action`, `device:status`, `device:event`, `instructor:command` and `instructor:locale` from clients; `patient:snapshot`, `session:state`, `device:status`, `event:logged`, `scenario:progress`, `device:command`, `device:conditions`, `patient:trends`, `device:removed` and `shock:state` from the server.                                                   |

## Domain schemas

Every schema is strict. Numbers are finite. `SessionTimeMs` is a non-negative integer.

### Catalogue keys

`RhythmId`, `GeneratorId`, `PresetId`, `ScenarioId`, `PhaseId`, `SetupProfileId`, `CatalogueItemId`,
`EventCatalogueId`, `CriterionId` and `ChecklistCategoryId` are branded kebab-case strings (lower
case letters and digits, words joined by single hyphens, starting with a letter, at most 64
characters). A `ChecklistId` is `scenario:<scenario id>:v<version>` (at most 96 characters). Only the
shape is validated; the server checks that the key exists in its catalogue.

### Patient snapshot

`PatientSnapshot` is
`{ seq, sessionTimeMs, rhythm, vitals, attachments, flags, pacingResponse, ecgPathology, respiration, hemodynamics }`;
`seq` is a non-negative integer.

| Schema                    | Fields (type, range)                                                                                                                                                                                                                                                                                                                            |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PatientRhythm`           | `id` (`RhythmId`), `category` (`perfusing`/`nonPerfusing`), `generator`, `rateBpm` (0-300 bpm or `null`), `amplitudeMv` (0-30 mV), `seed` (unsigned 32-bit integer), `startedAtMs` (`SessionTimeMs`), `shockAdvisory`                                                                                                                           |
| `WaveformGenerator`       | `id` (`GeneratorId`), `params` (record of string to number, string or boolean; generator-specific validation is in `waveforms`)                                                                                                                                                                                                                 |
| `ShockAdvisoryDescriptor` | `peakToPeakMv` (0-30 mV), `rateBpm` (0-600 bpm), `qrsMs` (0-500 ms), `pulseless` (boolean)                                                                                                                                                                                                                                                      |
| `Vitals`                  | each nullable: `hr` (0-300 bpm), `spo2` (0-100 %), `systolic` (0-250 mmHg), `diastolic` (0-150 mmHg), `mean` (0-250 mmHg), `etco2` (0-100 mmHg), `rr` (0-60 /min), `temperatureC` (20-45 °C), `perfusionIndex` (0-20 %), `cohb` (0-100 %), `methb` (0-100 %)                                                                                    |
| `Attachments`             | `pads`, `spo2Probe`, `nibpCuff`, `co2Line`, `tempProbe` (booleans), `ecgLeads` (an object with `set`: `none`/`limb3`/`limb5`/`twelveLead` and `off`: distinct `ElectrodeId`s); `ElectrodeId` is `RA`, `LA`, `RL`, `LL`, `V`, `V1`-`V6`                                                                                                          |
| `Flags`                   | `cprInProgress` (boolean), `cprQuality` (0-1), `motion` (boolean), `ecgNoise` (boolean), `forceMeasurable` (boolean; a perfusing rhythm then has a pulse whatever the systolic pressure), `pulsePresent` (boolean, derived by the server), `pacingCaptured` (boolean, derived by the server: `true` exactly when the pacing captures the heart) |
| `PacingResponse`          | `captureThresholdMa` (0-200 mA), `mechanicalCapture` (boolean), `pacedVitals` (`PacedVitals`)                                                                                                                                                                                                                                                   |
| `PacedVitals`             | `systolic` (0-250 mmHg), `diastolic` (0-150 mmHg), `spo2` (0-100 %): the vitals of a patient whose paced beats give a pulse; the mean pressure is `round((systolic + 2 * diastolic) / 3)`                                                                                                                                                       |
| `EcgPathology`            | `preset`, `stMm`, `stage` (the rules of `setEcgPathology`), `sinceMs` (`SessionTimeMs`, the session time of the last change), `previous` (an `EcgPathologyValue`, the value before that change); a new patient has `NO_ECG_PATHOLOGY` (`none`, since 0)                                                                                         |
| `Respiration`             | `seed` (unsigned 32-bit integer), `startedAtMs` (`SessionTimeMs`)                                                                                                                                                                                                                                                                               |
| `Hemodynamics`            | `stable` or `unstable`; the snapshot field `hemodynamics` is this or `null` (RP-05)                                                                                                                                                                                                                                                             |

`respiration` is the seed and the start of the breath schedule that `sampleCapnogram` takes as
`seed` and `startedAtMs`, so a device can draw the capnogram of a patient from snapshot to snapshot
without the breath times jumping.

- The server derives the seed from the session seed and keeps both values while the patient breathes
  (`rr` above 0).
- They change only when breathing starts again after apnoea (`rr` of 0 or `null`): the seed is new
  and `startedAtMs` is the session time of the first evaluation with breathing. During apnoea the
  values stay as they were.
- A change of rhythm, rate or any other vital does not restart it. Unlike `rhythm.seed`, it is not
  renewed by `setRhythm`.

### Event log and device status

`ScenarioProgress` is the view model of the running scenario; see "Scenario".

#### `EventLogEntry`

`{ seq, sessionTimeMs, source, type, deviceInstanceId?, payload }` with `source` one of
`device`/`instructor`/`server`, discriminated by `type`. `payload` holds the fields of that action
or command without `type` (`{}` for the session events). `type` is:

- a device action type (`syncChanged`, `analysisStarted` and `nibpFailed` included);
- an instructor command type (`setPacingResponse`, `setEcgPathology`,
  `setNextNibpFailure` and `failNibpNow` included); the run record commands are logged as their own
  types (see "Run record");
- `sessionStarted`, `sessionEnded`, `shockOutcomeApplied` or `pacingCaptureChanged` (written
  by the server only);
- `runPaused` and `runResumed` (written for `pauseRun` and `resumeRun`), `rhythmAnalysed`
  or `hemodynamicsChanged` (the entry of `setHemodynamics`);
- `selectChecklist`, the server-written entry of the checklist of a scenario (source `instructor`).

#### `DeviceStatusEnvelope`

`{ deviceInstanceId, deviceId, status }`, discriminated by `deviceId`; `status` is validated by
`DEVICE_STATUS_SCHEMAS[deviceId]`. The status of MonitorG1 is in "MonitorG1 in the protocol".

**MonitorL15**:
`{ powered, setupProfileId, pendingSetupProfileId?, mode?, batteries?, selectedEnergyJ?, shockCount?, syncOn?, pacer?, nibp? }`.

- `powered` is a boolean. `setupProfileId` is the active profile. `pendingSetupProfileId` is absent
  when nothing is waiting for the next power-on.
- `mode` is `manual`, `aed`, `advisory` or `archives` (`archives` is reserved,
  docs/ideas.md).
- `mode`, `batteries`, `selectedEnergyJ` and `shockCount` are absent while the device is off;
  `selectedEnergyJ` is also absent while no energy is selected. `selectedEnergyJ` is 2 to 360 J and
  `shockCount` is 0 to 999.
- `syncOn`, `pacer` and `nibp` are absent while the device is off: `syncOn` is a boolean,
  `pacer` is `{ on, rateBpm (40-170), currentMa (0-200), mode (demand/nonDemand), paused }` and
  `nibp` is `{ measuring (boolean), intervalMin }` with `intervalMin` one of 2, 3, 5, 10, 15, 30, 60
  or `null` for `Off`.
- `batteries` is `{ well1, well2 }` where each well is `{ kind: "charged", chargePercent }` (0 to
  100), `{ kind: "unrecognised" }`, `{ kind: "faulty" }` or `{ kind: "absent" }`.

**MonitorC3** (CP-03):
`{ powered, setupProfileId, pendingSetupProfileId?, batteries, mains, mode?, selectedEnergyJ?, shockCount?, sync?, pacer?, nibp? }`.

- `batteries` is `{ slot1, slot2, slot3 }` (display module, patient module, therapy module), each
  a charge in percent (0 to 100) or `"absent"`.
- `batteries` and `mains` (boolean) are present at all times, the other fields only while powered
  (C3-PWR-065).
- `mode` is `monitoring`, `aed`, `manual` or `pacer`; `selectedEnergyJ` is 2 to 200 J; `sync` is
  `async`, `sync` or `autoSync`.
- `pacer` is
  `{ on, rateBpm (30-300), currentMa (0-150), mode (fix/demand), overdrive, paused, pauseKind? }`.
- `nibp` is `{ measuring, intervalMin }` with `intervalMin` one of 1, 2, 3, 5, 10, 15, 30, 60 or
  `null`.

**MonitorB8** (PR-05): `{ powered, setupProfileId, pendingSetupProfileId?, mains, nibp? }`.

- `mains` (boolean) is present at all times (B8-PWR-047).
- `nibp` is `{ measuring, intervalMin }` only while powered, with `intervalMin` one of 1, 2, 2.5, 3,
  4, 5, 10, 15, 20, 30, 60, 120, 240 or `null` (NIBP Auto off).
- There is no battery, energy, shock, sync, pacer or mode field.

**MonitorD3** (PR-05):
`{ powered, setupProfileId, pendingSetupProfileId?, batteries, mains, mode?, selectedEnergyJ?, shockCount?, sync?, pacer?, nibp? }`.

- `batteries` is `{ slot1 }` (a charge in percent or `"absent"`); `batteries` and `mains` are
  present at all times (D3-PWR-094).
- `mode` is `monitor`, `manual`, `pacer` or `aed`; `selectedEnergyJ` is one of the 21 energies;
  `sync` is `{ on }`.
- `pacer` is
  `{ on, rateBpm (30-210), currentMa (0-200), mode (demand/fixed), paused, pauseKind? (quarterRate) }`.
- `nibp` is `{ measuring, intervalMin }` with `intervalMin` one of 1, 2, 2.5, 3, 5, 10, 15, 20, 30,
  60, 90, 120, 180, 240, 480 or `null` (manual).
