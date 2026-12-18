import { createEffect, createMemo, createRoot, createSignal, onCleanup } from "solid-js";
import { createActor } from "xstate";

import type { Clock, DeviceContext } from "@openresus/device-sdk";
import { systemWallClock } from "@openresus/kernel";
import type { WallClock } from "@openresus/kernel";
import type {
  MonitorD3DeviceCommand,
  MonitorD3SetupProfile,
  MonitorD3Status,
} from "@openresus/protocol";

import { nextAlarmEdgeMs } from "./alarm/alarm-edges.js";
import {
  alarmPresentationOf,
  eventOfCommand,
  monitorD3Machine,
  statusOf,
} from "./machine/index.js";
import { createBreathDetector } from "./monitoring/breath-detector.js";
import { createQrsDetector } from "./monitoring/qrs-detector.js";
import { nextCuffRedrawMs } from "./nibp/nibp-view.js";
import { nextServiceEdge } from "./power/service-indicator.js";
import { nextScreenEdge } from "./screen/screen-tick.js";
import { driveAlarmTones } from "./sound/alarm-tone-drive.js";
import { createSoundEngine } from "./sound/sound-engine.js";
import { voiceSeamsOf } from "./sound/voice-seams.js";
import { nextTherapyEdge } from "./therapy/therapy-edges.js";

import type { MachineSnapshot, MonitorD3Event } from "./machine/index.js";
import type { SoundEngine } from "./sound/sound-engine.js";
import type { SoundPort } from "./sound/sound-port.js";
import type { Accessor } from "solid-js";

/** The handle of a timer of the injected clock. */
type TimerHandle = ReturnType<Clock["setTimeout"]>;

/** A running MonitorD3: the machine and the signals the view reads. */
export interface MonitorD3Runtime {
  /** The state of the machine. */
  readonly snapshot: Accessor<MachineSnapshot>;
  /** The injected session clock of the host. */
  readonly clock: Clock;
  /**
   * The clock time as the front face and the screen read it: it is set at every change of the
   * machine state, at every edge of the `ledService` flashing while it flashes (D3-PWR-062) and, while
   * the main screen shows, at every whole second of the clock and of the runtime (D3-SCR-023,
   * D3-SCR-051), while the NIBP cuff pressure shows, every quarter second (D3-NBP-003) and at the edges
   * of the therapy (the Shock light, the charge bar, the `SYNC` box); no timer runs otherwise.
   */
  readonly tick: Accessor<number>;
  /** The status the device reports (D3-PWR-094). */
  readonly status: Accessor<MonitorD3Status>;
  /** Sends an event to the machine. */
  readonly send: (event: MonitorD3Event) => void;
  /** Stops the machine and the reactive root. */
  readonly dispose: () => void;
}

/** Test seams of {@link createMonitorD3Runtime}. */
export interface MonitorD3RuntimeOptions {
  /** The port the machine asks for sounds through; the sound engine on the audio service of the host by default. */
  readonly sound?: SoundPort;
  /** The wall clock the date and the time of day come from (D3-SET-060); the one of the host by default. */
  readonly wallClock?: WallClock;
}

/** Whether two statuses are the same, so an unchanged status is not reported again. */
function sameStatus(left: MonitorD3Status, right: MonitorD3Status): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/** The next quarter second while the cuff pressure shows (D3-NBP-003); no edge otherwise. */
function cuffEdgeOf(state: MachineSnapshot, nowMs: number): readonly number[] {
  const edge = nextCuffRedrawMs(state.context.nibp, nowMs);
  return edge === undefined ? [] : [edge];
}

/** The next edge of the Shock light, the charge bar, the `SYNC` box and `R-Wave Not Detected` (D3-MAN-028, D3-MAN-035, D3-SYN-005, D3-SYN-011). */
function therapyEdgeOf(state: MachineSnapshot, nowMs: number): readonly number[] {
  const edge = nextTherapyEdge(state.context.therapy, nowMs);
  return edge === undefined ? [] : [edge];
}

/** The next flash edge, turn of an alarm area, pause minute or lamp phase of the alarms (D3-ALM-091, D3-ALM-097, D3-ALM-105, D3-ALM-111). */
function alarmEdgeOf(state: MachineSnapshot, nowMs: number): readonly number[] {
  const edge = nextAlarmEdgeMs(
    alarmPresentationOf(state, nowMs),
    state.context.alarmSignals,
    nowMs,
  );
  return edge === undefined ? [] : [edge];
}

/**
 * The next time at which something that the screen reads from the clock changes: the next edge of
 * the `ledService` flashing while it flashes (D3-PWR-062) and, while the main screen shows, the next
 * whole second of the clock or of the runtime (D3-SCR-023, D3-SCR-051) and, while `Cuff` shows, the
 * next quarter second (D3-NBP-003).
 *
 * @param state - The state of the machine.
 * @param nowMs - The session clock.
 * @returns The session time of the next edge, or `undefined` when nothing changes by itself.
 */
function nextTickEdge(state: MachineSnapshot, nowMs: number): number | undefined {
  const { serviceFlashFrom, missionStartedAt, wallOffsetMs } = state.context;
  const edges = [
    ...(serviceFlashFrom === undefined ? [] : [nextServiceEdge(serviceFlashFrom, nowMs)]),
    ...(state.matches("on") ? [nextScreenEdge(nowMs, missionStartedAt, wallOffsetMs)] : []),
    ...(state.matches("on") ? cuffEdgeOf(state, nowMs) : []),
    ...(state.matches("on") ? therapyEdgeOf(state, nowMs) : []),
    ...(state.matches("on") ? alarmEdgeOf(state, nowMs) : []),
  ];
  return edges.length === 0 ? undefined : Math.min(...edges);
}

