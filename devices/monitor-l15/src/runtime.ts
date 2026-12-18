import { createEffect, createMemo, createRoot, createSignal } from "solid-js";
import { createActor } from "xstate";

import type { DeviceContext } from "@openresus/device-sdk";
import type { SignalHistory, TwelveLeadPublication } from "@openresus/device-sdk/twelve-lead";
import { systemWallClock } from "@openresus/kernel";
import type { MonitorL15DeviceCommand, MonitorL15Status } from "@openresus/protocol";

import {
  aedEnergyJ,
  eventOfCommand,
  monitorL15Machine,
  nibpStatusOf,
  pacingReportOf,
} from "./machine/index.js";
import { SCREEN_TICK_MS } from "./screen/layout.js";
import { startDeviceServices } from "./services.js";
import {
  createDeviceHistory,
  machineFactsOf,
  startTwelveLeadRecords,
} from "./twelve-lead/index.js";

import type { MachineEvent, MachineSnapshot } from "./machine/index.js";
import type { SetupProfile } from "./setup-profile.js";
import type { SoundId, SoundStatus } from "./sound/sound-status.js";
import type { DeviceHistory } from "./twelve-lead/index.js";
import type { Accessor } from "solid-js";
import type { Actor } from "xstate";

/** Forwards a server command to the machine (L15-SET-001 for `applySetupProfile`). */
function subscribeToCommands(
  actor: Actor<typeof monitorL15Machine>,
  commands: DeviceContext<SetupProfile, MonitorL15DeviceCommand>["commands"],
): () => void {
  return commands.subscribe((command) => {
    if (command.type === "applySetupProfile") {
      actor.send({
        type: "setup.changed",
        profileId: command.profileId,
        profile: command.profile,
      });
      return;
    }
    const event = eventOfCommand(command);
    if (event !== undefined) {
      actor.send(event);
    }
  });
}

/** Test seams of {@link createMonitorRuntime}. */
export interface MonitorRuntimeOptions {
  /** The status of a sound; the manifest `SOUND_STATUS` when omitted. */
  readonly soundStatus?: (id: SoundId) => SoundStatus;
}

/** A running MonitorL15: the machine and the signals the view reads. */
export interface MonitorRuntime {
  /** The state of the machine. */
  readonly snapshot: Accessor<MachineSnapshot>;
  /** Session clock time in milliseconds, updated every {@link SCREEN_TICK_MS}. */
  readonly nowMs: Accessor<number>;
  /** Wall clock time in milliseconds since the epoch, updated with `nowMs`. */
  readonly wallEpochMs: Accessor<number>;
  /** The status the device reports. */
  readonly status: Accessor<MonitorL15Status>;
  /**
   * The history of the inputs of the ECG by session time. It is another history after
   * a power on brought another mains frequency.
   */
  readonly signalHistory: Accessor<SignalHistory>;
  /** The 12-lead records of the instance and the requests to open one (L15-L12-007, TL-02, TL-12). */
  readonly twelveLead: TwelveLeadPublication;
  /** Sends an event to the machine. */
  readonly send: (event: MachineEvent) => void;
  /** Stops the machine, the tick and the reactive root. */
  readonly dispose: () => void;
}

/**
 * Reads the status of the device from the machine state: whether it is on,
 * which profile is active, its mode, its battery wells, the selected energy,
 * the shock count, whether Sync is on, the pacer and the NIBP module.
 *
 * @param snapshot - The state of the machine.
 * @returns The status for the server.
 */
export function statusOf(snapshot: MachineSnapshot): MonitorL15Status {
  const { setupProfileId, pendingSetupProfileId, mode, wells, shockCount, settings } =
    snapshot.context;
  const pending = pendingSetupProfileId === undefined ? {} : { pendingSetupProfileId };
  if (snapshot.matches("off")) {
    return { powered: false, setupProfileId, ...pending };
  }
  const selected =
    mode === undefined
      ? { shockCount }
      : {
          mode,
          selectedEnergyJ: mode === "aed" ? aedEnergyJ(snapshot.context) : settings.energyJ,
          shockCount,
        };
  return {
    powered: true,
    setupProfileId,
    ...pending,
    ...selected,
    batteries: { well1: wells.well1, well2: wells.well2 },
    syncOn: snapshot.context.therapy.syncOn,
    pacer: pacingReportOf(snapshot.context),
    nibp: nibpStatusOf(snapshot),
  };
}

