import { createEffect, createMemo, createRoot, createSignal, onCleanup } from "solid-js";
import { createActor } from "xstate";

import type { DeviceContext } from "@openresus/device-sdk";
import type { TwelveLeadPublication } from "@openresus/device-sdk/twelve-lead";
import { systemWallClock } from "@openresus/kernel";
import type { Clock, WallClock } from "@openresus/kernel";
import type {
  MonitorB8DeviceCommand,
  MonitorB8SetupProfile,
  MonitorB8Status,
} from "@openresus/protocol";

import { createLocalTime } from "./local-time.js";
import {
  alarmToneSignalsFor,
  eventOfCommand,
  monitorB8Machine,
  screenViewOf,
  statusOf,
} from "./machine/index.js";
import { createBreathDetector } from "./monitoring/detectors/breath-detector.js";
import { createPulseRelay } from "./monitoring/detectors/pulse-relay.js";
import { createQrsDetector } from "./monitoring/detectors/qrs-detector.js";
import { runTicks } from "./runtime-ticks.js";
import { alarmToneRequestOf } from "./sound/alarm-tone-request.js";
import { createSoundEngine } from "./sound/tone-engine.js";
import { createTwelveLeadRecords } from "./twelve-lead/acquisition.js";
import { createDeviceHistory } from "./twelve-lead/device-history.js";

import type { TargetSource } from "./input/focus-target.js";
import type { MachineSnapshot, MonitorB8Event, ScreenView, TargetView } from "./machine/index.js";
import type { SoundStatus } from "./sound/sound-status.js";
import type { SoundEngine } from "./sound/tone-engine.js";
import type { ToneId } from "./sound/tone-table.js";
import type { TwelveLeadRecords } from "./twelve-lead/acquisition.js";
import type { DeviceHistory } from "./twelve-lead/device-history.js";
import type { TwelveLeadSources } from "./twelve-lead/twelve-lead-sources.js";
import type { Accessor } from "solid-js";
import type { Actor } from "xstate";

/** A running MonitorB8: the machine and the signals the view reads. */
export interface MonitorB8Runtime {
  /** The state of the machine. */
  readonly snapshot: Accessor<MachineSnapshot>;
  /** The injected session clock of the host; the sweeps of the waveform fields draw for its time. */
  readonly clock: Clock;
  /**
   * The clock time as the screen reads it: it changes every {@link SCREEN_TICK_MS} of the injected
   * clock while the welcome screen shows, so that its progress bar fills (B8-PWR-012), and at every
   * half second of the clock while the normal screen shows, so that the colon of the time blinks
   * (B8-SCR-024), and at every quarter second while the cuff pressure of NIBP is shown (B8-NBP-006);
   * no timer runs otherwise.
   */
  readonly tick: Accessor<number>;
  /** The status the device reports (B8-PWR-047). */
  readonly status: Accessor<MonitorB8Status>;
  /** The 12-lead records of the device and its requests to open the shared view (B8-L12-016, B8-L12-031). */
  readonly twelveLead: TwelveLeadPublication;
  /** What the traces of the 12-lead view are drawn from: the signal history and the records (B8-L12-010). */
  readonly twelveLeadSources: TwelveLeadSources;
  /** Sends an event to the machine. */
  readonly send: (event: MonitorB8Event) => void;
  /** Stops the machine and the reactive root. */
  readonly dispose: () => void;
}

export { SCREEN_TICK_MS } from "./runtime-ticks.js";

/** The machine of MonitorB8 as it runs. */
type MonitorB8Actor = Actor<typeof monitorB8Machine>;

/** Test seams of {@link createMonitorB8Runtime}. */
export interface MonitorB8RuntimeOptions {
  /** The status of a tone; the manifest `SOUND_STATUS` when omitted. */
  readonly soundStatus?: (id: ToneId) => SoundStatus;
  /** Builds the focus targets; the main screen by default (B8-SCR-088). */
  readonly targets?: TargetSource<TargetView>;
  /** The wall clock of the time of day (B8-SCR-023); the clock of the host when omitted. */
  readonly wallClock?: WallClock;
}

function sameStatus(left: MonitorB8Status, right: MonitorB8Status): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/**
 * Gives the sound engine the alarm tone request of the alarm system after every change of the state
 * (B8-SND-004 to B8-SND-009): no alarm tone outside the normal screen (B8-SND-018).
 *
 * @param engine - The sound engine.
 * @param snapshot - The state of the machine.
 */
function runAlarmTones(engine: SoundEngine, snapshot: Accessor<MachineSnapshot>): void {
  createEffect(() => {
    const current = snapshot();
    engine.setAlarmTones(
      alarmToneRequestOf(alarmToneSignalsFor(current), current.context.settings),
    );
  });
}

/**
 * Gives the machine the patient snapshots as `patient.updated` events, in every power state: the
 * machine keeps the latest one for the switch-on (04, "Server interface").
 *
 * @param context - What the host gives the device.
 * @param actor - The machine.
 * @param history - The signal history of the 12-lead view, which every snapshot feeds (B8-L12-010).
 */
function runPatientEvents(
  context: DeviceContext<MonitorB8SetupProfile, MonitorB8DeviceCommand>,
  actor: MonitorB8Actor,
  history: DeviceHistory,
): void {
  createEffect(() => {
    const snapshot = context.patient();
    if (snapshot !== undefined) {
      history.applyPatient(context.clock.now(), snapshot);
      actor.send({ type: "patient.updated", snapshot });
    }
  });
}