/**
 * Keeps `tick` current: it is set to the clock time at every change of the state and, while
 * something that the screen reads from the clock changes by itself, at every edge of it, each timer
 * set for the next edge (see {@link nextTickEdge}).
 *
 * @param clock - The injected session clock.
 * @param snapshot - The state of the machine.
 * @param setTick - Writes the new tick value.
 */
function runTick(
  clock: Clock,
  snapshot: Accessor<MachineSnapshot>,
  setTick: (now: number) => void,
): void {
  createEffect(() => {
    const state = snapshot();
    setTick(clock.now());
    let handle: TimerHandle | undefined;
    const schedule = (): void => {
      const edge = nextTickEdge(state, clock.now());
      if (edge === undefined) {
        return;
      }
      handle = clock.setTimeout(
        () => {
          setTick(clock.now());
          schedule();
        },
        Math.max(0, Math.ceil(edge - clock.now())),
      );
    };
    schedule();
    onCleanup(() => {
      if (handle !== undefined) {
        clock.clearTimeout(handle);
      }
    });
  });
}

/**
 * Gives the sound engine the alarm tone request of the alarm state each time the state of the machine
 * changes, and again when a reminder is due (D3-SND-009 to D3-SND-013, D3-ALM-127).
 *
 * @param engine - The sound engine.
 * @param snapshot - The state of the machine.
 * @param clock - The injected session clock.
 */
function runAlarmTones(
  engine: SoundEngine,
  snapshot: Accessor<MachineSnapshot>,
  clock: Clock,
): void {
  createEffect(() => {
    onCleanup(driveAlarmTones(engine.setAlarmRequest, clock, snapshot()));
  });
}

/** The actor of the MonitorD3 machine. */
type MonitorD3Actor = ReturnType<typeof createActor<typeof monitorD3Machine>>;

/**
 * Gives the machine the patient snapshots as `patient.updated` events, in every power state: the
 * machine keeps the latest one for the switch-on (04, "Server interface").
 *
 * @param context - What the host gives the device.
 * @param actor - The machine.
 */
function runPatientEvents(
  context: DeviceContext<MonitorD3SetupProfile, MonitorD3DeviceCommand>,
  actor: MonitorD3Actor,
): void {
  createEffect(() => {
    const snapshot = context.patient();
    if (snapshot !== undefined) {
      actor.send({ type: "patient.updated", snapshot });
    }
  });
}

/**
 * Starts the detectors of the patient while the main screen shows: the QRS complexes of the server
 * rhythm (`patient.qrs`) and the end of each exhalation of the capnogram (`patient.breathEnd`), on
 * the injected clock (04, "Server interface").
 *
 * @param context - What the host gives the device.
 * @param actor - The machine.
 * @param active - Whether the main screen shows.
 */
function runDetectors(
  context: DeviceContext<MonitorD3SetupProfile, MonitorD3DeviceCommand>,
  actor: MonitorD3Actor,
  active: Accessor<boolean>,
): void {
  createEffect(() => {
    if (!active()) {
      return;
    }
    const qrs = createQrsDetector({
      clock: context.clock,
      patient: context.patient,
      // D3-PAC-035: the sensing follows the device's own pacing overlay, so the HR counts a captured paced complex and not the beat it suppresses.
      pacing: () => actor.getSnapshot().context.pacer?.overlay,
      onQrs: (at, qrsMs, paced) => {
        actor.send({ type: "patient.qrs", at, qrsMs, ...(paced ? { paced } : {}) });
      },
    });
    const breath = createBreathDetector({
      clock: context.clock,
      patient: context.patient,
      onBreathEnd: (at, riseAt) => {
        actor.send({ type: "patient.breathEnd", at, riseAt });
      },
    });
    onCleanup(() => {
      qrs.dispose();
      breath.dispose();
    });
  });
}

/**
 * Starts the machine of MonitorD3 on the clock of the host and connects it to the host: the
 * `sendAction` of the machine goes to the server, the commands of the server (battery, mains, pads
 * cable, setup profile) become events, and the status goes out whenever it changes (D3-PWR-094).
 * A device that starts in `off` starts no timer on the clock.
 *
 * @param context - What the host gives the device.
 * @param options - The seams of the tests: the sound port and the wall clock.
 * @returns The signals of the view, `send` and `dispose`.
 */
export function createMonitorD3Runtime(
  context: DeviceContext<MonitorD3SetupProfile, MonitorD3DeviceCommand>,
  options: MonitorD3RuntimeOptions = {},
): MonitorD3Runtime {
  const seams = voiceSeamsOf(() => actor.getSnapshot().context);
  const engine = createSoundEngine({ audio: context.audio, clock: context.clock, ...seams });
  const actor = createActor(monitorD3Machine, {
    clock: context.clock,
    input: {
      clock: context.clock,
      wallClock: options.wallClock ?? systemWallClock,
      setupProfileId: context.setupProfileId,
      setup: context.setup,
      sendAction: context.sendAction,
      sound: options.sound ?? engine,
    },
  });
  actor.start();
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
    });
    const [tick, setTick] = createSignal(context.clock.now());
    runTick(context.clock, snapshot, setTick);
    runPatientEvents(context, actor);
    runDetectors(
      context,
      actor,
      createMemo(() => snapshot().matches("on")),
    );
    runAlarmTones(engine, snapshot, context.clock);
    const status = createMemo(() => statusOf(snapshot()), undefined, { equals: sameStatus });
    createEffect(() => {
      context.reportStatus(status());
    });
    return {
      snapshot,
      clock: context.clock,
      tick,
      status,
      send: (event: MonitorD3Event): void => {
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
