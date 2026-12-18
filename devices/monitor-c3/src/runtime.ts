import { createEffect, createMemo, createRoot, createSignal, onCleanup } from "solid-js";
import { createActor } from "xstate";

import type { DeviceContext } from "@openresus/device-sdk";
import type { SignalHistory, TwelveLeadPublication } from "@openresus/device-sdk/twelve-lead";
import { systemWallClock } from "@openresus/kernel";
import type { WallClock } from "@openresus/kernel";
import type {
  MonitorC3DeviceCommand,
  MonitorC3SetupProfile,
  MonitorC3Status,
  PatientSnapshot,
} from "@openresus/protocol";

import { eventOfCommand, eventsOfSnapshot, monitorC3Machine, statusOf } from "./machine/index.js";
import { DEVICE_AREA_HOOKS } from "./menus/device-hooks.js";
import { createBreathDetector } from "./monitoring/breath-detector.js";
import { createPulseRelay } from "./monitoring/pulse-relay.js";
import { createQrsDetector } from "./monitoring/qrs-detector.js";
import { startSoundService } from "./services.js";
import {
  createDeviceHistory,
  machineFactsOf,
  startTwelveLeadRecords,
} from "./twelve-lead/index.js";

import type { MachineEvent, MachineSnapshot } from "./machine/index.js";
import type { MonitorC3Actor } from "./services.js";
import type { SoundId, SoundStatus } from "./sound/sound-status.js";
import type { DeviceHistory, FrozenWindow } from "./twelve-lead/index.js";
import type { Accessor } from "solid-js";

/** A line of the event log the machine wrote (`log:<text>`, 13-statechart "Event log entries"). */
export interface EventLogLine {
  readonly text: string;
  /** The clock time of the entry in milliseconds. */
  readonly atMs: number;
}

/** The event log keeps this many of the latest lines. */
export const EVENT_LOG_LINES = 200;

/** Test seams of {@link createMonitorC3Runtime}. */
export interface MonitorC3RuntimeOptions {
  /** The status of a sound; the manifest `SOUND_STATUS` when omitted (FD-02). */
  readonly soundStatus?: (id: SoundId) => SoundStatus;
  /** The wall clock of the time of day; the system clock of the host when omitted (C3-PWR-072). */
  readonly wallClock?: WallClock;
}

/** A running MonitorC3: the machine and the signals the view reads. */
export interface MonitorC3Runtime {
  /** The state of the machine. */
  readonly snapshot: Accessor<MachineSnapshot>;
  /**
   * A value that changes every {@link SCREEN_TICK_MS} of the injected clock while the device is
   * switched on, so that the clocks of the screen read again; no timer runs while it is off.
   */
  readonly tick: Accessor<number>;
  /** The status the device reports (C3-PWR-065). */
  readonly status: Accessor<MonitorC3Status>;
  /**
   * The event log: the lines the machine wrote with `log:` since the last switch-on, oldest
   * first (C3-NBP-021). The protocol has no log entry with free text, so the lines stay in the
   * device (OQ-757).
   */
  readonly eventLog: Accessor<readonly EventLogLine[]>;
  /**
   * The history of the inputs of the ECG by session time (C3-L12-018, C3-L12-019): one history for
   * the life of the instance, fed whether the device is on or off.
   */
  readonly signalHistory: Accessor<SignalHistory>;
  /**
   * The session time from which the history covers the signal, in milliseconds; `undefined` while
   * it covers nothing (OQ-847). A time before it cannot be frozen.
   */
  readonly historyCoveredFromMs: Accessor<number | undefined>;
  /**
   * The window `Start` saved, frozen from the history at once (C3-L12-026): from `Start` until
   * `Cont.` or the close of the 12-lead ECG; `undefined` otherwise, also when the history covered nothing.
   */
  readonly ecg12Window: Accessor<FrozenWindow | undefined>;
  /** The 12-lead records of the instance and the requests to open one (C3-L12-032, C3-L12-040, TL-02, TL-12). */
  readonly twelveLead: TwelveLeadPublication;
  /** Sends an event to the machine. */
  readonly send: (event: MachineEvent) => void;
  /** Stops the machine and the reactive root. */
  readonly dispose: () => void;
}

/** How often the screen reads the clock again while the device is on, in ms. */
export const SCREEN_TICK_MS = 100;

function sameStatus(left: MonitorC3Status, right: MonitorC3Status): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/**
 * Runs something while a condition holds: it starts when the condition becomes true and its
 * cleanup runs when the condition ends or the root is disposed.
 *
 * @param condition - The condition.
 * @param start - Starts the work and returns what stops it.
 */
