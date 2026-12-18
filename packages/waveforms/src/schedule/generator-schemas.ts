import { z } from "zod";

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

/** A generator id with its parameters, as a discriminated union over the id. */
export const ParsedGeneratorSchema = z.discriminatedUnion("id", [
  z.strictObject({ id: z.literal("sinus"), params: SinusParamsSchema }),
  z.strictObject({ id: z.literal("atrial-fibrillation"), params: AtrialFibrillationParamsSchema }),
  z.strictObject({ id: z.literal("atrial-flutter"), params: AtrialFlutterParamsSchema }),
  z.strictObject({ id: z.literal("svt"), params: SvtParamsSchema }),
  z.strictObject({ id: z.literal("junctional"), params: JunctionalParamsSchema }),
  z.strictObject({ id: z.literal("av-block-1"), params: AvBlock1ParamsSchema }),
  z.strictObject({ id: z.literal("wenckebach"), params: WenckebachParamsSchema }),
  z.strictObject({ id: z.literal("mobitz-2"), params: Mobitz2ParamsSchema }),
  z.strictObject({ id: z.literal("av-block-3"), params: AvBlock3ParamsSchema }),
  z.strictObject({ id: z.literal("ventricular"), params: VentricularParamsSchema }),
  z.strictObject({ id: z.literal("polymorphic-vt"), params: PolymorphicVtParamsSchema }),
  z.strictObject({ id: z.literal("paced"), params: PacedParamsSchema }),
  z.strictObject({ id: z.literal("fibrillation"), params: FibrillationParamsSchema }),
  z.strictObject({ id: z.literal("asystole"), params: AsystoleParamsSchema }),
]);

/** A validated generator descriptor. */
export type ParsedGenerator = z.infer<typeof ParsedGeneratorSchema>;

/** Anything with a generator id. */
interface WithGeneratorId<TId extends string> {
  readonly id: TId;
}

/** Generators of continuous rhythms (no beats): their beat schedule is empty. */
export type ContinuousGenerator = Extract<
  ParsedGenerator,
  WithGeneratorId<"fibrillation" | "asystole">
>;

/** Generators whose rhythm is a sequence of beats: they have a beat schedule. */
export type BeatGenerator = Exclude<ParsedGenerator, ContinuousGenerator>;

/** Ids of all generators the engine knows. */
export const KNOWN_GENERATOR_IDS: ReadonlySet<string> = new Set(
  ParsedGeneratorSchema.options.map((option) => option.shape.id.value),
);
