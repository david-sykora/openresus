# 13 Statechart

The MonitorL15 device logic is one XState v5 machine, `monitorL15Machine`, in `devices/monitor-l15/src/machine/`. The machine has no DOM, audio or network access. It receives **inputs** (button events, patient snapshots, clock ticks) and produces **outputs** (context for rendering and emitted effects such as `playTone`, `sendAction`). This is what makes it testable with a fake clock.

This file is a **consolidation** of requirements 01 to 12 for the state machine; the screens it refers to (`SC-nnn`) are indexed in [`15-screen-catalogue.md`](15-screen-catalogue.md). It defines no requirement of its own and its rows are not listed in `conformance.md`. Every state, transition and screen cites the requirement IDs (`L15-<AREA>-NNN`) or the transition rows (`A07`, `M12`, `S03`, `P15` of 06 to 09) it comes from. Where this file and a requirement differ, the requirement wins and the difference is a defect of this file. Where the requirements contradict each other or are silent on something a complete machine needs, the row names the open question (`OQ-nnn`) and uses its working default.

Scope: the alarm system is deferred (05-alarms); the device behaves as with alarms off and the `alarms` region is a placeholder. On-device setup mode, user test, the automatic self-test, demo mode and service mode are not simulated (L15-PWR-040, L15-PWR-041). Archives mode, invasive pressure, temperature, trends, wireless setup and the snapshot are in the project backlog (not in 1.0, docs/ideas.md): the machine has only the top-level states `off`, `booting` and `on`, `Archives...` opens the `Not Implemented` panel, the regions `ip`, `temp`, `trends`, `printer`, `events` and `wireless` are single-state placeholders, and a press on the outlined P1, P2 or wireless area opens the `Not Implemented` panel (`UI04`, L15-SCR-050). Their sections below are marked backlog. Standard paddles are not simulated (OQ-005). Event marking, the Event Summary, the printer strip and the shock report, and the Options submenus are in the project backlog (transmission is in 1.0, reduced): the keys EVENT, EVENT SUMMARY and PRINT and the Options items `Patient...`, `Pacing...`, `Date/Time...`, `Alarm Volume...`, `Archives...` and `Print...` open the `Not Implemented` panel (L15-OPT-008, `SC-174`); rows marked backlog describe device behaviour that is not in 1.0 (docs/ideas.md) and is not implemented.

## Conventions

### Events

All events are plain objects `{ type, ...payload }`. Names are fixed:

| Family | Names | Raised by |
| --- | --- | --- |
| `press.<c>` | `press.on`, `press.energyUp`, `press.energyDown`, `press.charge`, `press.shock`, `press.cpr`, `press.analyze`, `press.lead`, `press.size`, `press.sync`, `press.pacer`, `press.rateUp`, `press.rateDown`, `press.currentUp`, `press.currentDown`, `press.pause`, `press.nibp`, `press.alarms`, `press.options`, `press.event`, `press.home`, `press.brightness`, `press.twelveLead`, `press.transmit`, `press.eventSummary`, `press.print` | device host, one `down` event per control (L15-CTL-060) |
| `release.<c>` | `release.on`, `release.shock`, `release.pause` (the other controls send `release.<c>` too and the machine ignores them) | device host, one `up` event per control (L15-CTL-060) |
| `dial.*` | `dial.rotate { delta: -1 \| 1 }` (one detent, clockwise = +1), `dial.press` | device host (L15-CTL-050..052) |
| `patient.*` | `patient.padsOn`, `patient.padsOff` (therapy electrodes on the patient with contact), `patient.cableOn`, `patient.cableOff` (therapy cable connected, not faulty), `patient.leadOff { electrodes }`, `patient.leadOn`, `patient.ecgCableOn`, `patient.ecgCableOff`, `patient.spo2ProbeOn`, `patient.spo2ProbeOff`, `patient.cuffOn`, `patient.cuffOff`, `patient.co2LineOn`, `patient.co2LineOff`, `patient.ip1On`, `patient.ip1Off`, `patient.ip2On`, `patient.ip2Off`, `patient.tempProbeOn`, `patient.tempProbeOff`, `patient.motionStart`, `patient.motionStop`, `patient.noiseStart`, `patient.noiseStop`, `patient.qrs { at }`, `patient.updated { snapshot }` | session client; an adapter in the machine input layer diffs consecutive snapshots into these events |
| `server.*` | `server.setBattery { well, level }`, `server.setAux { on }`, `server.nibpFailNext { kind \| null }`, `server.nibpFailNow { kind }`, `server.transmissionFail { kind }`, `server.forceDecision { decision }`, `server.wirelessDevices { names }`, `server.cableFault`, `server.cableOk` | instructor commands or scenario triggers, delivered by the session client |
| `setup.changed` | `setup.changed { profile }` | instructor (L15-SET-001) |
| `timer.<n>` | `timer.<name>` fired by an XState `after` delay or `sendTo` delayed event on the injected clock | the machine itself |
| internal | `raise` events between regions: `start.manual`, `start.aed`, `start.advisory`, `power.exhausted`, `menu.close`, `menu.timeout`, `msg.add`, `msg.remove`, `pacing.stopped`, `disarm`, `metronome.start`, `metronome.stop`, `print.job`, `tx.start` | other regions |

The control event names map to the layout elements of 01-controls:

| Event name suffix | Layout ID | Event name suffix | Layout ID |
| --- | --- | --- | --- |
| `on` | `power_button_outline` | `nibp` | `nibp_button_outline` |
| `energyUp/Down` | `energy_select_up_button_outline`, `energy_select_down_button_outline` | `alarms` | `alarms_button_outline` |
| `charge` | `charge_button_outline` | `options` | `options_button_outline` |
| `shock` | `shock_button_outline` | `event` | `event_button_outline` |
| `cpr` | `cpr_button_outline` | `home` | `home_button_outline` |
| `analyze` | `analyze_button_outline` | `brightness` | `brightness_button_outline` |
| `lead` | `lead_button_outline` | `twelveLead` | `12lead_button_outline` |
| `size` | `size_button_outline` | `transmit` | `transmit_button_outline` |
| `sync` | `sync_button_outline` | `eventSummary` | `event_summary_button_outline` |
| `pacer` | `pacer_button_outline` | `print` | `print_button_outline` |
| `rateUp/Down` | `rate_select_up_button_outline`, `rate_select_down_button_outline` | `dial.*` | `speed_dial_outline` |
| `currentUp/Down` | `current_select_up_button_outline`, `current_select_down_button_outline` | `pause` | `pause_button_outline` |

`press.on` starts the hold timer `timer.onHold` (2 s); `release.on` cancels it (L15-PWR-002). The same pattern is used for SHOCK in Sync mode (L15-SYN-006) and PAUSE (L15-PAC-018); those two act on `press` and `release` directly.

### Actions

The `actions` column uses this notation:

