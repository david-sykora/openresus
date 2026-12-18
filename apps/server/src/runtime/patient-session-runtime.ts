import { createSeededRng } from "@openresus/kernel";
import type { Clock, TimerHandle } from "@openresus/kernel";
import {
  activeTrends,
  applyCommand,
  applyDeviceAction,
  createSnapshot,
  isRhythmChanging,
  POST_SHOCK_ISOELECTRIC_PAUSE_MS,
  updateRespiration,
  updateRhythmRate,
} from "@openresus/physiology";
import type {
  PatientCommand,
  PatientContext,
  PatientState,
  RhythmCatalogue,
} from "@openresus/physiology";
import { SessionTimeMsSchema } from "@openresus/protocol";
import type {
  DeviceAction,
  InstructorCommand,
  PatientSnapshot,
  PatientTrend,
  SessionTimeMs,
  ShockOutcome,
} from "@openresus/protocol";

import { rejection } from "../realtime/ack.js";
import { rejectPatientCommand, rejectShockOutcome } from "./command-guard.js";
import { createInitialPatient } from "./initial-patient.js";
import { PacingCaptureTracker } from "./pacing-capture.js";
import { isPatientCommand } from "./patient-command.js";
import { ASYSTOLE_COMMAND, PostShockPause, shockOutcomeCommand } from "./post-shock-pause.js";
import { createSessionTimeClock } from "./session-time-clock.js";
import { hasDisplayChanged } from "./snapshot-change.js";

import type {
  CommandResult,
  DeviceSender,
  PacingCaptureListener,
  RuntimeContext,
  RuntimeFactory,
  SessionRuntime,
  ShockOutcomeResult,
  SnapshotListener,
  TrendsListener,
  Unsubscribe,
} from "../realtime/session-runtime.js";

/** The patient is ticked every 250 ms (4 Hz); a tick publishes at most one snapshot. */
export const TICK_INTERVAL_MS = 250;

/** A snapshot is published at least every 2 s, also when nothing changed. */
export const HEARTBEAT_INTERVAL_MS = 2000;

/** Ticks without a published snapshot after which the heartbeat publishes one. */
export const HEARTBEAT_TICKS = HEARTBEAT_INTERVAL_MS / TICK_INTERVAL_MS;

/** Where the runtime reports a failure it cannot hand to a caller (a tick runs on a timer). */
export interface RuntimeLogger {
  /**
   * @param context - The failure.
   * @param message - Fixed message text.
   */
  error(context: RuntimeFailureLog, message: string): void;
}

/** What is logged when a tick failed. */
export interface RuntimeFailureLog {
  /** The error. */
  readonly err: unknown;
}

/** What a {@link PatientSessionRuntime} needs besides the session. */
export interface PatientRuntimeDeps {
  /** Monotonic clock that runs the 4 Hz tick. */
  readonly clock: Clock;
  /** The rhythm and preset catalogue of the patient model. */
  readonly catalogue: RhythmCatalogue;
  /** Where a failing tick is logged. */
  readonly logger: RuntimeLogger;
}

/**
 * The simulated patient of one session: the physiology model with the
 * generated catalogue, the session's time base and a generator forked from the
 * session seed.
 *
 * - Instructor commands and device actions change the model at once; clients
 *   see the change with the next tick.
 * - Every 250 ms the model is evaluated at the session time. The runtime
 *   publishes the snapshot when a displayed value differs from the last
 *   published one, and at least every 2 s; never more than one per tick, so at
 *   most 4 per second. Every published snapshot has the next `seq`.
 * - After every published snapshot the runtime compares the pacing capture (`pacingCaptured`, and
 *   "mechanical": captured with a pulse) with the values before it and tells the capture listeners of a
 *   change, with the device whose `pacingChanged` was applied last. A restart passes the last
 *   logged values in, so an unchanged state is not reported again.
 * - The outcome of a shock that changes the rhythm id waits for the isoelectric pause: the
 *   patient shows asystole at once and the tick that finds the due time applies the outcome. A
 *   later `defibrillate`, `setRhythm`, `applyPreset`, `setVitals` or `setHemodynamics` drops it.
 * - The time base is the simulation time (RP-02): while the run is paused it stands still, so the
 *   ticks publish the same session time, no trend moves and no rate follows.
 * - The patient starts with the `normal` preset and nothing attached.
 */
