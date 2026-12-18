import { createActor } from "xstate";

import { createFakeClock, createSeededRng } from "@openresus/device-sdk";
import type { FakeClock } from "@openresus/device-sdk";
import { FACTORY_SETUP_PROFILE_ID, monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile, SetupProfileId } from "@openresus/protocol";

import { monitorB8Machine } from "./monitor-b8-machine.js";
import { powerStateOf } from "./selectors.js";

import type { TargetSource } from "../input/focus-target.js";
import type { LocalTimeOf } from "../local-time.js";
import type { MenuLookup } from "../menus/menu-definition.js";
import type { MachineEffect } from "./effects.js";
import type { MonitorB8Event, TargetView, MachineSnapshot, PowerState } from "./index.js";
import type { AnyEventObject } from "xstate";

/** What a test chooses about the machine it starts. */
export interface RigOptions {
  readonly setup?: MonitorB8SetupProfile;
  readonly profileId?: SetupProfileId;
  readonly targets?: TargetSource<TargetView>;
  /** The menus of the device; the real ones when omitted. */
  readonly menus?: MenuLookup;
  /** The local time of a clock time; the session starts at local midnight when omitted. */
  readonly localTime?: LocalTimeOf;
}

/** A running machine on a fake clock, with every emitted effect recorded. */
export interface MachineRig {
  readonly clock: FakeClock;
  /** Every effect since the last {@link MachineRig.take}, oldest first. */
  readonly effects: MachineEffect[];
  /** Every event the machine processed, sent or raised by itself, oldest first. */
  readonly events: AnyEventObject[];
  readonly send: (event: MonitorB8Event) => void;
  readonly snapshot: () => MachineSnapshot;
  readonly power: () => PowerState;
  /** Moves the clock and runs every timer that is due. */
  readonly advance: (ms: number) => void;
  /** Returns the recorded effects and forgets them. */
  readonly take: () => readonly MachineEffect[];
  readonly stop: () => void;
}

/** A profile with the instant start mode. */
export function withStartMode(
  startMode: "realistic" | "instant",
  base: MonitorB8SetupProfile = monitorB8FactoryProfile,
): MonitorB8SetupProfile {
  return { ...base, simulation: { ...base.simulation, startMode } };
}

/** A profile with mains on or off. */
export function withMains(
  mains: boolean,
  base: MonitorB8SetupProfile = monitorB8FactoryProfile,
): MonitorB8SetupProfile {
  return { ...base, simulation: { ...base.simulation, mains } };
}

/**
 * Starts the machine of MonitorB8 on a fake clock at time 0.
 *
 * @param options - The profile and the injected focus targets.
 * @returns The rig.
 */
export function createRig(options: RigOptions = {}): MachineRig {
  const clock = createFakeClock(0);
  const events: AnyEventObject[] = [];
  const actor = createActor(monitorB8Machine, {
    clock,
    input: {
      clock,
      localTime: options.localTime ?? ((clockMs): number => clockMs),
      rng: createSeededRng(1),
      setupProfileId: options.profileId ?? FACTORY_SETUP_PROFILE_ID,
      setup: options.setup ?? monitorB8FactoryProfile,
      ...(options.targets === undefined ? {} : { targets: options.targets }),
      ...(options.menus === undefined ? {} : { menus: options.menus }),
    },
    inspect: (inspection) => {
      if (inspection.type === "@xstate.microstep") {
        events.push(inspection.event);
      }
    },
  });
  const effects: MachineEffect[] = [];
  actor.on("*", (effect) => {
    effects.push(effect);
  });
  actor.start();
  return {
    clock,
    effects,
    events,
    send: (event: MonitorB8Event): void => {
      actor.send(event);
    },
    snapshot: (): MachineSnapshot => actor.getSnapshot(),
    power: (): PowerState => powerStateOf(actor.getSnapshot()),
    advance: (ms: number): void => {
      clock.advanceBy(ms);
    },
    take: (): readonly MachineEffect[] => effects.splice(0),
    stop: (): void => {
      actor.stop();
    },
  };
}

/**
 * A rig whose device is switched on with the instant start and has the given focus targets.
 *
 * @param targets - The focus targets the pipeline sees.
 * @param setup - The profile; the instant start mode of the factory profile by default.
 * @returns The rig, in `on`, with the effects of the start-up taken.
 */
export function createOnRig(
  targets: TargetSource<TargetView>,
  setup: MonitorB8SetupProfile = withStartMode("instant"),
): MachineRig {
  const rig = createRig({ setup, targets });
  rig.send({ type: "press.power" });
  rig.take();
  return rig;
}

/** The `playTone` effects, as `id gain` text. */
export function playedTones(effects: readonly MachineEffect[]): readonly string[] {
  return effects.flatMap((effect) =>
    effect.type === "playTone" ? [`${effect.id} ${String(effect.gain)}`] : [],
  );
}
