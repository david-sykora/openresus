import { describe, expect, it } from "vitest";

import { entryOf } from "../lookup.js";
import { SOFT_LABEL_SLOTS, widthOf as boxWidthOf } from "./layout.js";
import { translator } from "./screen.test-support.js";
import { SOFT_KEY_GLYPHS } from "./soft-key-glyphs.test-support.js";
import { TYPE_CLASSES } from "./typography.js";

const GLYPHS: ReadonlyMap<string, readonly [number, number, number]> = new Map(
  Object.entries(SOFT_KEY_GLYPHS),
);

const LOCALES = ["en", "cs", "uk"] as const;

type Locale = (typeof LOCALES)[number];

/** Every text of a soft-key label (`softkey` family of the catalogue, D3-MSG-011). */
const KEYS = [
  "device.monitorD3.softkey.freeze",
  "device.monitorD3.softkey.trends",
  "device.monitorD3.softkey.confirm",
  "device.monitorD3.softkey.cancel",
  "device.monitorD3.softkey.disarm",
  "device.monitorD3.softkey.enterSync",
  "device.monitorD3.softkey.exitSync",
  "device.monitorD3.softkey.alarmReset",
  "device.monitorD3.softkey.pauseForCpr",
  "device.monitorD3.softkey.resumeAnalyzing",
  "device.monitorD3.softkey.highContrast",
  "device.monitorD3.softkey.fullColor",
  "device.monitorD3.softkey.voiceVolume",
  "device.monitorD3.softkey.startPacing",
  "device.monitorD3.softkey.stopPacing",
  "device.monitorD3.softkey.fourToOne",
] as const;

/**
 * The Czech and English labels that are wider than the slot (OQ-2451), with the width of their ink
 * in px. The test fails when a label of this list fits (remove it) or grows.
 */
const KNOWN_WIDE: ReadonlyMap<string, number> = new Map([
  ["en device.monitorD3.softkey.voiceVolume", 104.4],
  ["cs device.monitorD3.softkey.alarmReset", 101.1],
  ["cs device.monitorD3.softkey.enterSync", 103.4],
  ["cs device.monitorD3.softkey.exitSync", 104.6],
  ["cs device.monitorD3.softkey.voiceVolume", 113],
]);

/** The width of the ink of a line of a label in the `softKey` class, in px: from the left edge of its first glyph to the right edge of its last, without kerning. */
function inkWidthOf(line: string): number {
  const { emPx } = entryOf(TYPE_CLASSES, "softKey");
  const glyphs = Array.from(line, (glyph) => GLYPHS.get(glyph));
  let units = 0;
  for (const metrics of glyphs) {
    if (metrics === undefined) {
      return Number.POSITIVE_INFINITY;
    }
    units += metrics[0];
  }
  const first = glyphs.at(0);
  const last = glyphs.at(-1);
  if (first === undefined || last === undefined) {
    return 0;
  }
  return ((units - first[1] - (last[0] - last[2])) * emPx) / 1000;
}

/** The widest line of the text of a label in a language, in px. */
function labelWidth(locale: Locale, key: (typeof KEYS)[number]): number {
  return Math.max(...translator(locale).t(key).split("\n").map(inkWidthOf));
}

/** The width a label may have, in px: the slot spans the pixels 464 to 565 (102 px) and OQ-2451 keeps one pixel of margin. */
const SLOT_PX = 101;

describe("MonitorD3 soft-key labels in their slots", () => {
  it("D3-SCR-053 D3-SCR-054 OQ-2451 the three slots are as wide as the fit test assumes", () => {
    expect(SOFT_LABEL_SLOTS.map(boxWidthOf)).toEqual([SLOT_PX + 1, SLOT_PX + 1, SLOT_PX + 1]);
  });

  it.each(LOCALES)(
    "D3-SCR-054 OQ-2451 every line of a soft-key label in %s fits its 101 px slot, except the listed ones",
    (locale) => {
      for (const key of KEYS) {
        const width = labelWidth(locale, key);
        const limit = KNOWN_WIDE.get(`${locale} ${key}`) ?? SLOT_PX;
        expect({ locale, key, fits: width <= limit + 0.05 }).toEqual({ locale, key, fits: true });
      }
    },
  );

  it("D3-SCR-054 OQ-2451 the Ukrainian labels all fit", () => {
    for (const key of KEYS) {
      expect(labelWidth("uk", key), key).toBeLessThanOrEqual(SLOT_PX);
    }
    expect(translator("uk").t("device.monitorD3.softkey.alarmReset")).toBe("Скид. трив.");
  });

  it("D3-SCR-054 OQ-2451 a label of the known list is really wider than the slot", () => {
    for (const [id, width] of KNOWN_WIDE) {
      const [locale, key] = id.split(" ");
      expect(locale === "en" || locale === "cs").toBe(true);
      expect(KEYS.some((candidate) => candidate === key)).toBe(true);
      const measured = labelWidth(
        locale === "cs" ? "cs" : "en",
        KEYS.find((candidate) => candidate === key) ?? KEYS[0],
      );
      expect(measured).toBeGreaterThan(SLOT_PX);
      expect(measured).toBeLessThanOrEqual(width + 0.05);
    }
  });
});
