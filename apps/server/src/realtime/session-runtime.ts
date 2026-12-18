import type {
  AckFailure,
  DeviceAction,
  DeviceId,
  DeviceInstanceId,
  InstructorCommand,
  PatientSnapshot,
  PatientTrend,
  SessionId,
  SessionTimeMs,
  ShockOutcome,
} from "@openresus/protocol";

import type { SessionTime } from "./session-time.js";

/** Called with the new snapshot every time the runtime publishes one. */
export type SnapshotListener = (snapshot: PatientSnapshot) => void;

/** Called with the active trends every time the set of trends or one of their targets changes. */
export type TrendsListener = (trends: readonly PatientTrend[]) => void;

/** Called with the change every time the pacing capture of a device changes. */
export type PacingCaptureListener = (change: PacingCaptureChange) => void;

/** Stops a subscription. Safe to call more than once. */
export type Unsubscribe = () => void;

/**
 * The derived pacing capture of one device: whether the pacing pulses capture the heart
 * and whether the captured beats also give a pulse.
 */
export interface PacingCapture {
  /** The device whose `pacingChanged` was applied last. */
  readonly deviceInstanceId: DeviceInstanceId;
  /** Whether the pacing pulses capture the heart (electrical capture). */
  readonly captured: boolean;
  /** Whether the captured beats also give a pulse; only with `captured`. */
  readonly mechanical: boolean;
}

/** A change of the pacing capture: the new values at the session time of the snapshot that showed them. */
export interface PacingCaptureChange extends PacingCapture {
  /** Session time of the snapshot that showed the change. */
  readonly sessionTimeMs: SessionTimeMs;
}

/** The command was applied or deliberately ignored. */
export interface CommandAccepted {
  /** Always `true`. */
  readonly ok: true;
}

/**
 * What a runtime answers to an instructor command: `{ ok: true }` when it
 * applied (or deliberately ignored) the command, or the failure to send back
 * to the instructor. A refused command changes nothing.
 */
export type CommandResult = AckFailure | CommandAccepted;

/** A shock outcome the runtime applied or scheduled. */
export interface ShockOutcomeAccepted {
  /** Always `true`. */
  readonly ok: true;
  /**
   * Length of the isoelectric pause the shock caused, in milliseconds: 0 when the outcome was
   * applied at once, `POST_SHOCK_ISOELECTRIC_PAUSE_MS` when the patient shows asystole first.
   */
  readonly isoelectricPauseMs: number;
}

/** What a runtime answers to a shock outcome: it was applied or scheduled, or the failure; a failure changes nothing. */
export type ShockOutcomeResult = AckFailure | ShockOutcomeAccepted;

/**
 * A shock outcome that waits for the end of the isoelectric pause: the patient shows
 * asystole until the session time reaches `dueAtMs`, then the outcome is applied.
 */
export interface PendingShockOutcome {
  /** The outcome to apply. */
  readonly outcome: ShockOutcome;
  /** Session time at which the outcome is applied (the tick that finds it due applies it). */
  readonly dueAtMs: number;
}

/** The device that sent an action; the gateway has already checked that the action is allowed for it. */
export interface DeviceSender {
  /** The device instance the server assigned to the sending tab. */
  readonly deviceInstanceId: DeviceInstanceId;
  /** The device model. */
  readonly deviceId: DeviceId;
}

/**
 * The simulated patient of one session as the socket gateway sees it. The
 * gateway validates and authorises every message first; the runtime only
 * decides what a valid message does to the patient.
 */
export interface SessionRuntime {
  /**
   * Applies an action a device reported (a shock, a pacing change ...).
   *
   * @param sender - The device that sent it.
   * @param action - The validated action.
   */
  handleDeviceAction(sender: DeviceSender, action: DeviceAction): void;

  /**
   * Applies a command of the instructor.
   *
   * @param command - The validated command.
   * @returns `{ ok: true }`, or the failure the instructor gets (an unknown
   *   rhythm, for example); then nothing has changed.
   */
  handleInstructorCommand(command: InstructorCommand): CommandResult;

  /**
   * Applies the outcome of a shock. An outcome that changes the rhythm id sets
   * asystole with the vitals kept and applies the outcome itself after the isoelectric pause, on
   * the injected session clock; any other outcome is applied at once. A later `defibrillate` or
   * rhythm, preset or vitals command drops an outcome that still waits.
   *
   * @param outcome - The outcome to apply.
   * @param atMs - Time of the shock on the runtime's time base (the simulation time); the pause counts from it.
   * @returns The pause length used, or the failure when the catalogue refuses the outcome; then
   *   nothing has changed.
   */
  handleShockOutcome(outcome: ShockOutcome, atMs: SessionTimeMs): ShockOutcomeResult;

  /**
   * @returns Exactly the latest snapshot the runtime published, so one `seq`
   *   always means one content; the runtime's initial snapshot has `seq` 0.
   *   Calling it does not change the patient.
   */
  snapshot(): PatientSnapshot;

  /**
   * Publishes the patient now, with the next `seq`, although nothing a client displays changed. The
   * gateway calls it when a pause ends, because every time the clients get from the runtime is
   * moved by the length of the pause then (RP-02).
   */
  republish(): void;

  /**
   * Registers a listener for every snapshot the runtime publishes.
   *
   * @param listener - Called synchronously with the new snapshot.
   * @returns A function that removes the listener.
   */
  subscribe(listener: SnapshotListener): Unsubscribe;

  /**
   * @returns The vitals whose target is still moving, now; empty while every vital holds.
   *   Calling it does not change the patient.
   */
  trends(): readonly PatientTrend[];

  /**
   * Registers a listener for the active trends. A tick that finds the set of trends or one of their
   * targets changed (against what the listeners were told last) calls it once, so at most once per tick.
   *
   * @param listener - Called synchronously with the new trends (an empty list when the last trend ended).
   * @returns A function that removes the listener.
   */
  subscribeTrends(listener: TrendsListener): Unsubscribe;

  /**
   * Registers a listener for the pacing capture. After a published snapshot whose `pacingCaptured`
   * or "mechanical" (`pacingCaptured` and `pulsePresent`) differs from the values before it, the
   * runtime calls it once with the new values, the device whose `pacingChanged` was applied last
   * and the snapshot's session time. It is not called when nothing changed.
   *
   * @param listener - Called synchronously with the change.
   * @returns A function that removes the listener.
   */
  subscribeCapture(listener: PacingCaptureListener): Unsubscribe;

  /** Releases the runtime; it publishes nothing afterwards and drops its listeners. */
  dispose(): void;
}

/** What a runtime needs to know about its session. */
export interface RuntimeContext {
  /** The session the runtime belongs to. */
  readonly sessionId: SessionId;
  /** Seed of the session's random source (unsigned 32-bit integer). */
  readonly seed: number;
  /**
   * The time base the patient runs on: the session time without the paused time of the run (RP-02).
   * The runtime reads it for every command, tick and snapshot, so a paused run stands still.
   */
  readonly time: SessionTime;
  /**
   * The capture the session's log ends with (the newest `pacingCaptureChanged`); absent for a log
   * without one. The runtime compares against it, so a restart writes no duplicate entry.
   */
  readonly pacingCapture?: PacingCapture;
  /**
   * The outcome that waited for the end of the isoelectric pause when the session's log ends;
   * absent for none. `dueAtMs` is on the time base of `time`. The runtime keeps it only when
   * it lies after the time it starts at.
   */
  readonly pendingShockOutcome?: PendingShockOutcome;
}

/** Creates the runtime of one session. */
export type RuntimeFactory = (context: RuntimeContext) => SessionRuntime;
