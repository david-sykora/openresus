import type { EcgLead } from "@openresus/waveforms";

import { jsonEqual } from "./json-equal.js";
import { leadOffIntervals, orderedLeads, pruneLeadOff, sameLeads } from "./lead-off-timeline.js";
import { TwelveLeadError } from "./twelve-lead-error.js";
import {
  MIN_HISTORY_RETENTION_MS,
  PULSE_LOOKBACK_MS,
  SHOCK_LOOKBACK_MS,
  TWELVE_LEAD_WINDOW_MS,
} from "./twelve-lead-types.js";

import type { LeadOffChange } from "./lead-off-timeline.js";
import type {
  MainsHz,
  PacePulse,
  TwelveLeadInputs,
  TwelveLeadSegment,
  TwelveLeadSignal,
} from "./twelve-lead-types.js";

/** What {@link createSignalHistory} needs: how long to keep, and the device's values for the overlays. */
export interface SignalHistoryOptions {
  /** How long the history keeps, in milliseconds; at least {@link MIN_HISTORY_RETENTION_MS}. */
  readonly retentionMs: number;
  /** The mains frequency of the device's setup. */
  readonly mainsHz: MainsHz;
  /** The compression rate the device draws, in compressions per minute. */
  readonly cprRateCpm: number;
  /** The strength of the motion artefact the device draws, 0 to 1. */
  readonly motionIntensity: number;
  /** The amplitude of the mains noise the device draws, in millivolts. */
  readonly mainsAmplitudeMv: number;
}

/**
 * The recorder of the inputs of a monitor's ECG (TL-01, twelve-lead.md section 9). A device
 * feeds it with session times as it applies them and freezes the window of a record from it.
 */
export interface SignalHistory {
  /**
   * Records the inputs in force from a time on. Identical consecutive inputs are one segment; a
   * time before the latest segment's start counts as that start, so nothing in the past is rewritten.
   */
  applyInputs(atMs: number, inputs: TwelveLeadInputs): void;
  /** Records a pace pulse with the capture decision it had when it was delivered. */
  addPacePulse(pulse: PacePulse): void;
  /** Records the refractory period of the pacing channel from a time on. */
  setRefractoryMs(atMs: number, ms: number): void;
  /** Records a shock. */
  addShock(atMs: number): void;
  /** Records which standard leads are unusable from a time on (the device maps its electrodes to leads, TL-08). */
  setLeadsOff(atMs: number, leads: readonly EcgLead[]): void;
  /** Drops what ended before `nowMs - retentionMs`, keeping the segment in force at the cut. */
  prune(nowMs: number): void;
  /**
   * Freezes the window of {@link TWELVE_LEAD_WINDOW_MS} from `windowStartMs`.
   *
   * @throws {TwelveLeadError} `WINDOW_NOT_COVERED` when the history starts later or was pruned past the start.
   */
  freeze(windowStartMs: number): TwelveLeadSignal;
}

/** A segment as the recorder keeps it: it ends where the next one starts. */
interface HistorySegment extends TwelveLeadInputs {
  readonly fromMs: number;
  readonly refractoryMs?: number;
}

function inputsOf(segment: TwelveLeadInputs): TwelveLeadInputs {
  return {
    rhythm: segment.rhythm,
    ecgPathology: segment.ecgPathology,
    cpr: segment.cpr,
    motion: segment.motion,
    ecgNoise: segment.ecgNoise,
    ecgLeads: segment.ecgLeads,
  };
}

function segmentOf(
  inputs: TwelveLeadInputs,
  fromMs: number,
  refractoryMs: number | undefined,
): HistorySegment {
  return { ...inputsOf(inputs), fromMs, ...(refractoryMs === undefined ? {} : { refractoryMs }) };
}

function isSameState(
  segment: HistorySegment,
  inputs: TwelveLeadInputs,
  refractoryMs: number | undefined,
): boolean {
  return segment.refractoryMs === refractoryMs && jsonEqual(inputsOf(segment), inputsOf(inputs));
}

function byTime(left: number, right: number): number {
  return left - right;
}

class SignalHistoryRecorder implements SignalHistory {
  private segments: readonly HistorySegment[] = [];
  private pulses: readonly PacePulse[] = [];
  private shocks: readonly number[] = [];
  private leadChanges: readonly LeadOffChange[] = [];
  private refractoryMs: number | undefined;
  private coveredFromMs: number | undefined;

  public constructor(private readonly options: SignalHistoryOptions) {}

  public applyInputs(atMs: number, inputs: TwelveLeadInputs): void {
    this.record(atMs, inputs, this.refractoryMs);
  }

  public addPacePulse(pulse: PacePulse): void {
    this.pulses = [...this.pulses, { atMs: pulse.atMs, captured: pulse.captured }];
  }

  public setRefractoryMs(atMs: number, ms: number): void {
    if (ms === this.refractoryMs) {
      return;
    }
    this.refractoryMs = ms;
    const last = this.segments.at(-1);
    if (last !== undefined) {
      this.record(atMs, last, ms);
    }
  }

