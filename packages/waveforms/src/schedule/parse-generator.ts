import type { WaveformGenerator } from "@openresus/protocol";

import { WaveformError } from "../waveform-error.js";
import { describeIssues } from "./describe-issues.js";
import { KNOWN_GENERATOR_IDS, ParsedGeneratorSchema } from "./generator-schemas.js";

import type { ParsedGenerator } from "./generator-schemas.js";

/**
 * Validates a generator descriptor of a rhythm and gives it a type: the
 * boundary of the waveform engine for the descriptors of a snapshot.
 *
 * @param descriptor - Generator id and parameters, as in `PatientRhythm.generator`.
 * @returns The generator with its validated parameters.
 * @throws {WaveformError} `UNKNOWN_GENERATOR` for an id the engine does not know;
 *   `INVALID_GENERATOR_PARAMS` for missing, unknown or out-of-range parameters.
 */
export function parseGenerator(descriptor: WaveformGenerator): ParsedGenerator {
  if (!KNOWN_GENERATOR_IDS.has(descriptor.id)) {
    throw new WaveformError("UNKNOWN_GENERATOR", `Unknown generator '${descriptor.id}'`);
  }
  const result = ParsedGeneratorSchema.safeParse(descriptor);
  if (!result.success) {
    throw new WaveformError(
      "INVALID_GENERATOR_PARAMS",
      `Invalid parameters for generator '${descriptor.id}': ${describeIssues(result.error.issues)}`,
    );
  }
  return result.data;
}