| Notation | Meaning |
| --- | --- |
| `screen:SC-nnn` | the panel, dialog, menu or screen of the catalogue that the view shows from now on |
| `msg+<key>` / `msg-<key>` | add or remove a message of 12-messages-and-sounds in the `messages` region (`msg+<key> Ns` = timed, otherwise `while`) |
| `voice:<id>`, `tone:<id>` | play a voice prompt or tone of 12-messages-and-sounds (`tone-stop:<id>` stops a tone) |
| `led:<name>=<state>` | LED state (`off`, `lit`, `flash(on/off)`, `blink-off(ms)`); the full derivation is in [LED derivation](#led-derivation) |
| `log:<text>` | event log entry of the patient record (11 L15-REP-011); see [Event log entries](#event-log-entries) |
| `send:<action>` | device action of `docs/architecture/protocol.md` (`defibrillate`, `pacingChanged`, `syncChanged`, `analysisStarted`, `analysisDecided`, `nibpMeasured`, `nibpFailed`, `twelveLeadAcquired`, `reportTransmitted`, `eventMarked`, `cprMetronome`, `powerChanged`) |
| `set:<ctx> = <v>` | context assignment |
| `start:<timer>`, `stop:<timer>` | start or cancel a delayed event (names in [Timers](#timers)) |
| `raise:<event>` | internal event for another region |

### Transition tables

Every region has one table with the columns `ID | from | event | guard | to | actions | source`. State names are relative to the region (`aed.pushAnalyze` is `therapy.aed.pushAnalyze`); `same` means a self-transition without exit. IDs have a region prefix (`TOP`, `PW`, `TH`, `PC`, `ME`, `EC`, `SP`, `NB`, `CO`, `IP`, `TP`, `TR`, `MS`, `UI`, `DS`, `AQ`, `PR`, `EV`, `TX`, `WL`, `AR`, `AL`, `X` for [cross-region interactions](#cross-region-interactions)). The `source` column holds requirement IDs and the rows of 06 to 09 (`06 A07`).

Guards read the shared context only through these named guards: `padsOn`, `cableOk`, `pacerOn`, `pacerCurrentAboveZero`, `syncOn`, `metronomeRunning`, `ecgSourceOnChannel1`, `charged`, `chargingOrCharged`, `menuOpen`, `manualAccessIs(direct | confirmed | passcode | restricted)`, `isShockable`, `bothBatteriesBelowReplace`, `auxConnected`, `offFor30s`.

## Overview

```mermaid
stateDiagram-v2
  [*] --> off
  off --> booting: press.on
  booting --> on: boot sequence complete
  booting --> off: ON held 2 s
  on --> off: ON held 2 s [pacer off]
  on --> off: power.exhausted [no auxiliary power]
  on --> archives: Archives confirmed (backlog)
  archives --> off: ON held 2 s
  state on {
    [*] --> regions
    state regions {
      power
      --
      therapy
      --
      pacer
      --
      metronome
      --
      ecg
      --
      spo2
      --
      nibp
      --
      co2
      --
      ip
      --
      temp
      --
      trends
      --
      messages
      --
      ui
      --
      display
      --
      acquisition
      --
      printer
      --
      events
      --
      transmission
      --
      wireless
      --
      alarms
    }
  }
```

Top-level states: `off`, `booting`, `on` (all regions below run in parallel) and `archives` (own sub-machine, [Archives mode](#archives-mode)).

| Region | Purpose | Specified in |
| --- | --- | --- |
| `power` | two battery wells, auxiliary power, low and very low levels, exhaustion | 03, 01 (LEDs), 02 (tiles) |
| `therapy` | modes: advisory monitoring, AED protocol, Manual (energy, charge, disarm, shock) with Sync as a flag | 06, 07, 08 |
| `pacer` | pacing off or on (dialog, pacer line, no electrodes), PAUSE, demand/non-demand, pulses | 09 |
| `metronome` | CPR metronome off, running (compressions, ventilations), silenced | 07, 06 (L15-AED-026) |
| `ecg` | channel 1 lead and size, leads off, ECG source status, HR source (HR, PR (SpO2), PR (NIBP), `---`) | 04, 01 |
| `spo2` | warm-up, sensor, pulse search, COHb/MetHb view and advisory | 04 |
| `nibp` | initialising, measuring, failure, interval countdown | 04 |
| `co2` | sampling line, initialising, autozero, breath detection | 04 |
| `ip` | pressure ports P1 and P2: transducer, zeroing | 04 |
| `temp` | temperature area activation and probe | 04 |
| `trends` | 30 s sampling, ST trending | 04 |
| `messages` | the set of active messages, lifetimes, row selection | 12, 02 (L15-SCR-020) |
| `ui` | home screen, speed dial outline, menus and their timeout | 02, 01, 04, 07, 11 |
| `display` | full colour or high-contrast mode | 02 (L15-SCR-006), 01 (L15-CTL-036) |
| `acquisition` | 12-lead prompts and acquisition, snapshot capture | 10, 11 (L15-REP-026) |
| `printer` | continuous strip, report jobs | 11 |
| `events` | EVENT keys, event banner, automatic `Generic` | 11 |
| `transmission` | report transmission phases | 11 |
| `wireless` | wireless tile, `Wireless Setup`, device search, connection | 11 |
| `alarms` | deferred placeholder | 05 |

Regions communicate only through events (`raise`) and the named guards above, never by reading another region's state value directly.

## Top level

```mermaid
stateDiagram-v2
  [*] --> off
  off --> booting: press.on
  state booting {
    [*] --> whiteFrame
    whiteFrame --> splash: 0.1 s
    splash --> headers: 6.9 s
  }
  booting --> on: headers 1.0 s
  booting --> off: ON held 2 s
  on --> off: ON held 2 s
  on --> archives: Yes (backlog)
  archives --> off: ON held 2 s
```

| State | Entry | Exit | Source |
| --- | --- | --- | --- |
| `off` | screen dark; LEDs from [LED derivation](#led-derivation) (only the power LEDs can be lit) | - | L15-PWR-006, L15-CTL-089 |
| `booting.whiteFrame` | `screen:SC-001`; ON LED lit; all other key LEDs lit | - | L15-PWR-001, L15-CTL-088 |
| `booting.splash` | `screen:SC-002` | - | L15-PWR-001, L15-SCR-131 |
| `booting.headers` | `screen:SC-003`; status LEDs lit, service LED red | - | L15-PWR-001 |
| `on` | `screen:SC-004`; `tone:tone-power-on`; self-test message; start mode; all regions start | close menus, clear messages | L15-PWR-001, L15-PWR-007, L15-PWR-010 |
| `archives` | **Backlog** (not in 1.0, docs/ideas.md): record saved and closed; monitoring ends; `screen:SC-100` | - | L15-PWR-031, L15-PWR-032 |

Context kept at top level and across `off` (the "small persisted context"): `offSince` (wall time of the last power off, from `WallClock`), the last settings (selected energy, channel 1 lead and size, channels 2 and 3, QRS volume is **not** kept), `shockCount`, AED energy level `L` and flag `afterShock`, the current patient record (record ID, patient data, event log), the battery wells and auxiliary power, the active setup profile. The 30 s rule (L15-PWR-004, L15-PWR-005) compares `offSince` with the wall clock in `TOP01` and `TOP02`.

Timers: `timer.onHold` 2 s; `timer.lampTest` 1.1 s; `timer.boot.white` 0.1 s; `timer.boot.splash` 6.9 s; `timer.boot.headers` 1.0 s (the self-test takes 8 s from ON to the home screen, the splash takes the time not used by the fixed steps, L15-PWR-011, OQ-174).

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| TOP01 | `off` | `press.on` | `offFor30s` is false and not TOP17 | `booting.whiteFrame` | restore energy, lead, channels, shock counter and the patient record; `led:on=lit`, all key LEDs `lit`; `start:timer.lampTest`; `screen:SC-001`; `start:timer.boot.white`; `send:powerChanged { on: true }`; the hold timer is not armed by this press (OQ-175) | L15-PWR-001, L15-PWR-004, L15-CTL-088 |
| TOP02 | `off` | `press.on` | `offFor30s` is true (or no earlier off, OQ-175) and not TOP18 | `booting.whiteFrame` | settings from the setup profile; `set:shockCount = 0`, `set:L = 0`, `set:afterShock = false`; new record ID `MMDDYYhhmmss` of the power-on date and time; as TOP01 | L15-PWR-005, L15-AED-033 |
| TOP03 | `booting.whiteFrame` | `timer.boot.white` | - | `booting.splash` | `screen:SC-002`; `start:timer.boot.splash` | L15-PWR-001 |
| TOP04 | `booting.splash` | `timer.boot.splash` | - | `booting.headers` | `screen:SC-003`; status LEDs lit 1.0 s, `led:service=lit` red; `start:timer.boot.headers` | L15-PWR-001, L15-PWR-011 |
| TOP05 | `booting.*` | `timer.lampTest` | - | same | key LEDs (not ON) off | L15-PWR-001, L15-CTL-088 |
| TOP06 | `booting.headers` | `timer.boot.headers` | setup self-test result `pass` | `on` | `screen:SC-004`; `tone:tone-power-on`; `msg+selfTestPassed 3 s`; `raise:start.<mode>` (guard table in `TH001`..`TH006`); start module clocks (`spo2` 20 s, `nibp` 3 s, `co2` per attachment); LEDs per [LED derivation](#led-derivation) | L15-PWR-001, L15-PWR-007, L15-PWR-008, L15-PWR-010, L15-SND-009 |
| TOP07 | `booting.headers` | `timer.boot.headers` | self-test result `fail` (`simulation.selfTestResult`) | `on` | as TOP06 but `msg+selfTestFailed` instead of `selfTestPassed` (lifetime OQ-175); `led:service=lit`; the device stays usable | L15-PWR-007, L15-CTL-010 |
| TOP08 | `booting.*` | any `press.*` except `press.on`, `dial.*` | - | same | no effect | L15-PWR-011 |
| TOP09 | `booting.*` | `timer.onHold` | - | `off` | LEDs off; `send:powerChanged { on: false }`; `set:offSince = now` | L15-PWR-012 |
| TOP10 | `on` | `press.on` | - | same | `start:timer.onHold` (released by `release.on`); a short press has no other effect; with the pacer on see `X01` | L15-PWR-002, L15-CTL-001 |
| TOP11 | `on` | `timer.onHold` | `pacerOn` is false | `off` | save the record to the archives (server report store); remove any charge (silent disarm); `raise:metronome.stop`; stop NIBP (LED off) and printing; close menus; clear messages; `send:powerChanged { on: false }`; `set:offSince = now` | L15-PWR-002, L15-PWR-006, 06 A37, 07 M28 |
| TOP12 | `on` | `power.exhausted` | `auxConnected` is false | `off` | as TOP11 | L15-PWR-022 |
| TOP13 | `on` | `archives.enter` | raised by `AR02` | `archives` | **Backlog** (not in 1.0, docs/ideas.md): `AR03` actions | L15-PWR-031 |
| TOP14 | `archives` | `timer.onHold` | - | `off` | **Backlog** (not in 1.0, docs/ideas.md): `send:powerChanged { on: false }`; `set:offSince = now`; the record was already saved | L15-PWR-032 |
| TOP15 | `on` | `setup.changed` | - | same | immediate fields (OQ-319) apply at once; every other setting, including language, waits for a power-on after 30 s (OQ-320) | L15-SET-001 |
| TOP16 | `off` | `server.setBattery`, `server.setAux`, `setup.changed` | - | same | update battery context; LEDs from [LED derivation](#led-derivation) (auxiliary power and charging LEDs also while off) | L15-CTL-011, L15-CTL-012, L15-CTL-089, L15-CTL-090 |
| TOP17 | `off` | `press.on` | `offFor30s` is false and the profile in force has `simulation.startMode = instant` (evaluated before TOP01) | `on` | no lamp test, no boot frame (TOP03..TOP05 do not run); as TOP01 for the restored settings and the record; `send:powerChanged { on: true }`; `tone:tone-power-on`; the self-test counts as passed (no `msg+selfTestPassed`, `selfTestResult` has no effect); `led:on=lit`; start module clocks and `raise:start.<mode>` as TOP06 | L15-PWR-042, L15-SET-211 |
| TOP18 | `off` | `press.on` | `offFor30s` is true (or no earlier off, OQ-175) and the pending profile has `simulation.startMode = instant` (evaluated before TOP02) | `on` | settings, counter and record as TOP02 (`applyPendingSetup`, `startFreshSession`); everything else as TOP17 | L15-PWR-042, L15-SET-211, L15-PWR-005 |

## Regions

### power

```mermaid
stateDiagram-v2
  [*] --> supply
  state supply {
    [*] --> battery
    battery --> aux: server.setAux on
    aux --> battery: server.setAux off
  }
  --
  state level {
    [*] --> ok
    ok --> low: in use 5 to 15 percent
    low --> veryLow: in use below 5 percent
    veryLow --> ok: other battery adequate or recharged
    low --> ok: level above 15 percent
  }
```

| State | Entry | Exit | Source |
| --- | --- | --- | --- |
| `supply.battery` | box the well number of the battery in use (`screen:SC-012`); `led:auxiliary=off` | - | L15-SCR-013, L15-CTL-089 |
| `supply.aux` | no well number boxed; `led:auxiliary=lit`; `msg-batteryLow`, `msg-replaceBattery`; charging LED rules | - | L15-PWR-023, L15-CTL-089 |
| `level.ok` | no battery message | - | L15-PWR-021 |
| `level.low` | `msg+batteryLow { battery }` (while); `tone:tone-priority3` once; tile one pale yellow bar | `msg-batteryLow` | L15-PWR-021, L15-SCR-071 |
| `level.veryLow` | `msg+replaceBattery { battery }` (while); `tone:tone-priority3`; one flashing red bar | `msg-replaceBattery` | L15-PWR-021, L15-SCR-071 |

Context: `wells[1..2]` each `{ kind: level | unrecognised | faulty | absent, levelPercent, charging: charging | full | failed | none }`; `inUse` (1, 2 or none); `auxConnected`; `drainPercentPerMinute` (default 0, L15-PWR-024). The wells and `auxConnected` live in the top-level persisted context so that the LEDs work while `off`. Guard `bothBatteriesBelowReplace` (both usable batteries below 5 %) lengthens the charge time by 1.3 (L15-MAN-013, OQ-063). Threshold, drain and charging details that the requirements do not state: OQ-176.

Timers: `timer.batteryTick` (drain evaluation; period OQ-176).

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| PW01 | `supply.*` | `server.setBattery { well, level }` | - | same | update the well (level 0-100 %, `unrecognised`, `faulty` or `absent`); re-select `inUse` (lower-charged usable battery first); re-evaluate `level.*` (PW02..PW06); tile redraw (outline, bars, boxed number for a newly inserted battery) | L15-PWR-020, L15-SCR-071 |
| PW02 | `level.ok` | level re-evaluated | `supply.battery`, in-use level 5-15 % | `level.low` | as entry | L15-PWR-021 |
| PW03 | `level.ok`, `level.low` | level re-evaluated | `supply.battery`, in-use level below 5 % | `level.veryLow` | as entry; `log:Replace battery`; both batteries below 5 %: `voice:voice-replace-battery` (no recording: alert tone and message only, OQ-010, OQ-101) | L15-PWR-021, L15-REP-011 |
| PW04 | `level.veryLow` | level re-evaluated | another usable battery with adequate charge | `level.ok` or `level.low` | switch `inUse` to the other battery (automatic switch); `msg-replaceBattery`; evaluate the new battery | L15-PWR-020 |
| PW05 | `level.low`, `level.veryLow` | level re-evaluated | in-use level above 15 % | `level.ok` | messages removed | L15-PWR-021 |
| PW06 | `supply.*` | `timer.batteryTick` | drain rate above 0 | same | lower the level of `inUse` by the drain of the elapsed clock time; then PW02..PW05 | L15-PWR-024 |
| PW07 | `supply.battery` | `server.setAux { on: true }` | - | `supply.aux` | `led:auxiliary=lit`; unbox the well number; remove low-battery messages; start charging the installed batteries (LED rules PW11) | L15-PWR-023, L15-CTL-089 |
| PW08 | `supply.aux` | `server.setAux { on: false }` | - | `supply.battery` | `led:auxiliary=off`, `led:charging=off`; box the well in use; evaluate PW02, PW03 | L15-CTL-089, L15-CTL-090 |
| PW09 | `supply.*` | PW01 | in-use battery is `unrecognised` | same | tile red with white `?`; the battery powers the device; no low-battery messages | L15-PWR-025, L15-SCR-071 |
| PW10 | `supply.aux` | charge failure of a battery | one or both batteries | same | `msg+cannotChargeBattery { battery }` or `msg+cannotChargeBatteries` (while); `led:charging=off` | L15-PWR-025, L15-CTL-090 |
| PW11 | `supply.aux` | charge state change | - | same | charging: `led:charging=flash(0.5 s/0.5 s)` with the flashing red bar of the tile; all installed batteries full: `led:charging=lit`; none installed or not chargeable: `led:charging=off` | L15-PWR-023, L15-CTL-012, L15-CTL-090 |
| PW12 | `supply.battery` | PW01 or PW06 | no usable capacity left (all wells absent, faulty or at 0 %) | same | `raise:power.exhausted` (top level `TOP12`) | L15-PWR-022 |

### therapy

The region holds the modes. Sync is a flag (`syncOn`) over the Manual states with two extra states for the held SHOCK (`manual.charged.syncArmed`, called `sync.armed` in 08) and the blank discharge (`manual.syncDischarge`, `sync.discharge` in 08). Pacing is the `pacer` region; its dialog and panels are listed there.

```mermaid
stateDiagram-v2
  [*] --> start
  state start <<choice>>
  start --> manualIdle: start.manual
  start --> aedEntry: start.aed
  start --> advisoryMonitoring: start.advisory
  state advisory {
    advisoryMonitoring --> advisoryCheckPatient: shockable
    advisoryCheckPatient --> advisoryMonitoring: not shockable
  }
  advisory --> aedAnalysis: ANALYZE
  advisory --> manualMode: manual access
  aedAnalysis --> manualMode: manual access
  manualMode --> aedAnalysis: ANALYZE
  aedAnalysis --> advisory: LEAD (entered from advisory)
```

#### therapy.aed

```mermaid
stateDiagram-v2
  [*] --> connectCable: cable fault
  [*] --> connectElectrodes: pads off
  [*] --> pushAnalyze: pads on
  connectCable --> connectElectrodes: cable on, pads off
  connectCable --> pushAnalyze: cable on, pads on
  connectElectrodes --> pushAnalyze: pads on
  pushAnalyze --> connectElectrodes: pads off
  pushAnalyze --> analyzing: ANALYZE
  analyzing --> motion: motion
  motion --> analyzing: motion stops or 10 s
  analyzing --> connectElectrodes: pads off
  analyzing --> shockAdvised: shockable 5.4 s
  analyzing --> noShockAdvised: not shockable 5.4 s
  shockAdvised --> chargeComplete: charge done
  chargeComplete --> charged: 1.0 s
  charged --> energyDelivered: SHOCK
  shockAdvised --> disarming: dial press or pads off
  chargeComplete --> disarming: dial press or pads off
  charged --> disarming: 60 s or dial press or pads off
  disarming --> pushAnalyze: 3 s
  energyDelivered --> cprStart: 2.8 s
  noShockAdvised --> cprStart: 2.3 s
  cprStart --> cprCountdown: 0.4 s
  cprCountdown --> pushAnalyze: countdown 0:00
  cprCountdown --> analyzing: ANALYZE
```

#### therapy.manual

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> energySelect: ENERGY SELECT
  energySelect --> idle: dial press or HOME or timeout
  idle --> charging: CHARGE cable ok pads on
  energySelect --> charging: CHARGE cable ok pads on
  idle --> connectElectrodes: CHARGE pads off
  idle --> connectCable: CHARGE cable fault
  connectElectrodes --> idle: pads on
  connectCable --> idle: cable on
  charging --> charged: charge done
  state charged {
    [*] --> ready
    ready --> syncArmed: SHOCK held, Sync on
    syncArmed --> ready: SHOCK released before QRS
  }
  charging --> disarming: disarm cause
  charged --> disarming: disarm cause or 60 s
  disarming --> idle: 2.8 s
  ready --> discharge: SHOCK, Sync off
  syncArmed --> syncDischarge: QRS sensed
  discharge --> energyDelivered: 0.3 s
  syncDischarge --> energyDelivered: 0.35 s
  energyDelivered --> idle: 2.5 s
```

| State | Entry | Exit | Source |
| --- | --- | --- | --- |
| `advisory.monitoring` | `msg+advisoryMonitoring` (while, status); channel 1 `II` (dashes until the ECG cable is attached); no panel | - | L15-AED-070, L15-AED-071 |
| `advisory.checkPatient` | `msg+checkPatientIfNoPulse` (while); `tone:tone-alert`; `log:Check patient` | `msg-checkPatientIfNoPulse` | L15-AED-072, 06 A38 |
| `aed.connectCable` | `screen:SC-020`; channel 1 `Paddles` dashed; no voice | - | L15-AED-011, 06 A01 |
| `aed.connectElectrodes` | `screen:SC-021`; `voice:voice-connect-electrodes`; `log:Connect electrodes`; `start:timer.voiceRepeat` 15 s | `stop:timer.voiceRepeat` | L15-AED-010, 06 A02, OQ-041 |
| `aed.pushAnalyze` | `screen:SC-022`; `voice:voice-push-analyze`; `led:analyze=flash(0.2 s/0.2 s)`; `start:timer.voiceRepeat` 20 s | `led:analyze=off`, `stop:timer.voiceRepeat` | L15-AED-012, 06 A03 |
| `aed.analyzing` | within 0.2 s `screen:SC-023`; `voice:voice-analyzing`; `led:analyze=lit`; `start:timer.analysis` 5.4 s; `log:Analysis`; `send:analysisStarted` is not an entry action (TH032 re-enters this state after motion without a new analysis): it is sent by `TH014`, `TH030`, `TH050`, `TH121` and the automatic analysis of `TH131` | - | L15-AED-013, 06 A10 |
| `aed.motion` | `screen:SC-024`; `voice:voice-motion`; `tone:tone-alert` (OQ-128); pause `timer.analysis`; `start:timer.motionMax` 10 s; `log:Motion` | `stop:timer.motionMax` | L15-AED-014, 06 A11 |
| `aed.shockAdvised` | `screen:SC-025`; `voice:voice-shock-advised`; `tone:tone-charging`; `led:analyze=off`; `start:timer.charge` (L15-MAN-012); `log:Shock advised`; `send:analysisDecided { shock }` | - | L15-AED-016, 06 A14 |
| `aed.chargeComplete` | `screen:SC-026`; `tone-stop:tone-charging`; `start:timer.chargeReady` 1.0 s | - | L15-AED-024, 06 A16 |
| `aed.charged` | `screen:SC-027`; `voice:voice-stand-clear-shock`, then `tone:tone-charged`; `led:shock=flash(0.57 s/0.47 s)`; `start:timer.autoDisarm` 60 s from charge complete | `tone-stop:tone-charged`, `led:shock=off` | L15-AED-017, 06 A17 |
| `aed.disarming` | `screen:SC-028`; `msg+disarming 3 s`; tones stop; `led:shock=off`; `log:Charge removed`; `start:timer.disarm` 3 s | `msg-disarming` | L15-AED-019, 06 A19 |
| `aed.energyDelivered` | discharge display (`SC-043`: dim 0.3 s, grey tiles 1.0 s, OQ-132), then `screen:SC-029` for 2.5 s; shock counter +1; `log:Shock X, NNNJ`; `send:defibrillate`; `raise:shock.delivered` | - | L15-AED-018, L15-AED-025, 06 A22 |
| `aed.noShockAdvised` | `screen:SC-030`; `voice:voice-no-shock-advised`; `led:analyze=off`; `log:No shock advised`; `send:analysisDecided { noShock }` | - | L15-AED-021, 06 A15 |
| `aed.cprStart` | `screen:SC-031`; `voice:voice-start-cpr`; `raise:metronome.start` (adult no airway, ratio 30:2); `msg+cprRatio` | - | L15-AED-020, 06 A23 |
| `aed.cprCountdown` | `screen:SC-032` (`SC-033` with initial CPR); countdown `m:ss` once per second | - | L15-AED-020, 06 A25 |
| `aed.pulseCheck` | `screen:SC-034` prompt (`Check for pulse`, `If no pulse, start CPR`, `If no pulse, push ANALYZE`); placement and duration OQ-049 | - | L15-AED-053, OQ-049 |
| `aed.manualConfirm` | `screen:SC-035`; `No` highlighted; AED timers keep running | - | L15-AED-062, 06 A30 |
| `aed.manualPasscode` | `screen:SC-036`; digits `0000`, active digit 1, `attempt = 1` | - | L15-AED-063, 06 A30 |
| `manual.idle` | no panel; energy tile shows the selected energy (`SC-010`) | - | L15-MAN-002, 07 M01 |
| `manual.energySelect` | `screen:SC-040`; `start:timer.menuTimeout` | `stop:timer.menuTimeout` | L15-MAN-004, 07 M02 |
| `manual.charging` | `screen:SC-041`; `tone:tone-charging`; `start:timer.charge`; bar from `0J` | `tone-stop:tone-charging` | L15-MAN-010, 07 M05 |
| `manual.charged` | `screen:SC-042`; `tone:tone-charged`; `led:shock=flash(0.57 s/0.47 s)`; `start:timer.autoDisarm` 60 s | `tone-stop:tone-charged`, `led:shock=off` | L15-MAN-014, 07 M10 |
| `manual.charged.syncArmed` | no visible change (panel, tone and LED continue) | - | L15-SYN-006, 08 S08 |
| `manual.disarming` | panel removed at once; tones stop; `led:shock=off`; `log:Charge removed`; `start:timer.disarmMsg` 0.4 s; `start:timer.disarm` 2.8 s | - | L15-MAN-020, 07 M12 |
| `manual.discharge` | `screen:SC-043` (whole screen dimmed 0.3 s, panel greyed, symbol faded); channel 1 cleared; shock counter +1; `send:defibrillate`; `raise:shock.delivered`; `log:Shock X, NNNJ`; `start:timer.discharge` 0.3 s | - | L15-MAN-021, L15-MAN-026, 07 M18 |
| `manual.syncDischarge` | `screen:SC-047` (blank, HR and SpO2 too) 0.35 s; Sync off unless sync after shock; `send:defibrillate { synchronized: true }`; `raise:shock.delivered`; `start:timer.syncBlank` | - | L15-SYN-008, L15-SYN-009, 08 S09 |
| `manual.energyDelivered` | `screen:SC-044`; battery tiles grey and energy tile empty for 1.0 s; HR dashes until the next update; `start:timer.delivered` 2.5 s | panel closes | L15-MAN-021, L15-MAN-027, 07 M19 |
| `manual.connectElectrodes` | `screen:SC-045`; no voice, no tone | - | L15-MAN-011, 07 M06 |
| `manual.connectCable` | `screen:SC-046`; `msg+cannotCharge` (while, from CHARGE only) | `msg-cannotCharge` | L15-MAN-017, 07 M07 |

Context: `mode`; `energyJ` (selected Manual energy, list of L15-MAN-001, default the pads default energy, or the manual energy protocol by shock number, L15-MAN-002); `aedEnergyJ = protocol[L]`; `L` and `afterShock` (L15-AED-031); `shockCount` (shown in the title from 1, L15-AED-025, L15-MAN-023); `syncOn`, `syncAfterShock` (setup, L15-SET-020); `storedJ` (derived from `timer.charge`, rounded down per frame, L15-MAN-012); `afterDisarm` (`idle | energySelect | connectCable | connectElectrodes | pacing`, OQ-179); `enteredFrom` (`start | advisory | manual`); `cprReason` (`afterShock | afterNoShock | initial | preShock`); `cprRemainingS`; `silentCharge`; `analysisRemainingMs`; `decision`; `manualAccessConfirmed` (`...Once`, OQ-183); `passcode { digits, active, attempt }`; `dialogReturn` (AED state to resume after a dialog); `pulsePrompt`; `stackCount`.

Timers (exact values; sources in the transition rows):

| Timer | Duration | Source |
| --- | --- | --- |
| `timer.analysis` | 5.4 s after the ANALYZE press; paused in `aed.motion` (OQ-127, OQ-128) | L15-AED-013 |
| `timer.motionMax` | 10 s from the motion prompt | L15-AED-014 |
| `timer.charge` | linear interpolation: 2 J 0.8 s, 20 J 1.1 s, 100 J 2.9 s, 200 J 5.7 s, 300 J 8.5 s, 360 J 10.0 s; times 1.3 with `bothBatteriesBelowReplace` | L15-MAN-012, L15-MAN-013 |
| `timer.chargeReady` | 1.0 s after charge complete (AED) | L15-AED-024 |
| `timer.autoDisarm` | 60 s after charge complete | L15-AED-019, L15-MAN-020 |
| `timer.disarm` | AED 3 s; Manual 2.8 s (message from 0.4 s for 2.4 s) | L15-AED-019, L15-MAN-020 |
| `timer.discharge` | 0.3 s | L15-MAN-021 |
| `timer.delivered` | 2.5 s | L15-MAN-021, L15-AED-018 |
| `timer.syncBlank` | 0.35 s | L15-SYN-008 |
| `timer.noShock` | 2.3 s | L15-AED-021 |
| `timer.cprStart` | 0.4 s (initial CPR first: 3 s) | L15-AED-020, L15-AED-050 |
| `timer.cprSecond` | 1 s, counts the CPR time (setup: 15, 30, 45, 60, 90, 120, 180 s or 30 min) | L15-AED-020, L15-SET-036..039 |
| `timer.voiceRepeat` | `Push ANALYZE` 20 s; `Connect electrodes` 15 s | L15-AED-012, OQ-041 |
| `timer.menuTimeout` | the menu timeout of the setup profile (energy dialog) | L15-MAN-006, L15-SCR-052 |

Transitions. `E` is the selected energy (Manual) or `protocol[L]` (AED).

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| TH001 | start | `start.manual` | manual access `manualDirect` | `manual.idle` | `set:energyJ` = pads default energy (or protocol); energy tile `200J`; channel 1 per setup; Sync off | L15-PWR-010, L15-MAN-002, 07 M01 |
| TH002 | start | `start.aed` | manual access `aed...`, channel 1 default `paddles`, not `cableOk` | `aed.connectCable` | `set:enteredFrom = start`; as entry | L15-PWR-010, 06 A01 |
| TH003 | start | `start.aed` | `cableOk`, pads off | `aed.connectElectrodes` | as entry | L15-PWR-010, 06 A02 |
| TH004 | start | `start.aed` | `cableOk`, pads on, initial CPR `off` or `analyzeFirst` | `aed.pushAnalyze` | as entry | L15-PWR-010, 06 A03, L15-AED-051 |
| TH005 | start | `start.aed` | `cableOk`, pads on, initial CPR `cprFirst` | `aed.cprStart` | `set:cprReason = initial`; `Start CPR` without timer for 3 s, `voice:voice-start-cpr`, `raise:metronome.start`; Connect electrodes first when the pads are off (OQ-049) | L15-AED-050, OQ-049 |
| TH006 | start | `start.advisory` | manual access `aed...`, channel 1 default is an ECG lead | `advisory.monitoring` | `set:enteredFrom = start` | L15-PWR-010, L15-AED-070 |
| TH010 | `advisory.monitoring` | `patient.updated` | `isShockable` (VF/VT surveillance, L15-AED-040/041) | `advisory.checkPatient` | as entry | L15-AED-072, 06 A38 |
| TH011 | `advisory.checkPatient` | `patient.updated` | not `isShockable` | `advisory.monitoring` | prompt removed | 06 A39 |
| TH012 | `advisory.*`, `manual.*` | `press.analyze` | not `cableOk` | `aed.connectCable` | `set:enteredFrom` = `advisory` or `manual`; from Manual: silent disarm (no `Disarming...`), Sync off (`syncOn = false`, `send:syncChanged { on: false }` when it was on), channel 1 to `Paddles` with `msg+switchingToPaddles 3 s` when it was a limb lead; `raise:disarm`; `raise:metronome.stop` (OQ-198); as entry | L15-AED-001, L15-AED-073, L15-SYN-010, 06 A40, 07 M27, 08 S16, OQ-044 |
| TH013 | `advisory.*`, `manual.*` | `press.analyze` | `cableOk`, pads off | `aed.connectElectrodes` | as TH012; as entry | L15-AED-001, 06 A40, 07 M27 |
| TH014 | `advisory.*`, `manual.*` | `press.analyze` | `cableOk`, pads on | `aed.analyzing` | as TH012; analysis starts at once (as TH030, including `send:analysisStarted`); the pacer is stopped when on (`PC25`) | L15-AED-001, 06 A10, A40, 07 M27 |
| TH020 | `aed.connectCable` | `patient.cableOn` | pads off | `aed.connectElectrodes` | as entry | 06 A04 |
| TH021 | `aed.connectCable` | `patient.cableOn` | pads on | `aed.pushAnalyze` | as entry | 06 A05 |
| TH022 | `aed.connectElectrodes` | `patient.padsOn` | - | `aed.pushAnalyze` | as entry | 06 A06 |
| TH023 | `aed.connectElectrodes` | `timer.voiceRepeat` | - | same | `voice:voice-connect-electrodes` | 06 A07, OQ-041 |
| TH024 | `aed.pushAnalyze` | `timer.voiceRepeat` | - | same | `voice:voice-push-analyze` | L15-AED-012 |
| TH025 | `aed.pushAnalyze` | `patient.padsOff` | - | `aed.connectElectrodes` | `led:analyze=off`; as entry | 06 A08 |
| TH026 | `aed.shockAdvised`, `aed.chargeComplete`, `aed.charged` | `patient.cableOff` | - | `aed.disarming` (`afterDisarm = connectCable`) | as A19 actions (tones stop, LED off, `Disarming...`, log); then TH049 | L15-AED-011, L15-AED-019, 06 A09 |
| TH027 | `aed.*` except the dialogs and charging states | `patient.cableOff` | - | `aed.connectCable` | analysis or motion: `log:Analysis stopped`; `raise:metronome.stop`; LEDs off; `screen:SC-020` | L15-AED-011, L15-AED-015, 06 A09 |
| TH028 | `aed.disarming` | `patient.padsOff`, `patient.cableOff` | - | same | only sets the next prompt (`afterDisarm`) | 06 A21, 06 control matrix |
| TH030 | `aed.pushAnalyze` | `press.analyze` | - | `aed.analyzing` | within 0.2 s `screen:SC-023`; `voice:voice-analyzing`; `led:analyze=lit`; channel 1 to `Paddles` with `msg+switchingToPaddles 3 s` (the spec names `Switching Primary to Paddles`) when it was a limb lead; `start:timer.analysis`; `log:Analysis`; `send:analysisStarted` | L15-AED-013, 06 A10 |
| TH031 | `aed.analyzing` | `patient.motionStart` | motion detection on | `aed.motion` | as entry | L15-AED-014, 06 A11 |
| TH032 | `aed.motion` | `patient.motionStop`, `timer.motionMax` | - | `aed.analyzing` | `screen:SC-023`; resume `timer.analysis` (OQ-128); after the 10 s motion is ignored until the decision | 06 A12 |
| TH033 | `aed.analyzing`, `aed.motion` | `patient.padsOff` | - | `aed.connectElectrodes` | `led:analyze=off`; `log:Analysis stopped`; as entry | L15-AED-015, 06 A13 |
| TH034 | `aed.analyzing` | `timer.analysis` | `isShockable` (or `server.forceDecision shock`) | `aed.shockAdvised` | `set:L = min(L+1, last)` when `afterShock`; `set:afterShock = false`; `aedEnergyJ = protocol[L]`; as entry (charge to `E`) | L15-AED-016, L15-AED-031, L15-AED-045, 06 A14 |
| TH035 | `aed.analyzing` | `timer.analysis` | not `isShockable` (or `server.forceDecision noShock`) | `aed.noShockAdvised` | `set:afterShock = false`; as entry; `start:timer.noShock` | L15-AED-021, L15-AED-031, 06 A15 |
| TH036 | `aed.shockAdvised` | `timer.charge` | - | `aed.chargeComplete` | line 1 `<E>J Available`, bar full; `tone-stop:tone-charging` | L15-AED-024, 06 A16 |
| TH037 | `aed.chargeComplete` | `timer.chargeReady` | - | `aed.charged` | as entry | L15-AED-017, 06 A17 |
| TH038 | `aed.shockAdvised`, `aed.chargeComplete`, `aed.charged` | `dial.press` | - | `aed.disarming` | as A19 actions; `afterDisarm` from the pads and cable state | L15-AED-019, 06 A18 |
| TH039 | `aed.charged` | `timer.autoDisarm` | - | `aed.disarming` | tones stop; `led:shock=off`; `log:Charge removed` | L15-AED-019, 06 A19 |
| TH040 | `aed.shockAdvised`, `aed.chargeComplete`, `aed.charged` | `patient.padsOff` | - | `aed.disarming` (`afterDisarm = connectElectrodes`) | as TH039 | L15-AED-019, 06 A20 |
| TH041 | `aed.disarming` | `timer.disarm` | - | `aed.pushAnalyze`, `aed.connectElectrodes` or `aed.connectCable` | `msg-disarming`; by `afterDisarm` and the pads and cable state | L15-AED-019, 06 A21 |
| TH042 | `aed.charged` | `press.shock` | not pre-shock CPR | `aed.energyDelivered` | `send:defibrillate { energyJ, synchronized: false, shockNumber }`; tones stop; `led:shock=off`; discharge display; `set:shockCount += 1`; `set:afterShock = true`; `log:Shock X, NNNJ` | L15-AED-018, L15-AED-025, L15-AED-031, 06 A22 |
| TH043 | `aed.energyDelivered` | `timer.delivered` | stacked shocks off, pulse check `never` | `aed.cprStart` | `set:cprReason = afterShock`; `set:cprRemainingS` = CPR time 1; as entry; `timer.cprStart` 0.4 s | L15-AED-020, 06 A23 |
| TH044 | `aed.noShockAdvised` | `timer.noShock` | pulse check `never` | `aed.cprStart` | `set:cprReason = afterNoShock`; CPR time 2; as TH043 | L15-AED-021, 06 A24 |
| TH045 | `aed.cprStart` | `timer.cprStart` | - | `aed.cprCountdown` | countdown `2:00` appears (OQ-129, OQ-182); `start:timer.cprSecond` | L15-AED-020, 06 A25 |
| TH046 | `aed.cprStart`, `aed.cprCountdown` | `press.cpr` | - | same | `raise:metronome.silenceToggle`; countdown and `msg+cprRatio` continue (OQ-145) | L15-AED-026, 06 A26 |
| TH047 | `aed.cprCountdown` | `timer.cprSecond` | remaining above 0 | same | decrement; round the end to the end of a compression cycle (`nextCompressionCycleEnd`, OQ-182) | L15-AED-020, L15-AED-023 |
| TH048 | `aed.cprCountdown` | countdown `0:00` | pads on | `aed.pushAnalyze` | `raise:metronome.stop`; `msg-cprRatio`; as entry | L15-AED-022, 06 A27 |
| TH049 | `aed.cprCountdown` | countdown `0:00` | pads off | `aed.connectElectrodes` | as TH048 | L15-AED-022, 06 A27 |
| TH050 | `aed.cprCountdown` | `press.analyze` | regular CPR interval (not pre-shock) | `aed.analyzing` | `raise:metronome.stop`; as TH030 (including `send:analysisStarted`) | L15-AED-022, 06 A28, OQ-046 |
| TH051 | `aed.*` (not the dialogs), `advisory.*` | `press.energyUp`, `press.energyDown`, `press.charge`, `press.pacer` | `manualAccessIs(direct)` or `...Once` already confirmed | `manual.idle` | disarm without display; `raise:metronome` unchanged; `set:energyJ` = pads default energy; Sync off; panel removed; `log:Manual mode`; the pressed key does nothing more (OQ-042, OQ-043) | L15-AED-060, L15-AED-061, L15-AED-065, L15-AED-066, L15-AED-067, 06 A29, 09 P04 |
| TH052 | same | same | `manualAccessIs(confirmed)` (`aedConfirmOnce` / `aedConfirmAlways`) | `aed.manualConfirm` | `set:dialogReturn` = current state; `screen:SC-035`; AED timers keep running | L15-AED-062, 06 A30 |
| TH053 | same | same | `manualAccessIs(passcode)` | `aed.manualPasscode` | `set:dialogReturn`; `screen:SC-036`; digits `0000`; `set:passcode.attempt = 1` | L15-AED-063, 06 A30 |
| TH054 | same | same | `manualAccessIs(restricted)` | same | `msg+manualModeDisabled 3 s`; `tone:tone-alert` | L15-AED-064, 06 A36 |
| TH055 | `aed.manualConfirm` | `dial.rotate` | - | same | move the highlight between `Yes` and `No` | L15-AED-062 |
| TH056 | `aed.manualConfirm` | `dial.press` | `Yes` highlighted | `manual.idle` | as TH051; `set:manualAccessConfirmed = true` | L15-AED-062, L15-AED-067, 06 A31 |
| TH057 | `aed.manualConfirm` | `dial.press` | `No` highlighted | `dialogReturn` | dialog closes, panel shown again | L15-AED-062, 06 A32 |
| TH058 | `aed.manualPasscode` | `dial.rotate` | - | same | change the active digit (0-9) | L15-AED-063 |
| TH059 | `aed.manualPasscode` | `dial.press` | not the last digit | same | accept the digit (shown as a dot), next digit active | L15-AED-063 |
| TH060 | `aed.manualPasscode` | `dial.press` (last digit) | code equals the profile passcode | `manual.idle` | as TH051; `set:manualAccessConfirmed = true` | L15-AED-063, 06 A33 |
| TH061 | `aed.manualPasscode` | `dial.press` (last digit) | wrong, `attempt` 1 or 2 | same | `screen:SC-037` (`Incorrect--Try again`); digits reset to `0000`; `attempt += 1` (OQ-146) | L15-AED-063, 06 A34 |
| TH062 | `aed.manualPasscode` | `dial.press` (last digit) | wrong, `attempt` 3 | `dialogReturn` | `msg+accessDenied 3 s`; dialog closes | L15-AED-063, 06 A35 |
| TH063 | `aed.*` entered from advisory monitoring | `press.lead` | - | `advisory.monitoring` | panel removed; charge disarmed, a silent charge included, and no state of the protocol kept; metronome per OQ-139 (OQ-180) | L15-AED-074, 06 A41, OQ-139, OQ-180 |
| TH070 | `manual.idle` | `press.energyUp`, `press.energyDown` | - | `manual.energySelect` | `screen:SC-040` with `<E> J`; energy unchanged (OQ-136) | L15-MAN-004, 07 M02 |
| TH071 | `manual.energySelect` | `press.energyUp`, `press.energyDown`, `dial.rotate` | not at the list end | same | energy one level up or down (no wrap); dialog value and energy tile; `start:timer.menuTimeout` | L15-MAN-003, 07 M03 |
| TH072 | `manual.energySelect` | `dial.press`, `press.home`, `timer.menuTimeout` | - | `manual.idle` | panel closes | L15-MAN-006, 07 M04 |
| TH073 | `manual.idle`, `manual.energySelect` | `press.charge` | `cableOk`, pads on, not `syncOn` | `manual.charging` | as entry; energy tile unchanged | L15-MAN-010, 07 M05 |
| TH074 | same | `press.charge` | `cableOk`, pads off | `manual.connectElectrodes` | as entry; no tone, no voice (OQ-061) | L15-MAN-011, 07 M06 |
| TH075 | same | `press.charge` | not `cableOk` | `manual.connectCable` | `msg+cannotCharge`; as entry | L15-MAN-017, 07 M07 |
| TH076 | `manual.connectElectrodes` | `patient.padsOn` | - | `manual.idle` | panel closes; no charge starts (OQ-134) | 07 M08 |
| TH077 | `manual.connectCable` | `patient.cableOn` | - | `manual.idle` | panel and `msg-cannotCharge` removed; energy tile drawn again (OQ-134, OQ-135) | 07 M09 |
| TH078 | `manual.charging` | `timer.charge` | - | `manual.charged` | `tone-stop:tone-charging`; as entry (`SC-042`, `tone-charged`, SHOCK LED, 60 s timer) | L15-MAN-014, 07 M10 |
| TH079 | `manual.charging`, `manual.charged` | `dial.press` | - | `manual.disarming` | as TH080 | L15-MAN-020, 07 M11 |
| TH080 | `manual.charged` | `timer.autoDisarm` | - | `manual.disarming` | panel removed at once; tones stop; `led:shock=off`; `log:Charge removed`; `start:timer.disarmMsg` 0.4 s | L15-MAN-020, 07 M12 |
| TH081 | `manual.charging`, `manual.charged` | `press.energyUp`, `press.energyDown` | - | `manual.disarming` (`afterDisarm = energySelect`) | as TH080; energy one level in the pressed direction; energy dialog opens with the new value (OQ-179) | L15-MAN-005, 07 M13 |
| TH082 | `manual.charging`, `manual.charged` | `patient.padsOff` | - | `manual.disarming` | as TH080 | L15-MAN-020, 07 M14 |
| TH083 | `manual.charging`, `manual.charged` | `patient.cableOff` | - | `manual.disarming` (`afterDisarm = connectCable`) | as TH080; after the message `Connect cable` without `Cannot Charge` | L15-MAN-020, 07 M15 |
| TH084 | `manual.charging`, `manual.charged` | `press.pacer` | - | `manual.disarming` (`afterDisarm = pacing`) | as TH080; then `PC04` | L15-MAN-016, L15-MAN-020, 07 M16, 09 P05 |
| TH085 | `manual.disarming` | `timer.disarmMsg` (0.4 s) | - | same | `msg+disarming 2.4 s` (row 2, not a panel) | L15-MAN-020, 07 M17 |
| TH086 | `manual.disarming` | `timer.disarm` (2.8 s) | - | `afterDisarm` (`manual.idle` by default) | `msg-disarming`; `energySelect`, `connectCable` or pacing as set | L15-MAN-020, 07 M17 |
| TH087 | `manual.disarming` | `press.energyUp`, `press.energyDown`, `press.charge` | - | as `manual.idle` | as TH070 or TH073..TH075 (OQ-179) | 07 control matrix, OQ-138, OQ-179 |
| TH088 | `manual.charged.ready` | `press.shock` | not `syncOn` | `manual.discharge` | as entry | L15-MAN-021, 07 M18 |
| TH089 | `manual.discharge` | `timer.discharge` | - | `manual.energyDelivered` | `screen:SC-044`; as entry | L15-MAN-021, 07 M19 |
| TH090 | `manual.energyDelivered` | `timer.delivered` | - | `manual.idle` | panel closes; energy tile shows the selected (or next protocol) energy; `set:afterShock = true`; Sync stays only with sync after shock | L15-MAN-021, L15-MAN-024, 07 M20, 08 S13 |
| TH091 | `manual.energyDelivered` | `press.energyUp`, `press.energyDown`, `press.charge` | - | as `manual.idle` | panel closes, then as TH070 or TH073..TH075 (OQ-138) | 07 control matrix, OQ-138 |
| TH092 | `manual.connectElectrodes`, `manual.connectCable` | `press.charge` | - | same | the same panel again (cause unchanged) | 07 control matrix |
| TH093 | `manual.connectElectrodes`, `manual.connectCable` | `press.energyUp`, `press.energyDown` | - | `manual.energySelect` | panel (and `msg-cannotCharge`) closes; energy dialog opens (OQ-134) | 07 control matrix, OQ-134 |
| TH094 | `manual.connectElectrodes` | `patient.cableOff` | - | `manual.connectCable` | `screen:SC-046` (without `Cannot Charge`) | 07 control matrix |
| TH095 | `manual.charging`, `manual.charged` | `press.charge` | - | same | ignored | L15-MAN-015 |
| TH096 | `manual.*` except `manual.charged` | `press.shock` | - | same | nothing happens | L15-MAN-022 |
| TH100 | `manual.*`, not `syncOn` | `press.sync` | not `pacerOn` | same, `syncOn` | `led:sync=lit`; `msg+syncMode` (while, status); `log:Sync on`; `send:syncChanged { on: true }`; markers from the next sensed QRS | L15-SYN-001, L15-SYN-011, 08 S01 |
| TH101 | `manual.*`, `syncOn` | `press.sync` | not `chargingOrCharged` | same, not `syncOn` | `led:sync=off`; `msg-syncMode`; `log:Sync off`; `send:syncChanged { on: false }` | L15-SYN-001, 08 S02 |
| TH102 | `manual.*`, not `syncOn` | `press.sync` | `pacerOn` | same | `tone:tone-alert`; `msg+pacingInProgress 3 s` | L15-SYN-002, 08 S03, 09 P24, OQ-070 |
| TH103 | `manual.*`, `syncOn` | `patient.qrs` | `ecgSourceOnChannel1`, amplitude above the sensing threshold | same | sense marker above the R peak; `led:sync=blink-off(100 ms)` | L15-SYN-003, 08 S04 |
| TH104 | `manual.idle`, `manual.energySelect` | `press.charge` | `syncOn`, `ecgSourceOnChannel1`, `cableOk`, pads on | `manual.charging` | as TH073; `msg+syncMode` stays | L15-SYN-005, 08 S05 |
| TH105 | `manual.idle`, `manual.energySelect` | `press.charge` | `syncOn`, no ECG source on channel 1 | same | `msg+cannotCharge` (lifetime OQ-134); no charge; no other message (OQ-181) | L15-SYN-004, 08 S06, OQ-181 |
| TH106 | `manual.charging`, `manual.charged` | `press.sync` | - | same, `syncOn` toggled | as TH100 or TH101 (including `send:syncChanged`); charge, panel and tones unchanged (OQ-140) | L15-SYN-013, 08 S07 |
| TH107 | `manual.charged.ready` | `press.shock` | `syncOn` | `manual.charged.syncArmed` | no visible change | L15-SYN-006, 08 S08 |
| TH108 | `manual.charged.syncArmed` | `patient.qrs` | SHOCK still held | `manual.syncDischarge` | delivery within 60 ms of the R peak; `send:defibrillate { synchronized: true }`; `tone-stop:tone-charged`; `led:shock=off`; screen blank; `syncOn` false and `led:sync=off`, `msg-syncMode`, `send:syncChanged { on: false }` unless sync after shock; shock counter +1; `log:Shock X, NNNJ` (sync) | L15-SYN-006, L15-SYN-008, L15-SYN-009, 08 S09 |
| TH109 | `manual.charged.syncArmed` | `release.shock` | no `patient.qrs` since the press | `manual.charged.ready` | nothing delivered; charge stays (OQ-141) | L15-SYN-006, 08 S10 |
| TH110 | `manual.charged.syncArmed` | no `patient.qrs` while SHOCK is held (VF) | - | same | nothing delivered; panel, tone and LEDs unchanged; no message; the 60 s disarm still runs | L15-SYN-007, 08 S11 |
| TH111 | `manual.syncDischarge` | `timer.syncBlank` | - | `manual.energyDelivered` | `screen:SC-044`; grey tiles 1.0 s | L15-SYN-008, 08 S12 |
| TH112 | `manual.charged.*`, `syncOn` | any disarm cause of L15-MAN-020 | - | `manual.disarming`, `syncOn` | as TH080; `msg+syncMode` stays (row 1 while `Disarming...` is shown) | L15-SYN-014, 08 S14 |
| TH113 | `manual.*`, `syncOn` | `press.pacer` | - | pacing, `syncOn` false | disarm when charging or charged (TH084); `led:sync=off`; `msg-syncMode`; `log:Sync off`; `send:syncChanged { on: false }`; then `PC01`..`PC03` | L15-SYN-012, 08 S15, 09 P28, OQ-071 |
| TH114 | `manual.*`, `syncOn` | `press.analyze` | - | AED mode | as TH012..TH014; `led:sync=off`; `msg-syncMode`; `send:syncChanged { on: false }` | L15-SYN-010, 08 S16, OQ-044 |
| TH115 | `aed.*`, `advisory.*` | `press.sync` | - | same | no effect | L15-AED-002, L15-SYN-010 |
| TH116 | `manual.idle`, `manual.energySelect` | `pacer.needsCable` (raised by `PC02`) | - | `manual.connectCable` | `screen:SC-046` without `msg+cannotCharge`; `tone:tone-alert` is played by `PC02` | L15-PAC-030, 09 P02 |

The setup-option flows of the AED protocol are specified only as far as the requirement texts go (OQ-048, OQ-049, OQ-050).

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| TH120 | `aed.cprStart` (initial) | `timer.cprStart` (3 s) | initial CPR `cprFirst` | `aed.cprCountdown` (initial) | countdown of the initial CPR time; bottom line `If you witnessed the arrest, push ANALYZE` (`SC-033`); metronome on | L15-AED-050 |
| TH121 | `aed.cprCountdown` (initial) | `press.analyze` | - | `aed.analyzing` | ends CPR early; as TH030 (including `send:analysisStarted`) | L15-AED-050 |
| TH122 | `aed.cprCountdown` (initial) | countdown `0:00` | - | `aed.pushAnalyze` | as TH048 | L15-AED-050 |
| TH123 | `aed.connectElectrodes` (initial CPR pending) | `patient.padsOn` | initial CPR `cprFirst` | `aed.cprStart` (initial) | as TH005 (OQ-049) | L15-AED-050, OQ-049 |
| TH124 | `aed.analyzing` | `timer.analysis` | initial CPR `analyzeFirst`, first analysis, not shockable | `aed.cprStart` (initial) | `Start CPR` with the initial CPR time; at its end `No shock advised` (`SC-030`), then `Push ANALYZE` | L15-AED-051 |
| TH125 | `aed.analyzing` | `timer.analysis` | initial CPR `analyzeFirst`, first analysis, shockable | `aed.cprStart` (initial, `silentCharge`) | `Start CPR` with countdown and `If you witnessed the arrest, push ANALYZE`; charge without `tone-charging` and bar, completing when the countdown ends (OQ-048) | L15-AED-051, OQ-048 |
| TH126 | `aed.cprCountdown` (initial, silent charge) | `press.analyze` | - | `aed.charged` | `voice:voice-shock-advised`, then the charged prompt (`SC-027`) | L15-AED-051 |
| TH127 | `aed.cprCountdown` (initial, silent charge) | countdown `0:00` | - | `aed.charged` | the charged prompt; shock prompt | L15-AED-051 |
| TH128 | `aed.analyzing` | `timer.analysis` | shockable, pre-shock CPR 15 or 30 s, first shock (second with initial CPR analyse first) | `aed.cprCountdown` (preShock) | `Start CPR` and countdown of the pre-shock time; silent charge; SHOCK has no effect | L15-AED-052 |
| TH129 | `aed.cprCountdown` (preShock) | countdown `0:00` | - | `aed.charged` | `voice:voice-shock-advised`; the charged prompt (`SC-027`) | L15-AED-052 |
| TH130 | `aed.energyDelivered`, `aed.noShockAdvised`, `aed.cprCountdown` | `timer.*`, countdown `0:00` | pulse check not `never` (rules of L15-AED-053) | `aed.pulseCheck` or the next state | prompt `If no pulse, start CPR`, `If no pulse, push ANALYZE` or `Check for pulse` (`SC-034`); order and timing OQ-049 | L15-AED-053, OQ-049 |
| TH131 | `aed.energyDelivered` | `timer.delivered` | stacked shocks on, fewer than 3 shocks in the stack | `aed.pushAnalyze` | next analysis follows without CPR; automatically when auto analyze applies (OQ-050): the analysis then starts without ANALYZE, as TH030 including `send:analysisStarted`; CPR after the third shock or after an NSA (OQ-049) | L15-AED-054, L15-AED-055, OQ-049, OQ-050 |

### pacer

Pacing exists only in Manual mode (L15-AED-060). Pacer `on` blocks power off (L15-PAC-021), SYNC (L15-SYN-002) and CPR (L15-PAC-033). The pacing dialog is `pacer.on.view.dialog`; the matrix state `pacing.menu` of 09 is `pacer.on.view.line` while the `ui` region has a menu open.

```mermaid
stateDiagram-v2
  [*] --> off
  off --> on: PACER
  state on {
    [*] --> view
    state view {
      [*] --> dialog
      dialog --> line: timeout 30 s, HOME, dial press, SIZE
      line --> dialog: RATE or CURRENT
      dialog --> noElectrodes: pads off or cable off
      line --> noElectrodes: pads off or cable off
      noElectrodes --> line: pads on
    }
    --
    state pause {
      [*] --> running
      running --> paused: PAUSE pressed
      paused --> running: PAUSE released
    }
    --
    state mode {
      [*] --> demandOrSetting
      demandOrSetting --> nonDemand: ECG source lost
      nonDemand --> demandOrSetting: ECG source sensed
    }
  }
  on --> off: PACER
  on --> off: CHARGE
  on --> off: ANALYZE
```

| State | Entry | Exit | Source |
| --- | --- | --- | --- |
| `off` | `led:pacer=off`; no dialog, no pacer line | - | L15-CTL-020, L15-PAC-019 |
| `on.view.dialog` | `screen:SC-050` (label `Rate`), `SC-051` (`Current`), `SC-052` (paused); header `<mode> <rate> PPM <current> mA`; `start:timer.dialogTimeout` 30 s | `stop:timer.dialogTimeout` | L15-PAC-026, L15-PAC-027, 09 P01 |
| `on.view.line` | `screen:SC-053` pacer line `msg+pacerLine` (status); dialog closed | - | L15-PAC-028, 09 P11 |
| `on.view.noElectrodes` | `screen:SC-045` (pads, cause `pads`) or `SC-046` without `Cannot Charge` (cause `cable`); `set:currentMa = 0`; `msg+pacingStopped` (while); `tone:tone-priority3`; `start:timer.alarmRepeat` 30 s | panel closes (`timer.alarmRepeat` keeps running while the current is 0, `PC28`) | L15-PAC-020, L15-PAC-011, 09 P22, P27 |
| `on.pause.running` | effective rate = set rate | - | L15-PAC-018 |
| `on.pause.paused` | effective rate = set rate / 4 (no rounding, OQ-169); rate field `Paused <n> PPM`; `log:Pacing X Paused`; the device still reports the set rate with `paused: true` | restore the set rate and the field | L15-PAC-018, 09 P13 |
| `on.mode.setting` | effective mode = `modeSetting` (`Demand` or `Non-Demand`) | - | L15-PAC-003 |
| `on.mode.nonDemand` | effective mode `Non-Demand` without changing the setting; `msg+<lead-off message>` second row (OQ-148) | mode field returns to the setting; second message removed | L15-PAC-015, 09 P15 |

Context: `rateBpm` (40-170, setup 60); `currentMa` (0-200, setup 0); `modeSetting` (`demand | nonDemand`, setup and `Options / Pacing`); `dialogLabel` (`rate | current`); `paused`; `effectiveMode`; `lastChangeAt` (for `Pacing X Set`); `escapeIntervalMs` (`60 000 / effective rate`). `pacingChanged { on, rateBpm, currentMa, mode, paused }` is sent on every change of these values; `rateBpm` is always the set rate, also during PAUSE, where `paused: true` marks PAUSE and the server derives the effective rate (set rate / 4, L15-PAC-016). The device draws a captured complex at a pulse only while the snapshot's `flags.pacingCaptured` is true, otherwise the pace marker without capture (L15-PAC-016). The pacer line and dialog header are the three fields mode, rate and current (L15-PAC-028).

Timers: `timer.pulse` (60 / effective rate s, only with current above 0); PACER LED dark 80 ms per pulse; pulse width 20 ms (not drawn); `timer.dialogTimeout` 30 s (fixed, L15-SCR-052); `timer.leadLost` 0.6 s; `timer.alarmRepeat` 30 s (from pads off while the current is 0, `PC28`); `timer.pacingSet` 10 s; `timer.sizeSwap` 0.2 s (SIZE press to dialog gone); messages `Switching Primary to Lead II` 3 s and `Pacing in Progress` 3 s (L15-MSG-002).

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| PC01 | `off` | `press.pacer` | Manual state, `cableOk`, pads on | `on.view.dialog` (rate) | `led:pacer=lit`; `screen:SC-050` header `Demand 60 PPM 0 mA`, value `60 PPM`; sense markers from the next `patient.qrs`; channel 1 `Paddles` becomes `II` with `msg+switchingToLeadII 3 s` (`raise:ecg.leadII`); no ECG leads attached: `msg+connectEcgLeads` and effective mode `Non-Demand` (OQ-186); `send:pacingChanged`; the energy dialog or CPR menu closes | L15-PAC-010, L15-PAC-012, 09 P01 |
| PC02 | `off` | `press.pacer` | Manual state, not `cableOk` | `off` | `led:pacer=off`; `tone:tone-alert`; `raise:pacer.needsCable` (`TH116`) | L15-PAC-030, 09 P02 |
| PC03 | `off` | `press.pacer` | Manual state, `cableOk`, pads off | `on.view.noElectrodes` (cause `pads`) | as PC01 for LED, mode and channel; `screen:SC-045` instead of the dialog; `tone:tone-alert`; current 0 (CURRENT up has no effect until the pads are on); `send:pacingChanged` | L15-PAC-011, 09 P03, OQ-159 |
| PC04 | `off` | `pacing.start` (raised by `TH084`, `TH113`) | - | as PC01, PC02 or PC03 | by the cable and pads state | L15-MAN-016, 09 P05, P28 |
| PC05 | `on.view.dialog` | `press.rateUp`, `press.rateDown` | - | same | label `Rate`; rate +-10 clamped 40..170; header centre and value box in the same frame; next pulse at the new rate; `log:Pacing X Changed`; `start:timer.pacingSet`; `send:pacingChanged` | L15-PAC-002, L15-PAC-027, 09 P06 |
| PC06 | `on.view.dialog` (label `Current`) | `press.currentUp`, `press.currentDown` | - | same | current +-10 clamped 0..200 (up has no effect while the pads are off, L15-PAC-011); header right field and value box in the same frame; `log:Pacing X Started` when raised from 0 mA, else `Pacing X Changed`; `send:pacingChanged`; `stop:timer.alarmRepeat` when the current rises above 0 | L15-PAC-002, L15-PAC-025, 09 P07 |
| PC07 | `on.view.dialog` (label `Rate`) | `press.currentUp`, `press.currentDown` | - | `on.view.dialog` (current) | label `Current`, value box `<n> mA`; the first press does not step (OQ-152) | L15-PAC-027, 09 P08, OQ-152 |
| PC08 | `on.view.dialog` | `dial.rotate` | - | same | shown value +-5 per detent, clamped; as PC05 or PC06 for log and send; `start:timer.dialogTimeout` | L15-PAC-002, 09 P09 |
| PC09 | `on.view.dialog` | `press.size` | - | `on.view.line` | dialog removed within 0.2 s; `raise:ui.open size`; pacer line in the lower row | L15-PAC-031, 09 P10 |
| PC10 | `on.view.dialog` | `timer.dialogTimeout` (30 s), `press.home`, `dial.press`, `press.options`, `press.event`, `press.lead`, `press.size`, `press.twelveLead` | - | `on.view.line` | dialog closes; pacer line stays; the pressed key's menu then opens: OPTIONS the `options` menu (`UI07`), EVENT the `Not Implemented` panel (`EV01`, L15-OPT-008), LEAD the `lead` menu (`EC01`), SIZE the `size` menu (`PC09`); 12-LEAD closes the dialog and then starts the 12-lead as on the pacer line (X16); HOME and a dial press open no menu | L15-PAC-027, 09 P11, OQ-150 |
| PC11 | `on.view.line` | `press.rateUp`, `press.rateDown`, `press.currentUp`, `press.currentDown` | also with a menu open (the menu closes) | `on.view.dialog` | dialog opens on the pressed parameter at its current value; the key does not step (OQ-152); `raise:menu.close` | L15-CTL-021, L15-CTL-022, 09 P12, OQ-152 |
| PC12 | `on.pause.running` | `press.pause` | pacer on | `on.pause.paused` | effective rate = rate / 4; field `Paused <n> PPM`; `send:pacingChanged { paused: true }` (with the set rate); `log:Pacing X Paused` | L15-PAC-018, 09 P13 |
| PC13 | `on.pause.paused` | `release.pause` | - | `on.pause.running` | set rate at once; field `<n> PPM`; `send:pacingChanged { paused: false }` | L15-PAC-018, 09 P14 |
| PC14 | `on.mode.setting` | `patient.leadOff` or `ecg.sourceLost` of channel 1 | `modeSetting` is `demand` | `on.mode.nonDemand` | within 0.6 s: mode field `Non-Demand`; pacer line to the upper row and a second message in the lower row (`<label> Leads Off`, OQ-148); HR header `PR (SpO2)` (`EC09`); channel 1 dashed; pulses continue regardless of rhythm; `send:pacingChanged` | L15-PAC-015, 09 P15 |
| PC15 | `on.mode.nonDemand` | `ecg.sourceSensed` | - | `on.mode.setting` | mode field back to the setting; second message removed; HR from the ECG; `send:pacingChanged` | L15-PAC-015, 09 P16 |
| PC16 | `on` (current above 0) | `timer.pulse` | demand with no `patient.qrs` in the escape interval, or non-demand | same | pace marker on channel 1 (about 40 px); `led:pacer=blink-off(80 ms)`; capture is decided by the server (`PacingResponse`): the complex is drawn captured (wide QRS with T wave) only while the snapshot's `flags.pacingCaptured` is true, otherwise the pace marker stays without capture; restart `timer.pulse` | L15-PAC-013, L15-PAC-014, L15-PAC-016, 09 P17 |
| PC17 | `on` (demand) | `patient.qrs` | within the escape interval | same | pulse inhibited; sense marker only (about 8 px bar, white-green); restart the escape interval | L15-PAC-014, L15-PAC-029, 09 P18 |
| PC18 | `on.*` | `press.pacer` | - | `off` | `led:pacer=off`; dialog and pacer line removed; `log:Pacing X Stopped`; `send:pacingChanged { on: false }` (OQ-151); `stop:timer.alarmRepeat` | L15-PAC-019, 09 P19 |
| PC19 | `on.*` | `press.charge` | - | `off` | pacer line and LED off at the press; `msg+pacingStopped` (centred, yellow); HR number returns within about 1 s; `log:Pacing X Stopped`; `send:pacingChanged { on: false }`; then `TH073`..`TH075` (also when the charge is refused, OQ-159); `stop:timer.alarmRepeat` | L15-PAC-022, L15-MAN-016, 09 P20 |
| PC20 | `on.*` | `press.on`, `timer.onHold` | - | same | `tone:tone-alert`; `msg+pacingInProgress 3 s`; the device stays on | L15-PAC-021, L15-PWR-003, 09 P21 |
| PC21 | `on.*` except `noElectrodes` | `patient.padsOff` | - | `on.view.noElectrodes` (cause `pads`) | `set:currentMa = 0`, rate kept; `msg+pacingStopped`; `screen:SC-045`; `tone:tone-priority3` (OQ-153); `start:timer.alarmRepeat` 30 s (the sequence repeats from pads off while the current is 0, `PC28`); `send:pacingChanged` | L15-PAC-020, 09 P22 |
| PC22 | `on.view.noElectrodes` (cause `pads`) | `patient.padsOn` | - | `on.view.line` | `tone-stop:tone-priority3` (silences only the sequence that is playing; `timer.alarmRepeat` keeps running while the current is 0); panel closes; current stays 0 until raised | L15-PAC-020, 09 P23 |
| PC23 | `on.*` | `press.sync` | - | same | refused: `tone:tone-alert`; `msg+pacingInProgress 3 s` | L15-SYN-002, 09 P24, 08 S03 |
| PC24 | `on.*` | `press.cpr` | - | same | refused: `tone:tone-alert`; `msg+pacingInProgress 3 s`; metronome unchanged | L15-PAC-033, 09 P25, OQ-162 |
| PC25 | `on.*` | `press.analyze` | - | `off` | pacing stops (`msg+pacingStopped`); `send:pacingChanged { on: false }`; then `TH012`..`TH014`; `stop:timer.alarmRepeat` | L15-AED-001, 09 P26, OQ-171 |
| PC26 | `on.*` except `noElectrodes` | `patient.cableOff` | - | `on.view.noElectrodes` (cause `cable`) | as PC21 with `screen:SC-046` without `Cannot Charge` | L15-PAC-020, 09 P27, OQ-171 |
| PC27 | `on.view.noElectrodes` (cause `cable`) | `patient.cableOn` | - | `on.view.line` | as PC22 | 09 P27, OQ-171 |
| PC28 | `on.*` | `timer.alarmRepeat` | `currentMa` is 0, the pads on or off again | same | `tone:tone-priority3` again; `start:timer.alarmRepeat` 30 s: the sequence repeats every 30 s from pads off while the current is 0, whether the pads are on or off again; it stops (`stop:timer.alarmRepeat`) when the current is above 0 (`PC06`) or the pacer is off (`PC18`, `PC19`, `PC25`) | L15-PAC-020, 09 P23 |
| PC29 | `on.*` | `timer.pacingSet` (10 s without change) | current above 0 | same | `log:Pacing X Set` | L15-PAC-025 |
| PC30 | `off`, `on.*` | `options.pacing.mode` (menu row `UI36`) | - | same | **Backlog** (not in 1.0, docs/ideas.md): `set:modeSetting`; effective mode follows unless in `on.mode.nonDemand`; `send:pacingChanged` when on | L15-PAC-003, L15-OPT-002, L15-SET-062 |
| PC31 | `on.view.dialog` | `press.print` | - | same | PRINT has no effect and the dialog stays open (the other states: `PR01` opens the `Not Implemented` panel, L15-OPT-008) | L15-PAC-027, L15-CTL-043, L15-OPT-008 |
| PC32 | `on.*` | `press.lead` | - | same | the lead menu opens, `Paddles` is not selectable (`EC03`, `EC04`); an open pacing dialog gives way to the menu as for SIZE (`PC10`, OQ-150) | L15-PAC-032, OQ-161 |
| PC33 | `on.*` | `press.energyUp`, `press.energyDown` | - | same | the energy dialog opens and pacing continues (`TH070`) | 09 control matrix, OQ-171 |

### metronome

The metronome is orthogonal to the therapy states. It runs in Manual mode (started by CPR) and in AED mode (started by the CPR interval); `silenced` exists only in AED mode. It exposes `isRunning` (used by the deferred alarms) and `nextCompressionCycleEnd` (used by `TH047`).

```mermaid
stateDiagram-v2
  [*] --> off
  off --> running: CPR (Manual) or CPR interval (AED)
  state running {
    [*] --> compressions
    compressions --> ventilations: count reaches C
    ventilations --> compressions: pause ends
  }
  running --> off: Stop Metronome, interval end, power off
  state silencedFlag <<choice>>
  running --> silenced: CPR (AED)
  silenced --> running: CPR (AED)
```

| State | Entry | Exit | Source |
| --- | --- | --- | --- |
| `off` | `led:cpr=off`; `msg-cprRatio` | - | L15-CPR-012, L15-CPR-013 |
| `running.compressions` | `start:timer.tock` 600 ms; count 0; first tock with the first message `msg+cprRatio` (`CPR: <setting> <ratio>`); `led:cpr=lit` | - | L15-CPR-001, L15-CPR-012, L15-CPR-013 |
| `running.ventilations` | `voice:voice-ventilate` (`Three, two, one, ventilate, ventilate.`, one `ventilate` per ventilation); no tocks; no-airway ratios only | - | L15-CPR-003, OQ-060 |
| `silenced` | tocks and ventilation voice stop; `led:cpr=off`; countdown and `msg+cprRatio` continue | tocks resume, `led:cpr=lit` | L15-AED-026, OQ-145 |

Context: `setting` (`adultNoAirway | adultAirway | youthNoAirway | youthAirway`, default adult no airway), `ratio` (`C:V` from the setup profile: 30:2, 10:1, 15:2, 10:1), `compressionCount`, `silenced`. Timers: `timer.tock` 600 ms (100 per minute); `timer.ventilation` 2 s per ventilation with no-airway ratios, compressions pause; airway ratios: the voice follows every `C`-th compression without a pause (OQ-060). The action `cprMetronome { on, ratio }` is sent on start, stop and ratio change.

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| ME01 | `off` | `press.cpr` | Manual state, `pacerOn` false, the four ratios not all equal | `running.compressions` | starts at once with `Adult - No Airway`; `led:cpr=lit`; `msg+cprRatio`; `send:cprMetronome { on: true, ratio: "30:2" }`; `log:Metronome on`; `raise:ui.open cpr` (`SC-073`, active entry highlighted) | L15-CPR-004, L15-CPR-012, 07 M21 |
| ME02 | `off` | `press.cpr` | Manual state, `pacerOn` false, all four ratios equal | `running.compressions` | as ME01 without the menu (the key only toggles the metronome) | L15-CPR-005 |
| ME03 | `running.*` | `press.cpr` | Manual state, menu closed, all four ratios not equal | same | `raise:ui.open cpr` with the active entry highlighted | L15-CPR-011, 07 M26, OQ-137 |
| ME04 | `running.*` | `press.cpr` | Manual state, all four ratios equal | `off` | as ME07 | L15-CPR-005 |
| ME05 | `running.*` | `cpr.select { setting }` (menu row `UI16`) | age-airway entry | same | ratio changes; `msg+cprRatio`; `send:cprMetronome { on: true, ratio }`; `log:Age-airway changed` | L15-CPR-004, L15-CPR-009, 07 M23 |
| ME06 | `running.*` | `cpr.select` (menu row `UI17`) | `Stop Metronome` | `off` | as ME07 | L15-CPR-004, 07 M24 |
| ME07 | `running.*`, `silenced` | `metronome.stop` | raised by `TH027`, `TH048`..`TH050`, `TOP11` | `off` | tocks stop; `led:cpr=off`; `msg-cprRatio`; `send:cprMetronome { on: false }`; `log:Metronome off` | L15-CPR-009, L15-AED-022, 06 A09, A27 |
| ME08 | `off` | `metronome.start` | raised by `aed.cprStart` or the initial CPR prompt | `running.compressions` | adult no airway 30:2 (the ratio cannot be changed in AED mode); `msg+cprRatio`; `send:cprMetronome { on: true, ratio: "30:2" }`; `log:Metronome on` | L15-CPR-006, L15-AED-020, 06 A23 |
| ME09 | `running.*`, `silenced` | `metronome.silenceToggle` (raised by `TH046`) | AED mode, during a CPR interval | `silenced` or `running.*` | silence: tocks and voice stop, `led:cpr=off`; resume: tocks and voice resume, `led:cpr=lit`; countdown and message continue | L15-AED-026, L15-CPR-006, 06 A26 |
| ME10 | `running.compressions` | `timer.tock` | count below `C`, not silenced | same | `tone:tone-metronome-tock`; `compressionCount += 1`; restart `timer.tock` | L15-CPR-001 |
| ME11 | `running.compressions` | `timer.tock` | count reaches `C` | `running.ventilations` (no airway) or same (airway) | `voice:voice-ventilate` over the last three tocks (OQ-060); `compressionCount = 0`; no-airway ratios pause the compressions | L15-CPR-003, OQ-060 |
| ME12 | `running.ventilations` | `timer.ventilation` (2 s per ventilation) | - | `running.compressions` | tocks resume | L15-CPR-003, OQ-060 |
| ME13 | `off` | `press.cpr` | AED state outside a CPR interval, or `advisory.*` | same | no effect | L15-AED-026, L15-CPR-006, L15-AED-076 |
| ME14 | `off`, `running.*` | `press.cpr` | `pacerOn` | same | refused (`PC24`) | L15-PAC-033 |
| ME15 | `off` | `press.cpr` | setup `Metronome` is off | same | no effect (OQ-184) | L15-SET-050, OQ-184 |

### ecg

The region owns channel 1: its source (lead), size, signal status, the heart rate source and the QRS stream. Menus (`Lead`, `Size`, HR area) are opened and closed by the `ui` region; the key logic below acts on the lead and size selection.

```mermaid
stateDiagram-v2
  state source {
    [*] --> configured
    configured --> paddles: LEAD
    paddles --> limb: LEAD
    limb --> paddles: LEAD
  }
  --
  state signal {
    [*] --> ok
    ok --> electrodesOff: electrode off
    ok --> paddlesOff: Paddles and pads off
    ok --> noLeads: limb lead and no ECG cable
    electrodesOff --> ok: electrode on
    paddlesOff --> ok: pads on
    noLeads --> ok: ECG cable on
  }
  --
  state hr {
    [*] --> ecg
    ecg --> prSpo2: ECG lost
    prSpo2 --> prNibp: no SpO2 rate
    prNibp --> none: no NIBP pulse
    prSpo2 --> ecg: ECG back
    prNibp --> ecg: ECG back
    none --> ecg: ECG back
  }
```

| State | Entry | Exit | Source |
| --- | --- | --- | --- |
| `source.paddles` | label `Paddles x<size>`; channel 1 from the therapy electrodes | - | L15-ECG-001, L15-ECG-014 |
| `source.limb` | label `<lead> x<size>` (`II x1.0`); channel 1 from the limb electrodes of the lead | - | L15-ECG-001, L15-ECG-014 |
| `signal.ok` | trace drawn from the sweep position; no lead message | - | L15-ECG-004 |
| `signal.electrodesOff` | within 0.6 s channel 1 dashed; `msg+leadOff { label }` (`RA`, `LA`, `LL`, `V1`) or `msg+ecgLeadsOff` for several electrodes (lower row); `raise:ecg.sourceLost` | message removed; `raise:ecg.sourceSensed` | L15-ECG-005, 09 P15 |
| `signal.paddlesOff` | channel 1 dashed; `msg+paddlesLeadsOff` (while); HR `---` or the next source | message removed | L15-ECG-004 |
| `signal.noLeads` | channel 1 dashed; `msg+connectEcgLeads` (while) | message removed | L15-ECG-006 |
| `hr.ecg` | HR header `HR`, green; value per L15-SCR-039 | - | L15-ECG-013, L15-SCR-031 |
| `hr.prSpo2` | header `PR (SpO2)`; value of the SpO2 pulse rate in grey (SpO2 colour with a heart symbol while the pleth is in a channel) | - | L15-ECG-013, L15-SPO-007 |
| `hr.prNibp` | `screen:SC-112`: header `PR (NIBP)`; value of the NIBP pulse | - | L15-ECG-013, L15-SCR-033 |
| `hr.none` | header `HR`; value `---` | - | L15-ECG-013 |

Context: `ch1Source` (`Paddles`, `I`, `II`, `III`, `aVR`, `aVL`, `aVF`, `V1`-`V6`; start lead from L15-SET-070 at every power on); `sizeIdx` (`x0.25`, `x0.5`, `x1.0` default, `x1.5`, `x2.0`, `x2.5`, `x3.0`, `x4.0`); `leadList` (by the connected cable, L15-ECG-012); `electrodesOff` (set of electrode names); `qrsVolume` (0-10, default 0, reset at every power on, L15-ECG-008); `hrValue`; `hrDashes` (pacing with current above 0, or outside 20-300 bpm, L15-SCR-032); `firstHrAt`.

Timers: `timer.leadLost` 0.6 s (electrode off to dashed trace and message); `timer.hrFirst` (HR appears 2-4 s after a valid ECG starts, 3 s, OQ-177); `timer.hrUpdate` 2 s or every beat, whichever is shorter (L15-SCR-039); `timer.traceStart` 0.4 s (trace of a new lead starts at the sweep position after the LEAD press); `timer.menuOpen` 0.1 s (label changes first, the menu opens 0.1 s later).

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| EC01 | `source.limb` | `press.lead` | lead menu closed, `pacerOn` false | `source.paddles` | `set:ch1Source = Paddles`; label `Paddles x<size>` in the same frame; after 0.1 s `raise:ui.open lead` (`SC-070`, new lead highlighted); trace of the new source from the sweep position after 0.4 s | L15-ECG-002, L15-ECG-014, L15-CTL-007 |
| EC02 | `source.paddles` | `press.lead` | lead menu closed | `source.limb` (`II`) | `set:ch1Source = II`; as EC01 | L15-ECG-002, L15-ECG-014 |
| EC03 | `source.limb` | `press.lead` | lead menu closed, `pacerOn` | same | the source does not change; `raise:ui.open lead` with the current lead highlighted; `Paddles` is not selectable (OQ-161) | L15-PAC-032, OQ-161 |
| EC04 | `source.*` | `press.lead` | lead menu open | next lead of `leadList` | highlight moves one entry down and selects it; the last entry stays (no wrap, OQ-155); with the pacer on `Paddles` is skipped; label in the same frame; `start:timer.menuTimeout` | L15-ECG-002, L15-ECG-012, OQ-155 |
| EC05 | `source.*` | `dial.rotate` | lead menu open | previous or next lead | highlight moves one entry in the rotation direction and selects it; no wrap; `Paddles` skipped while pacing; `start:timer.menuTimeout` | L15-ECG-002, L15-CTL-051 |
| EC06 | `source.*` | `lead.select { entry: "II, ---, CO2" }` (`dial.press` on it) | lead menu open | `source.limb` (`II`) | channel 1 `II`, channel 2 none, channel 3 CO2 waveform (OQ-154); `raise:ui.menu.close` | L15-ECG-012, OQ-154 |
| EC07 | `source.*` | `press.size` | size menu closed | same | `raise:ui.open size` (`SC-071`, current size highlighted); the size does not change; `start:timer.menuTimeout`; a pacing dialog gives way to the menu (`PC09`) | L15-ECG-003, L15-CTL-008, L15-PAC-031 |
| EC08 | `source.*` | `press.size` | size menu open | same | `sizeIdx += 1` (next larger, no wrap); applies to newly drawn trace at once; label `<lead> x<size>`; sense markers follow the size (OQ-163); `start:timer.menuTimeout` | L15-ECG-003, L15-ECG-014, OQ-163 |
| EC09 | `source.*` | `dial.rotate` | size menu open | same | `sizeIdx` +-1, clamped; as EC08 | L15-ECG-003 |
| EC10 | `signal.ok` | `patient.leadOff { electrodes }` | `source.limb`, the lead uses an electrode of the set | `signal.electrodesOff` | after 0.6 s trace dashed; messages per entry; `raise:ecg.sourceLost`; the first deflection at the removal is drawn; tone is deferred (OQ-153) | L15-ECG-005, 09 P15 |
| EC11 | `signal.electrodesOff` | `patient.leadOn`, or `lead.select` of a lead whose wires are on | - | `signal.ok` | message removed; trace resumes at the sweep position; `raise:ecg.sourceSensed`; HR within 2-4 s (`timer.hrFirst`) | L15-ECG-005, L15-ECG-013, 09 P16 |
| EC12 | `signal.ok`, `signal.noLeads` | `patient.padsOff`, `lead.select Paddles` | `source.paddles`, not `padsOn` | `signal.paddlesOff` | channel 1 dashed from the sweep position; `msg+paddlesLeadsOff` (not `Connect electrodes`); `raise:ecg.sourceLost`; HR per EC20..EC23 | L15-ECG-004, L15-SCR-037 |
| EC13 | `signal.paddlesOff` | `patient.padsOn` | - | `signal.ok` | message removed; trace resumes; `raise:ecg.sourceSensed` | L15-ECG-004 |
| EC14 | `signal.ok` | `patient.ecgCableOff` | `source.limb`, no ECG cable and no electrodes at all | `signal.noLeads` | `msg+connectEcgLeads` (lower row, while); channel 1 dashed; `raise:ecg.sourceLost` | L15-ECG-006 |
| EC15 | `signal.noLeads` | `patient.ecgCableOn` | - | `signal.ok` | message removed; `raise:ecg.sourceSensed` | L15-ECG-006 |
| EC16 | `source.*` | `ecg.setPaddles` (raised by `TH012`, `TH030`, AED entry) | `source.limb` | `source.paddles` | `set:ch1Source = Paddles`; `msg+switchingToPaddles 3 s`; the trace of the pads starts at the sweep position | L15-AED-013, L15-AED-073, 06 A10 |
| EC17 | `source.paddles` | `ecg.leadII` (raised by `PC01`, `PC03`) | - | `source.limb` (`II`) | `set:ch1Source = II`; label `II x<size>`; `msg+switchingToLeadII 3 s`; with no ECG cable: `signal.noLeads` and `msg+connectEcgLeads` (OQ-186) | L15-PAC-012, 09 P01, OQ-186 |
| EC18 | `hr.*` | `patient.qrs` | `signal.ok` | same | heart symbol beat; `tone:tone-qrs` when `qrsVolume` above 0; `raise:sync.qrs` (SYNC LED and markers, `TH100`..); pacer sense (`PC17`); weighted average of the last 8 s for HR | L15-ECG-007, L15-ECG-008, L15-SCR-039 |
| EC19 | `hr.*` | `ui.qrsVolume { n }` (HR area menu row `QRS Volume`) | - | same | `set:qrsVolume = n` (0-10); a bar of 11 steps | L15-ECG-008 |
| EC20 | `hr.prSpo2`, `hr.prNibp`, `hr.none` | `ecg.sourceSensed` (valid ECG) | - | `hr.ecg` | `screen:SC-110`; header `HR`; value after `timer.hrFirst`; the grey area colour returns to green | L15-ECG-013, L15-SCR-031 |
| EC21 | `hr.ecg`, `hr.prNibp`, `hr.none` | `ecg.sourceLost`, `spo2.pulseChanged` | SpO2 gives a pulse rate | `hr.prSpo2` | `screen:SC-111`: header `PR (SpO2)` within 0.6 s; value of the SpO2 sensor; when the pacer is on `PC14` also runs | L15-ECG-013, L15-SCR-033, 09 P15 |
| EC22 | `hr.ecg`, `hr.none` | `ecg.sourceLost`, `nibp.pulseChanged` | SpO2 gives no pulse rate, NIBP pulse available | `hr.prNibp` | `screen:SC-112`: header `PR (NIBP)`; value of the NIBP pulse | L15-ECG-013, L15-SCR-033 |
| EC23 | `hr.ecg`, `hr.prSpo2`, `hr.prNibp` | `ecg.sourceLost`, `spo2.pulseLost`, `nibp.pulseLost` | neither SpO2 nor NIBP gives a pulse rate | `hr.none` | value `---` | L15-ECG-013 |
| EC24 | `hr.*` | `timer.hrUpdate`, `pacer.currentChanged` | `pacerCurrentAboveZero`, or HR outside 20-300 bpm | same | `hrDashes = true`: `screen:SC-113`, value `---` from the next HR update (OQ-160); at 0 mA the HR stays numeric; the first HR update after the discharge shows dashes until the next update (OQ-132) | L15-SCR-032, L15-PAC-017, OQ-132, OQ-160 |
| EC25 | `hr.ecg` | `timer.hrUpdate` | no dashes | same | HR value redrawn; `start:timer.hrUpdate` | L15-SCR-039 |
| EC26 | `signal.*` | `patient.motionStart`, `patient.noiseStart` | - | same | artefact on all leads is drawn by the waveform engine; the flag goes to `acquisition` (`AQ10`) and `therapy` (`TH032`) | L15-ECG-010, L15-L12-005 |
| EC27 | `signal.ok` | `timer.initialRhythm` (8 s after the first valid ECG of the record) | no `Initial rhythm` entry yet | same | **Backlog** (not in 1.0, docs/ideas.md): `log:Initial rhythm` with 8 s of ECG; once per record | L15-REP-011, L15-REP-013 |

### spo2

States: `warmup` (20 s after power on, no values), `noSensor`, `searching`, `measuring`, `lowPerfusion`; orthogonal `view` (`spo2`, `cohb`, `methb` for 10 s) and `advisory` (`none`, `cohb`, `methb`).

```mermaid
stateDiagram-v2
  [*] --> warmup
  warmup --> noSensor: 20 s, no probe
  warmup --> searching: 20 s, probe
  noSensor --> searching: probe on
  searching --> measuring: pulse found
  measuring --> searching: no pulse (VF, asystole, PEA)
  measuring --> lowPerfusion: low perfusion
  lowPerfusion --> measuring: perfusion back
  searching --> noSensor: probe off
  measuring --> noSensor: probe off
```

| State | Entry | Exit | Source |
| --- | --- | --- | --- |
| `warmup` | no values; the area is as without a sensor | - | L15-SPO-001 |
| `noSensor` | `msg+spo2NoSensor` (while); PR and SpO2 dashes; empty pulse bar outline (`SC-115`); `start:timer.spo2Inactive` 10 s | message removed | L15-SPO-002, L15-SCR-091 |
| `searching` | `msg+spo2Searching` (while); values dashes; up to 10 s before a value appears | message removed | L15-SPO-002, L15-SPO-005 |
| `measuring` | SpO2 `<n> %` (50-100, `<50` below 50); pulse bar proportional to the perfusion index; `PR (SpO2)` source available | - | L15-SPO-003, L15-SPO-004 |
| `lowPerfusion` | `msg+spo2LowPerfusion` (while); small pleth amplitude | message removed | L15-SPO-005 |
| `view.cohb`, `view.methb` | area as a light-blue box (`#66B8FE`) with header `COHb` or `MetHb`, unit `%`, value in dark bold; `start:timer.spo2View` 10 s (`SC-116`) | back to `view.spo2` | L15-SPO-006 |
| `advisory.cohb`, `advisory.methb` | solid red box (`#FF3765`), number toggles white and dark at 1 Hz; an alarm tone (class OQ-153); `led:alarms=flash`; `msg+advisoryCohb` or `msg+advisoryMethb` (while) (`SC-117`) | area back to SpO2 at ALARMS | L15-SPO-009 |

Timers: `timer.spo2Warmup` 20 s; `timer.spo2Search` up to 10 s; `timer.spo2Inactive` 10 s; `timer.spo2View` 10 s; `timer.advisoryBlink` 0.5 s on, 0.5 s off (1 Hz); averaging time of the setup menu (4, 8 default, 12, 16 s) delays the SpO2 dashes after a loss of pulse (L15-SPO-005).

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| SP01 | `warmup` | `timer.spo2Warmup` | no probe on the patient | `noSensor` | as entry | L15-SPO-001, L15-SPO-002 |
| SP02 | `warmup` | `timer.spo2Warmup` | probe on the patient | `searching` | as entry | L15-SPO-001, L15-SPO-002 |
| SP03 | `noSensor` | `patient.spo2ProbeOn` | after warm-up | `searching` | `msg-spo2NoSensor`; the area becomes active again; `stop:timer.spo2Inactive` | L15-SPO-002 |
| SP04 | `searching`, `measuring`, `lowPerfusion` | `patient.spo2ProbeOff` | - | `noSensor` | as entry; `raise:spo2.pulseLost` (HR source re-evaluation, `EC21`..`EC23`); the pleth channel dashed | L15-SPO-002, L15-ECG-013 |
| SP05 | `noSensor` | `timer.spo2Inactive` | - | same | the area goes inactive and is not drawn (stacking: OQ-173) | L15-SPO-002, L15-SCR-087, OQ-173 |
| SP06 | `searching` | `patient.updated` | server pulse available and perfusion adequate | `measuring` | `msg-spo2Searching`; values appear within 10 s (`SC-114`); `raise:spo2.pulseChanged` | L15-SPO-002 |
| SP07 | `measuring` | `patient.updated` | server pulse lost (VF, asystole, PEA) | `searching` | pleth flat; after the averaging time SpO2 and PR dashes; `msg+spo2Searching`; `raise:spo2.pulseLost` | L15-SPO-005 |
| SP08 | `measuring` | `patient.updated` | low perfusion (server flag or index below threshold) | `lowPerfusion` | `msg+spo2LowPerfusion`; pleth amplitude small | L15-SPO-005 |
| SP09 | `lowPerfusion` | `patient.updated` | perfusion adequate | `measuring` | `msg-spo2LowPerfusion` | L15-SPO-005 |
| SP10 | `view.spo2` | `spo2.parameter { COHb or MetHb }` (menu row `Parameter`) | - | `view.cohb` or `view.methb` | the list closes; area as light-blue box (`SC-116`); `start:timer.spo2View` | L15-SPO-006 |
| SP11 | `view.cohb`, `view.methb` | `timer.spo2View` | - | `view.spo2` | area reverts to SpO2 | L15-SPO-006 |
| SP12 | `advisory.none` | `patient.updated` | COHb above 10 % or MetHb above 3 % | `advisory.cohb` or `advisory.methb` | as entry (`SC-117`); works with the alarm system off; ALARMS LED flashes | L15-SPO-009, L15-CTL-087 |
| SP13 | `advisory.cohb`, `advisory.methb` | `press.alarms` | - | same, silenced | alarm tone stops; the area returns to SpO2; `led:alarms=lit`; the message stays | L15-SPO-009 |
| SP14 | `advisory.*` | `patient.updated` | value below the threshold | `advisory.none` | `msg-advisoryCohb` or `msg-advisoryMethb`; `led:alarms=off` | L15-SPO-009 |
| SP15 | `measuring` | `patient.pulseBeat` | `SpO2 Volume` above 0 (OQ-192) | same | `tone:tone-spo2-pulse` (pitch 400 Hz at 50 % to 1000 Hz at 100 %, 50 ms, OQ-020) | L15-SPO-008, OQ-020, OQ-192 |
| SP16 | `*` | `ui.spo2Setting { volume \| sensitivity \| averaging }` | - | same | `set:` the value (`SpO2 Volume` 0-10, `Sensitivity` `Normal`/`High`, `Averaging Time` 4/8/12/16 s) | L15-SPO-006 |

### nibp

```mermaid
stateDiagram-v2
  [*] --> initializing
  initializing --> idle: 3 s
  idle --> measuring: NIBP or Start or interval
  measuring --> idle: result
  measuring --> idle: failure
  measuring --> idle: NIBP (cancel)
  state interval {
    [*] --> off
    off --> counting: interval set
    counting --> off: Off or power off
  }
```

| State | Entry | Exit | Source |
| --- | --- | --- | --- |
| `initializing` | module self-test about 3 s after power on | - | L15-NBP-001 |
| `idle` | `led:nibp=off`; area shows the last result (systolic and diastolic large, MAP small, without brackets) or dashes (`SC-118`, `SC-120`); with an interval set the countdown `MM:SS` | - | L15-NBP-002, L15-SCR-085 |
| `measuring` | `led:nibp=lit` (yellow-green); area shows the live cuff pressure as one large number in the systolic position, diastolic and MAP blank (`SC-119`); duration 35-45 s from the injected `Rng`; first target `initialPressure` (default 160 mmHg), later `lastSystolic + 30` | `led:nibp=off` | L15-NBP-002, L15-NBP-003 |

Context: `initialPressure` (80-180 in steps of 20, setup default 160); `lastSystolic`; `intervalMin` (`Off`, 60, 30, 15, 10, 5, 3, 2); `countdownS`; `liveMmHg`; `measureMs`; `measureKind` (`manual | auto`); `lastResult { systolic, diastolic, mean, at }`; `nextFailure` (a NIBP failure kind or null: armed by `server.nibpFailNext`, kept per device by the server in the MonitorL15 conditions).

Timers: `timer.nibpInit` 3 s; `timer.nibpMeasure` 35-45 s (seeded); `timer.nibpSecond` 1 s (interval countdown); `timer.nibpMsg` 3 s (messages of NIBP, L15-MSG-002).

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| NB01 | `initializing` | `timer.nibpInit` | - | `idle` | module ready | L15-NBP-001 |
| NB02 | `initializing` | `press.nibp`, `nibp.start` | - | same | `msg+nibpInitializing 3 s`; no measurement | L15-NBP-001 |
| NB03 | `idle` | `press.nibp`, `nibp.start` | no cuff on the patient | same | `msg+nibpCheckCuff 3 s`; no measurement | L15-NBP-002 |
| NB04 | `idle` | `press.nibp`, `nibp.start` (menu row `Start`) | cuff on the patient | `measuring` (`measureKind = manual`) | `led:nibp=lit`; `start:timer.nibpMeasure`; target pressure per context; a manual start restarts the interval countdown; the menu stays open when started from `Start` | L15-NBP-002, L15-NBP-003, L15-NBP-005 |
| NB05 | `idle` | `timer.nibpSecond` reaches 0 (interval) | cuff on the patient | `measuring` (`measureKind = auto`) | as NB04; the interval restarts at the end | L15-NBP-005 |
| NB06 | `idle` | `timer.nibpSecond` reaches 0 (interval) | no cuff on the patient | same | `msg+nibpCheckCuff 3 s`; the interval restarts | L15-NBP-005, L15-NBP-002 |
| NB07 | `measuring` | `timer.nibpMeasure` | no armed failure (`nextFailure` is null), systolic and diastolic not null (OQ-332) | `idle` | result = server systolic and diastolic at this moment (snapshot, L15-NBP-008); MAP = diastolic + (systolic - diastolic) / 3 rounded; `led:nibp=off`; `send:nibpMeasured`; `log:NIBP`; `set:lastSystolic`; `raise:nibp.pulseChanged` | L15-NBP-002, L15-NBP-008, L15-SCR-036 |
| NB08 | `measuring` | `timer.nibpMeasure` or `server.nibpFailNow { kind }` | `timer.nibpMeasure`: `nextFailure` is armed (`server.nibpFailNext`, checked here); `server.nibpFailNow`: a measurement is running (ignored otherwise). A server pressure outside the measurable range is not a failure (OQ-021) | `idle` | `led:nibp=off`; area dashes (`SC-122`); `msg+nibp<Kind> 3 s` for the kind (`weakPulse`, `motion`, `timeOut`, `overpressure`, `airLeak`); `send:nibpFailed { kind }`; `set:nextFailure = null` when the armed failure was used (a cancelled measurement, NB09, keeps it); no `nibpMeasured` | L15-NBP-006, L15-NBP-007, OQ-021 |
| NB09 | `measuring` | `press.nibp` | - | `idle` | cuff deflates; `led:nibp=off`; no value; the armed failure stays; an interval measurement shows `msg+autoNibpCancelled 3 s` | L15-NBP-004, L15-NBP-005 |
| NB10 | `interval.off` | `ui.nibpInterval { minutes }` (menu row `Interval`) | minutes not `Off` | `interval.counting` | countdown `MM:SS` (13 px) in the NIBP area (`SC-121`); `start:timer.nibpSecond` | L15-NBP-005, L15-SCR-085 |
| NB11 | `interval.counting` | `ui.nibpInterval { minutes: Off }` | - | `interval.off` | countdown removed; `stop:timer.nibpSecond` | L15-NBP-005 |
| NB12 | `interval.counting` | `timer.nibpSecond` | countdown above 0 | same | decrement; redraw `MM:SS` | L15-NBP-005 |
| NB13 | `*` | `ui.nibpInitialPressure { mmHg }` | - | same | `set:initialPressure` (80-180 in 20 mmHg steps); applies to the first inflation only | L15-NBP-003, L15-NBP-005 |
| NB14 | `*` | `patient.cuffOff` | `measuring` | `idle` | measurement ends without a value and without a message (OQ-187) | L15-NBP-002, OQ-187 |
| NB15 | `*` | `server.nibpFailNext { kind }` | - | same | `set:nextFailure = kind` (`null` clears the armed failure); nothing is shown on the device; the next completed measurement ends with `NB08` | L15-NBP-006 |
| NB16 | `measuring` | `timer.nibpMeasure` | no armed failure, systolic or diastolic of the snapshot is `null` (pulseless patient) | `idle` | `led:nibp=off`; area dashes (`SC-122`); no message; not a failure; no `nibpMeasured` (OQ-332) | L15-NBP-008, OQ-332 |

### co2

States: `noLine`, `initializing` (18 s), `zeroLine` (flat zero line until breaths), `monitoring`, `autozero` (2 s, every 60 min of use; disabled by default, OQ-022), `lineOff`.

```mermaid
stateDiagram-v2
  [*] --> noLine
  noLine --> initializing: sampling line on
  initializing --> zeroLine: 18 s
  zeroLine --> monitoring: first breath
  monitoring --> autozero: 60 min
  autozero --> monitoring: 2 s
  initializing --> lineOff: line off
  zeroLine --> lineOff: line off
  monitoring --> lineOff: line off
  lineOff --> initializing: line on
```

| State | Entry | Exit | Source |
| --- | --- | --- | --- |
| `noLine` | CO2 area inactive and not drawn (OQ-173); no message | - | L15-SCR-030, L15-SCR-087 |
| `initializing` | `msg+co2Initializing` (status, 18 s); values `---` and `--RR`; a shown CO2 trace is dashed (18 px dash, 18 px gap) at mid scale; `start:timer.co2Init` 18 s | message removed | L15-CO2-001 |
| `zeroLine` | flat zero line until breaths are detected; EtCO2 `---` | - | L15-CO2-001 |
| `monitoring` | EtCO2 (maximum of the last 20 s, no value at 3.5 mmHg or less) and RR (average of the last 8 breaths; `0` after the first breath until two breaths); waveform | - | L15-CO2-002, L15-CO2-003 |
| `autozero` | `msg+co2Autozero` (2 s); waveform flat; `start:timer.co2Autozero` 2 s | message removed | L15-CO2-007 |
| `lineOff` | `msg+co2LineOff` (while); values dashes | message removed | L15-CO2-005 |

Timers: `timer.co2Init` 18 s (profile setting); `timer.co2Autozero` 2 s; `timer.co2AutozeroPeriod` 60 min of use (disabled by default, OQ-022); `timer.apnea` 30 s without a breath (EtCO2 below 8 mmHg or no breaths); `Alarm Apnea m:ss` counter.

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| CO01 | `noLine`, `lineOff` | `patient.co2LineOn` | - | `initializing` | `msg-co2LineOff`; as entry (`SC-123`) | L15-CO2-001, L15-CO2-005 |
| CO02 | `initializing` | `timer.co2Init` | - | `zeroLine` | `msg-co2Initializing`; flat zero line (short dashes 3 px / 2 px in a CO2 channel) | L15-CO2-001, L15-SCR-090 |
| CO03 | `zeroLine` | `patient.updated` | first breath detected | `monitoring` | RR `0` until two breaths define a rate; waveform drawn; area orange when the waveform is in a channel (`SC-124`) | L15-CO2-002, L15-CO2-003 |
| CO04 | `monitoring` | `patient.updated` | no breath for 30 s (EtCO2 below 8 mmHg or no breaths) | same | `msg+alarmNoBreath` (`Alarm Apnea 0:30`, counter runs, `m:ss`); the tone belongs to the deferred alarm system (`SC-125`) | L15-CO2-004 |
| CO05 | `monitoring` | `patient.updated` | breath detected while the apnea message shows | same | `msg-alarmNoBreath` | L15-CO2-004 |
| CO06 | `initializing`, `zeroLine`, `monitoring` | `patient.co2LineOff` | - | `lineOff` | as entry (`SC-124` without values) | L15-CO2-005 |
| CO07 | `monitoring` | `timer.co2AutozeroPeriod` | autozero enabled (always false in 1.0: no setup field, OQ-022) | `autozero` | as entry | L15-CO2-007, OQ-022 |
| CO08 | `autozero` | `timer.co2Autozero` | - | `monitoring` | `msg-co2Autozero` | L15-CO2-007 |
| CO09 | `monitoring` | `patient.updated` | `cprInProgress` | same | capnogram shows compression oscillations; EtCO2 and RR follow the server values | L15-CO2-006 |
| CO10 | `*` | `ui.co2Scale { scale }` | menu row of the CO2 area (OQ-125) | same | `set:scale` (`Autoscale`, 0-20, 0-50, 0-100 mmHg or equivalents); autoscale selects the smallest that fits | L15-CO2-003, OQ-125 |

### ip

**Backlog** (not in 1.0, docs/ideas.md): the region `ip` is a single-state placeholder and a press on the outlined P1 or P2 area opens the `Not Implemented` panel (`UI04`). 1.0 has no pressure channel (no transducer, value or waveform; OQ-240), so the screen never draws the P1 and P2 areas. The states and rows below describe the device behaviour, which is not in 1.0 (docs/ideas.md).

Two ports `ip1` and `ip2` with the same chart; `ip2` is replaced by `temp` on devices configured with temperature (L15-IP-006).

```mermaid
stateDiagram-v2
  [*] --> noTransducer
  noTransducer --> notZeroed: transducer on
  notZeroed --> zeroing: Zero
  zeroing --> zeroed: 3 s
  zeroed --> notZeroed: transducer off and on
  zeroed --> noTransducer: transducer off
  notZeroed --> noTransducer: transducer off
```

| State | Entry | Exit | Source |
| --- | --- | --- | --- |
| `noTransducer` | area inactive; with a transducer removed after use a message with the port name and dashes (`SC-126`) | message removed | L15-IP-005 |
| `notZeroed` | message that the port is not zeroed (port name, not the label); values dashes; a channel has only scale ticks and the label (`SC-126`) | message removed | L15-IP-002 |
| `zeroing` | menu closes; status message of the zeroing (3 s); flat zero line (`SC-127`); `start:timer.ipZeroing` 3 s | message removed | L15-IP-002 |
| `zeroed` | confirmation message (2 s); with the stopcock closed the waveform, values and autoscale numbers (`150` / `0`) appear (`SC-128`); open to air the value stays 0 | - | L15-IP-002, L15-IP-003 |

Context: `label` (`P1`, `ART`, `PA`, `CVP`, `ICP`, `LAP`; list stops at the ends); `scale` (`Autoscale`, -30-30, 0-60, 0-120, 0-150, 0-180, 0-300 mmHg); `stopcockOpen` (server); values systolic, diastolic, mean (range -30 to 300 mmHg; mean only for CVP, ICP, LAP). Timers: `timer.ipZeroing` 3 s; `timer.ipMsg` 2 s (the confirmation after the zeroing).

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| IP01 | `noTransducer` | `patient.ip1On` or `patient.ip2On` | - | `notZeroed` | **Backlog** (not in 1.0, docs/ideas.md): as entry; the port label is `P1` or `P2` until changed | L15-IP-001, L15-IP-002 |
| IP02 | `notZeroed`, `zeroed` | `ip.zero` (area or channel menu row `Zero`) | transducer on | `zeroing` | **Backlog** (not in 1.0, docs/ideas.md): `raise:ui.menu.close`; as entry | L15-IP-002 |
| IP03 | `zeroing` | `timer.ipZeroing` | - | `zeroed` | **Backlog** (not in 1.0, docs/ideas.md): the status message is removed; confirmation message for 2 s | L15-IP-002 |
| IP04 | `zeroed` | `patient.updated` | stopcock closed to the patient | same | **Backlog** (not in 1.0, docs/ideas.md): waveform and values appear; autoscale numbers drawn | L15-IP-002, L15-IP-003 |
| IP05 | `notZeroed`, `zeroing`, `zeroed` | `patient.ip1Off` or `patient.ip2Off` | - | `noTransducer` | **Backlog** (not in 1.0, docs/ideas.md): message with the port name; dashes; `raise:ip.removed` | L15-IP-005 |
| IP06 | `*` | `ip.label { label }` | - | same | **Backlog** (not in 1.0, docs/ideas.md): the label replaces the area header; messages keep the port name; `log:IP label change` | L15-IP-001, L15-REP-011 |
| IP07 | `*` | `ip.scale { scale }` | - | same | **Backlog** (not in 1.0, docs/ideas.md): `set:scale`; auto selects after zeroing | L15-IP-001, L15-IP-004 |

### temp

**Backlog** (not in 1.0, docs/ideas.md): the region `temp` is a single-state placeholder and the temperature area has no menu of its own (a press on the P2 position opens the `Not Implemented` panel, `UI04`, L15-SCR-050). The screen draws the TEMP area in the P2 position while only the temperature probe is attached, with the value of the server. The rows below describe the device behaviour, which is not in 1.0 (docs/ideas.md).

States: `inactive`, `active`, `probeError`. Context: `sensor` (`On`, `Off`), `label` (`Temp`, `T-esoph`, `T-naso`, `T-bladder`, `T-rectal`, `T-skin`), `unit` (°C or °F from the setup profile), `value` (one decimal).

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| TP01 | `inactive` | `patient.updated`, `patient.tempProbeOn` | value between 24.8 and 45.2 °C | `active` | **Backlog** (not in 1.0, docs/ideas.md): area appears in the P2 position (`SC-129`); value with one decimal; header `TEMP` or the label | L15-TMP-001, L15-SCR-086 |
| TP02 | `inactive` | `ui.tempSensor { On }` | - | `active` | **Backlog** (not in 1.0, docs/ideas.md): area activated manually; blank until a valid value exists | L15-TMP-001 |
| TP03 | `active` | `patient.tempProbeOff` | after a valid reading | `probeError` | **Backlog** (not in 1.0, docs/ideas.md): message that asks to check the probe (no tone, no flashing); dashes outside 24.8-45.2 °C, else the last value stays (OQ-126) (`SC-130`) | L15-TMP-003, OQ-126 |
| TP04 | `probeError` | `patient.tempProbeOn` | - | `active` | **Backlog** (not in 1.0, docs/ideas.md): the message is removed; value follows the server | L15-TMP-003 |
| TP05 | `active` | `ui.tempSensor { Off }` | - | `inactive` | **Backlog** (not in 1.0, docs/ideas.md): the area is not drawn | L15-TMP-002 |
| TP06 | `*` | `ui.tempLabel { label }` | - | same | **Backlog** (not in 1.0, docs/ideas.md): the label replaces the area header; committing a value leaves the menu open | L15-TMP-002 |

### trends

**Backlog** (not in 1.0, docs/ideas.md): the region `trends` is a single-state placeholder; there is no sampling and the channel dialogs offer no `Trend` entry. The rows below describe the device behaviour, which is not in 1.0 (docs/ideas.md).

State: `sampling` from power on (no states of its own; with the setup option `Trends` off there is no sampling and no `Trend` entry in the channel dialogs, OQ-185). Context: `samples` (one per 30 s for HR, SpO2, COHb, MetHb, EtCO2, RR, TEMP and IP/NIBP sys/dia/mean), `graphs` (up to two, one per channel 2 or 3), `stBaseline` (STJ of the first 12-lead), `stDeviationSince`.

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| TR01 | `sampling` | `timer.trendSample` (30 s from power on) | - | same | **Backlog** (not in 1.0, docs/ideas.md): append a sample of every parameter; invalid or unavailable data leaves a gap; NIBP values are plotted only when measured; `start:timer.trendSample` | L15-TRD-001, L15-SET-078, OQ-185 |
| TR02 | `sampling` | `trends.graph { channel, source, lead, scale, range }` | `Waveform` = `Trend` in a channel dialog; fewer than two graphs | same | **Backlog** (not in 1.0, docs/ideas.md): the graph replaces the waveform of that channel (`SC-131`); all data since power on; the vital area takes the graph colour (SpO2 light blue, ST light green) | L15-TRD-002, L15-TRD-006, L15-TRD-007 |
| TR03 | `sampling` | `acquisition.firstTwelveLead` | no baseline yet | same | **Backlog** (not in 1.0, docs/ideas.md): `set:stBaseline` = STJ of that 12-lead; ST sampling starts; earlier samples blank | L15-TRD-003, L15-L12-010 |
| TR04 | `sampling` | `timer.trendSample` | ST trending on, all lead wires connected | same | **Backlog** (not in 1.0, docs/ideas.md): STJ displacement sample per lead from the server rhythm model; `Lead` = `Auto` shows the lead with the greatest displacement; a noisy or off lead gives a blank sample | L15-TRD-003 |
| TR05 | `sampling` | `timer.trendSample` | deviation of 1 mm (0.1 mV) or more persists for 2.5 min | same | **Backlog** (not in 1.0, docs/ideas.md): `raise:acquisition.autoTwelveLead` (automatic 12-lead printout) | L15-TRD-003 |
| TR06 | `sampling` | `trends.graph { source: none }` | - | same | **Backlog** (not in 1.0, docs/ideas.md): the channel returns to its previous waveform | L15-TRD-002 |

### messages

The region keeps the set of active messages of the catalogue in 12-messages-and-sounds and derives the two rows of the message area (L15-SCR-020) as a pure function of that set (L15-MSG-005). Other regions only send `msg.add` and `msg.remove` (the `msg+` and `msg-` notation).

Context: `active` - list of `{ key, class, row, lifetime, expiresAt, params, seq }` where `class` and `row` come from the catalogue (`prompt`, `alarm`, `status`, `info`; `lower`, `status`, `panel`), `lifetime` is `while` or `timed` (L15-MSG-002), `seq` is a counter that grows with every add.

Row selection `rows(active)`:

1. keys with catalogue row `panel` are drawn inside their panel and are not in `active` rows (L15-MSG-007);
2. sort the other messages by class precedence `prompt` > `alarm` > `status` > `info`, then by `seq` descending (newest first, L15-MSG-001, L15-MSG-003, OQ-110);
3. take the first two (`A`, then `B`); one message alone goes to row 2 (the lower row);
4. with two messages: if exactly one of them has catalogue row `lower` it is in row 2 and the other in row 1; otherwise `A` is in row 2 and `B` in row 1.

This gives the promotion rule of L15-SCR-020: a `status` message (pacer line, `Sync Mode`, `CPR: ...`) is alone in row 2 and moves to row 1 as soon as an alarm, prompt or `lower` message is shown (`Pacing Stopped`, a lead-off message, `Cannot Charge`, `Disarming...`, `Alarm Apnea 0:39`). With more than two messages the two most urgent are shown (OQ-110).

Timers: `timer.msg.<key>` per timed message (default 3 s; the durations of the catalogue override: `Disarming...` 2.4 s in Manual, `Self Test Passed` 3 s, `Switching Primary to Lead II` 3 s, `Pacing in Progress` 3 s).

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| MS01 | `active` | `msg.add { key, params, durationMs? }` | key not in `active` | same | insert with `seq = ++counter`; a timed message starts `timer.msg.<key>`; rows recomputed in the same frame | L15-MSG-001, L15-MSG-002, L15-MSG-005 |
| MS02 | `active` | `msg.add { key, params, durationMs? }` | key already in `active` | same | parameters replaced; a timed message restarts its timer; `seq` renewed (OQ-190) | L15-MSG-002, OQ-190 |
| MS03 | `active` | `msg.remove { key }` | - | same | remove; rows recomputed; a message no longer shown does not come back by itself unless its condition holds again | L15-MSG-002 |
| MS04 | `active` | `timer.msg.<key>` | - | same | remove the timed message | L15-MSG-002 |
| MS05 | `active` | `power.off`, `archives.enter` | - | same | clear `active`; stop all `timer.msg.*` | L15-PWR-006, 06 A37, 07 M28 |
| MS06 | `active` | `patient.updated`, state changes of any region | message of a `while` condition | same | each owning region adds and removes its `while` messages when its condition changes; this region never evaluates conditions itself | L15-MSG-002, L15-MSG-005 |
| MS07 | `active` | `setup.changed { language }` | - | same | language stays until the pending profile is taken into force (OQ-319); texts then come from the catalogue (`device.monitorL15.msg.<key>`) | L15-MSG-004 |

### ui

The region owns the home screen, the speed dial outline, the menu panel (one at a time), the channel assignment and the menu timeout. Therapy dialogs (energy, pacing, confirmation, passcode, charge panels) and the 12-lead prompts are owned by their regions; the `ui` region only sees them through the named guard `menuOpen` and the dial routing rule of [Derived outputs](#derived-outputs).

```mermaid
stateDiagram-v2
  [*] --> home
  state home {
    [*] --> noOutline
    noOutline --> outlined: dial rotate
    outlined --> outlined: dial rotate
    outlined --> noOutline: HOME
  }
  home --> menu: dial press on an area, key opens a menu
  state menu {
    [*] --> list
    list --> dropdown: press on a row with a list
    dropdown --> list: press or HOME
    list --> editing: press on a value row
    editing --> list: press
    list --> entry: character entry or passcode
    entry --> list: End
  }
  menu --> home: HOME, timeout, selection that closes
  menu --> menu: key opens another menu
```

| State | Entry | Exit | Source |
| --- | --- | --- | --- |
| `home.noOutline` | home screen `SC-004`; no outline | - | L15-SCR-050, L15-CTL-053 |
| `home.outlined(<x>)` | 2 px yellow rectangle along the edge of area `<x>` (no fill), also over inactive or hidden areas (a hidden area appears dashed while outlined) | outline removed | L15-SCR-050, L15-SCR-054, L15-SCR-087 |
| `menu.<id>` | menu panel of the [menu table](#menu-table) opens with its default row or entry highlighted; `start:timer.menuTimeout`; `menuOpen` is true | `stop:timer.menuTimeout`; panel closes | L15-SCR-051, L15-SCR-120..127 |

Context: `outline` (`channel1`, `channel2`, `channel3`, `hr`, `spo2`, `co2`, `p1`, `p2` (or `temp`), `nibp`, `time`, `battery`, `wireless`, or none); `menu { id, row, dropdown, page, edit }`; `channels { ch2, ch3 }` (`ch2`: `None`, `Cascading ECG`, `SpO2`, `CO2`, `ART`, `Trend`; `ch3`: `None`, `ECG`, `SpO2`, `CO2`, `Trend`; start values L15-SET-071, L15-SET-072); `dialogRow` for the `Channel` dialog; `timeoutS` (5, 10 or 30 s from L15-SET-011; 30 s fixed for the pacing, 12-lead age and transmit menus).

Timers: `timer.menuTimeout` (setup 5, 10 or 30 s, restarted by every input in the menu; `Options / Pacing`, 12-lead prompts and `Transmit` always 30 s, L15-SCR-052; the `Not Implemented` panel uses the setup timeout and a dial turn restarts it, L15-OPT-008).

#### Menu table

| Menu id | SC | Title | Rows or entries (exact texts) | Opened by | Source |
| --- | --- | --- | --- | --- | --- |
| `lead` | `SC-070` | `Lead` | `Paddles`, `I`, `II`, `III`, `aVR`, `aVL`, `aVF`, `II, ---, CO2` (short cable: without `aVR`, `aVL`, `aVF`) | `press.lead` (`EC01`..`EC03`) | L15-ECG-012, OQ-154 |
| `size` | `SC-071` | `Size` | `0.25`, `0.5`, `1.0`, `1.5`, `2.0`, `2.5`, `3.0`, `4.0` | `press.size`, `PC09` (`EC07`) | L15-ECG-003 |
| `hr` | `SC-072` | HR area menu (OQ-188) | `QRS Volume` (value bar of 11 steps) | speed dial press on `hr` | L15-ECG-008, OQ-188 |
| `cpr` | `SC-073` | `CPR Metronome` | left column `Adult - No Airway`, `Adult - Airway`, `Stop Metronome`; right column `Youth - No Airway`, `Youth - Airway` | `ME01`, `ME03` | L15-CPR-004, L15-CPR-011 |
| `spo2` | `SC-074` | `SpO2_COHb_MetHb` | `Parameter` (`SpO2`, `COHb`, `MetHb`), `SpO2 Volume` (value bar), `Sensitivity` (`Normal`, `High`), `Averaging Time` (`4 Seconds`, `8 Seconds`, `12 Seconds`, `16 Seconds`); opens on `Parameter` | speed dial press on `spo2` | L15-SPO-006 |
| `nibp` | `SC-075` | `NIBP` | `Start` (action), `Interval` (`Off`, `60 min`, `30 min`, `15 min`, `10 min`, `5 min`, `3 min`, `2 min`), `Initial Pressure` (`180 mmHg` to `80 mmHg`, 20 mmHg steps) | speed dial press on `nibp` | L15-NBP-005 |
| `ip` | `SC-076` | port name (`P1`, `P2`) | `Label` (`P1`, `ART`, `PA`, `CVP`, `ICP`, `LAP`), `Scale` (`Autoscale` and fixed scales), `Zero` (action) | none in 1.0: a press on `p1` or `p2` opens the `Not Implemented` panel (`UI04`) | L15-IP-001 |
| `temp` | `SC-077` | `Temperature` | `Sensor` (`On`, `Off`), `Label` (`Temp`, `T-esoph`, `T-naso`, `T-bladder`, `T-rectal`, `T-skin`) | none in 1.0: a press on `p2` opens the `Not Implemented` panel (`UI04`) | L15-TMP-002 |
| `co2` | `SC-078` | `CO2` (OQ-125) | `Scale` (`Autoscale`, 0-20, 0-50, 0-100) as a label / value list | speed dial press on `co2` | L15-CO2-003, OQ-125 |
| `channel` | `SC-079` | `Channel 2`, `Channel 3` | `Waveform` (drop-down `SC-080`: channel 2 `None`, `Cascading ECG`, `SpO2`, `CO2`, `ART`, `Trend`; channel 3 `None`, `ECG`, `SpO2`, `CO2`, `Trend`); with `Trend` the rows of `SC-081`: `Source`, `Lead`, `Scale`, `Range` | speed dial press on `channel2`, `channel3` | L15-TRD-002, L15-TRD-006 |
| `options` | `SC-082` | `Options` | `Patient...`, `Pacing...`, `Date/Time...`, `Alarm Volume...`, `Archives...`, `Print...`, `User Test`; opens with `Patient...` selected; every item except `User Test` opens the `Not Implemented` panel (`UI27`..`UI32`, L15-OPT-008) | `press.options` | L15-CTL-032, 11 Options menu |
| `optionsPatient` | `SC-083` | `Options / Patient` | **Backlog** (not in 1.0, docs/ideas.md): `Last Name...`, `First Name...`, `Patient ID...`, `Incident...`, `Age`, `Sex` | `options` row `Patient...` | L15-OPT-001 |
| `optionsPacing` | `SC-084` | `Options / Pacing` | **Backlog** (not in 1.0, docs/ideas.md): `Mode` (`Demand`, `Non-Demand`), `Internal Pacer` (`Detection Off`, `Detection On`); 30 s | `options` row `Pacing...` | L15-OPT-002, OQ-124 |
| `optionsDateTime` | `SC-085` | `Options / Date/Time` | **Backlog** (not in 1.0, docs/ideas.md): date and time read-only | `options` row `Date/Time...` | L15-OPT-003, OQ-092 |
| `optionsVolume` | `SC-086` | `Options / Alarm Volume` | **Backlog** (not in 1.0, docs/ideas.md): `Alarm Volume` value bar (steps 1-10, default 5, L15-SET-100, OQ-170) | `options` row `Alarm Volume...` | L15-OPT-004, OQ-170 |
| `optionsArchives` | `SC-087` | `Options / Archives` | **Backlog** (not in 1.0, docs/ideas.md): `Enter patient archives?`, `This will end monitoring and close`, `patient record`; `Yes`, `No` (default) | `options` row `Archives...` | L15-OPT-005, L15-PWR-030 |
| `optionsPrint` | `SC-088` | `Options / Print` | **Backlog** (not in 1.0, docs/ideas.md): `Print` (action), `Report` (`Event Summary`, `Trend Summary`, `Vital Signs`, `12-Lead`), `Format`, `Mode`, `Speed`; opens on `Print` | `options` row `Print...` | L15-OPT-006, L15-TRD-009 |
| `events` | `SC-140` | `Events` | **Backlog** (not in 1.0, docs/ideas.md): page 1 and 2 of L15-EVT-001; `Generic` selected | `press.event` (`EV01`) | L15-EVT-001 |
| `transmit` | `SC-160` | `Transmit` | **Backlog** (not in 1.0, docs/ideas.md): `Send`, `Report`, `Site`, `Cancel...`; 30 s | `press.transmit` (`TX01`) | L15-REP-020 |
| `wireless` | `SC-170` | `Wireless Setup` | `Connect`, `Search Filter`, `Passcode...`, `Wireless`, `Disconnect` | none in 1.0: a press on `wireless` opens the `Not Implemented` panel (`UI04`); backlog `WL01` | L15-REP-027 |
| `twelveLeadAge`, `twelveLeadSex` | `SC-150`, `SC-151` | `12-Lead / Age`, `12-Lead / Sex` | `Enter Patient Age`, `Indicate Patient Sex` | `press.twelveLead` (`AQ03`) | L15-L12-003 |
| `notImplemented` | `SC-174` | `Not Implemented` | none (no rows); takes no dial input; closed by HOME SCREEN and the menu timeout | the Options items `Patient...`, `Pacing...`, `Date/Time...`, `Alarm Volume...`, `Archives...`, `Print...` (`UI27`..`UI32`), `press.event` (`EV01`), `press.eventSummary` (`PR05`), `press.transmit` (`TX01`), `press.print` (`PR01`) | L15-OPT-008 |

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| UI01 | `home.*` | `dial.rotate` | `dialFree`, no outline | `home.outlined(channel1)` | `screen:SC-005`: the first detent in either direction draws the outline on channel 1 | L15-CTL-053, L15-SCR-050 |
| UI02 | `home.outlined(<x>)` | `dial.rotate` | `dialFree` | `home.outlined(<next>)` | one area per detent in the order channel 1, channel 2, channel 3, HR, SpO2, EtCO2, P1, P2 or TEMP, NIBP, time, battery, wireless; clamped at the ends (OQ-188); about 0.2 s per detent when fast | L15-CTL-053, L15-SCR-050, OQ-188 |
| UI03 | `home.outlined(<x>)` | `dial.press` | `dialFree`, `<x>` is `channel2`, `channel3`, `hr`, `spo2`, `co2`, `nibp` | `menu.<id>` | the menu of the area opens (`SC-072`, `SC-074`, `SC-075`, `SC-078`, `SC-079`); a press on `channel2` or `channel3` opens the `Channel` dialog | L15-CTL-053, L15-SCR-050, L15-TRD-006 |
| UI04 | `home.outlined(<x>)` | `dial.press` | `dialFree`, `<x>` is `p1`, `p2` or `wireless` | `menu.notImplemented` | `screen:SC-174` (`Not Implemented`); `start:timer.menuTimeout`; the pressure, temperature and wireless menus are not in 1.0 (docs/ideas.md; backlog `SC-076`, `SC-077`, `WL01`) | L15-SCR-050, L15-OPT-008 |
| UI05 | `home.outlined(<x>)` | `dial.press` | `<x>` is `channel1`, `time` or `battery` | same | no effect (no menu is described, OQ-188) | L15-SCR-050, OQ-188 |
| UI06 | `home.outlined(<x>)` | `press.home` | - | `home.noOutline` | outline removed | L15-SCR-053 |
| UI07 | `home.*` | `press.options` | not an AED protocol state | `menu.options` | `screen:SC-082`; `Patient...` selected; `start:timer.menuTimeout`; opens over a therapy panel without changing the therapy state (OQ-138) | L15-CTL-032, L15-OPT-001, OQ-138 |
| UI08 | `home.*`, `menu.*` | `press.options` | therapy state is `aed.*` (the AED protocol, L15-AED-002) | same | no effect | L15-CTL-032, L15-AED-002, 06 matrix |
| UI09 | `home.*`, `menu.*` | `ui.open { id }` | raised by `EC01`..`EC07`, `ME01`, `ME03`, `EV01`, `PR01`, `PR05`, `TX01`, `WL01`, `AQ03` | `menu.<id>` | a menu already open is replaced; `screen:` the menu SC; `start:timer.menuTimeout`; the 30 s timers for the fixed-timeout menus | L15-SCR-051, L15-SCR-052 |
| UI10 | `menu.*` | `dial.rotate` | `dialFree` is false (the menu consumes the dial) | same | highlight moves one row or entry per detent (list order: left column top to bottom, then right column, OQ-167); stops at the ends (no wrap); `Size` and `Lead` apply live (`EC05`, `EC09`); `start:timer.menuTimeout` | L15-CTL-053, L15-CPR-011, OQ-167 |
| UI11 | `menu.*` | `dial.press` | highlighted row opens a drop-down | `menu.*` (dropdown) | drop-down opens at the value column with the current value highlighted (`▶`, navy band, white text, 28 px pitch, at most 7 entries); rotation moves, press selects, lists stop at the ends | L15-SCR-123, L15-TRD-006 |
| UI12 | `menu.*` (dropdown) | `dial.press` | - | `menu.*` (list) | the highlighted entry is the new value; the menu stays open for label / value lists (committing a value leaves the menu open) | L15-SCR-123, L15-TMP-002 |
| UI13 | `menu.*` | `press.home` | - | `home.noOutline` | menu closes at once; therapy panels stay (OQ-138); an `events` menu with a highlighted entry logs a `Generic` event (`EV05`) | L15-SCR-053, L15-CTL-034, L15-EVT-003 |
| UI14 | `menu.*` | `timer.menuTimeout` | - | `home.noOutline` | menu closes; an `events` menu with a highlighted entry logs `Generic` (`EV05`); `twelveLeadAge` and `twelveLeadSex` accept the shown value (`AQ07`) | L15-SCR-052, L15-EVT-003, L15-L12-003 |
| UI15 | `menu.*` | `ui.menu.close`, `menu.close` | - | `home.noOutline` | menu closes (raised by `PC11`, `IP02`, `EC06`, `TH087`, charge) | L15-SCR-051 |
| UI16 | `menu.cpr` | `dial.press` | highlight on an age-airway entry | `home.noOutline` | `raise:cpr.select { setting }` (`ME05`); menu closes | L15-CPR-004, L15-CPR-011, 07 M23 |
| UI17 | `menu.cpr` | `dial.press` | highlight on `Stop Metronome` | `home.noOutline` | `raise:cpr.select { stop }` (`ME06`); menu closes | L15-CPR-004, 07 M24 |
| UI18 | `menu.hr` | `dial.rotate` (row `QRS Volume` in edit) | - | same | `raise:ui.qrsVolume { n }` (`EC19`); 0 is off | L15-ECG-008 |
| UI19 | `menu.spo2` | `dial.press`, `dial.rotate` | rows `Parameter`, `SpO2 Volume`, `Sensitivity`, `Averaging Time` | same | `raise:spo2.parameter` (`SP10`) or `ui.spo2Setting` (`SP16`); `COHb` and `MetHb` close the list | L15-SPO-006 |
| UI20 | `menu.nibp` | `dial.press` | row `Start` | same | `raise:nibp.start` (`NB04`); the menu stays open while measuring | L15-NBP-005 |
| UI21 | `menu.nibp` | `dial.press` | rows `Interval`, `Initial Pressure` | same | drop-down; `raise:ui.nibpInterval` (`NB10`, `NB11`) or `ui.nibpInitialPressure` (`NB13`) | L15-NBP-005 |
| UI22 | `menu.ip` | `dial.press` | row `Zero` | `home.noOutline` | **Backlog** (not in 1.0, docs/ideas.md): `raise:ip.zero` (`IP02`); menu closes | L15-IP-002 |
| UI23 | `menu.ip` | `dial.press` | rows `Label`, `Scale` | same | **Backlog** (not in 1.0, docs/ideas.md): `raise:ip.label` (`IP06`), `ip.scale` (`IP07`); label list stops at the ends | L15-IP-001 |
| UI24 | `menu.temp` | `dial.press` | rows `Sensor`, `Label` | same | **Backlog** (not in 1.0, docs/ideas.md): `raise:ui.tempSensor` (`TP02`, `TP05`), `ui.tempLabel` (`TP06`) | L15-TMP-002 |
| UI25 | `menu.co2` | `dial.press` | row `Scale` | same | `raise:ui.co2Scale` (`CO10`) | L15-CO2-003, OQ-125 |
| UI26 | `menu.channel` | `dial.press` | row `Waveform`, value chosen | same | `set:channels.<ch>`; `Trend` shows `SC-081` with `Source`, `Lead`, `Scale`, `Range` and `raise:trends.graph` (`TR02`); another value ends a trend graph (`TR06`) | L15-TRD-006, L15-TRD-002, L15-SET-071 |
| UI27 | `menu.options` | `dial.press` | row `Patient...` | `menu.notImplemented` | `screen:SC-174` (`Not Implemented`); `start:timer.menuTimeout`; backlog: `menu.optionsPatient` (`SC-083`) is not implemented | L15-OPT-001, L15-OPT-008 |
| UI28 | `menu.options` | `dial.press` | row `Pacing...` | `menu.notImplemented` | `screen:SC-174` (`Not Implemented`); `start:timer.menuTimeout`; backlog: `menu.optionsPacing` (`SC-084`) is not implemented | L15-OPT-002, L15-OPT-008 |
| UI29 | `menu.options` | `dial.press` | row `Date/Time...` | `menu.notImplemented` | `screen:SC-174` (`Not Implemented`); `start:timer.menuTimeout`; backlog: `menu.optionsDateTime` (`SC-085`) is not implemented | L15-OPT-003, OQ-092, L15-OPT-008 |
| UI30 | `menu.options` | `dial.press` | row `Alarm Volume...` | `menu.notImplemented` | `screen:SC-174` (`Not Implemented`); `start:timer.menuTimeout`; backlog: `menu.optionsVolume` (`SC-086`) is not implemented | L15-OPT-004, L15-OPT-008 |
| UI31 | `menu.options` | `dial.press` | row `Archives...` | `menu.notImplemented` | `screen:SC-174` (`Not Implemented`); `start:timer.menuTimeout`; backlog: `menu.optionsArchives` (`SC-087`) is not implemented | L15-OPT-005, L15-PWR-030, L15-OPT-008 |
| UI32 | `menu.options` | `dial.press` | row `Print...` | `menu.notImplemented` | `screen:SC-174` (`Not Implemented`); `start:timer.menuTimeout`; backlog: `menu.optionsPrint` (`SC-088`) is not implemented | L15-OPT-006, L15-TRD-009, L15-OPT-008 |
| UI33 | `menu.options` | `dial.press` | row `User Test` | `home.noOutline` | menu closes, no other effect (OQ-122) | L15-PWR-041, L15-OPT-007, OQ-122 |
| UI34 | `menu.optionsPatient` | `dial.press` | rows `Last Name...`, `First Name...`, `Patient ID...`, `Incident...` | `menu.*` (entry) | **Backlog** (not in 1.0, docs/ideas.md): character entry (`SC-089`, title `Options / Patient / Last Name`): rotate scrolls characters and commands, press adds, `Space`, `Backspace`, `Clear`, `End` closes; incident up to 14 characters; Patient ID defaults to the record ID | L15-OPT-001, L15-SCR-125 |
| UI35 | `menu.optionsPatient` | `dial.press` | rows `Age`, `Sex` | `menu.*` (dropdown) | **Backlog** (not in 1.0, docs/ideas.md): drop-down (`SC-091`): `Age` 0-120 (OQ-080), `Sex` `Male`, `Female` | L15-OPT-001, OQ-080 |
| UI36 | `menu.optionsPacing` | `dial.press` | row `Mode` | same | **Backlog** (not in 1.0, docs/ideas.md): drop-down `Demand`, `Non-Demand`; the choice raises `options.pacing.mode` (`PC30`) | L15-OPT-002, L15-PAC-003 |
| UI37 | `menu.optionsPacing` | `dial.press` | row `Internal Pacer` | same | **Backlog** (not in 1.0, docs/ideas.md): `Detection Off` or `Detection On`; `log:Internal pacer detection on/off`; printing only (L15-ECG-011) | L15-OPT-002, L15-ECG-011, L15-REP-011 |
| UI38 | `menu.optionsVolume` | `dial.rotate` | - | same | **Backlog** (not in 1.0, docs/ideas.md): volume step 1-10 (factory 5, L15-SET-100); each step plays the volume tone at the new level; the lowest step reduces but does not silence (OQ-170) | L15-OPT-004, OQ-170 |
| UI39 | `menu.optionsPrint` | `dial.press` | row `Print` | same | **Backlog** (not in 1.0, docs/ideas.md): `raise:print.job { report, format, mode }` (`PR03`); the dialog stays open during printing | L15-OPT-006, L15-TRD-009 |
| UI40 | `menu.optionsPrint` | `dial.press` | rows `Report`, `Format`, `Mode`, `Speed` | same | **Backlog** (not in 1.0, docs/ideas.md): drop-down (`SC-090` for `Report`); `Report` marks printed 12-leads with a check mark; `Format`, `Mode` for 12-lead only; `Speed` applies to the PRINT strip only | L15-OPT-006, L15-TRD-009 |
| UI41 | `menu.optionsArchives` | `dial.press` | `No` | `menu.options` | **Backlog** (not in 1.0, docs/ideas.md): back to the Options menu | L15-PWR-030 |
| UI42 | `menu.optionsArchives` | `dial.press` | `Yes` | - | **Backlog** (not in 1.0, docs/ideas.md): `raise:archives.enter` (`AR02`) | L15-PWR-031 |
| UI43 | `home.*` | `setup.changed` | channel setting changed | same | start assignments of channels 2 and 3 apply at the next power on | L15-SET-001, L15-SET-071 |
| UI44 | `menu.notImplemented` | `dial.rotate`, `dial.press` | - | same | the panel takes no dial input: a rotation restarts `timer.menuTimeout`, a press does nothing; HOME SCREEN and the timeout close it (`UI13`, `UI14`) | L15-OPT-008 |

### display

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| DS01 | `fullColour` | `press.brightness` | `on` | `highContrast` | palette of L15-SCR-111 at once; no other effect | L15-SCR-006, L15-CTL-036 |
| DS02 | `highContrast` | `press.brightness` | `on` | `fullColour` | palette of L15-SCR-110 at once; no other effect | L15-SCR-006, L15-CTL-036 |
| DS03 | `*` | `setup.changed` | display option | same | an immediate setup field (OQ-319) applies at once | L15-SET-001, TOP15 |

States: `fullColour` (default) and `highContrast`; the mode is a context value that every screen of the catalogue respects (colours are in 02-screen and are not repeated in the catalogue). Every power on starts in `fullColour` (OQ-189).

### acquisition

12-lead acquisition and snapshot capture. The 12-lead flow is available in Manual mode and advisory monitoring, not in AED mode (L15-L12-001).

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> age: 12-LEAD, age unknown
  idle --> acquiring: 12-LEAD, age and sex known
  age --> sex: press
  sex --> acquiring: press
  acquiring --> noisy: noise
  noisy --> acquiring: noise ends, starts over
  noisy --> analyzing: 12-LEAD accepts
  noisy --> idle: noise over 30 s
  acquiring --> analyzing: 11 s
  analyzing --> idle: 1.2 s, record complete
  age --> idle: stopped by the device
  sex --> idle: stopped by the device
  acquiring --> idle: stopped by the device
  noisy --> idle: stopped by the device
  analyzing --> idle: stopped by the device
  idle --> snapshot: snapshot requested
  snapshot --> idle: 8 s
```

| State | Entry | Exit | Source |
| --- | --- | --- | --- |
| `idle` | no 12-lead message | - | L15-L12-004 |
| `age` | `raise:ui.open twelveLeadAge` (`SC-150`: `12-Lead / Age`, `Enter Patient Age`, value cell `---`, footer `Rotate Speed Dial to select`); prompt fades in about 0.3 s | prompt fades out about 0.3 s | L15-L12-003 |
| `sex` | `raise:ui.open twelveLeadSex` (`SC-151`: `12-Lead / Sex`, `Indicate Patient Sex`, value cell `---`) | prompt fades out | L15-L12-003 |
| `acquiring` | `msg+acquiringTwelveLead` (status); `start:timer.acquire` 11 s from the sex selection, or from the end of a noise pause (OQ-360); an electrode of the 12-lead cable already off, `motion` or `ecgNoise` goes to `noisy` at once (`AQ10`) | message removed | L15-L12-004 |
| `noisy` | `msg+noisyTwelveLead` (lower); `timer.acquire` stopped (the acquisition starts over when the noise ends, OQ-360); `start:timer.noiseCancel` 30 s | message removed | L15-L12-005, L15-L12-006, L15-L12-015 |
| `analyzing` | `msg+analyzingTwelveLead` (status); `start:timer.analyze` 1.2 s | message removed | L15-L12-004, L15-L12-015 |
| `snapshot` | status message of the snapshot; `start:timer.snapshot` 8 s (3 s before, 5 s after the request) | message removed | L15-REP-026 |

Context: `patientAge` (0-120; 50 when not entered), `patientSex` (male when not entered), `ageEntered`, `sexEntered` (false marks the default in the shared view, L15-L12-003), `twelveLeadCount` (the record number `12-Lead <n>`), `noiseAccepted`, `reportId`. The record has no interpretation, measurements or ST values (L15-L12-007, MD-1); its window is L15-L12-015 and its HR OQ-365. Timers: `timer.promptFade` 0.3 s; `timer.menuTimeout` fixed 30 s for both prompts; `timer.promptOpen` about 1 s (press to age prompt); `timer.acquire` 11 s; `timer.analyze` 1.2 s; `timer.noiseCancel` 30 s; `timer.snapshot` 8 s; `timer.printStart` about 1 s (end of analysis to the opening of the shared 12-lead view).

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| AQ01 | `idle` | `press.twelveLead` | not `aed.*`; no ECG cable, or `RA`, `LA` and `LL` all off (OQ-364) | same | `msg+twelveLeadUnavailable 3 s` (OQ-191); no prompt | L15-L12-002, L15-L12-001, OQ-364 |
| AQ02 | `idle` | `press.twelveLead` | not `aed.*`; 3-wire or 5-wire cable, or the 12-lead cable with `V1`-`V6` all off (OQ-364) | same | `msg+connectChestLeads 3 s` (OQ-191); acquisition does not start | L15-L12-002, OQ-364 |
| AQ03 | `idle` | `press.twelveLead` | not `aed.*`, 12-lead cable and neither `AQ01` nor `AQ02` (some electrodes may be off, OQ-364), age and sex not yet stored | `age` | after about 1 s the age prompt opens (`SC-150`) | L15-L12-003 |
| AQ04 | `idle` | `press.twelveLead` | not `aed.*`, 12-lead cable and neither `AQ01` nor `AQ02`, age and sex stored (earlier 12-lead of the record, OQ-366, or `Options / Patient`, OQ-081) | `acquiring` | no prompts; as the entry of `acquiring` | L15-L12-003, OQ-081, OQ-366 |
| AQ05 | `age` | `dial.rotate` | - | same | first detent shows `50`, each further detent +-1 (0-120, OQ-080); `start:timer.menuTimeout` | L15-L12-003, OQ-080 |
| AQ06 | `age` | `dial.press` | - | `sex` | accept the age (`ageEntered`); a cell still showing `---` gives age 50 with `ageEntered = false` (OQ-366); `SC-151` fades in | L15-L12-003, OQ-366 |
| AQ07 | `age`, `sex` | `timer.menuTimeout` | - | next state | the shown value is accepted; a cell still showing `---` gives the default (age 50, sex male) marked as default (`ageEntered` or `sexEntered` false; OQ-191); `age` goes to `sex`, `sex` to `acquiring` | L15-L12-003, OQ-191 |
| AQ08 | `sex` | `dial.rotate` | - | same | `---` then `Female` then `Male` (the cell widens to the word) | L15-L12-003 |
| AQ09 | `sex` | `dial.press` | - | `acquiring` | accept the sex (`sexEntered`); a cell still showing `---` gives male with `sexEntered = false` (OQ-366); as entry (`msg+acquiringTwelveLead`, 11 s) | L15-L12-003, L15-L12-004, OQ-366 |
| AQ10 | `acquiring` | `patient.motionStart`, `patient.noiseStart`, `patient.leadOff` (an electrode of the 12-lead cable: `RA`, `LA`, `LL`, `V1`-`V6`), or such a cause present on entry | - | `noisy` | as entry (`Noisy data! Press 12-LEAD to accept`) | L15-L12-005, OQ-361 |
| AQ11 | `noisy` | `patient.motionStop`, `patient.noiseStop`, `patient.leadOn` | no noise cause left (no motion, no noise, no electrode of the 12-lead cable off) | `acquiring` | `msg-noisyTwelveLead`; as entry of `acquiring`: `msg+acquiringTwelveLead`, `timer.acquire` starts over with 11 s (OQ-360) | L15-L12-005, L15-L12-015, OQ-360 |
| AQ12 | `noisy` | `press.twelveLead` | - | `analyzing` | accept the noisy data: `set:noiseAccepted = true` (not shown in the view; no override annotation); the window is the 10 s before this press (L15-L12-015, OQ-360); leads with an electrode off are dashed in the view (OQ-361) | L15-L12-005, L15-L12-015, OQ-360, OQ-361 |
| AQ13 | `noisy` | `timer.noiseCancel` | - | `idle` | `msg+excessiveNoiseTwelveLead 3 s`; acquisition stops without a record; 12-LEAD must be pressed again | L15-L12-006 |
| AQ14 | `acquiring` | `timer.acquire` | - | `analyzing` | `msg-acquiringTwelveLead`; as entry of `analyzing` | L15-L12-004 |
| AQ15 | `analyzing` | `timer.analyze` | - | `idle` | message clears; `twelveLeadCount += 1`; the record `12-Lead <n>` (window L15-L12-015, HR OQ-365, age and sex with their marks) goes to the device page (`docs/architecture/twelve-lead.md`); `send:twelveLeadAcquired` (`docs/architecture/protocol.md`); `log:12-lead`; `raise:acquisition.firstTwelveLead` (`TR03`, not in 1.0) if first; with auto print on (setup, factory on) `start:timer.printStart`, then the shared 12-lead view opens with the record; with auto print off the record is only listed; with `twelveLead.autoTransmit` on and a default site `raise:tx.start { report: 12-Lead, site: defaultSite }` (`TX03`, L15-SET-080) | L15-L12-004, L15-L12-007, L15-L12-010, L15-L12-011, L15-SET-083, L15-SET-080 |
| AQ16 | `acquiring`, `analyzing` | `press.twelveLead` | clean acquisition, or analysis | same | ignored (OQ-083) | L15-L12-012, OQ-083 |
| AQ17 | `age`, `sex`, `acquiring`, `noisy`, `analyzing` | `press.print` (no pacing dialog, `PC31`), `press.analyze`, `patient.ecgCableOff` or the ECG cable no longer the 12-lead cable; in `age`, `sex` also `press.home` and every key that opens another menu, panel or dialog or closes an open menu (`X16`) | the device stops the 12-lead (inputs other than PRINT and the cable: OQ-362) | `idle` | `msg+twelveLeadStopped 3 s`; prompts close; the 12-lead timers stop; no record; then the key acts as usual (PRINT opens the `Not Implemented` panel, `PR01`, OQ-363; ANALYZE enters AED mode, `X06`). `patient.padsOff` and a change between Manual mode and advisory monitoring do not stop the 12-lead | L15-L12-013, OQ-362, OQ-363 |
| AQ18 | `idle` | `press.twelveLead` | `aed.*` | same | no effect (no tone is specified, OQ-045) | L15-L12-001, L15-AED-002 |
| AQ19 | `idle` | `acquisition.snapshot` (from `tx.start` or `print.job` with report `Snapshot`) | - | `snapshot` | **Backlog** (not in 1.0, docs/ideas.md): as entry | L15-REP-026 |
| AQ20 | `snapshot` | `timer.snapshot` | - | `idle` | **Backlog** (not in 1.0, docs/ideas.md): the status message is removed; store the snapshot report; `log:Snapshot`; continue the print or transmit that asked for it | L15-REP-026, L15-REP-011 |
| AQ21 | `idle` | `acquisition.autoTwelveLead` (from `TR05`) | not `aed.*`, 12-lead cable and neither `AQ01` nor `AQ02` | `acquiring` | **Backlog** (not in 1.0, docs/ideas.md): no prompts (OQ-191); then as AQ14, AQ15 (not in 1.0) | L15-TRD-003 |

### printer

Backlog: PRINT and EVENT SUMMARY open the `Not Implemented` panel (`PR01`, `PR05`); the strip, the shock report and the Event Summary below are not in 1.0, docs/ideas.md (`PR02`, `PR06` and the backlog behaviour of `PR01`, `PR05`).

The printer is simulated (L15-REP-001..003); output is stored as report artefacts of the session record. The strip of channel 1 starts 8 s before the press (OQ-094). The 12-lead does not use this region: its result is the shared 12-lead view (`AQ15`, L15-L12-007, MD-1).

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| PR01 | `idle` | `press.print`, `print.strip` | not `aed.manualConfirm`, not `aed.manualPasscode`, no pacing dialog (`PC31`) | `menu.notImplemented` | `raise:ui.open notImplemented` (`SC-174`, L15-OPT-008); no strip and no `log:Print`. Backlog behaviour (not implemented): continuous strip of channel 1 with the last 8 s (OQ-094); speed from `Options / Print` `Speed`; `log:Print` | L15-REP-001, L15-CTL-043, OQ-094, L15-OPT-008 |
| PR02 | `strip` | `press.print` | - | `idle` | **Backlog** (not in 1.0, docs/ideas.md): the strip stops; the artefact is stored in the record | L15-REP-001, L15-REP-002 |
| PR03 | `idle`, `strip` | `print.job { kind, format, mode }` | - | `job` | **Backlog** (not in 1.0, docs/ideas.md): start the report; `start:timer.printJob` (about 4 s with the `Options / Print` dialog open, the printer starts about 3 s after `Print`) | L15-OPT-006, L15-TRD-009, L15-REP-002 |
| PR04 | `job` | `timer.printJob` | - | `idle` | **Backlog** (not in 1.0, docs/ideas.md): the artefact is stored (storage and format not decided: not in 1.0, docs/ideas.md, L15-REP-002); the dialog stays open after printing | L15-REP-002, L15-TRD-009 |
| PR05 | `idle`, `strip`, `job` | `press.eventSummary` | not `aed.manualConfirm`, not `aed.manualPasscode` | `menu.notImplemented` | `raise:ui.open notImplemented` (`SC-174`, L15-OPT-008). Backlog behaviour (not implemented): print the current record in the setup format (short, medium, long); `log:Print` | L15-REP-014, L15-CTL-042, L15-OPT-008 |
| PR06 | `idle`, `strip`, `job` | `shock.delivered` | auto print on (factory on) | `job` | **Backlog** (not in 1.0, docs/ideas.md): shock report, 3 s before and 5 s after the shock; stored in the record | L15-REP-003 |
| PR07 | `*` | `power.off`, `archives.enter` | - | `idle` | **Backlog** (not in 1.0, docs/ideas.md): printing stops (L15-PWR-006) | L15-PWR-006 |
| PR08 | `*` | `server.printerFault` | - | same | **Backlog** (not in 1.0, docs/ideas.md): message about the printer for 3 s; the job is dropped (simulated fault) | L15-REP-002 |

### events

Backlog: EVENT opens the `Not Implemented` panel (`EV01`); `EV02`..`EV07` describe the events menu, which is not in 1.0 (docs/ideas.md), and are not implemented.

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| EV01 | `closed` | `press.event` | not `aed.manualConfirm`, not `aed.manualPasscode` | `menu.notImplemented` | `raise:ui.open notImplemented` (`SC-174`, L15-OPT-008); also in AED mode (OQ-091); opens over the therapy panel (OQ-138). Backlog behaviour (not implemented): `raise:ui.open events` (`SC-140`, page 1, `Generic` selected) | L15-EVT-001, L15-EVT-006, L15-CTL-033, L15-OPT-008 |
| EV02 | `menu.events` (page 1) | `dial.press` | highlight on `More...` | same (page 2) | **Backlog** (not in 1.0, docs/ideas.md): `screen:SC-141` page 2 with the first entry highlighted | L15-EVT-001, OQ-090 |
| EV03 | `menu.events` (page 2) | `dial.press` | highlight on `Back...` | same (page 1) | **Backlog** (not in 1.0, docs/ideas.md): `screen:SC-140`; `Back...` is the navigation entry (OQ-090) | OQ-090 |
| EV04 | `menu.events` | `dial.press` | highlight on an event other than `More...`, `Back...`, `Cancel Last` | `closed` | **Backlog** (not in 1.0, docs/ideas.md): `log:<event label> <time>` with the timestamp; menu closes; event banner for 3 s (name, three spaces, time, yellow on `#545559`); `send:eventMarked { eventKey, at }` (stable key, never the label); 3 s before and 5 s after for the waveform event | L15-EVT-002, L15-EVT-005, L15-EVT-007, L15-REP-013 |
| EV05 | `menu.events` | `press.home`, `timer.menuTimeout` | - | `closed` | **Backlog** (not in 1.0, docs/ideas.md): a `Generic` event with timestamp is logged as in `EV04` with key `generic` | L15-EVT-003, OQ-178 |
| EV06 | `menu.events` | `dial.press` | highlight on `Cancel Last` | `closed` | **Backlog** (not in 1.0, docs/ideas.md): `log:Cancel Last`; the previous event stays in the log; `send:eventMarked { eventKey: "cancelLast" }` | L15-EVT-004 |
| EV07 | `menu.events` | `dial.rotate` | - | same | **Backlog** (not in 1.0, docs/ideas.md): highlight through the entries of the page (left column top to bottom, then right, OQ-167); stops at the ends | L15-EVT-001, OQ-167 |

The event list comes from the setup profile (22 names on two pages, `Generic` always first, L15-SET-090); the keys are the camel-case forms of the labels (`generic`, `oxygen`, `ivAccess`, `nitroglycerin`, `morphine`, `cancelLast`, `intubation`, `cpr`, `epinephrine`, `atropine`, `lidocaine`, `asa`, `heparin`, `thrombolytic`, `glucose`, `naloxone`, `transport`, `adenosine`, `vasopressin`, `amiodarone`, `dopamine`, `bicarb`).

### transmission

TRANSMIT opens the `Transmit` menu (`TX01`); `TX02`..`TX07`, `TX09`..`TX11` are implemented for the reports `12-Lead` and `Event Summary`; `TX04` (snapshot) and `TX08` (instructor failure) stay in the backlog. The status messages are added at the entry of a state and removed at its exit. `tx.send` (menu row `Send`) resolves the report and the site from the menu choices or the setup profile; `tx.start { report, site }` starts without the menu (automatic transmission, L15-SET-080: raised by `AQ15`). `Send` while a transmission runs and `Cancel...` while `idle` have no effect (OQ-380). A power off ends the region without a report.

States: `idle`, `attempting` (2 s), `connecting` (3 s), `transmitting` (5 s). The report types are `12-Lead` and `Event Summary` (the others are backlog, OQ-382); the sites come from the setup profile.

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> attempting: Send
  attempting --> connecting: 2 s
  connecting --> transmitting: 3 s
  transmitting --> idle: 5 s, completed
  attempting --> idle: failed or cancelled
  connecting --> idle: failed or cancelled
  transmitting --> idle: failed or cancelled
```

| State | Entry | Exit | Source |
| --- | --- | --- | --- |
| `attempting` | `msg+attemptingToTransmit` (status); `start:timer.tx.attempt` 2 s | message removed | L15-REP-021, OQ-095 |
| `connecting` | `msg+connectingTo { site }` (status); `start:timer.tx.connect` 3 s | message removed | L15-REP-021, OQ-095 |
| `transmitting` | `msg+transmittingTo { site }` (status) with the progress `XX% Transmitted`, 0 to 100 % in 5 s (OQ-194); `start:timer.tx.send` 5 s | message removed | L15-REP-021, OQ-095, OQ-194 |

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| TX01 | `*` | `press.transmit` | not `aed.manualConfirm`, not `aed.manualPasscode` | `menu.transmit` | `raise:ui.open transmit` (`SC-160`: `Send` selected, `Report` and `Site` with the values in force, `Cancel...`; 30 s); also while a transmission runs (L15-REP-020, TX11). TRANSMIT does not open the `Not Implemented` panel (L15-OPT-008) | L15-REP-020, L15-CTL-041, L15-OPT-008 |
| TX02 | `idle` | `tx.send` (menu row `Send`) or `tx.start` | no sites in the profile | same | `msg+noSitesDefined 3 s` | L15-REP-023 |
| TX03 | `idle` | `tx.send` or `tx.start` | a site exists, report is not `Snapshot` | `attempting` | as entry | L15-REP-021 |
| TX04 | `idle` | `tx.send` | a site exists, report is `Snapshot` | same | **Backlog** (not in 1.0, docs/ideas.md; M14 offers `12-Lead` and `Event Summary` only, OQ-382): `raise:acquisition.snapshot` (`AQ19`); the transmission starts after `AQ20` | L15-REP-026 |
| TX05 | `attempting` | `timer.tx.attempt` | no failure commanded | `connecting` | `msg-attemptingToTransmit`; as entry | L15-REP-021 |
| TX06 | `connecting` | `timer.tx.connect` | no failure commanded | `transmitting` | `msg-connectingTo`; as entry | L15-REP-021 |
| TX07 | `transmitting` | `timer.tx.send` | no failure commanded | `idle` | `msg-transmittingTo`, `msg-transmittedPercent`; `msg+transmissionCompleted 3 s`; `send:reportTransmitted { reportKind, site, at }`; `log:Transmission complete`. The transmission report print (`PR03`) and the receiving-station view are not built | L15-REP-021, L15-REP-024 |
| TX08 | `attempting`, `connecting`, `transmitting` | `server.transmissionFail { kind }` | - | `idle` | **Backlog** (not in 1.0, docs/ideas.md; the failure part of L15-REP-022): one message for 3 s for every kind (`unableToConnect`, `unableToTransmit`, `failed`; OQ-195); the failure is logged; the transmission report is printed | L15-REP-022, L15-REP-024, OQ-195 |
| TX09 | `attempting`, `connecting`, `transmitting` | `tx.cancel` (menu row `Cancel...`) | - | `idle` | `msg+transmissionCancelled 3 s`; `log:Transmission cancelled` | L15-REP-022, L15-REP-024 |
| TX10 | `transmitting` | `timer.tx.percent` (1 s) | - | same | progress percentage redrawn: 0, 20, 40, 60, 80 percent at 0, 1, 2, 3, 4 s of the sending (`msg+transmittedPercent`; `timer.tx.percent`) | L15-REP-021, OQ-194 |
| TX11 | `*` | `ui.transmitReport { report }`, `ui.transmitSite { site }` | menu row `Report` or `Site` | same | the `Report` and `Site` rows of `SC-160` open the drop-downs `SC-161` and `SC-162`; the choice is used by the next `Send` (`ui.transmitReport`, `ui.transmitSite`) | L15-REP-020 |

### wireless

**Backlog** (not in 1.0, docs/ideas.md): the region `wireless` is a single-state placeholder; a press on the outlined wireless tile opens the `Not Implemented` panel (`UI04`). The status bar tile follows the setup field `transmission.wireless` (L15-REP-025). The rows below describe Wireless Setup of the device, which is not in 1.0 (docs/ideas.md).

States: `disabled`, `notConnected`, `searching`, `connecting`, `connected`. The tile (L15-SCR-012, `SC-011`) shows the state: connected (lit indicator), not connected (black), disabled (red X).

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| WL01 | `*` | `wireless.open` (backlog: the wireless tile and `AR17` raise it once Wireless Setup is built; in 1.0 the tile opens the `Not Implemented` panel, `UI04`) | - | same | **Backlog** (not in 1.0, docs/ideas.md): `screen:SC-170`: `Connect` (connected device name or `(Not Connected)`), `Search Filter` (`On`, `Off`), `Passcode...` (`0000`), `Wireless` (`On`, `Off`), `Disconnect`; footer `Device ID: <device ID>` | L15-REP-027 |
| WL02 | `notConnected`, `connected` | `dial.press` on row `Connect` | - | same | **Backlog** (not in 1.0, docs/ideas.md): drop-down `SC-171`: `(Not Connected)`, `Find Devices...`, known receiver names | L15-REP-028 |
| WL03 | `notConnected`, `connected` | `dial.press` on `Find Devices...` | - | `searching` | **Backlog** (not in 1.0, docs/ideas.md): panel `SC-172` titled `When device appears, select Stop` with two columns of found names (newest first) and a `Stop` button; messages on the progress of the search (OQ-196) | L15-REP-028, OQ-196 |
| WL04 | `searching` | `server.wirelessDevices { names }` | - | same | **Backlog** (not in 1.0, docs/ideas.md): add names at the top of the list | L15-REP-028 |
| WL05 | `searching` | `dial.press` on `Stop` | - | `notConnected` | **Backlog** (not in 1.0, docs/ideas.md): message about the end of the search (OQ-196); the panel closes to `SC-170` | L15-REP-028, OQ-196 |
| WL06 | `notConnected`, `connected` | `dial.press` on a receiver name | wireless on | `connecting` | **Backlog** (not in 1.0, docs/ideas.md): `msg+connectingTo { name }` (status) | L15-REP-029 |
| WL07 | `connecting` | `timer.wl.connect` (2 s, OQ-196) | - | `connected` | **Backlog** (not in 1.0, docs/ideas.md): `msg-connectingTo`; confirmation message with the name for 3 s; `tone:tone-alert`; tile indicator lit (`#9BDFEC`) | L15-REP-029, L15-SCR-012 |
| WL08 | `connected` | `dial.press` on `Disconnect` | - | `notConnected` | **Backlog** (not in 1.0, docs/ideas.md): the connection ends and the receiver is forgotten; indicator black | L15-REP-029 |
| WL09 | `connected` | `server.wirelessLost` | - | `notConnected` | **Backlog** (not in 1.0, docs/ideas.md): message about the lost connection for 3 s (OQ-196); indicator black | L15-REP-029, OQ-196 |
| WL10 | `*` | `dial.press` on row `Wireless` | value `Off` | `disabled` | **Backlog** (not in 1.0, docs/ideas.md): the tile shows a red `#E02020` X over it; the connection ends | L15-REP-029, L15-SCR-012 |
| WL11 | `disabled` | `dial.press` on row `Wireless` | value `On` | `notConnected` | **Backlog** (not in 1.0, docs/ideas.md): the X is removed | L15-REP-029 |
| WL12 | `*` | `dial.press` on `Search Filter`, `Passcode...` | - | same | **Backlog** (not in 1.0, docs/ideas.md): `Search Filter` toggles `On`, `Off`; `Passcode...` opens the passcode entry (`SC-173`, default `0000`, no effect on the simulation) | L15-REP-027, L15-SCR-126 |

### alarms

Placeholder: the alarm system is deferred (05-alarms). The region exists so that the machine shape and the region names are stable. It has the single state `off`.

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| AL01 | `off` | `press.alarms` | no COHb or MetHb advisory | same | no effect | L15-CTL-031 |
| AL02 | `off` | `press.alarms` | COHb or MetHb advisory | same | handled by `SP13`; the bell stays drawn with a red cross (`L15-SCR-021`) | L15-SPO-009, L15-SCR-021 |
| AL03 | `off` | any alarm condition | - | same | no tone, no message, no flashing; `metronomeRunning` and `pacerOn` stay available as guards for the later alarm system (L15-CPR-007, L15-PAC-024) | L15-CPR-007, L15-PAC-024, 05 alarms |

### Archives mode

**Backlog** (not in 1.0, docs/ideas.md): the machine has no `archives` state; `Archives...` opens the `Not Implemented` panel (L15-OPT-008, `UI41`, `UI42`). The rows below describe archives mode of the device, which is not in 1.0 (docs/ideas.md).

`archives` is a top-level state ([Top level](#top-level)). Monitoring ends; the record is saved and closed (L15-PWR-031). Archives mode is left only by turning the device off (ON held 2 s, `TOP14`).

```mermaid
stateDiagram-v2
  [*] --> main
  main --> print: Print...
  main --> edit: Edit...
  main --> delete: Delete...
  main --> send: Send Data...
  print --> main: HOME
  edit --> main: HOME
  delete --> main: HOME
  send --> main: HOME
```

| State | Entry | Source |
| --- | --- | --- |
| `main` | `screen:SC-100`: full-screen `Options / Archives` with `Send Data...`, `Edit...` (right column), `Print...`, `Delete...`; footer `Turn power off to exit Archives Mode` | L15-PWR-031, L15-SCR-130 |
| `print` | `screen:SC-101` `Options / Archives / Print`: rows `Print`, `Patient` (record list), `Report` (`Event Summary`, `Trend Summary`, `Vital Signs`, `12-Lead`), `Format` (`3-Channel`, `4-Channel`; 12-lead only), `Cancel` | L15-PWR-033 |
| `edit` | `screen:SC-102` `Options / Archives / Edit`: `Patient` (record ID list) then `Last Name`, `First Name`, `Patient ID`, `Incident`, `Age`, `Sex`; only blank fields can be edited | L15-PWR-034 |
| `delete` | `screen:SC-103` `Options / Archives / Delete`: rows `Delete`, `Patient`, `Undo` | L15-PWR-035 |
| `send` | `screen:SC-104` `Options / Archives / Send Data`: rows `Send`, `Patient` (`All Patients` or a record), `Report` (`All`, `Event Summary`, `Trend Summary`, `Vital Signs`, ...), `Site`, `Connection...`, `Cancel...` | L15-PWR-036 |

Record lists (`SC-105`): the patient name (`NOVAK, JAN` form) or, without a name, the record ID, with date and time right aligned (`05 JUN 26 09:14:30`, `DD MMM YY HH:MM:SS`), newest first; the first entry of the send list is `All Patients` (L15-PWR-037). Passcodes are not simulated (L15-PWR-038).

| ID | from | event | guard | to | actions | source |
| --- | --- | --- | --- | --- | --- | --- |
| AR01 | `menu.optionsArchives` | `dial.press` on `No` | - | `menu.options` | **Backlog** (not in 1.0, docs/ideas.md): back to the Options menu (`UI41`) | L15-PWR-030 |
| AR02 | `menu.optionsArchives` | `dial.press` on `Yes` | - | - | **Backlog** (not in 1.0, docs/ideas.md): `raise:archives.enter` (`TOP13`) | L15-PWR-031 |
| AR03 | `on` | `archives.enter` (entry actions of `archives`) | - | `archives.main` | **Backlog** (not in 1.0, docs/ideas.md): save and close the record (server report store); monitoring ends (no waveforms, values, therapy); any charge is removed without a message; pacing stops; metronome, NIBP and printing stop (OQ-197); `screen:SC-100`; messages cleared | L15-PWR-031, L15-PWR-006, OQ-197 |
| AR04 | `main` | `dial.rotate` | - | same | **Backlog** (not in 1.0, docs/ideas.md): the highlight moves row by row: left column top to bottom, then right column (OQ-167) | L15-SCR-130, OQ-167 |
| AR05 | `main` | `dial.press` | row `Print...` | `print` | **Backlog** (not in 1.0, docs/ideas.md): `screen:SC-101` | L15-PWR-033 |
| AR06 | `main` | `dial.press` | row `Edit...` | `edit` | **Backlog** (not in 1.0, docs/ideas.md): `screen:SC-102` | L15-PWR-034 |
| AR07 | `main` | `dial.press` | row `Delete...` | `delete` | **Backlog** (not in 1.0, docs/ideas.md): `screen:SC-103` | L15-PWR-035 |
| AR08 | `main` | `dial.press` | row `Send Data...` | `send` | **Backlog** (not in 1.0, docs/ideas.md): `screen:SC-104` | L15-PWR-036 |
| AR09 | `print`, `edit`, `delete`, `send` | `press.home` | - | `main` | **Backlog** (not in 1.0, docs/ideas.md): back to `SC-100` | L15-PWR-032 |
| AR10 | `print` | `dial.press` | row `Print` | same | **Backlog** (not in 1.0, docs/ideas.md): `raise:print.job { record, report, format }` (`PR03`) | L15-PWR-033, L15-OPT-006 |
| AR11 | `print` | `dial.press` | row `Cancel` | same | **Backlog** (not in 1.0, docs/ideas.md): the running print job stops | L15-PWR-033 |
| AR12 | `edit` | `dial.press` | a blank field (`Last Name`, `First Name`, `Patient ID`, `Incident`) | same (entry) | **Backlog** (not in 1.0, docs/ideas.md): character entry (`SC-089`); only blank fields can be edited | L15-PWR-034, L15-SCR-125 |
| AR13 | `delete` | `dial.press` | row `Delete` | same | **Backlog** (not in 1.0, docs/ideas.md): the selected record is removed from the list | L15-PWR-035 |
| AR14 | `delete` | `dial.press` | row `Undo` | same | **Backlog** (not in 1.0, docs/ideas.md): the last deleted record is restored until another archive operation is done | L15-PWR-035 |
| AR15 | `send` | `dial.press` | row `Send` | same | **Backlog** (not in 1.0, docs/ideas.md): `raise:tx.start { patient, report, site }` (`TX03`) | L15-PWR-036, L15-REP-021 |
| AR16 | `send` | `dial.press` | row `Cancel...` | same | **Backlog** (not in 1.0, docs/ideas.md): `raise:tx.cancel` (`TX09`) | L15-PWR-036, L15-REP-022 |
| AR17 | `send` | `dial.press` | row `Connection...` | same | **Backlog** (not in 1.0, docs/ideas.md): `raise:wireless.open` (`WL01`) | L15-PWR-036, L15-REP-027 |
| AR18 | `main` | any `press.*` except `press.on`, `press.home` | - | same | **Backlog** (not in 1.0, docs/ideas.md): no effect (OQ-197) | L15-PWR-031, OQ-197 |
| AR19 | `main`, sub-panels | `timer.onHold` | - | `off` | **Backlog** (not in 1.0, docs/ideas.md): `TOP14` | L15-PWR-032 |

## Cross-region interactions

The regions only meet through the rows below. Each row names the rows of the regions that carry it out; the requirements are cited there.

| ID | Interaction | Rule | Rows | Source |
| --- | --- | --- | --- | --- |
| X01 | ON while pacing | A short press or a 2 s hold of ON does not turn the device off while `pacerOn`: `tone-alert` and `Pacing in Progress` for 3 s. | `TOP10`, `TOP11`, `PC20` | L15-PAC-021, L15-PWR-003, 09 P21 |
| X02 | SYNC and PACER exclude each other | SYNC is refused while the pacer is on (`tone-alert`, `Pacing in Progress`); PACER pressed with Sync on switches Sync off and turns pacing on. | `TH102`, `PC23`, `TH113`, `PC04` | L15-SYN-002, L15-SYN-012, 08 S03, S15, 09 P24, P28 |
| X03 | CPR while pacing | CPR is refused while the pacer is on (`tone-alert`, `Pacing in Progress`); the metronome state does not change. | `PC24`, `ME14` | L15-PAC-033, 09 P25, OQ-162 |
| X04 | CHARGE stops pacing | CHARGE pressed while the pacer is on stops pacing at the press (pacer line and LED off, `Pacing Stopped` appears in the lower row, `log:Pacing X Stopped`), then the Manual charge starts as without pacing (`Manual Mode` charging panel, HR number returns within about 1 s). The same also when the charge is refused. | `PC19`, `TH073`..`TH075` | L15-PAC-022, L15-MAN-016, 09 P20 |
| X05 | PACER while charging or charged | PACER pressed with a charge present disarms (Manual disarm, 07) and then turns pacing on (`PC01`..`PC03`). | `TH084`, `TH086`, `PC04` | L15-MAN-016, 07 M16, 09 P05 |
| X06 | ANALYZE in Manual enters AED mode | ANALYZE in a Manual state (also Sync on, also pacing) enters AED mode: any charge is removed silently, Sync goes off, pacing stops (`Pacing Stopped`), the metronome of Manual stops (OQ-198), channel 1 changes to `Paddles` with `Switching Primary to Paddles` (3 s) when it was a limb lead; without a cable the AED shows `Connect cable`, without pads `Connect electrodes`, otherwise analysis starts at once. | `TH012`..`TH014`, `PC25`, `EC16`, `ME07` | L15-AED-001, L15-AED-073, L15-SYN-010, 06 A40, 07 M27, 08 S16, 09 P26 |
| X07 | Manual access from AED mode | ENERGY SELECT, CHARGE or PACER in an AED state ask for Manual mode according to the setup (`manualDirect`, `aedDirect`, confirm once or always, passcode once or always, restricted); the pressed key's own action is not performed (`manual.idle` on entry). | `TH051`..`TH062` | L15-AED-060..064, 06 A29..A36, 09 P04 |
| X08 | Lead-off in demand pacing | An electrode of the channel 1 lead coming off while the pacer is on in `Demand`: within 0.6 s the effective mode switches to `Non-Demand` (the setting stays `Demand`), pacing continues regardless of rhythm, the pacer line moves to the upper row and the lead-off message takes the lower row, the HR header changes to the next source (`PR (SpO2)`), channel 1 is dashed. When the electrode returns everything reverts. | `EC10`, `EC11`, `PC14`, `PC15`, `EC21`, `MS` rows | L15-PAC-015, L15-ECG-005, 09 P15, P16, OQ-148 |
| X09 | HR source fallback | The HR area shows, in this order, `HR` (the ECG gives a rate), `PR (SpO2)` (ECG lost, SpO2 pulse rate available), `PR (NIBP)` (ECG lost, no SpO2 rate, NIBP pulse available), `---` (none). The first source that is available is used; the header changes within 0.6 s of the loss; when the ECG returns the header goes back to `HR`. | `EC20`..`EC23`, `SP04`, `SP06`, `SP07`, `NB07` | L15-ECG-013, L15-SCR-033, L15-SPO-007 |
| X10 | Message-row promotion | The message area has two rows. A single message uses the lower row (row 2). A `status` message (pacer line, `Sync Mode`, `CPR: ...`) is alone in row 2 and moves to row 1 as soon as an `alarm`, `prompt` or `lower` message appears; the more urgent message then takes row 2. With more than two messages the two most urgent (class `prompt` > `alarm` > `status` > `info`, newest first) are shown. | `MS01`..`MS04` (`rows()`) | L15-SCR-020, L15-MSG-001, L15-MSG-003, OQ-110, OQ-147, OQ-159 |
| X11 | Pacing and channel 1 | PACER with channel 1 on `Paddles` changes channel 1 to `II` (`Switching Primary to Lead II`, 3 s); with no ECG cable `Connect ECG Leads` shows and the effective mode is `Non-Demand`; the pads cannot sense ECG while pacing, and `Paddles` is not selectable with LEAD while the pacer is on. | `PC01`, `PC03`, `EC03`, `EC04`, `EC17` | L15-PAC-012, L15-PAC-032, 09 P01, OQ-161, OQ-186 |
| X12 | HR dashes while pacing | While the pacer is on with a current above 0 the HR value shows dashes (also when pulses are inhibited); at 0 mA the HR is numeric. After a shock the HR shows dashes until the next HR update. | `EC24`, `TH042`, `TH108` | L15-SCR-032, L15-PAC-017, OQ-132, OQ-160 |
| X13 | Therapy pads off | Pads removed: AED prompts per the control matrix (`TH0xx`), Manual panels and `Connect electrodes` (`TH073`..), pacing `PC21` (current 0, `Pacing Stopped`, `Connect electrodes`), channel 1 `Paddles` dashed (`EC12`); a running 12-lead continues (L15-L12-013). | `TH020`..`TH028`, `PC21`, `EC12` | L15-AED-010, L15-PAC-020, L15-ECG-004, L15-L12-013 |
| X14 | Therapy cable off | Cable lost: AED `Connect cable` or the cause of a disarm (`TH0xx`), Manual `Connect cable` with `Cannot Charge` after CHARGE (`TH075`), pacing `PC26` (`Connect cable` panel); the energy tile is not drawn while the cable is not connected. | `TH020`..`TH028`, `TH075`, `TH116`, `PC02`, `PC26` | L15-MAN-017, L15-MAN-018, L15-PAC-030, 09 P27, OQ-135 |
| X15 | Metronome and AED CPR intervals | The CPR interval of the AED starts the metronome with `Adult - No Airway` (30:2) and stops it at the end of the interval, at ANALYZE or on power off; CPR silences and resumes it; the ratio cannot be changed in AED mode. In Manual mode CPR starts it with the menu; Stop Metronome stops it. | `TH045`..`TH050`, `ME01`..`ME09` | L15-CPR-004, L15-CPR-006, L15-AED-020, L15-AED-026 |
| X16 | Menus over therapy panels | OPTIONS (not in AED states), EVENT (the `Not Implemented` panel, L15-OPT-008), CPR, LEAD, SIZE open their menus over a therapy panel without changing the therapy state; no menu opens over the pacing dialog: OPTIONS, EVENT, LEAD, SIZE and 12-LEAD close the dialog first and the pressed key's menu opens over the pacer line (`PC10`); HOME SCREEN closes the menu but not the therapy panel; CHARGE, ENERGY SELECT and PACER close an open menu (`menu.close`) and act. | `UI07`, `UI13`, `UI15`, `EV01`, `TH073`, `PC10`, `PC11` | OQ-138, OQ-150, L15-CTL-034, 06 matrix |
| X17 | Shock delivered | Every delivered shock increments the counter, writes `Shock X, NNNJ`, sends `defibrillate`, shows the discharge display (screen dimmed, tiles grey, HR dashes), and with auto print on creates a shock report (3 s before, 5 s after). | `TH042`, `TH108`, `PR06` | L15-AED-018, L15-MAN-021, L15-REP-003 |
| X18 | Power off and Archives | `TOP11`, `TOP12`, `AR03` end every region: record saved, any charge removed without message, metronome, NIBP, printing and the 12-lead acquisition stop, menus closed, messages cleared, `powerChanged` sent. Pacing blocks power off (`X01`) but not Archives (OQ-197). | `TOP11`, `TOP12`, `AR03`, `MS05`, `PR07` | L15-PWR-006, L15-PWR-031 |
| X19 | 12-lead, snapshot and trends | The first 12-lead of the record starts ST trending; 1 mm ST deviation for 2.5 min starts an automatic 12-lead (both not in 1.0, `docs/ideas.md`); a transmission of a `Snapshot` first runs the snapshot capture; a running 12-lead stops on PRINT, ANALYZE or the 12-lead cable disconnected (OQ-362), not on pads off or on a change between Manual mode and advisory monitoring. | `AQ15`, `TR03`..`TR05`, `AQ21`, `TX04`, `AQ17` | L15-L12-010, L15-TRD-003, L15-REP-026, L15-L12-013 |
| X20 | Sync without ECG source | In Sync mode CHARGE without an ECG source on channel 1 is refused (`Cannot Charge`); a lost source during Sync markers removes them; a new lead restarts sensing on the new lead. | `TH105`, `EC10`..`EC15` | L15-SYN-004, 08 S04, S06, OQ-181 |
| X21 | Low batteries and charge time | With both batteries below the replace level the charge time is 1.3 times the normal (`bothBatteriesBelowReplace`); the battery regions report levels through `PW01`..`PW06`. | `PW03`, `TH070`..`TH078` | L15-MAN-013, L15-PWR-021, OQ-063 |
| X22 | Alarm-system independent advisory | The COHb and MetHb advisory works with the alarm system deferred and the ALARMS key acts only on it. | `SP12`..`SP14`, `AL01`, `AL02` | L15-SPO-009, L15-CTL-031 |

## Derived outputs

The outputs below are pure functions of the machine state (L15-MSG-005, L15-CTL-092). They are not states of their own.

### LED derivation

An LED follows the state in the same frame (L15-CTL-092); flash patterns start with the LED on. During the boot LED test (`TOP01`..`TOP05`) the rows below are overridden (L15-CTL-088).

| LED | Off | Steady | Flashing | Source |
| --- | --- | --- | --- | --- |
| ON | `off` | `booting`, `on`, `archives` | - | L15-CTL-080 |
| SHOCK | not charged, or the charged panel is gone | - | `aed.charged`, `manual.charged*`: 0.57 s on, 0.47 s off | L15-CTL-081, L15-CTL-004 |
| ANALYZE | idle | `aed.analyzing`, `aed.motion` | `aed.pushAnalyze`: 0.2 s on, 0.2 s off (2.5 Hz) | L15-CTL-082, L15-AED-028 |
| CPR | `metronome.off`, `metronome.silenced` | `metronome.running` | - | L15-CTL-083, L15-CPR-012 |
| SYNC | `syncOn` false | `syncOn` | off for 100 ms at each sensed QRS (`EC18`) | L15-CTL-084 |
| PACER | `pacer.off` | `pacer.on` | dark for about 80 ms at each delivered pulse (`PC16`) | L15-CTL-085, L15-CTL-020 |
| NIBP | `nibp.idle` | `nibp.measuring` | - | L15-CTL-086, L15-CTL-030 |
| ALARMS | no advisory | after ALARMS during an advisory (`SP13`) | advisory active until ALARMS: 2 Hz, 50 % duty (OQ-001) | L15-CTL-087, L15-SPO-009 |
| service | normal operation | self-test failed (`simulation.selfTestResult`, TOP07) | red during the header frame of the boot (`TOP04`) | L15-CTL-010, L15-PWR-001 |
| auxiliary power | `supply.battery` | `supply.aux`, also with the device off | - | L15-CTL-011, L15-CTL-089 |
| battery charging | no battery installed, charge failure, battery supply | all installed batteries full | charging: 1.0 s period, about 50 % duty, with the flashing red bar of the tile | L15-CTL-012, L15-CTL-090 |

The keys 12-LEAD, TRANSMIT, EVENT SUMMARY, PRINT, OPTIONS, EVENT, HOME SCREEN, LEAD, SIZE, CHARGE, ENERGY SELECT, RATE, CURRENT and PAUSE have no LED (L15-CTL-091).

### Panel resolution

The screen shows these layers from the bottom up; each higher layer covers the lower ones in its own area (channel 1 and the vital column stay visible, L15-SCR-051).

1. `booting` and `archives` screens replace everything (`SC-001`..`SC-003`, `SC-100`..`SC-105`).
2. The home screen (`SC-004`): channels, vital column, tiles, status bar, message area.
3. A therapy panel or dialog of the `therapy` region (AED panels, Manual panels, confirmation, passcode, energy dialog), or the `pacer` dialog, or the pacer panel `Connect electrodes` / `Connect cable` of `on.view.noElectrodes`; the therapy region and the pacer never show a panel at once because pacing is Manual-only and the therapy region is then in `manual.idle` or `manual.energySelect`.
4. A menu or dialog of the `ui` region, the 12-lead prompts, the transmit menu and the wireless dialogs (`menu.<id>`), opened over layer 3 without changing its state (OQ-138).
5. The message area (rows from `messages`), the outline and the discharge dimming are drawn on the layers beneath by their owners.

### Dial routing

`dialFree` is true when no consumer below holds the speed dial. The first matching entry takes the rotation and the press:

| Order | Consumer | Rotation | Press | Source |
| --- | --- | --- | --- | --- |
| 1 | `ui.menu.*` open (also 12-lead prompts, transmit, wireless) | moves the highlight, changes the value | selects, confirms | L15-CTL-053, L15-SCR-051 |
| 2 | `aed.manualConfirm`, `aed.manualPasscode` | moves `Yes` / `No`, changes the digit | confirms, accepts the digit | L15-AED-061..064, 06 A31..A35 |
| 3 | `manual.energySelect`, `manual.idle` with the energy dialog | steps the energy one level | closes the dialog | L15-MAN-003, L15-MAN-004, L15-MAN-006 |
| 4 | `manual.charging`, `manual.charged*`, `aed.shockAdvised`, `aed.chargeComplete`, `aed.charged` | no effect | disarms | L15-MAN-020, 06 A18, 07 M11 |
| 5 | `pacer.on.view.dialog` | value +-5 per detent | closes the dialog | L15-PAC-002, L15-PAC-027, OQ-150 |
| 6 | other `aed.*` states | no effect | no effect | 06 control matrix |
| 7 | `home` (Manual, advisory monitoring, pacing line, no dialog) | moves the outline (`UI01`, `UI02`) | opens the menu of the outlined area | L15-CTL-053, L15-SCR-050 |

## Event log entries

The `log:<text>` actions write entries of the patient record (L15-REP-011); the record is the Event Summary of L15-REP-010. Vital signs of all active parameters are logged every 5 minutes and with each event (L15-REP-012).

| Entry text | Category | Written by rows | Source |
| --- | --- | --- | --- |
| `Check patient` | monitoring | `advisory.checkPatient` entry | L15-REP-011, L15-AED-072 |
| `Replace battery` | monitoring | `PW03` | L15-REP-011, L15-PWR-021 |
| `12-lead`, `NIBP` | monitoring | `AQ15`, `NB07` | L15-REP-011 |
| `Connect electrodes`, `Motion`, `Analysis`, `Analysis stopped`, `Shock advised`, `No shock advised` | AED | AED rows `TH0xx` (entries of the AED states) | L15-REP-011, 06 transitions |
| `Metronome on`, `Metronome off`, `Age-airway changed` | metronome | `ME01`, `ME02`, `ME05`..`ME08` | L15-CPR-009, L15-REP-011 |
| `Manual mode`, `Charge removed`, `Shock X, NNNJ` | defibrillation | Manual rows `TH0xx` | L15-REP-011, 07 transitions |
| `Sync on`, `Sync off` | sync | `TH100`..`TH115` | L15-REP-011, 08 transitions |
| `Pacing X Started`, `Set`, `Changed`, `Stopped`, `Paused` | pacing | `PC05`, `PC06`, `PC12`, `PC18`, `PC19`, `PC29` | L15-PAC-025 |
| `Transmission complete`, `Transmission cancelled` | transmission | `TX07`, `TX09` | L15-REP-024 |

The backlog rows `EC27`, `IP06`, `UI37`, `AQ20`, `EV04` to `EV06` and `TX08` write no entry, and neither does PRINT (`PR01`, `PR05`). Alarm entries belong to the deferred alarm system. `X` in `Pacing X ...` and the sync annotation of `Shock X, NNNJ`: OQ-333.

## Timers

All timers run on the injected `Clock`; nothing reads real time. The table lists every timer with its duration; per-region details are in the region sections.

| Timer | Duration | Region | Source |
| --- | --- | --- | --- |
| `timer.onHold` | 2 s | top level | L15-PWR-002 |
| `timer.lampTest` | 1.1 s (key LEDs), then the status LEDs 1.0 s | top level | L15-PWR-001, L15-CTL-088 |
| `timer.boot.white`, `.splash`, `.headers` | 0.1 s, 6.9 s, 1.0 s (8 s in all) | top level | L15-PWR-001, L15-PWR-011, OQ-174 |
| `timer.batteryTick` | period OQ-176 | `power` | L15-PWR-024, OQ-176 |
| `timer.analysis`, `.motionMax`, `.charge`, `.chargeReady`, `.autoDisarm`, `.disarm`, `.discharge`, `.delivered`, `.syncBlank`, `.noShock`, `.cprStart`, `.cprSecond`, `.voiceRepeat`, `.menuTimeout` (energy dialog) | see [therapy timers](#therapy) | `therapy` | 06, 07, 08 |
| `timer.disarmMsg` | 0.4 s | `therapy` | L15-MAN-020 |
| `timer.pulse` | 60 / effective rate s | `pacer` | L15-PAC-013 |
| `timer.dialogTimeout` | 30 s | `pacer` | L15-SCR-052, L15-PAC-027 |
| `timer.leadLost` | 0.6 s | `pacer`, `ecg` | L15-PAC-015, L15-ECG-005 |
| `timer.alarmRepeat` | 30 s | `pacer` | L15-PAC-020 |
| `timer.pacingSet` | 10 s without change | `pacer` | L15-PAC-025 |
| `timer.tock` | 600 ms | `metronome` | L15-CPR-001 |
| `timer.ventilation` | 2 s per ventilation (no-airway ratios) | `metronome` | L15-CPR-003, OQ-060 |
| `timer.menuOpen`, `timer.traceStart` | 0.1 s, 0.4 s | `ecg` | L15-ECG-002 |
| `timer.hrFirst`, `timer.hrUpdate`, `timer.initialRhythm` | 2-4 s (3 s), 2 s or every beat, 8 s (backlog, `EC27`) | `ecg` | L15-ECG-013, L15-SCR-039, L15-REP-013 |
| `timer.spo2Warmup`, `.spo2Search`, `.spo2Inactive`, `.spo2View`, `.advisoryBlink` | 20 s, up to 10 s, 10 s, 10 s, 1 Hz | `spo2` | L15-SPO-001, 002, 006, 009 |
| `timer.nibpInit`, `.nibpMeasure`, `.nibpSecond`, `.nibpMsg` | 3 s, 35-45 s (seeded), 1 s, 3 s | `nibp` | L15-NBP-001, 002, 005 |
| `timer.co2Init`, `.co2Autozero`, `.co2AutozeroPeriod`, `.apnea` | 18 s, 2 s, 60 min (off by default), 30 s | `co2` | L15-CO2-001, 004, 007 |
| `timer.ipZeroing`, `.ipMsg` | 3 s, 2 s | `ip` | L15-IP-002 |
| `timer.trendSample` | 30 s | `trends` | L15-TRD-001 |
| `timer.msg.<key>` | 3 s unless the catalogue says otherwise | `messages` | L15-MSG-002 |
| `timer.menuTimeout` | 5, 10 or 30 s (setup); 30 s fixed for pacing, 12-lead and transmit | `ui` | L15-SCR-052, L15-SET-011 |
| `timer.promptOpen`, `.promptFade`, `.acquire`, `.analyze`, `.noiseCancel`, `.snapshot`, `.printStart` | about 1 s, 0.3 s, 11 s, 1.2 s, 30 s, 8 s, about 1 s | `acquisition` | L15-L12-003..006, L15-REP-026 |
| `timer.printJob` | about 4 s | `printer` | L15-TRD-009 |
| `timer.tx.attempt`, `.connect`, `.send`, `.percent` | 2 s, 3 s, 5 s, 1 s | `transmission` | L15-REP-021, OQ-095, OQ-194 |
| `timer.wl.connect` | 2 s | `wireless` | L15-REP-029, OQ-196 |

## Effects

The machine emits typed effects through `emit()`; the device host executes them. The `actions` column of the tables uses these names (`tone:`, `voice:`, `send:`, `log:`):

| Effect | Written in the tables as | Executed by |
| --- | --- | --- |
| `playTone(key)`, `stopTone(key)` | `tone:<id>`, `tone-stop:<id>` | audio service (ids of 12-messages-and-sounds) |
| `playVoice(key)` | `voice:<id>` | audio service |
| `sendAction(DeviceAction)` | `send:<action>` | session client (to the server, `docs/architecture/protocol.md`) |
| `logEvent(EventLogEntry)` | `log:<text>` | session client (patient record, server) |
| `startReport(ReportRequest)` | `raise:print.job`, `raise:tx.start` | session client (the server renders; no protocol action, OQ-193) |

LED states, messages and screens are not effects: they are part of the machine's context and are read by the renderer (`led:`, `msg+`, `screen:`).

## Testing rules

- Every requirement in this specification maps to at least one test of the machine (unit, fake clock) or of the rendered screen (screenshot). See `conformance.md`.
- Every transition row of this file (IDs `TOP`, `PW`, `TH`, `PC`, `ME`, `EC`, `SP`, `NB`, `CO`, `IP`, `TP`, `TR`, `MS`, `UI`, `DS`, `AQ`, `PR`, `EV`, `TX`, `WL`, `AL`, `AR`, `X`) gets one test that names the row ID in its title, drives the `event` from the `from` state with the `guard` true, and asserts the `to` state, the changed context and the emitted effects of the `actions` column. Tests that need the screen use the `SC-nnn` id of the catalogue.
- Machine tests use `createActor(monitorL15Machine, { clock: fakeClock, input })` and assert state values, context and emitted effects. The `Rng` is seeded (NIBP duration, noise).
- Timer tests advance the fake clock by the exact duration of the [Timers](#timers) table and one millisecond less (must not have fired).
- No test sleeps in real time.
- A guard that reads another region's state does so only through the named guards listed in [Transition tables](#transition-tables).
- Rows that cite an `OQ-nnn` are tested with its working default; when the question is answered the row and the test change together.
