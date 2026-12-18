import { createSeededRng } from "@openresus/kernel";

import { WaveformError } from "../waveform-error.js";
import { atrialPeriodOfCycle, createAtrialWaveStream, createCycleStream } from "./cycle-stream.js";
import { createGridStream, periodOfRate } from "./grid-stream.js";

import type { BeatKind } from "./beat-event.js";
import type { EventStream } from "./event-stream.js";
import type {
  AtrialFibrillationParams,
  AtrialFlutterParams,
  AvBlock1Params,
  AvBlock3Params,
  JunctionalParams,
  Mobitz2Params,
  SinusParams,
  SvtParams,
  VentricularParams,
  WenckebachParams,
} from "./generator-params.js";

/** Milliseconds in a minute. */
const MS_PER_MINUTE = 60_000;

/**
 * Share of the variance of the beat interval that is respiratory in a sinus
 * rhythm (the rest is beat-to-beat noise): both shares are equal, so each has
 * the standard deviation `rateVariability / sqrt(2)`.
 */
const SINUS_SHARE_SQRT = Math.SQRT1_2;

/** Highest flutter conduction ratio the schedule uses (one QRS after at most 8 flutter waves). */
export const MAX_FLUTTER_CONDUCTION_RATIO = 8;

/** What a plan needs to know about the rhythm besides the generator parameters. */
export interface PlanContext {
  /** Session time at which the rhythm starts, in milliseconds. */
  readonly startMs: number;
  /** Seed of the rhythm. */
  readonly seed: number;
  /** Mean ventricular rate in beats per minute; `null` when the rhythm has none. */
  readonly rateBpm: number | null;
}

/** Builds the event streams of one generator from its validated parameters. */
export type StreamPlan<TParams> = (params: TParams, context: PlanContext) => readonly EventStream[];

function requireRate(context: PlanContext): number {
  if (context.rateBpm === null || !(context.rateBpm > 0)) {
    throw new WaveformError(
      "INVALID_RATE",
      `The rhythm needs a rate above 0 bpm, got ${String(context.rateBpm)}`,
    );
  }
  return context.rateBpm;
}

/** Sinus beats with a P wave before every QRS and respiratory rate variability. */
export const planSinus: StreamPlan<SinusParams | AvBlock1Params> = (params, context) => [
  createGridStream({
    startMs: context.startMs,
    seed: context.seed,
    periodMs: periodOfRate(requireRate(context)),
    noiseVariability: params.rateVariability * SINUS_SHARE_SQRT,
    respiratoryVariability: params.rateVariability * SINUS_SHARE_SQRT,
    kind: "sinus",
    qrsMs: params.qrsMs,
    conducted: true,
    pWave: { placement: "before", prMs: params.prMs },
  }),
];

/** Conducted beats of atrial origin without a P wave (irregular or regular). */
export const planAtrial: StreamPlan<AtrialFibrillationParams | SvtParams> = (params, context) => [
  createGridStream({
    startMs: context.startMs,
    seed: context.seed,
    periodMs: periodOfRate(requireRate(context)),
    noiseVariability: params.rateVariability,
    respiratoryVariability: 0,
    kind: "atrial",
    qrsMs: params.qrsMs,
    conducted: true,
    pWave: { placement: "none" },
  }),
];

/**
 * Atrial flutter conducts in whole ratios: the ratio nearest to
 * `atrialRateBpm / rateBpm`, from 1 to {@link MAX_FLUTTER_CONDUCTION_RATIO}, so
 * the ventricular rate is `atrialRateBpm / ratio` (for 300 flutter waves per
 * minute: 300, 150, 100, 75, ...). Without a rate the catalogue ratio applies.
 */
export const planFlutter: StreamPlan<AtrialFlutterParams> = (params, context) => {
  const ratio =
    context.rateBpm === null
      ? params.conductionRatio
      : Math.min(
          MAX_FLUTTER_CONDUCTION_RATIO,
          Math.max(1, Math.round(params.atrialRateBpm / requireRate(context))),
        );
  return [
    createGridStream({
      startMs: context.startMs,
      seed: context.seed,
      periodMs: (MS_PER_MINUTE * ratio) / params.atrialRateBpm,
      noiseVariability: 0,
      respiratoryVariability: 0,
      kind: "atrial",
      qrsMs: params.qrsMs,
      conducted: true,
      pWave: { placement: "none" },
    }),
  ];
};

