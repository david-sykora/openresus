import { z } from "zod";

import type { CatalogueRhythm } from "@openresus/physiology/catalogue";

import { LOCALES_DIR } from "./label-keys.js";

import type { RhythmRow } from "./scenario-format-render.js";
import type { SystemAccess } from "./system.js";

const PhysiologyMessagesSchema = z.looseObject({ rhythm: z.record(z.string(), z.string()) });

/** The key of a rhythm in the `rhythm` group of the message catalogue: `physiology.rhythm.sinus` is `sinus`. */
function messageKeyOf(labelKey: string): string {
  return labelKey.split(".").at(-1) ?? labelKey;
}

/** The English names of the rhythms by message key; empty when the catalogue cannot be read. */
function englishNames(system: SystemAccess): ReadonlyMap<string, string> {
  const text = system.readTextFile(`${LOCALES_DIR}/en/physiology.json`);
  if (text === undefined) {
    return new Map();
  }
  try {
    return new Map(Object.entries(PhysiologyMessagesSchema.parse(JSON.parse(text)).rhythm));
  } catch (error: unknown) {
    // A catalogue that is not the expected JSON has no names; the label key check of the plan has
    // already reported it, so the page falls back to the ids.
    if (error instanceof SyntaxError || error instanceof z.ZodError) {
      return new Map();
    }
    throw error;
  }
}

/**
 * The rhythms of the catalogue as the page lists them: id, English name, whether the rhythm gives
 * a pulse and its default rate.
 *
 * @param system - File system access, for the English message catalogue.
 * @param entries - The validated rhythm entries, in catalogue order.
 * @returns One row per rhythm; the name is the id when the catalogue has no English name.
 */
export function rhythmRowsOf(
  system: SystemAccess,
  entries: readonly CatalogueRhythm[],
): readonly RhythmRow[] {
  const names = englishNames(system);
  return entries.map((rhythm): RhythmRow => ({
    id: rhythm.id,
    name: names.get(messageKeyOf(rhythm.labelKey)) ?? rhythm.id,
    perfusing: rhythm.category === "perfusing",
    defaultRateBpm: rhythm.defaultRateBpm,
  }));
}
