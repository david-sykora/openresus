/**
 * Test data shared by packages that must not import each other (the patient model and the
 * waveforms). Import it from `@openresus/protocol/testing` in tests only.
 *
 * @packageDocumentation
 */
export { pacingPulseCases } from "./pacing-pulse-cases.test-support.js";
export type {
  PacingPulseCase,
  PacingPulseDemand,
  PacingPulseExpectation,
  PacingPulseRhythm,
} from "./pacing-pulse-cases.test-support.js";
