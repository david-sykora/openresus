import { PresetListResponseSchema, RhythmListResponseSchema } from "@openresus/protocol";
import type { PresetSummary, RhythmSummary } from "@openresus/protocol";

import { parseOrDrop } from "../session/payload-validation.js";

import type { HttpGet } from "../services/app-services.js";
import type { SessionLogger } from "../session/session-logger.js";

/** HTTP status of a successful request. */
const HTTP_OK = 200;

/** The rhythms and presets an instructor can choose from. */
export interface InstructorCatalogues {
  readonly rhythms: readonly RhythmSummary[];
  readonly presets: readonly PresetSummary[];
}

/**
 * Loads `GET /api/rhythms` and `GET /api/presets` and validates both with the
 * protocol schemas (TS-61).
 *
 * @returns The lists, or `undefined` when a request failed or an answer did not match its schema.
 */
export async function loadInstructorCatalogues(
  httpGet: HttpGet,
  logger: SessionLogger,
): Promise<InstructorCatalogues | undefined> {
  try {
    const [rhythmResponse, presetResponse] = await Promise.all([
      httpGet("/api/rhythms"),
      httpGet("/api/presets"),
    ]);
    if (rhythmResponse.status !== HTTP_OK || presetResponse.status !== HTTP_OK) {
      logger.warn("The catalogue request failed", {
        rhythms: rhythmResponse.status,
        presets: presetResponse.status,
      });
      return undefined;
    }
    const rhythms = parseOrDrop(
      RhythmListResponseSchema,
      await rhythmResponse.json(),
      logger,
      "GET /api/rhythms",
    );
    const presets = parseOrDrop(
      PresetListResponseSchema,
      await presetResponse.json(),
      logger,
      "GET /api/presets",
    );
    return rhythms === undefined || presets === undefined
      ? undefined
      : { rhythms: rhythms.rhythms, presets: presets.presets };
  } catch (error: unknown) {
    // A network error or a body that is not JSON: the page shows that the lists are missing.
    logger.warn("The catalogue request failed", {
      reason: error instanceof Error ? error.name : "unknown",
    });
    return undefined;
  }
}
