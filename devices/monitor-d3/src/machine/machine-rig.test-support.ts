import { createActor } from "xstate";

import { createFakeClock } from "@openresus/device-sdk";
import type { FakeClock } from "@openresus/device-sdk";
import { createFakeWallClock } from "@openresus/kernel";
import { FACTORY_SETUP_PROFILE_ID, monitorD3FactoryProfile } from "@openresus/protocol";
import type { DeviceAction, MonitorD3SetupProfile, SetupProfileId } from "@openresus/protocol";

import { createRecordingSoundPort } from "../sound/sound-port.test-support.js";
import { monitorD3Machine } from "./monitor-d3-machine.js";
import { powerStateOf } from "./selectors.js";

import type { TargetSource } from "../input/focus-target.js";
import type { SoftKeySource } from "../input/soft-keys.js";
import type { MenuCatalogue } from "../menus/menu-types.js";
import type { SoundPort } from "../sound/sound-port.js";
import type { RecordingSoundPort } from "../sound/sound-port.test-support.js";
import type { MonitorD3Event } from "./events.js";
import type { MachineSnapshot, PowerState } from "./selectors.js";
import type { AnyEventObject } from "xstate";

/** What a test chooses about the machine it starts. */
export interface RigOptions {
  /** The profile the device starts with; the factory profile by default. */
  readonly setup?: MonitorD3SetupProfile;
  readonly profileId?: SetupProfileId;
  /** The time of day at the session time 0 in milliseconds since the epoch; 0 by default, so a time of day equals the session time. */
  readonly wallStartMs?: number;
  /** The entry and exit actions of the modes write `enter <mode>` and `exit <mode>` to the log (KN10). */
  readonly recordModes?: boolean;
  /** The machine to run instead of `monitorD3Machine` (for example with `provide`); `recordModes` wins over it. */
  readonly machine?: typeof monitorD3Machine;
  /** The focus targets the pipeline sees; none by default (D3-CTL-053). */
  readonly targets?: TargetSource;
  /** The soft-key slots; blank by default (D3-CTL-022). */
  readonly softKeys?: SoftKeySource;
  /** The menus of the device; the menus of the running device by default. */
  readonly menus?: MenuCatalogue;
}

/** One `powerChanged` action. */
export interface PowerChange {
  readonly on: boolean;
  readonly at: number;
}

/** A running machine on a fake clock, with every request to the outside recorded. */
export interface MachineRig {
  readonly clock: FakeClock;
  /** Every action sent to the server, oldest first. */
  readonly actions: DeviceAction[];
  /** The `powerChanged` actions sent so far, oldest first. */
  readonly powerChanges: () => readonly PowerChange[];
  /** Every request of the machine in order: `play tone-startup`, `stopAll`, `send powerChanged true` and so on. */
  readonly log: string[];
  /** The sound requests alone, in order. */
  readonly sound: RecordingSoundPort;
  /** Every event the machine processed, sent or raised by itself, oldest first. */
  readonly events: AnyEventObject[];
  readonly send: (event: MonitorD3Event) => void;
  readonly snapshot: () => MachineSnapshot;
  readonly power: () => PowerState;
  /** Moves the clock and runs every timer that is due. */
  readonly advance: (ms: number) => void;
  readonly stop: () => void;
}

/** The factory profile with another simulation group. */
export function withSimulation(
  simulation: Partial<MonitorD3SetupProfile["simulation"]>,
  base: MonitorD3SetupProfile = monitorD3FactoryProfile,
): MonitorD3SetupProfile {
  return { ...base, simulation: { ...base.simulation, ...simulation } };
}

/** The factory profile with mains on or off. */
export function withMains(
  mains: boolean,
  base: MonitorD3SetupProfile = monitorD3FactoryProfile,
): MonitorD3SetupProfile {
  return withSimulation({ mains }, base);
}

/** The factory profile with a battery charge, or no battery. */
export function withBattery(
  battery: number | "absent",
  base: MonitorD3SetupProfile = monitorD3FactoryProfile,
): MonitorD3SetupProfile {
  return withSimulation(
    {
      battery1:
        battery === "absent" ? { kind: "absent" } : { kind: "charged", chargePercent: battery },
    },
    base,
  );
}

/** An action that writes a line to the log. */
function recorder(log: string[], text: string): () => void {
  return (): void => {
    log.push(text);
  };
}

