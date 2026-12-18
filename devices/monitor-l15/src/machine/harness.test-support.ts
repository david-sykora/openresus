import { createActor } from "xstate";

import { createFakeClock, createFakeWallClock, createSeededRng } from "@openresus/kernel";
import type { FakeClock, Rng, WallClock } from "@openresus/kernel";
import { FACTORY_SETUP_PROFILE_ID } from "@openresus/protocol";
import type { DeviceAction, SetupProfileId } from "@openresus/protocol";

import { factoryProfile } from "../setup-profile.js";
import { monitorL15Machine } from "./monitor-l15-machine.js";

import type { SetupProfile } from "../setup-profile.js";
import type {
  LogEventEffect,
  OpenTwelveLeadEffect,
  PlayToneEffect,
  RecordTwelveLeadEffect,
  ToneId,
  VoiceId,
} from "./effects.js";
import type { MachineEvent } from "./events.js";
import type { MachineSnapshot } from "./snapshot.js";
import type { Actor } from "xstate";

/** Wall clock time at the start of every test: 2026-10-11 16:14:00 UTC. */
export const START_EPOCH_MS = Date.UTC(2026, 9, 11, 16, 14, 0);

/** The seed of the random source of every test. */
export const TEST_SEED = 20_261_011;

/** The length of the boot sequence in milliseconds (L15-PWR-011). */
export const BOOT_MS = 8000;

/** What a test can choose when it starts the machine. */
export interface HarnessOptions {
  readonly setup?: SetupProfile;
  /** Id of {@link HarnessOptions.setup}; the factory id when omitted. */
  readonly setupProfileId?: SetupProfileId;
  readonly drainPercentPerMinute?: number;
  /** The random source of the device; a source seeded with {@link TEST_SEED} when omitted (TE-04). */
  readonly rng?: Rng;
  /** The machine to run; a test passes `monitorL15Machine.provide(...)` to replace a guard. */
  readonly machine?: typeof monitorL15Machine;
}

/** A running machine with the fake clocks and the effects it emitted so far. */
export interface Harness {
  readonly actor: Actor<typeof monitorL15Machine>;
  readonly clock: FakeClock;
  readonly wallClock: WallClock;
  readonly tones: ToneId[];
  /** The `playTone` effects with their values. */
  readonly toneEffects: PlayToneEffect[];
  /** The IDs of the tones the machine asked to stop. */
  readonly stoppedTones: ToneId[];
  readonly voices: VoiceId[];
  readonly actions: DeviceAction[];
  readonly logs: LogEventEffect[];
  /** The `recordTwelveLead` effects: the 12-leads the machine completed (AQ15). */
  readonly twelveLeadRecords: RecordTwelveLeadEffect[];
  /** The `openTwelveLead` effects: the requests to open the shared 12-lead view (AQ15). */
  readonly twelveLeadOpens: OpenTwelveLeadEffect[];
  /** Types of every event the machine processed, including the ones it raised itself. */
  readonly events: string[];
}

/**
 * Starts the machine on a fake clock and records its effects.
 *
 * @param options - The setup profile, drain rate and machine to use.
 * @returns The running machine and its recorders.
 */
export function startMachine(options: HarnessOptions = {}): Harness {
  const clock = createFakeClock(0);
  const wallClock = createFakeWallClock(clock, START_EPOCH_MS);
  const machine = options.machine ?? monitorL15Machine;
  const events: string[] = [];
  const actor = createActor(machine, {
    clock,
    inspect: (inspection) => {
      // Events the machine raises to itself are only seen as microsteps.
      if (inspection.type === "@xstate.event" || inspection.type === "@xstate.microstep") {
        events.push(inspection.event.type);
      }
    },
    input: {
      clock,
      wallClock,
      rng: options.rng ?? createSeededRng(TEST_SEED),
      setupProfileId: options.setupProfileId ?? FACTORY_SETUP_PROFILE_ID,
      setup: options.setup ?? factoryProfile,
      ...(options.drainPercentPerMinute === undefined
        ? {}
        : { drainPercentPerMinute: options.drainPercentPerMinute }),
    },
  });
  const harness: Harness = {
    actor,
    clock,
    wallClock,
    tones: [],
    toneEffects: [],
    stoppedTones: [],
    voices: [],
    actions: [],
    logs: [],
    twelveLeadRecords: [],
    twelveLeadOpens: [],
    events,
  };
  actor.on("playTone", (effect) => {
    harness.tones.push(effect.id);
    harness.toneEffects.push(effect);
  });
  actor.on("stopTone", (effect) => harness.stoppedTones.push(effect.id));
  actor.on("playVoice", (effect) => harness.voices.push(effect.id));
  actor.on("sendAction", (effect) => harness.actions.push(effect.action));
  actor.on("logEvent", (effect) => harness.logs.push(effect));
  actor.on("recordTwelveLead", (effect) => harness.twelveLeadRecords.push(effect));
  actor.on("openTwelveLead", (effect) => harness.twelveLeadOpens.push(effect));
  actor.start();
  return harness;
}

/** Sends an event to the machine. */
export function send(harness: Harness, event: MachineEvent): void {
  harness.actor.send(event);
}

/** Presses and releases ON. */
export function tapOn(harness: Harness): void {
  send(harness, { type: "press.on" });
  send(harness, { type: "release.on" });
}

/** Turns the device on and lets the boot sequence run to the end. */
export function powerOn(harness: Harness): void {
  tapOn(harness);
  harness.clock.advanceBy(BOOT_MS);
}

/** Holds ON for 2 s and releases it. */
export function holdOnToPowerOff(harness: Harness): void {
  send(harness, { type: "press.on" });
  harness.clock.advanceBy(2000);
  send(harness, { type: "release.on" });
}

/** The current snapshot. */
export function snapshotOf(harness: Harness): MachineSnapshot {
  return harness.actor.getSnapshot();
}

/** Keys of the messages that are active now. */
export function messageKeys(harness: Harness): readonly string[] {
  return snapshotOf(harness).context.messages.active.map((message) => message.key);
}

/** What a test can change in the factory profile. */
export interface ProfileOverrides {
  readonly simulation?: Partial<SetupProfile["simulation"]>;
  readonly menuTimeoutS?: SetupProfile["general"]["menuTimeoutS"];
  readonly alarmVolume?: number;
  readonly language?: SetupProfile["general"]["language"];
  readonly padsDefaultEnergyJ?: SetupProfile["manual"]["padsDefaultEnergyJ"];
}

/**
 * Makes a profile from the factory profile.
 *
 * @param overrides - The fields to change.
 * @returns The changed profile.
 */
export function profileWith(
  overrides: ProfileOverrides,
  base: SetupProfile = factoryProfile,
): SetupProfile {
  return {
    ...base,
    general: {
      ...base.general,
      menuTimeoutS: overrides.menuTimeoutS ?? base.general.menuTimeoutS,
      language: overrides.language ?? base.general.language,
    },
    manual: {
      ...base.manual,
      padsDefaultEnergyJ: overrides.padsDefaultEnergyJ ?? base.manual.padsDefaultEnergyJ,
    },
    alarms: { ...base.alarms, alarmVolume: overrides.alarmVolume ?? base.alarms.alarmVolume },
    simulation: { ...base.simulation, ...overrides.simulation },
  };
}