export class PatientSessionRuntime implements SessionRuntime {
  private readonly deps: PatientRuntimeDeps;
  private readonly model: PatientContext;
  private readonly listeners = new Set<SnapshotListener>();
  private readonly trendListeners = new Set<TrendsListener>();
  private readonly captureListeners = new Set<PacingCaptureListener>();
  private readonly capture: PacingCaptureTracker;
  private readonly pause: PostShockPause;
  private readonly timer: TimerHandle;
  private state: PatientState;
  private lastPublished: PatientSnapshot;
  private ticksSincePublish = 0;
  private announcedTrends: readonly PatientTrend[] = [];
  private disposed = false;

  /**
   * @param context - The session, its seed and its time base.
   * @param deps - Clock, catalogue and logger.
   * @throws {PatientRuntimeError} `MISSING_INITIAL_PRESET` for a catalogue without the initial preset.
   */
  constructor(context: RuntimeContext, deps: PatientRuntimeDeps) {
    this.deps = deps;
    this.capture = new PacingCaptureTracker(context.pacingCapture);
    this.pause = new PostShockPause(context.pendingShockOutcome, context.time.now());
    this.model = {
      catalogue: deps.catalogue,
      clock: createSessionTimeClock(context.time, deps.clock),
      rng: createSeededRng(context.seed).fork("patient"),
    };
    this.state = createInitialPatient(this.model, context.time.now());
    this.lastPublished = { ...createSnapshot(this.state, context.time.now()), seq: 0 };
    this.timer = deps.clock.setInterval(() => {
      this.tick();
    }, TICK_INTERVAL_MS);
  }

  handleDeviceAction(sender: DeviceSender, action: DeviceAction): void {
    if (this.disposed) {
      return;
    }
    if (action.type === "defibrillate") {
      // The gateway lets a repeated action through once only, so this is a new shock.
      this.pause.cancel();
    }
    this.state = applyDeviceAction(this.state, action, this.model);
    if (action.type === "pacingChanged") {
      this.capture.noteDevice(sender.deviceInstanceId);
    }
  }

  handleInstructorCommand(command: InstructorCommand): CommandResult {
    if (this.disposed) {
      return rejection("sessionEnded", "The session has ended");
    }
    if (command.type === "setNextShockOutcome") {
      // Arming changes nothing about the patient; the catalogue check is all the runtime does.
      return rejectShockOutcome(this.deps.catalogue, command.outcome) ?? { ok: true };
    }
    if (!isPatientCommand(command)) {
      // Scenario, medication, setup and session commands do not change the patient here.
      return { ok: true };
    }
    const refusal = rejectPatientCommand(this.deps.catalogue, command, this.state.rhythm.category);
    if (refusal !== undefined) {
      return refusal;
    }
    if (cancelsPostShockOutcome(command)) {
      this.pause.cancel();
    }
    this.state = applyCommand(this.state, command, this.model);
    return { ok: true };
  }

  handleShockOutcome(outcome: ShockOutcome, atMs: SessionTimeMs): ShockOutcomeResult {
    if (this.disposed) {
      return rejection("sessionEnded", "The session has ended");
    }
    const refusal = rejectShockOutcome(this.deps.catalogue, outcome);
    if (refusal !== undefined) {
      return refusal;
    }
    if (!isRhythmChanging(this.state.rhythm.id, outcome, this.deps.catalogue)) {
      this.applyOutcome(outcome);
      return { ok: true, isoelectricPauseMs: 0 };
    }
    this.state = applyCommand(this.state, ASYSTOLE_COMMAND, this.model);
    this.pause.schedule({ outcome, dueAtMs: atMs + POST_SHOCK_ISOELECTRIC_PAUSE_MS });
    return { ok: true, isoelectricPauseMs: POST_SHOCK_ISOELECTRIC_PAUSE_MS };
  }

  /** Exactly the last published snapshot (`seq` 0 before the first one); it does not touch the patient. */
  snapshot(): PatientSnapshot {
    return this.lastPublished;
  }

  republish(): void {
    if (!this.disposed) {
      this.publish(this.evaluate());
    }
  }

  subscribe(listener: SnapshotListener): Unsubscribe {
    this.listeners.add(listener);
    return (): void => {
      this.listeners.delete(listener);
    };
  }