/** The machine with its mode entry and exit actions replaced by actions that write to the log. */
function recordingMachine(log: string[]): typeof monitorD3Machine {
  return monitorD3Machine.provide({
    actions: {
      "mode.enter.monitor": recorder(log, "enter monitor"),
      "mode.exit.monitor": recorder(log, "exit monitor"),
      "mode.enter.manual": recorder(log, "enter manual"),
      "mode.exit.manual": recorder(log, "exit manual"),
      "mode.enter.pacer": recorder(log, "enter pacer"),
      "mode.exit.pacer": recorder(log, "exit pacer"),
      "mode.enter.aed": recorder(log, "enter aed"),
      "mode.exit.aed": recorder(log, "exit aed"),
    },
  });
}

/** A sound port that writes every request to a recording port and to the shared log. */
function loggedSound(sound: RecordingSoundPort, log: string[]): SoundPort {
  return {
    play: (id, volume): void => {
      sound.play(id, volume);
      log.push(`play ${id}`);
    },
    playPulse: (spo2, volume): void => {
      sound.playPulse(spo2, volume);
      log.push(`playPulse ${spo2 === undefined ? "none" : String(spo2)}`);
    },
    startCharging: (chargeTimeS, volume): void => {
      sound.startCharging(chargeTimeS, volume);
      log.push(`startCharging ${String(chargeTimeS)}`);
    },
    playMetronome: (): void => {
      sound.playMetronome();
      log.push("playMetronome");
    },
    stop: (id): void => {
      sound.stop(id);
      log.push(`stop ${id}`);
    },
    stopAll: (): void => {
      sound.stopAll();
      log.push("stopAll");
    },
    speak: (request): void => {
      sound.speak(request);
      log.push(`speak ${request.id} ${request.trigger}`);
    },
    clearVoices: (): void => {
      sound.clearVoices();
      log.push("clearVoices");
    },
  };
}

/** The line a sent action leaves in the log. */
function logLineOf(action: DeviceAction): string {
  return action.type === "powerChanged"
    ? `send powerChanged ${String(action.on)}`
    : `send ${action.type}`;
}

/**
 * Starts the machine of MonitorD3 on a fake clock at time 0 with a recording sound port and a
 * recording `sendAction`, both writing to the same ordered log.
 *
 * @param options - The profile and whether the mode actions are recorded.
 * @returns The rig.
 */
export function createRig(options: RigOptions = {}): MachineRig {
  const clock = createFakeClock(0);
  const log: string[] = [];
  const actions: DeviceAction[] = [];
  const sound = createRecordingSoundPort();
  const events: AnyEventObject[] = [];
  const actor = createActor(
    options.recordModes === true ? recordingMachine(log) : (options.machine ?? monitorD3Machine),
    {
      clock,
      input: {
        clock,
        wallClock: createFakeWallClock(clock, options.wallStartMs ?? 0),
        setupProfileId: options.profileId ?? FACTORY_SETUP_PROFILE_ID,
        setup: options.setup ?? monitorD3FactoryProfile,
        sound: loggedSound(sound, log),
        ...(options.targets === undefined ? {} : { targets: options.targets }),
        ...(options.softKeys === undefined ? {} : { softKeys: options.softKeys }),
        ...(options.menus === undefined ? {} : { menus: options.menus }),
        sendAction: (action: DeviceAction): void => {
          actions.push(action);
          log.push(logLineOf(action));
        },
      },
      inspect: (inspection) => {
        if (inspection.type === "@xstate.microstep") {
          events.push(inspection.event);
        }
      },
    },
  );
  actor.start();
  return {
    clock,
    actions,
    powerChanges: (): readonly PowerChange[] =>
      actions.flatMap((action) =>
        action.type === "powerChanged" ? [{ on: action.on, at: action.at }] : [],
      ),
    log,
    sound,
    events,
    send: (event: MonitorD3Event): void => {
      actor.send(event);
    },
    snapshot: (): MachineSnapshot => actor.getSnapshot(),
    power: (): PowerState => powerStateOf(actor.getSnapshot()),
    advance: (ms: number): void => {
      clock.advanceBy(ms);
    },
    stop: (): void => {
      actor.stop();
    },
  };
}

/** A rig with mains on whose device has been switched on into a mode and run until the lamp test is over. */
export function createRunningRig(
  position: "monitor" | "manual" | "pacer" | "aed" = "monitor",
  options: RigOptions = {},
): MachineRig {
  const rig = createRig({ setup: withMains(true), ...options });
  rig.send({ type: "modeKnob.turn", position });
  rig.advance(4000);
  return rig;
}