/**
 * Starts the detectors of the patient while the normal screen shows: the QRS complexes of the
 * server rhythm (`patient.qrs`), the pleth pulses 200 ms after the perfused ones
 * (`patient.pulseBeat`) and the end of each exhalation (`patient.breathEnd`), all on the injected
 * clock (04, "Server interface").
 *
 * @param context - What the host gives the device.
 * @param actor - The machine.
 * @param active - Whether the normal screen shows.
 */
function runDetectors(
  context: DeviceContext<MonitorB8SetupProfile, MonitorB8DeviceCommand>,
  actor: MonitorB8Actor,
  active: Accessor<boolean>,
): void {
  createEffect(() => {
    if (!active()) {
      return;
    }
    const relay = createPulseRelay({
      clock: context.clock,
      patient: context.patient,
      onPulse: (at) => {
        actor.send({ type: "patient.pulseBeat", at });
      },
    });
    const qrs = createQrsDetector({
      clock: context.clock,
      patient: context.patient,
      onQrs: (at) => {
        actor.send({ type: "patient.qrs", at });
        relay.qrs(at);
      },
    });
    const breath = createBreathDetector({
      clock: context.clock,
      patient: context.patient,
      onBreathEnd: () => {
        actor.send({ type: "patient.breathEnd" });
      },
    });
    onCleanup(() => {
      qrs.dispose();
      breath.dispose();
      relay.dispose();
    });
  });
}

/**
 * Connects the machine to the patient: the snapshots in every power state and the detectors while
 * the normal screen shows.
 *
 * @param context - What the host gives the device.
 * @param actor - The machine.
 * @param view - What the screen shows.
 * @param history - The signal history of the 12-lead view.
 */
function runPatient(
  context: DeviceContext<MonitorB8SetupProfile, MonitorB8DeviceCommand>,
  actor: MonitorB8Actor,
  view: Accessor<ScreenView>,
  history: DeviceHistory,
): void {
  runPatientEvents(context, actor, history);
  runDetectors(
    context,
    actor,
    createMemo(() => view() === "main"),
  );
}

/**
 * Creates and starts the machine on the clock of the host and wires its effects: `sendAction` to the
 * server and the tones to the sound engine.
 *
 * @param context - What the host gives the device.
 * @param engine - The sound engine.
 * @param options - Test seams.
 * @param records - The records of the 12-lead view and its requests, which the effects of the machine end in.
 * @returns The running machine.
 */
function startMachine(
  context: DeviceContext<MonitorB8SetupProfile, MonitorB8DeviceCommand>,
  engine: SoundEngine,
  options: MonitorB8RuntimeOptions,
  records: TwelveLeadRecords,
): MonitorB8Actor {
  const actor = createActor(monitorB8Machine, {
    clock: context.clock,
    input: {
      clock: context.clock,
      localTime: createLocalTime(context.clock, options.wallClock ?? systemWallClock),
      rng: context.rng,
      setupProfileId: context.setupProfileId,
      setup: context.setup,
      ...(options.targets === undefined ? {} : { targets: options.targets }),
    },
  });
  actor.on("sendAction", (effect) => {
    context.sendAction(effect.action);
  });
  actor.on("playTone", engine.handle);
  actor.on("stopTone", engine.handle);
  actor.on("stopAllTones", engine.handle);
  actor.on("previewVolume", engine.handle);
  actor.on("recordTwelveLead", records.record);
  actor.on("openTwelveLeadView", records.open);
  actor.start();
  return actor;
}

/**
 * Starts the machine of MonitorB8 on the clock of the host and connects it to the host: the
 * `sendAction` effects go to the server, the tones to the sound engine and the audio service, the
 * commands of the server (mains, setup profile) become events of the machine, the alarm tone
 * request follows the alarm signals and the settings in force, and the status goes out whenever it
 * changes (B8-PWR-047). A device that starts in `standby` or `noPower` starts no timer on the clock.
 *
 * @param context - What the host gives the device.
 * @param options - Test seams; none is needed in the application.
 * @returns The signals of the view, `send` and `dispose`.
 */
export function createMonitorB8Runtime(
  context: DeviceContext<MonitorB8SetupProfile, MonitorB8DeviceCommand>,
  options: MonitorB8RuntimeOptions = {},
): MonitorB8Runtime {
  const engine = createSoundEngine({
    audio: context.audio,
    clock: context.clock,
    ...(options.soundStatus === undefined ? {} : { status: options.soundStatus }),
  });
  const history = createDeviceHistory();
  const records = createTwelveLeadRecords({ context, history });
  const actor = startMachine(context, engine, options, records);
  const stopCommands = context.commands.subscribe((command) => {
    actor.send(eventOfCommand(command));
  });
  return createRoot((disposeRoot) => {
    const [snapshot, setSnapshot] = createSignal(actor.getSnapshot());
    const subscription = actor.subscribe((next) => {
      setSnapshot(next);
    });
    const [tick, setTick] = createSignal(context.clock.now());
    const view = createMemo(() => screenViewOf(snapshot()));
    runTicks(context, snapshot, view, setTick);
    runPatient(context, actor, view, history);
    runAlarmTones(engine, snapshot);
    const status = createMemo(() => statusOf(snapshot()), undefined, { equals: sameStatus });
    createEffect(() => {
      context.reportStatus(status());
    });
    return {
      snapshot,
      clock: context.clock,
      tick,
      status,
      twelveLead: records.publication,
      twelveLeadSources: {
        history: history.history,
        coveredFromMs: history.coveredFromMs,
        revision: history.revision,
        records: records.publication.records,
      },
      send: (event: MonitorB8Event): void => {
        actor.send(event);
      },
      dispose: (): void => {
        stopCommands();
        subscription.unsubscribe();
        actor.stop();
        engine.stopAll();
        disposeRoot();
      },
    };
  });
}
