import { AudioError } from "./audio-error.js";

import type { SampleOptions, ToneDefinition, TonePartial, ToneSegment } from "./audio-types.js";

function isPositiveFinite(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

function isUnitInterval(value: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= 1;
}

function assertValidSegment(toneId: string, segment: ToneSegment): void {
  if (!isPositiveFinite(segment.durationMs)) {
    throw new AudioError(
      "INVALID_TONE",
      `Tone ${toneId}: a segment duration must be greater than 0, got ${String(segment.durationMs)}`,
    );
  }
  if (
    segment.type === "tone" &&
    !(isPositiveFinite(segment.startHz) && isPositiveFinite(segment.endHz))
  ) {
    throw new AudioError(
      "INVALID_TONE",
      `Tone ${toneId}: frequencies must be greater than 0, got ${String(segment.startHz)} and ${String(segment.endHz)}`,
    );
  }
}

function assertValidPartial(toneId: string, partial: TonePartial): void {
  if (
    !isPositiveFinite(partial.frequencyHz) ||
    !Number.isFinite(partial.gain) ||
    partial.gain < 0
  ) {
    throw new AudioError("INVALID_TONE", `Tone ${toneId}: invalid partial`);
  }
}

function assertValidRepeat(definition: ToneDefinition): void {
  const { repeat } = definition;
  if (repeat !== "continuous" && !(Number.isInteger(repeat) && repeat > 0)) {
    throw new AudioError(
      "INVALID_TONE",
      `Tone ${definition.id}: repeat must be a positive integer or "continuous", got ${String(repeat)}`,
    );
  }
}

/**
 * Checks a tone definition against the rules of {@link ToneDefinition}.
 *
 * @param definition - The tone to check.
 * @throws {AudioError} `INVALID_TONE` when the ID is empty, there is no burst,
 *   a duration or frequency is not greater than 0, a partial gain is negative
 *   or not finite, the gain is outside 0 to 1, or the repeat is not valid.
 */
export function assertValidTone(definition: ToneDefinition): void {
  if (definition.id === "") {
    throw new AudioError("INVALID_TONE", "A tone needs a non-empty ID");
  }
  if (!definition.segments.some((segment) => segment.type === "tone")) {
    throw new AudioError("INVALID_TONE", `Tone ${definition.id}: needs at least one burst`);
  }
  for (const segment of definition.segments) {
    assertValidSegment(definition.id, segment);
  }
  for (const partial of definition.partials ?? []) {
    assertValidPartial(definition.id, partial);
  }
  if (definition.gain !== undefined && !isUnitInterval(definition.gain)) {
    throw new AudioError("INVALID_TONE", `Tone ${definition.id}: gain must be from 0 to 1`);
  }
  assertValidRepeat(definition);
}

/**
 * Checks a volume.
 *
 * @param volume - Level to check.
 * @throws {AudioError} `INVALID_VOLUME` when not a number from 0 to 1.
 */
export function assertValidVolume(volume: number): void {
  if (!isUnitInterval(volume)) {
    throw new AudioError("INVALID_VOLUME", `Volume must be from 0 to 1, got ${String(volume)}`);
  }
}

/**
 * Checks the options of a sample.
 *
 * @param options - Options to check.
 * @throws {AudioError} `INVALID_SAMPLE_OPTIONS` for an empty ID or a volume outside 0 to 1.
 */
export function assertValidSampleOptions(options: SampleOptions): void {
  if (options.id === "") {
    throw new AudioError("INVALID_SAMPLE_OPTIONS", "A sample needs a non-empty ID");
  }
  if (options.volume !== undefined && !isUnitInterval(options.volume)) {
    throw new AudioError(
      "INVALID_SAMPLE_OPTIONS",
      `Sample ${options.id}: volume must be from 0 to 1, got ${String(options.volume)}`,
    );
  }
}

/**
 * Length of one pass of a tone.
 *
 * @param definition - A valid tone.
 * @returns Sum of all segment durations in milliseconds.
 */
export function tonePassDurationMs(definition: ToneDefinition): number {
  return definition.segments.reduce((total, segment) => total + segment.durationMs, 0);
}

/**
 * Length of a whole tone.
 *
 * @param definition - A valid tone.
 * @returns Pass length times repeat in milliseconds, or `undefined` for a continuous tone.
 */
export function toneTotalDurationMs(definition: ToneDefinition): number | undefined {
  return definition.repeat === "continuous"
    ? undefined
    : tonePassDurationMs(definition) * definition.repeat;
}
