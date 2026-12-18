import type { GeneratorParamValue } from "@openresus/protocol";

/**
 * Kind of a generator parameter: `"number"`, or the list of strings the
 * parameter may take.
 */
export type GeneratorParamSpec = "number" | readonly string[];

/** The waveform generators of the catalogue (defined here). */
export const GENERATOR_IDS = [
  "sinus",
  "atrial-fibrillation",
  "atrial-flutter",
  "svt",
  "junctional",
  "av-block-1",
  "wenckebach",
  "mobitz-2",
  "av-block-3",
  "ventricular",
  "polymorphic-vt",
  "fibrillation",
  "asystole",
  "paced",
] as const;

/** Key of a waveform generator of the catalogue. */
export type GeneratorKey = (typeof GENERATOR_IDS)[number];

/** Morphologies of the `sinus` generator. */
const SINUS_MORPHOLOGIES: readonly string[] = [
  "normal",
  "bundle-branch-block",
  "right-bundle-branch-block",
];

/** Shapes of the P wave of a junctional rhythm. */
const JUNCTIONAL_P_WAVES: readonly string[] = ["inverted", "absent"];

/**
 * The parameters of every generator, each with its kind. A rhythm's generator
 * must give exactly these parameters. Units: durations in milliseconds (ms),
 * rates in beats per minute (bpm), amplitudes in millivolts (mV), variability
 * as the standard deviation of the beat interval relative to its mean.
 */
export const GENERATOR_PARAM_SPECS: Readonly<
  Record<GeneratorKey, Readonly<Record<string, GeneratorParamSpec>>>
> = {
  sinus: {
    prMs: "number",
    qrsMs: "number",
    rateVariability: "number",
    morphology: SINUS_MORPHOLOGIES,
  },
  "atrial-fibrillation": { qrsMs: "number", rateVariability: "number" },
  "atrial-flutter": { qrsMs: "number", atrialRateBpm: "number", conductionRatio: "number" },
  svt: { qrsMs: "number", rateVariability: "number" },
  junctional: { qrsMs: "number", rateVariability: "number", pWave: JUNCTIONAL_P_WAVES },
  "av-block-1": { prMs: "number", qrsMs: "number", rateVariability: "number" },
  wenckebach: {
    prStartMs: "number",
    prIncrementMs: "number",
    pWavesPerCycle: "number",
    qrsMs: "number",
  },
  "mobitz-2": { prMs: "number", pWavesPerCycle: "number", qrsMs: "number" },
  "av-block-3": { atrialRateBpm: "number", qrsMs: "number" },
  ventricular: { qrsMs: "number", rateVariability: "number" },
  "polymorphic-vt": { qrsMs: "number", twistCycleBeats: "number" },
  fibrillation: { amplitudeMv: "number" },
  asystole: {},
  paced: { qrsMs: "number" },
};

/** The parameter table by generator key, for lookups with an arbitrary key. */
const SPECS_BY_GENERATOR: ReadonlyMap<
  string,
  Readonly<Record<string, GeneratorParamSpec>>
> = new Map(Object.entries(GENERATOR_PARAM_SPECS));

function describeParam(
  name: string,
  value: GeneratorParamValue,
  spec: GeneratorParamSpec,
): string | undefined {
  if (spec === "number") {
    return typeof value === "number" && Number.isFinite(value)
      ? undefined
      : `parameter '${name}' must be a number`;
  }
  return typeof value === "string" && spec.includes(value)
    ? undefined
    : `parameter '${name}' must be one of ${spec.join(", ")}`;
}

/**
 * Checks a generator descriptor against the catalogue's parameter table.
 *
 * @param id - The generator key.
 * @param params - The parameters the rhythm gives.
 * @returns What is wrong, one text per problem; empty when the descriptor is valid.
 */
export function findGeneratorProblems(
  id: string,
  params: Readonly<Record<string, GeneratorParamValue>>,
): readonly string[] {
  const specs = SPECS_BY_GENERATOR.get(id);
  if (specs === undefined) {
    return [`unknown generator '${id}'`];
  }
  const given = new Map(Object.entries(params));
  const wanted = new Map(Object.entries(specs));
  const unknown = [...given.keys()]
    .filter((name) => !wanted.has(name))
    .map((name) => `generator '${id}' has no parameter '${name}'`);
  const wrong = [...wanted].flatMap(([name, spec]) => {
    const value = given.get(name);
    const problem =
      value === undefined
        ? `generator '${id}' needs the parameter '${name}'`
        : describeParam(name, value, spec);
    return problem === undefined ? [] : [problem];
  });
  return [...unknown, ...wrong];
}
