/**
 * Authoring entry of the catalogue: the schemas, the generator table and the
 * consistency check. It does not contain the generated data, so the data
 * codegen can import it before any generated file exists.
 *
 * @packageDocumentation
 */
export { findCatalogueProblems } from "./catalogue-problems.js";
export { describeIssues } from "./describe-issues.js";
export { GENERATOR_IDS, GENERATOR_PARAM_SPECS, findGeneratorProblems } from "./generator-params.js";
export type { GeneratorKey, GeneratorParamSpec } from "./generator-params.js";
export {
  PresetDefinitionSchema,
  PresetFlagsSchema,
  VitalStepsSchema,
} from "./preset-definition.js";
export type { CataloguePreset, PresetDefinitionInput, VitalSteps } from "./preset-definition.js";
export { LabelKeySchema, RateRangeSchema, RhythmDefinitionSchema } from "./rhythm-definition.js";
export type { CatalogueRhythm, RhythmDefinitionInput } from "./rhythm-definition.js";