  public addShock(atMs: number): void {
    this.shocks = [...this.shocks, atMs];
  }

  public setLeadsOff(atMs: number, leads: readonly EcgLead[]): void {
    const last = this.leadChanges.at(-1);
    const ordered = orderedLeads(leads);
    if (last === undefined ? ordered.length === 0 : sameLeads(last.leads, ordered)) {
      return;
    }
    const at = Math.max(atMs, last?.atMs ?? atMs);
    const kept = last?.atMs === at ? this.leadChanges.slice(0, -1) : this.leadChanges;
    this.leadChanges = [...kept, { atMs: at, leads: ordered }];
  }

  public prune(nowMs: number): void {
    const cutMs = nowMs - this.options.retentionMs;
    const inForce = this.segments.findLastIndex((segment) => segment.fromMs <= cutMs);
    this.segments = inForce <= 0 ? this.segments : this.segments.slice(inForce);
    this.pulses = this.pulses.filter((pulse) => pulse.atMs >= cutMs - PULSE_LOOKBACK_MS);
    this.shocks = this.shocks.filter((atMs) => atMs >= cutMs - SHOCK_LOOKBACK_MS);
    this.leadChanges = pruneLeadOff(this.leadChanges, cutMs);
    if (this.coveredFromMs !== undefined) {
      this.coveredFromMs = Math.max(this.coveredFromMs, cutMs);
    }
  }

  public freeze(windowStartMs: number): TwelveLeadSignal {
    const windowEndMs = windowStartMs + TWELVE_LEAD_WINDOW_MS;
    if (this.coveredFromMs === undefined || windowStartMs < this.coveredFromMs) {
      const covered =
        this.coveredFromMs === undefined ? "nothing" : `from ${String(this.coveredFromMs)} ms`;
      throw new TwelveLeadError(
        "WINDOW_NOT_COVERED",
        `The history covers ${covered}, not the window from ${String(windowStartMs)} ms`,
      );
    }
    return {
      segments: this.clippedSegments(windowStartMs, windowEndMs),
      pulses: this.pulses
        .filter(
          (pulse) => pulse.atMs >= windowStartMs - PULSE_LOOKBACK_MS && pulse.atMs < windowEndMs,
        )
        .toSorted((left, right) => byTime(left.atMs, right.atMs)),
      shockTimesMs: this.shocks
        .filter((atMs) => atMs >= windowStartMs - SHOCK_LOOKBACK_MS && atMs < windowEndMs)
        .toSorted(byTime),
      leadsOff: leadOffIntervals(this.leadChanges, windowStartMs, windowEndMs),
      mainsHz: this.options.mainsHz,
      cprRateCpm: this.options.cprRateCpm,
      motionIntensity: this.options.motionIntensity,
      mainsAmplitudeMv: this.options.mainsAmplitudeMv,
    };
  }

  /** Adds a segment unless the state is unchanged; a segment at the same time as the latest replaces it. */
  private record(atMs: number, inputs: TwelveLeadInputs, refractoryMs: number | undefined): void {
    const last = this.segments.at(-1);
    if (last !== undefined && isSameState(last, inputs, refractoryMs)) {
      return;
    }
    const fromMs = Math.max(atMs, last?.fromMs ?? atMs);
    const base = last?.fromMs === fromMs ? this.segments.slice(0, -1) : this.segments;
    const previous = base.at(-1);
    if (previous !== undefined && isSameState(previous, inputs, refractoryMs)) {
      this.segments = base;
      return;
    }
    this.coveredFromMs ??= fromMs;
    this.segments = [...base, segmentOf(inputs, fromMs, refractoryMs)];
  }

  private clippedSegments(
    windowStartMs: number,
    windowEndMs: number,
  ): readonly TwelveLeadSegment[] {
    return this.segments.flatMap((segment, index): readonly TwelveLeadSegment[] => {
      const endMs = this.segments[index + 1]?.fromMs ?? windowEndMs;
      const fromMs = Math.max(segment.fromMs, windowStartMs);
      const toMs = Math.min(endMs, windowEndMs);
      return fromMs < toMs
        ? [
            {
              ...inputsOf(segment),
              fromMs,
              toMs,
              ...(segment.refractoryMs === undefined ? {} : { refractoryMs: segment.refractoryMs }),
            },
          ]
        : [];
    });
  }
}

/**
 * Creates a signal history.
 *
 * @param options - The retention and the device's overlay values.
 * @returns An empty history.
 * @throws {TwelveLeadError} `INVALID_RETENTION` when `retentionMs` is less than {@link MIN_HISTORY_RETENTION_MS}.
 */
export function createSignalHistory(options: SignalHistoryOptions): SignalHistory {
  if (!(options.retentionMs >= MIN_HISTORY_RETENTION_MS)) {
    throw new TwelveLeadError(
      "INVALID_RETENTION",
      `A signal history keeps at least ${String(MIN_HISTORY_RETENTION_MS)} ms, got ${String(options.retentionMs)} ms`,
    );
  }
  return new SignalHistoryRecorder(options);
}