/** Junctional beats with an inverted P wave right after the QRS or none. */
export const planJunctional: StreamPlan<JunctionalParams> = (params, context) => [
  createGridStream({
    startMs: context.startMs,
    seed: context.seed,
    periodMs: periodOfRate(requireRate(context)),
    noiseVariability: params.rateVariability,
    respiratoryVariability: 0,
    kind: "junctional",
    qrsMs: params.qrsMs,
    conducted: false,
    pWave: params.pWave === "inverted" ? { placement: "after" } : { placement: "none" },
  }),
];

/** Ventricular beats (VT, idioventricular) with beat-to-beat variability. */
export const planVentricular: StreamPlan<VentricularParams> = (params, context) => [
  createGridStream({
    startMs: context.startMs,
    seed: context.seed,
    periodMs: periodOfRate(requireRate(context)),
    noiseVariability: params.rateVariability,
    respiratoryVariability: 0,
    kind: "ventricular",
    qrsMs: params.qrsMs,
    conducted: false,
    pWave: { placement: "none" },
  }),
];

/** Parameters of a plan that only needs the QRS duration. */
interface QrsParams {
  readonly qrsMs: number;
}

/**
 * Creates the plan of a rhythm of regular, unconducted beats of one origin
 * (polymorphic VT: its twist is a morphology matter; paced beats).
 *
 * @param kind - Origin of the beats.
 */
export function planRegular(kind: BeatKind): StreamPlan<QrsParams> {
  return (params, context) => [
    createGridStream({
      startMs: context.startMs,
      seed: context.seed,
      periodMs: periodOfRate(requireRate(context)),
      noiseVariability: 0,
      respiratoryVariability: 0,
      kind,
      qrsMs: params.qrsMs,
      conducted: false,
      pWave: { placement: "none" },
    }),
  ];
}

/** Mobitz I: the PR interval grows by a fixed step until a QRS is dropped. */
export const planWenckebach: StreamPlan<WenckebachParams> = (params, context) => [
  createCycleStream({
    startMs: context.startMs,
    atrialPeriodMs: atrialPeriodOfCycle(periodOfRate(requireRate(context)), params.pWavesPerCycle),
    pWavesPerCycle: params.pWavesPerCycle,
    prMsAt: (position: number): number => params.prStartMs + position * params.prIncrementMs,
    qrsMs: params.qrsMs,
  }),
];

/** Mobitz II: constant PR interval, the last QRS of every cycle is dropped. */
export const planMobitz2: StreamPlan<Mobitz2Params> = (params, context) => [
  createCycleStream({
    startMs: context.startMs,
    atrialPeriodMs: atrialPeriodOfCycle(periodOfRate(requireRate(context)), params.pWavesPerCycle),
    pWavesPerCycle: params.pWavesPerCycle,
    prMsAt: (): number => params.prMs,
    qrsMs: params.qrsMs,
  }),
];

/**
 * Third-degree block: P waves at the atrial rate, escape beats at the rhythm's
 * rate, independent. The first P wave comes a seeded fraction of an atrial
 * period after the start, so the P waves and the first escape beat do not
 * coincide.
 */
export const planAvBlock3: StreamPlan<AvBlock3Params> = (params, context) => {
  const atrialPeriodMs = periodOfRate(params.atrialRateBpm);
  const phaseMs = createSeededRng(context.seed).fork("atrial-phase").float(0, atrialPeriodMs);
  return [
    createAtrialWaveStream(context.startMs + Math.floor(phaseMs), atrialPeriodMs),
    createGridStream({
      startMs: context.startMs,
      seed: context.seed,
      periodMs: periodOfRate(requireRate(context)),
      noiseVariability: 0,
      respiratoryVariability: 0,
      kind: "escape",
      qrsMs: params.qrsMs,
      conducted: false,
      pWave: { placement: "none" },
    }),
  ];
};

/** Continuous rhythms have no beats. */
export const planNoBeats: StreamPlan<unknown> = () => [];