function runWhile(condition: Accessor<boolean>, start: () => () => void): void {
  createEffect(() => {
    if (condition()) {
      onCleanup(start());
    }
  });
}

/**
 * The patient as the device sees it: the pads lead gives an ECG only while the pads are plugged
 * into the device, so with the therapy cable off the pads count as off the patient and curve
 * field 1 falls back to lead II or shows no signal (C3-MAN-063, OQ-789).
 *
 * @param patient - The snapshot of the server, or `undefined` before the first.
 * @param cableConnected - The pads are plugged into the device.
 * @returns The snapshot the machine and the curves read.
 */
export function patientSeenByDevice(
  patient: PatientSnapshot | undefined,
  cableConnected: boolean,
): PatientSnapshot | undefined {
  if (patient === undefined || cableConnected || !patient.attachments.pads) {
    return patient;
  }
  return { ...patient, attachments: { ...patient.attachments, pads: false } };
}

/**
 * The patient as the device sees it, read again when the snapshot of the server or the therapy
 * cable changes.
 *
 * @param context - What the host gives the device.
 * @param snapshot - The state of the machine.
 * @returns The accessor of the patient.
 */
function seenPatientOf(
  context: DeviceContext<MonitorC3SetupProfile, MonitorC3DeviceCommand>,
  snapshot: Accessor<MachineSnapshot>,
): Accessor<PatientSnapshot | undefined> {
  const cableConnected = createMemo(() => snapshot().context.therapyCableConnected);
  return createMemo(() => patientSeenByDevice(context.patient(), cableConnected()));
}

/**
 * Gives the machine the patient snapshots as the events of 13-statechart (`patient.updated` and
 * the attachments that came on or went off), and the signal history the inputs of the ECG at the
 * time the device applies them, also while the device is off (C3-L12-018).
 *
 * @param context - What the host gives the device (the clock).
 * @param actor - The machine.
 * @param patientOf - The patient as the device sees it.
 * @param history - The signal history of the device.
 */
function feedPatient(
  context: DeviceContext<MonitorC3SetupProfile, MonitorC3DeviceCommand>,
  actor: MonitorC3Actor,
  patientOf: Accessor<PatientSnapshot | undefined>,
  history: DeviceHistory,
): void {
  let last: PatientSnapshot | undefined;
  createEffect(() => {
    const patient = patientOf();
    if (patient !== undefined && patient !== last) {
      history.applyPatient(context.clock.now(), patient);
      for (const event of eventsOfSnapshot(last, patient)) {
        actor.send(event);
      }
      last = patient;
    }
  });
}

/**
 * Starts the detectors of the patient while the device is on: the QRS complexes of the server
 * rhythm (`patient.qrs`), the pleth pulses 200 ms after the perfused ones (`patient.pulseBeat`) and
 * the end of each exhalation (`patient.breathEnd`), all on the injected clock (04 "Server
 * interface"). They stop with the switch-off.
 *
 * @param actor - The machine.
 * @param context - What the host gives the device.
 * @returns A function that stops the detectors.
 */
