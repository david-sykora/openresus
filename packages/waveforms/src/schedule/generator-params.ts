import { z } from "zod";

import {
  MAX_ADVISORY_QRS_MS,
  MAX_ADVISORY_RATE_BPM,
  MAX_ECG_AMPLITUDE_MV,
} from "@openresus/protocol";

/** Longest PR interval (or PR start and increment) a generator accepts, in milliseconds. */
export const MAX_PR_MS = 1000;

/** Largest relative rate variability a generator accepts (1 is a standard deviation of the whole interval). */
export const MAX_RATE_VARIABILITY = 1;

/** Largest number of P waves in one AV block cycle a generator accepts. */
export const MAX_P_WAVES_PER_CYCLE = 100;

/** Largest number of beats in one twist cycle of polymorphic VT a generator accepts. */
export const MAX_TWIST_CYCLE_BEATS = 1000;

const QrsMsSchema = z.number().positive().max(MAX_ADVISORY_QRS_MS);
const PrMsSchema = z.number().positive().max(MAX_PR_MS);
const RateVariabilitySchema = z.number().min(0).max(MAX_RATE_VARIABILITY);
const AtrialRateBpmSchema = z.number().positive().max(MAX_ADVISORY_RATE_BPM);
const PWavesPerCycleSchema = z.int().min(2).max(MAX_P_WAVES_PER_CYCLE);

/** Parameters of the `sinus` generator (also used for PEA and bundle branch block). */
export const SinusParamsSchema = z.strictObject({
  prMs: PrMsSchema,
  qrsMs: QrsMsSchema,
  rateVariability: RateVariabilitySchema,
  morphology: z.enum(["normal", "bundle-branch-block", "right-bundle-branch-block"]),
});

/** Parameters of the `atrial-fibrillation` generator. */
export const AtrialFibrillationParamsSchema = z.strictObject({
  qrsMs: QrsMsSchema,
  rateVariability: RateVariabilitySchema,
});

/** Parameters of the `atrial-flutter` generator; one QRS follows every `conductionRatio`-th flutter wave. */
export const AtrialFlutterParamsSchema = z.strictObject({
  qrsMs: QrsMsSchema,
  atrialRateBpm: AtrialRateBpmSchema,
  conductionRatio: z.union([z.literal(2), z.literal(3), z.literal(4)]),
});

/** Parameters of the `svt` generator. */
export const SvtParamsSchema = z.strictObject({
  qrsMs: QrsMsSchema,
  rateVariability: RateVariabilitySchema,
});

/** Parameters of the `junctional` generator. */
export const JunctionalParamsSchema = z.strictObject({
  qrsMs: QrsMsSchema,
  rateVariability: RateVariabilitySchema,
  pWave: z.enum(["inverted", "absent"]),
});

/** Parameters of the `av-block-1` generator. */
export const AvBlock1ParamsSchema = z.strictObject({
  prMs: PrMsSchema,
  qrsMs: QrsMsSchema,
  rateVariability: RateVariabilitySchema,
});

/** Parameters of the `wenckebach` generator (second-degree AV block, Mobitz I). */
export const WenckebachParamsSchema = z.strictObject({
  prStartMs: PrMsSchema,
  prIncrementMs: z.number().min(0).max(MAX_PR_MS),
  pWavesPerCycle: PWavesPerCycleSchema,
  qrsMs: QrsMsSchema,
});

/** Parameters of the `mobitz-2` generator (second-degree AV block, Mobitz II). */
export const Mobitz2ParamsSchema = z.strictObject({
  prMs: PrMsSchema,
  pWavesPerCycle: PWavesPerCycleSchema,
  qrsMs: QrsMsSchema,
});

/** Parameters of the `av-block-3` generator (third-degree AV block). */
export const AvBlock3ParamsSchema = z.strictObject({
  atrialRateBpm: AtrialRateBpmSchema,
  qrsMs: QrsMsSchema,
});

/** Parameters of the `ventricular` generator (VT and idioventricular rhythm). */
export const VentricularParamsSchema = z.strictObject({
  qrsMs: QrsMsSchema,
  rateVariability: RateVariabilitySchema,
});

/** Parameters of the `polymorphic-vt` generator. */
export const PolymorphicVtParamsSchema = z.strictObject({
  qrsMs: QrsMsSchema,
  twistCycleBeats: z.int().min(1).max(MAX_TWIST_CYCLE_BEATS),
});

/** Parameters of the `paced` generator. */
export const PacedParamsSchema = z.strictObject({
  qrsMs: QrsMsSchema,
});

/** Parameters of the `fibrillation` generator (a continuous generator without beats). */
export const FibrillationParamsSchema = z.strictObject({
  amplitudeMv: z.number().min(0).max(MAX_ECG_AMPLITUDE_MV),
});

/** Parameters of the `asystole` generator (a continuous generator without beats): none. */
export const AsystoleParamsSchema = z.strictObject({});

/** Validated parameters of the `sinus` generator. */
export type SinusParams = z.infer<typeof SinusParamsSchema>;
/** Validated parameters of the `atrial-fibrillation` generator. */
export type AtrialFibrillationParams = z.infer<typeof AtrialFibrillationParamsSchema>;
/** Validated parameters of the `atrial-flutter` generator. */
export type AtrialFlutterParams = z.infer<typeof AtrialFlutterParamsSchema>;
/** Validated parameters of the `svt` generator. */
export type SvtParams = z.infer<typeof SvtParamsSchema>;
/** Validated parameters of the `junctional` generator. */
export type JunctionalParams = z.infer<typeof JunctionalParamsSchema>;
/** Validated parameters of the `av-block-1` generator. */
export type AvBlock1Params = z.infer<typeof AvBlock1ParamsSchema>;
/** Validated parameters of the `wenckebach` generator. */
export type WenckebachParams = z.infer<typeof WenckebachParamsSchema>;
/** Validated parameters of the `mobitz-2` generator. */
export type Mobitz2Params = z.infer<typeof Mobitz2ParamsSchema>;
/** Validated parameters of the `av-block-3` generator. */
export type AvBlock3Params = z.infer<typeof AvBlock3ParamsSchema>;
/** Validated parameters of the `ventricular` generator. */
export type VentricularParams = z.infer<typeof VentricularParamsSchema>;
