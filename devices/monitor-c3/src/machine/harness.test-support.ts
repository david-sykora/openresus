import { createActor } from "xstate";

import { createFakeClock, createFakeWallClock, createSeededRng } from "@openresus/kernel";
import type { FakeClock, Rng, WallClock } from "@openresus/kernel";
import { FACTORY_SETUP_PROFILE_ID, monitorC3FactoryProfile } from "@openresus/protocol";
import type {
  DeviceAction,
  MonitorC3SetupProfile,
  PatientSnapshot,
  SetupProfileId,
} from "@openresus/protocol";

import { NO_AREA_HOOKS } from "../menus/area-hooks.js";
import { MANUAL_ENTRY_MS } from "../therapy/therapy-times.js";
import { monitorC3Machine } from "./monitor-c3-machine.js";
import { eventsOfSnapshot } from "./patient-events.js";

import type { AreaHooks } from "../menus/area-hooks.js";
import type { LogEventEffect, MachineEffect } from "./effects.js";
import type { KeyName } from "./keys.js";
import type { MachineEvent } from "./machine-event.js";
import type { MachineSnapshot } from "./snapshot.js";
import type { Actor } from "xstate";

/** The start-up with the On/Off key takes 21.1 s (C3-PWR-010). */
export const BOOT_MS = 21_100;
/** The start-up with the AED or Manual key takes 17.0 s (C3-PWR-010). */
export const SHORT_BOOT_MS = 17_000;

/**
 * The wall clock time at which a test starts: 16:14:00 local time in the time zone of the tests
 * (`TZ` in `vitest.config.ts`).
 */
export const WALL_START_MS = Date.UTC(2026, 9, 11, 14, 14, 0);

/** The seed of the device `Rng` of the tests that choose none. */
export const DEVICE_SEED = 1109;

/** What a test can choose when it starts the machine. */
export interface HarnessOptions {
  readonly setup?: MonitorC3SetupProfile;
  readonly setupProfileId?: SetupProfileId;
  readonly hooks?: AreaHooks;
  /** The wall clock time at the start in milliseconds since the epoch; {@link WALL_START_MS} when omitted. */
  readonly wallStartMs?: number;
  /** The seeded random source of the device; the ids of the 12-lead records come from a fork of it. */
  readonly rng?: Rng;
  /** The machine to run; a test passes `monitorC3Machine.provide(...)` to replace a guard. */
  readonly machine?: typeof monitorC3Machine;
}

/** A running machine with the fake clocks and the effects it emitted so far. */
export interface Harness {
  readonly actor: Actor<typeof monitorC3Machine>;
  readonly clock: FakeClock;
  /** The wall clock that moves with the fake clock from {@link WALL_START_MS} (C3-PWR-072). */
  readonly wallClock: WallClock;
  /** Every effect the machine emitted, in order. */
  readonly effects: MachineEffect[];
  /** The device actions that went to the server, in order. */
  readonly actions: DeviceAction[];
  /** The lines the machine wrote into the event log, in order. */
  readonly logs: LogEventEffect[];
  /** The types of every event the machine processed, including the ones it raised itself. */
  readonly events: string[];
}

/**
 * Starts the machine on a fake clock and records its effects.
 *
 * @param options - The setup profile, hooks and machine to use.
 * @returns The running machine and its recorders.
 */
export function startMachine(options: HarnessOptions = {}): Harness {
  const clock = createFakeClock(0);
  const wallClock = createFakeWallClock(clock, options.wallStartMs ?? WALL_START_MS);
  const events: string[] = [];
  const actor = createActor(options.machine ?? monitorC3Machine, {
    clock,
    inspect: (inspection) => {
      if (inspection.type === "@xstate.event" || inspection.type === "@xstate.microstep") {
        events.push(inspection.event.type);
      }
    },
    input: {
      clock,
      wallClock,
      rng: options.rng ?? createSeededRng(DEVICE_SEED),
      setupProfileId: options.setupProfileId ?? FACTORY_SETUP_PROFILE_ID,
      setup: options.setup ?? monitorC3FactoryProfile,
      hooks: options.hooks ?? NO_AREA_HOOKS,
    },
  });
  const harness: Harness = { actor, clock, wallClock, effects: [], actions: [], logs: [], events };
  actor.on("logEvent", (effect) => {
    harness.logs.push(effect);
    harness.effects.push(effect);
  });
  for (const type of [
    "playTone",
    "stopTone",
    "playVoice",
    "stopVoice",
    "sendAction",
    "ecg12WindowSaved",
    "recordTwelveLead",
    "openTwelveLeadView",
  ] as const) {
    actor.on(type, (effect) => {
      harness.effects.push(effect);
      if (effect.type === "sendAction") {
        harness.actions.push(effect.action);
      }
    });
  }
  actor.start();
  return harness;
}

/** Sends an event to the machine. */
export function send(harness: Harness, event: MachineEvent): void {
  harness.actor.send(event);
}

/**
 * Gives the machine a new patient snapshot as the runtime does: `patient.updated` and the events
 * of everything that came on or went off the patient since the snapshot before.
 *
 * @param harness - The running machine.
 * @param patient - The new snapshot.
 */