function sameStatus(left: MonitorL15Status, right: MonitorL15Status): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/**
 * Sends every patient snapshot to the signal history at the time it is applied and to the
 * machine; it runs inside the reactive root of the runtime.
 */
function feedPatient(
  context: DeviceContext<SetupProfile, MonitorL15DeviceCommand>,
  actor: Actor<typeof monitorL15Machine>,
  history: DeviceHistory,
): void {
  createEffect(() => {
    const patient = context.patient();
    if (patient !== undefined) {
      history.applyPatient(context.clock.now(), patient);
      actor.send({ type: "patient.updated", snapshot: patient });
    }
  });
}

/** Creates the machine on the clock of the host with the setup of the device. */
function createMachineActor(
  context: DeviceContext<SetupProfile, MonitorL15DeviceCommand>,
): Actor<typeof monitorL15Machine> {
  return createActor(monitorL15Machine, {
    clock: context.clock,
    input: {
      clock: context.clock,
      wallClock: systemWallClock,
      rng: context.rng,
      setupProfileId: context.setupProfileId,
      setup: context.setup,
    },
  });
}

/**
 * Starts the machine of MonitorL15 on the clock of the host and connects it to
 * the host: the patient snapshots go in, the `sendAction` effects and the
 * status go out. The tones and voice prompts of the machine go to the audio
 * service (L15-SND-001..011); the detectors of the QRS complexes and the
 * breaths and the pulse of the SpO2 probe send their events to the machine. The
 * commands of the server (battery wells, auxiliary power, the therapy cable, the
 * override of the next decision and the NIBP failures) are mapped to `server.*` events. The
 * inputs of the ECG are recorded by session time in a signal history, whether the device is on or off.
 * The log lines of the machine are not wired yet (OQ-222).
 *
 * @param context - What the host gives the device.
 * @param options - Test seams; none is needed in the application.
 * @returns The signals of the view, `send` and `dispose`.
 */
export function createMonitorRuntime(
  context: DeviceContext<SetupProfile, MonitorL15DeviceCommand>,
  options: MonitorRuntimeOptions = {},
): MonitorRuntime {
  const actor = createMachineActor(context);
  actor.on("sendAction", (effect) => {
    context.sendAction(effect.action);
  });
  const services = startDeviceServices(actor, context, options.soundStatus);
  const history = createDeviceHistory(context.setup.general.lineFilterHz);
  const twelveLead = startTwelveLeadRecords({ actor, context, history });
  actor.start();
  const stopCommands = subscribeToCommands(actor, context.commands);
  history.applyMachine(context.clock.now(), machineFactsOf(actor.getSnapshot().context));
  return createRoot((disposeRoot) => {
    const [snapshot, setSnapshot] = createSignal(actor.getSnapshot());
    const [nowMs, setNowMs] = createSignal(context.clock.now());
    const [wallEpochMs, setWallEpochMs] = createSignal(systemWallClock.nowEpochMs());
    const subscription = actor.subscribe((next) => {
      setSnapshot(next);
      history.applyMachine(context.clock.now(), machineFactsOf(next.context));
    });
    const tick = context.clock.setInterval(() => {
      setNowMs(context.clock.now());
      setWallEpochMs(systemWallClock.nowEpochMs());
    }, SCREEN_TICK_MS);
    const status = createMemo(() => statusOf(snapshot()), undefined, { equals: sameStatus });
    feedPatient(context, actor, history);
    createEffect(() => {
      context.reportStatus(status());
    });
    return {
      snapshot,
      nowMs,
      wallEpochMs,
      status,
      signalHistory: history.current,
      twelveLead,
      send: (event: MachineEvent): void => {
        actor.send(event);
      },
      dispose: (): void => {
        context.clock.clearInterval(tick);
        stopCommands();
        services.dispose();
        subscription.unsubscribe();
        actor.stop();
        disposeRoot();
      },
    };
  });
}
