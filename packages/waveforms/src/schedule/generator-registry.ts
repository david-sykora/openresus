import type { WaveformGenerator } from "@openresus/protocol";

import { WaveformError } from "../waveform-error.js";
import { describeIssues } from "./describe-issues.js";
import {
  AsystoleParamsSchema,
  AtrialFibrillationParamsSchema,
  AtrialFlutterParamsSchema,
  AvBlock1ParamsSchema,
  AvBlock3ParamsSchema,
  FibrillationParamsSchema,
  JunctionalParamsSchema,
  Mobitz2ParamsSchema,
  PacedParamsSchema,
  PolymorphicVtParamsSchema,
  SinusParamsSchema,
  SvtParamsSchema,
  VentricularParamsSchema,
  WenckebachParamsSchema,
} from "./generator-params.js";
import {
  planAtrial,
  planAvBlock3,
  planFlutter,
  planJunctional,
  planMobitz2,
  planNoBeats,
  planRegular,
  planSinus,
  planVentricular,
  planWenckebach,
} from "./generator-plans.js";

import type { EventStream } from "./event-stream.js";
import type { PlanContext, StreamPlan } from "./generator-plans.js";
import type { z } from "zod";

/** Builds the event streams of a generator whose descriptor has been validated. */
export type PlanRunner = (
  generator: WaveformGenerator,
  context: PlanContext,
) => readonly EventStream[];

function runnerFor<TParams>(schema: z.ZodType<TParams>, plan: StreamPlan<TParams>): PlanRunner {
  return (generator, context) => {
    const result = schema.safeParse(generator.params);
    if (!result.success) {
      throw new WaveformError(
        "INVALID_GENERATOR_PARAMS",
        `Invalid parameters for generator '${generator.id}': ${describeIssues(result.error.issues)}`,
      );
    }
    return plan(result.data, context);
  };
}

const RUNNERS: ReadonlyMap<string, PlanRunner> = new Map<string, PlanRunner>([
  ["sinus", runnerFor(SinusParamsSchema, planSinus)],
  ["atrial-fibrillation", runnerFor(AtrialFibrillationParamsSchema, planAtrial)],
  ["atrial-flutter", runnerFor(AtrialFlutterParamsSchema, planFlutter)],
  ["svt", runnerFor(SvtParamsSchema, planAtrial)],
  ["junctional", runnerFor(JunctionalParamsSchema, planJunctional)],
  ["av-block-1", runnerFor(AvBlock1ParamsSchema, planSinus)],
  ["wenckebach", runnerFor(WenckebachParamsSchema, planWenckebach)],
  ["mobitz-2", runnerFor(Mobitz2ParamsSchema, planMobitz2)],
  ["av-block-3", runnerFor(AvBlock3ParamsSchema, planAvBlock3)],
  ["ventricular", runnerFor(VentricularParamsSchema, planVentricular)],
  ["polymorphic-vt", runnerFor(PolymorphicVtParamsSchema, planRegular("ventricular"))],
  ["paced", runnerFor(PacedParamsSchema, planRegular("paced"))],
  ["fibrillation", runnerFor(FibrillationParamsSchema, planNoBeats)],
  ["asystole", runnerFor(AsystoleParamsSchema, planNoBeats)],
]);

/** Ids of the generators the engine can plan; the same as those {@link parseGenerator} accepts. */
export const PLANNED_GENERATOR_IDS: readonly string[] = [...RUNNERS.keys()];

/**
 * Validates a generator descriptor and builds the event streams of its rhythm.
 *
 * @param generator - Generator id and parameters of the rhythm.
 * @param context - Start, seed and rate of the rhythm.
 * @returns The streams (none for a continuous rhythm).
 * @throws {WaveformError} `UNKNOWN_GENERATOR`, `INVALID_GENERATOR_PARAMS`, `INVALID_RATE`.
 */
export function planStreams(
  generator: WaveformGenerator,
  context: PlanContext,
): readonly EventStream[] {
  const runner = RUNNERS.get(generator.id);
  if (runner === undefined) {
    throw new WaveformError("UNKNOWN_GENERATOR", `Unknown generator '${generator.id}'`);
  }
  return runner(generator, context);
}