function startDetectors(
  actor: MonitorC3Actor,
  context: DeviceContext<MonitorC3SetupProfile, MonitorC3DeviceCommand>,
): () => void {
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
    pacing: () => actor.getSnapshot().context.pacer.overlay,
    onQrs: (at, qrsMs) => {
      actor.send({ type: "patient.qrs", at, qrsMs });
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
  return () => {
    qrs.dispose();
    breath.dispose();
    relay.dispose();
  };
}

/**
 * Starts the tick of the screen: a value that changes every {@link SCREEN_TICK_MS} of the clock.
 *
 * @param context - What the host gives the device.
 * @param setTick - Writes the new tick value.
 * @returns A function that stops the tick.
 */
function startScreenTick(
  context: DeviceContext<MonitorC3SetupProfile, MonitorC3DeviceCommand>,
  setTick: (now: number) => void,
): () => void {
  const handle = context.clock.setInterval(() => {
    setTick(context.clock.now());
  }, SCREEN_TICK_MS);
  return (): void => {
    context.clock.clearInterval(handle);
  };
}

/** The event log and how to clear it. */
interface EventLog {
  readonly lines: Accessor<readonly EventLogLine[]>;
  readonly clear: () => void;
}

/**
 * Collects the `logEvent` effects of the machine into the event log (13-statechart "Event log
 * entries"); the record keeps the latest {@link EVENT_LOG_LINES} lines.
 *
 * @param actor - The machine.
 * @returns The lines as a signal and a function that clears them.
 */
function recordEventLog(actor: MonitorC3Actor): EventLog {
  const [lines, setLines] = createSignal<readonly EventLogLine[]>([]);
  actor.on("logEvent", (effect) => {
    setLines((previous) =>
      [...previous, { text: effect.text, atMs: effect.atMs }].slice(-EVENT_LOG_LINES),
    );
  });
  return {
    lines,
    clear: (): void => {
      setLines([]);
    },
  };
}

/**
 * Creates the machine on the clock and the seeded random source of the host, not started yet; its
 * `sendAction` effects go to the server.
 *
 * @param context - What the host gives the device.
 * @param wallClock - The wall clock of the time of day.
 * @returns The machine.
 */
function createMachineActor(
  context: DeviceContext<MonitorC3SetupProfile, MonitorC3DeviceCommand>,
  wallClock: WallClock,
): MonitorC3Actor {
  const actor = createActor(monitorC3Machine, {
    clock: context.clock,
    input: {
      clock: context.clock,
      wallClock,
      rng: context.rng,
      setupProfileId: context.setupProfileId,
      setup: context.setup,
      hooks: DEVICE_AREA_HOOKS,
    },
  });
  actor.on("sendAction", (effect) => {
    context.sendAction(effect.action);
  });
  return actor;
}

/**
 * Starts the machine of MonitorC3 on the clock of the host and connects it to the host: the
 * `sendAction` effects go to the server, the tones and voice prompts to the audio service, the
 * commands of the server (battery slots, external power, setup profile, the NIBP failures) become
 * events of the machine, the `logEvent` effects become the event log, the patient snapshots
 * become the `patient.*` events of 13-statechart and the detectors of the QRS complexes, pleth
 * pulses and breaths send theirs while the device is on, and the status goes out whenever it
 * changes (C3-PWR-065). A device that starts switched off starts no timer on the clock: the
 * machine has none until the first key press.
 *
 * @param context - What the host gives the device.
 * @param options - Test seams; none is needed in the application.
 * @returns The signals of the view, `send` and `dispose`.
 */
export function createMonitorC3Runtime(
  context: DeviceContext<MonitorC3SetupProfile, MonitorC3DeviceCommand>,
  options: MonitorC3RuntimeOptions = {},
): MonitorC3Runtime {
  const wallClock = options.wallClock ?? systemWallClock;
  const actor = createMachineActor(context, wallClock);
  const eventLog = recordEventLog(actor);
  startSoundService(actor, context, options.soundStatus);
  const history = createDeviceHistory();
  const twelveLead = startTwelveLeadRecords({ actor, context, history, wallClock });
  actor.start();
  history.applyMachine(context.clock.now(), machineFactsOf(actor.getSnapshot().context));
  const stopCommands = context.commands.subscribe((command) => {
    const event = eventOfCommand(command);
    if (event !== undefined) {
      actor.send(event);
    }
  });
  return createRoot((disposeRoot) => {
    const [snapshot, setSnapshot] = createSignal(actor.getSnapshot());
    const subscription = actor.subscribe((next) => {
      setSnapshot(next);
      history.applyMachine(context.clock.now(), machineFactsOf(next.context));
    });
    const [tick, setTick] = createSignal(context.clock.now());
    const switchedOn = createMemo(() => !snapshot().matches("off"));
    runWhile(switchedOn, () => startScreenTick(context, setTick));
    runWhile(switchedOn, () => startDetectors(actor, context));
    runWhile(switchedOn, (): (() => void) => {
      eventLog.clear();
      return (): void => undefined;
    });
    feedPatient(context, actor, seenPatientOf(context, snapshot), history);
    const status = createMemo(() => statusOf(snapshot()), undefined, { equals: sameStatus });
    createEffect(() => {
      context.reportStatus(status());
    });
    return {
      snapshot,
      tick,
      status,
      eventLog: eventLog.lines,
      signalHistory: () => history.history,
      historyCoveredFromMs: history.coveredFromMs,
      ecg12Window: twelveLead.window,
      twelveLead: twelveLead.publication,
      send: (event: MachineEvent): void => {
        actor.send(event);
      },
      dispose: (): void => {
        stopCommands();
        subscription.unsubscribe();
        actor.stop();
        disposeRoot();
      },
    };
  });
}