export function sendPatient(harness: Harness, patient: PatientSnapshot): void {
  const previous = harness.actor.getSnapshot().context.patient;
  for (const event of eventsOfSnapshot(previous, patient)) {
    harness.actor.send(event);
  }
}

/** The current snapshot. */
export function snapshotOf(harness: Harness): MachineSnapshot {
  return harness.actor.getSnapshot();
}

/**
 * Switches the device on with a key and lets the start-up run to the end; after the Manual key the
 * manual panel is switched in too (C3-MAN-004).
 */
export function powerOn(harness: Harness, key: "on" | "aed" | "manual" = "on"): void {
  click(harness, key);
  harness.clock.advanceBy(key === "on" ? BOOT_MS : SHORT_BOOT_MS);
  if (key === "manual") {
    harness.clock.advanceBy(MANUAL_ENTRY_MS);
  }
}

/** Selects manual mode with the Manual key and lets the panel switch in (C3-MAN-004). */
export function enterManual(harness: Harness): void {
  click(harness, "manual");
  harness.clock.advanceBy(MANUAL_ENTRY_MS);
}

/** Whether the machine is in a state of a region, for example `inState(harness, { on: { mode: "aed" } })`. */
export function inState(
  harness: Harness,
  value: Parameters<MachineSnapshot["matches"]>[0],
): boolean {
  return snapshotOf(harness).matches(value);
}

/** Presses a control. */
export function press(harness: Harness, key: KeyName): void {
  send(harness, { type: `press.${key}` });
}

/** Releases a control. */
export function release(harness: Harness, key: KeyName): void {
  send(harness, { type: `release.${key}` });
}

/** Presses and releases a control at once (a short press). */
export function click(harness: Harness, key: KeyName): void {
  press(harness, key);
  release(harness, key);
}

/** Holds a control for `ms` milliseconds and releases it. */
export function hold(harness: Harness, key: KeyName, ms: number): void {
  press(harness, key);
  harness.clock.advanceBy(ms);
  release(harness, key);
}

/** One detent of the jog dial. */
export function rotate(harness: Harness, delta: 1 | -1, detents = 1): void {
  for (let detent = 0; detent < detents; detent += 1) {
    send(harness, { type: "dial.rotate", delta });
  }
}

/** A press of the jog dial. */
export function dialPress(harness: Harness): void {
  send(harness, { type: "dial.press" });
}

/** The keys of the active message-line items, newest last. */
export function lineKeys(harness: Harness): readonly string[] {
  return snapshotOf(harness).context.messages.line.map((item) => item.key);
}

/** The effect with a given `type`. */
export type EffectOfType<TType extends MachineEffect["type"]> = Extract<
  MachineEffect,
  Readonly<Record<"type", TType>>
>;

/** The effects of one type, in order. */
export function effectsOfType<TType extends MachineEffect["type"]>(
  harness: Harness,
  type: TType,
): readonly EffectOfType<TType>[] {
  return harness.effects.filter((effect): effect is EffectOfType<TType> => effect.type === type);
}

/** What a test can change in the factory profile. */
export interface ProfileOverrides {
  readonly simulation?: Partial<MonitorC3SetupProfile["simulation"]>;
  readonly access?: Partial<MonitorC3SetupProfile["access"]>;
  readonly display?: Partial<MonitorC3SetupProfile["display"]>;
  readonly voice?: Partial<MonitorC3SetupProfile["voice"]>;
  readonly metronome?: Partial<MonitorC3SetupProfile["metronome"]>;
  readonly defib?: Partial<MonitorC3SetupProfile["defib"]>;
  readonly system?: Partial<MonitorC3SetupProfile["system"]>;
  readonly qrsPulseTone?: Partial<MonitorC3SetupProfile["qrsPulseTone"]>;
  readonly ecg?: Partial<MonitorC3SetupProfile["ecg"]>;
  readonly oximetry?: Partial<MonitorC3SetupProfile["oximetry"]>;
  readonly co2?: Partial<MonitorC3SetupProfile["co2"]>;
  readonly nibp?: Partial<MonitorC3SetupProfile["nibp"]>;
}

/**
 * The factory profile with some fields changed.
 *
 * @param overrides - The groups and fields to replace.
 * @returns The profile.
 */
export function profileWith(overrides: ProfileOverrides): MonitorC3SetupProfile {
  const base = monitorC3FactoryProfile;
  return {
    ...base,
    simulation: { ...base.simulation, ...overrides.simulation },
    access: { ...base.access, ...overrides.access },
    display: { ...base.display, ...overrides.display },
    voice: { ...base.voice, ...overrides.voice },
    metronome: { ...base.metronome, ...overrides.metronome },
    defib: { ...base.defib, ...overrides.defib },
    system: { ...base.system, ...overrides.system },
    qrsPulseTone: { ...base.qrsPulseTone, ...overrides.qrsPulseTone },
    ecg: { ...base.ecg, ...overrides.ecg },
    oximetry: { ...base.oximetry, ...overrides.oximetry },
    co2: { ...base.co2, ...overrides.co2 },
    nibp: { ...base.nibp, ...overrides.nibp },
  };
}
