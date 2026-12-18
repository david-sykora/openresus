/**
 * Seeded waveform generators and beat schedules (pure).
 *
 * @packageDocumentation
 */
export * from "./capnogram/index.js";
export * from "./ecg/index.js";
export * from "./pleth/index.js";
export * from "./pulse/index.js";
export { MAX_WINDOW_MS, MIN_BEAT_INTERVAL_MS } from "./schedule/beat-event.js";
export type { BeatEvent, BeatKind, BeatSchedule } from "./schedule/beat-event.js";
export { createBeatSchedule } from "./schedule/create-beat-schedule.js";
export { RESPIRATORY_PERIOD_MAX_MS, RESPIRATORY_PERIOD_MIN_MS } from "./schedule/displacement.js";
export * from "./schedule/generator-params.js";
export { ParsedGeneratorSchema } from "./schedule/generator-schemas.js";
export type {
  BeatGenerator,
  ContinuousGenerator,
  ParsedGenerator,
} from "./schedule/generator-schemas.js";
export { parseGenerator } from "./schedule/parse-generator.js";
export { WaveformError } from "./waveform-error.js";
export type { WaveformErrorCode } from "./waveform-error.js";