  trends(): readonly PatientTrend[] {
    return this.currentTrends();
  }

  subscribeTrends(listener: TrendsListener): Unsubscribe {
    this.trendListeners.add(listener);
    return (): void => {
      this.trendListeners.delete(listener);
    };
  }

  subscribeCapture(listener: PacingCaptureListener): Unsubscribe {
    this.captureListeners.add(listener);
    return (): void => {
      this.captureListeners.delete(listener);
    };
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.deps.clock.clearInterval(this.timer);
    this.listeners.clear();
    this.trendListeners.clear();
    this.captureListeners.clear();
  }

  private currentTrends(): readonly PatientTrend[] {
    return activeTrends(this.state, this.model.clock.now()).map((trend) => ({
      vital: trend.vital,
      to: trend.to,
      endsAtMs: SessionTimeMsSchema.parse(trend.endsAtMs),
    }));
  }

  /** The patient now, with the `seq` of the latest published snapshot; advances the respiration state and a rhythm rate that follows the heart rate. */
  private evaluate(): PatientSnapshot {
    this.state = updateRhythmRate(updateRespiration(this.state, this.model), this.model);
    const now = this.model.clock.now();
    return { ...createSnapshot(this.state, now), seq: this.lastPublished.seq };
  }

  /** Applies an outcome the runtime decided on itself: not logged and not dropping an outcome that waits. */
  private applyOutcome(outcome: ShockOutcome): void {
    const command = shockOutcomeCommand(outcome);
    if (command !== undefined) {
      this.state = applyCommand(this.state, command, this.model);
    }
  }

  private tick(): void {
    try {
      const due = this.pause.takeDue(this.model.clock.now());
      if (due !== undefined) {
        this.applyOutcome(due);
      }
      const current = this.evaluate();
      this.ticksSincePublish += 1;
      if (
        hasDisplayChanged(this.lastPublished, current) ||
        this.ticksSincePublish >= HEARTBEAT_TICKS
      ) {
        this.publish(current);
      }
      this.announceTrends();
    } catch (error: unknown) {
      // A tick runs on a timer and has no caller: log the failure and wait for the next tick.
      this.deps.logger.error({ err: error }, "ticking the patient failed");
    }
  }

  /** Tells the trend listeners when the trends differ from what they were told last; once per tick at most. */
  private announceTrends(): void {
    const trends = this.currentTrends();
    if (sameTrends(this.announcedTrends, trends)) {
      return;
    }
    this.announcedTrends = trends;
    for (const listener of [...this.trendListeners]) {
      listener(trends);
    }
  }

  private publish(current: PatientSnapshot): void {
    this.lastPublished = { ...current, seq: current.seq + 1 };
    this.ticksSincePublish = 0;
    for (const listener of [...this.listeners]) {
      listener(this.lastPublished);
    }
    this.announceCapture(this.lastPublished);
  }

  /** Tells the capture listeners when the snapshot that was just published changed the capture. */
  private announceCapture(published: PatientSnapshot): void {
    const change = this.capture.observe(published);
    if (change === undefined) {
      return;
    }
    for (const listener of [...this.captureListeners]) {
      listener(change);
    }
  }
}

/** Whether an accepted command drops the outcome that waits for the end of the pause. */
function cancelsPostShockOutcome(command: PatientCommand): boolean {
  return (
    command.type === "setRhythm" ||
    command.type === "applyPreset" ||
    command.type === "setVitals" ||
    command.type === "setHemodynamics"
  );
}

function sameTrend(first: PatientTrend, second: PatientTrend | undefined): boolean {
  return (
    first.vital === second?.vital && first.to === second.to && first.endsAtMs === second.endsAtMs
  );
}

function sameTrends(first: readonly PatientTrend[], second: readonly PatientTrend[]): boolean {
  return (
    first.length === second.length && first.every((trend, i) => sameTrend(trend, second.at(i)))
  );
}

/**
 * Creates the factory of {@link PatientSessionRuntime}; pass it to the gateway.
 *
 * @param deps - Clock, catalogue and logger shared by all sessions.
 * @returns A factory that builds the runtime of one session.
 */
export function createPatientRuntimeFactory(deps: PatientRuntimeDeps): RuntimeFactory {
  return (context: RuntimeContext): SessionRuntime => new PatientSessionRuntime(context, deps);
}
