import { createFakeClock, createFakeWallClock } from "@openresus/kernel";
import type { FakeClock } from "@openresus/kernel";
import { createPatientCatalogue } from "@openresus/physiology";
import type { RhythmCatalogue } from "@openresus/physiology";
import {
  DeviceActionSchema,
  DeviceInstanceIdSchema,
  InstructorCommandSchema,
  SessionIdSchema,
} from "@openresus/protocol";
import type {
  DeviceAction,
  InstructorCommand,
  PatientSnapshot,
  PatientTrend,
} from "@openresus/protocol";

import { FIXTURE_DEVICE_ID } from "../fixture-device-id.test-support.js";
import { createSessionTime } from "../realtime/session-time.js";
import { PatientSessionRuntime, TICK_INTERVAL_MS } from "./patient-session-runtime.js";

import type {
  DeviceSender,
  PacingCapture,
  PacingCaptureChange,
  PendingShockOutcome,
} from "../realtime/session-runtime.js";
import type { RuntimeFailureLog } from "./patient-session-runtime.js";

/** Session id of the test runtimes. */
export const FIXTURE_SESSION_ID = SessionIdSchema.parse("00000006-0000-4000-8000-000000000001");

/** Session seed of the test runtimes. */
export const FIXTURE_SEED = 20_261_012;

/** A device that sends actions to the test runtimes. */
export const FIXTURE_SENDER: DeviceSender = {
  deviceInstanceId: DeviceInstanceIdSchema.parse("00000006-0000-4000-8000-0000000000d1"),
  deviceId: FIXTURE_DEVICE_ID,
};

/** A runtime on a fake clock, with what it published and logged (tests only). */
export interface RuntimeFixture {
  /** The runtime under test. */
  readonly runtime: PatientSessionRuntime;
  /** The fake clock behind the session time and the tick. */
  readonly clock: FakeClock;
  /** Every snapshot the runtime published, oldest first. */
  readonly published: PatientSnapshot[];
  /** Every failure the runtime logged. */
  readonly failures: RuntimeFailureLog[];
  /** What the runtime told the trend listeners, oldest first. */
  readonly trendEvents: (readonly PatientTrend[])[];
  /** Every pacing capture change the runtime told its listeners, oldest first. */
  readonly captureEvents: PacingCaptureChange[];
}

/** What {@link createRuntimeFixture} can change. */
export interface RuntimeFixtureOptions {
  /** Session seed. */
  readonly seed?: number;
  /** Session time at which the runtime starts, in milliseconds. */
  readonly startMs?: number;
  /** Catalogue; the generated one when absent. */
  readonly catalogue?: RhythmCatalogue;
  /** The capture the event log ends with (a restart); none when absent. */
  readonly pacingCapture?: PacingCapture;
  /** The outcome that waited for the end of the isoelectric pause when the log ended (a restart); none when absent. */
  readonly pendingShockOutcome?: PendingShockOutcome;
}

/**
 * Builds a patient runtime for session time `startMs` on a fake clock and
 * subscribes to it.
 *
 * @param options - Seed, start time and catalogue.
 * @returns The runtime, its clock and what it published.
 */
export function createRuntimeFixture(options: RuntimeFixtureOptions = {}): RuntimeFixture {
  const clock = createFakeClock(0);
  const time = createSessionTime({
    clock,
    wallClock: createFakeWallClock(clock, options.startMs ?? 0),
    createdAtEpochMs: 0,
    loggedUntilMs: 0,
  });
  const failures: RuntimeFailureLog[] = [];
  const runtime = new PatientSessionRuntime(
    {
      sessionId: FIXTURE_SESSION_ID,
      seed: options.seed ?? FIXTURE_SEED,
      time,
      ...(options.pacingCapture === undefined ? {} : { pacingCapture: options.pacingCapture }),
      ...(options.pendingShockOutcome === undefined
        ? {}
        : { pendingShockOutcome: options.pendingShockOutcome }),
    },
    {
      clock,
      catalogue: options.catalogue ?? createPatientCatalogue(),
      logger: {
        error: (context): void => {
          failures.push(context);
        },
      },
    },
  );
  const published: PatientSnapshot[] = [];
  runtime.subscribe((snapshot) => {
    published.push(snapshot);
  });
  const trendEvents: (readonly PatientTrend[])[] = [];
  runtime.subscribeTrends((trends) => {
    trendEvents.push(trends);
  });
  const captureEvents: PacingCaptureChange[] = [];
  runtime.subscribeCapture((change) => {
    captureEvents.push(change);
  });
  return { runtime, clock, published, failures, trendEvents, captureEvents };
}

/**
 * Parses a command given as plain data, so tests write commands as literals.
 *
 * @param input - The command as it arrives on the wire.
 * @returns The validated command.
 */
export function command(input: unknown): InstructorCommand {
  return InstructorCommandSchema.parse(input);
}

/**
 * A `setVitals` command.
 *
 * @param vitals - The vitals to change.
 * @param transitionMs - Trend time; 0 changes them at once.
 * @returns The validated command.
 */
export function setVitals(vitals: object, transitionMs = 0): InstructorCommand {
  return command({ type: "setVitals", vitals, transitionMs });
}

/**
 * Parses a device action given as plain data.
 *
 * @param input - The action as it arrives on the wire.
 * @returns The validated action.
 */
export function deviceAction(input: unknown): DeviceAction {
  return DeviceActionSchema.parse(input);
}

/**
 * @param snapshots - Published snapshots.
 * @returns The newest one.
 * @throws {Error} when nothing was published.
 */
export function lastOf(snapshots: readonly PatientSnapshot[]): PatientSnapshot {
  const last = snapshots.at(-1);
  if (last === undefined) {
    throw new Error("nothing was published");
  }
  return last;
}

/**
 * Moves the clock one tick at a time, so that every tick runs and sees the
 * time it is due.
 *
 * @param fixture - The runtime and its clock.
 * @param ms - How far to move, a multiple of the tick interval.
 */
export function tickFor(fixture: RuntimeFixture, ms: number): void {
  for (let elapsed = 0; elapsed < ms; elapsed += TICK_INTERVAL_MS) {
    fixture.clock.advanceBy(TICK_INTERVAL_MS);
  }
}
