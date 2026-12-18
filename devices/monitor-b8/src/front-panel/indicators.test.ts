import { describe, expect, it } from "vitest";

import { ALARM_LIGHT_OPACITY, SCREEN_THEME } from "../screen/theme.js";
import { LAMPS, lampAppearance } from "./indicators.js";
import { MAINS_GLYPH_PATHS, POWER_SYMBOL_PATHS } from "./lamp-shapes.js";

import type { Indicators } from "../machine/index.js";

const DARK: Indicators = {
  power: false,
  mains: false,
  rightLight: undefined,
  leftLight: false,
  lightPercent: 100,
};

describe("MonitorB8 indicator lamps", () => {
  it("B8-CTL-056 draws the four indicators over their layout elements, in the order of the groups", () => {
    expect(LAMPS.map((lamp) => lamp.id)).toEqual([
      "alarm_light_left",
      "alarm_light_right",
      "power_led",
      "mains_led",
    ]);
    expect(LAMPS.map((lamp) => lamp.element.id)).toEqual([
      "alarm_light_left",
      "alarm_light_right",
      "power_led",
      "mains_led",
    ]);
  });

  it("B8-CTL-056 draws a power or mains indicator as its glyph and an alarm light part as a glow of the lens, each with the art paths", () => {
    expect(LAMPS.map((lamp) => lamp.kind)).toEqual(["glow", "glow", "glyph", "glyph"]);
    const glyphs = LAMPS.flatMap((lamp) => (lamp.kind === "glyph" ? [lamp.paths] : []));
    expect(glyphs).toEqual([POWER_SYMBOL_PATHS, MAINS_GLYPH_PATHS]);
    const parts = LAMPS.flatMap((lamp) => (lamp.kind === "glow" ? [lamp.part] : []));
    expect(parts).toEqual(["left", "right"]);
  });

  it("B8-CTL-050 B8-CTL-051 B8-CTL-056 a lit power or mains indicator is its glyph in the lit colour #A8D936, unlit it is not drawn", () => {
    expect(SCREEN_THEME.indicatorLit).toBe("#A8D936");
    expect(lampAppearance("power_led", { ...DARK, power: true })).toEqual({
      lit: true,
      colour: "#A8D936",
      opacity: 1,
    });
    expect(lampAppearance("mains_led", { ...DARK, mains: true })).toEqual({
      lit: true,
      colour: "#A8D936",
      opacity: 1,
    });
    expect(lampAppearance("power_led", DARK).lit).toBe(false);
    expect(lampAppearance("power_led", DARK).opacity).toBe(0);
    expect(lampAppearance("mains_led", DARK).opacity).toBe(0);
  });

  it("B8-CTL-053 B8-CTL-056 the left alarm light part is a blue #4F8FE8 glow with the peak opacity 70 % while lit", () => {
    expect(ALARM_LIGHT_OPACITY).toBe(0.7);
    expect(SCREEN_THEME.alarmLightLeft).toBe("#4F8FE8");
    expect(lampAppearance("alarm_light_left", { ...DARK, leftLight: true })).toEqual({
      lit: true,
      colour: "#4F8FE8",
      opacity: 0.7,
    });
    expect(lampAppearance("alarm_light_left", DARK).lit).toBe(false);
  });

  it("B8-CTL-052 B8-CTL-054 B8-CTL-056 the right alarm light part glows at a peak of 70 % in the colour of the alarm, yellow for the power-fail alarm", () => {
    expect(lampAppearance("alarm_light_right", { ...DARK, rightLight: "yellow" })).toEqual({
      lit: true,
      colour: SCREEN_THEME.alarmMediumFill,
      opacity: 0.7,
    });
    expect(lampAppearance("alarm_light_right", { ...DARK, rightLight: "red" }).colour).toBe(
      SCREEN_THEME.alarmHighFill,
    );
    expect(lampAppearance("alarm_light_right", { ...DARK, rightLight: "blue" }).colour).toBe(
      SCREEN_THEME.alarmLowFill,
    );
    expect(lampAppearance("alarm_light_right", DARK).lit).toBe(false);
  });

  it.each([
    [10, 0.07],
    [50, 0.35],
    [100, 0.7],
  ])(
    "B8-ALM-103 B8-SET-226 OQ-1472 both alarm light parts shine at Alarm Light %i %%: the lit opacity 0.7 times the percentage, %f",
    (lightPercent, opacity) => {
      const lit = { ...DARK, rightLight: "red", leftLight: true, lightPercent } as const;
      expect(lampAppearance("alarm_light_left", lit).opacity).toBeCloseTo(opacity, 10);
      expect(lampAppearance("alarm_light_right", lit).opacity).toBeCloseTo(opacity, 10);
      expect(lampAppearance("power_led", { ...lit, power: true }).opacity).toBe(1);
    },
  );
});
