import type { RhythmCatalogue } from "@openresus/physiology";
import { PresetListResponseSchema, RhythmListResponseSchema } from "@openresus/protocol";
import type { PresetListResponse, RhythmListResponse } from "@openresus/protocol";

import { CATALOGUE_LIMIT, RATE_LIMIT_WINDOW_MS } from "./rate-limit.js";

import type { ServerInstance } from "./server-types.js";

function listRhythms(catalogue: RhythmCatalogue): RhythmListResponse {
  return {
    rhythms: catalogue.rhythms
      .filter((rhythm) => rhythm.selectable)
      .map((rhythm) => ({
        id: rhythm.id,
        labelKey: rhythm.labelKey,
        category: rhythm.category,
        defaultRateBpm: rhythm.defaultRateBpm,
        rateRange: rhythm.rateRange,
        // The heart rate the rhythm's default vitals set: the rule of `rhythmVitals` in
        // `packages/physiology/src/rhythm.ts` (not exported); keep the two in step.
        defaultHrBpm:
          rhythm.category === "perfusing"
            ? (rhythm.defaultRateBpm ?? 0)
            : (rhythm.defaultVitals.hr ?? 0),
      })),
  };
}

function listPresets(catalogue: RhythmCatalogue): PresetListResponse {
  return {
    presets: catalogue.presets.map((preset) => ({
      id: preset.id,
      labelKey: preset.labelKey,
      ...(preset.rhythmId === undefined ? {} : { rhythmId: preset.rhythmId }),
      vitals: preset.vitals,
      ...(preset.vitalSteps === undefined ? {} : { vitalSteps: preset.vitalSteps }),
    })),
  };
}

/**
 * Registers `GET /api/rhythms` (the rhythms an instructor can select, without
 * generated ones such as `paced`) and `GET /api/presets`, both in catalogue
 * order, public and limited to 30 requests per minute and IP address. The
 * answers are built once, because the catalogue never changes while the server
 * runs.
 *
 * The rate limit plugin must be registered first (`registerRateLimit`).
 *
 * @param app - Application to add the routes to.
 * @param catalogue - The rhythm and preset catalogue.
 */
export function registerCatalogueRoutes(app: ServerInstance, catalogue: RhythmCatalogue): void {
  const rhythms = listRhythms(catalogue);
  const presets = listPresets(catalogue);
  const rateLimit = { max: CATALOGUE_LIMIT, timeWindow: RATE_LIMIT_WINDOW_MS };
  void app.register((scope, _pluginOptions, done) => {
    scope.get(
      "/api/rhythms",
      { config: { rateLimit }, schema: { response: { 200: RhythmListResponseSchema } } },
      (): RhythmListResponse => rhythms,
    );
    scope.get(
      "/api/presets",
      { config: { rateLimit }, schema: { response: { 200: PresetListResponseSchema } } },
      (): PresetListResponse => presets,
    );
    done();
  });
}
