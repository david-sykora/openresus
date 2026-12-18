/**
 * The scenario engine: the scenario file schema and validator, the compilation of a scenario
 * into the checklist of the run record, the pure engine that plays a scenario from the run record
 * (`step`, `replay`, `progress`) and the built-in scenarios. No DOM, no Node, no I/O, no clock.
 *
 * @packageDocumentation
 */
export * from "./authoring/index.js";
export { findBuiltinScenario } from "./builtin/find-scenario.js";
export { BUILTIN_SCENARIOS } from "./builtin/scenarios.generated.js";
