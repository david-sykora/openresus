import type { LayoutElement } from "@openresus/device-sdk";

import { deviceLayout } from "../layout.generated.js";
import { ALARM_LIGHT_OPACITY, SCREEN_THEME } from "../screen/theme.js";
import { MAINS_GLYPH_PATHS, POWER_SYMBOL_PATHS } from "./lamp-shapes.js";

import type { AlarmLightColour } from "../alarm/alarm-signals.js";
import type { Indicators } from "../machine/index.js";
import type { AlarmPart } from "./lamp-shapes.js";

const { elements } = deviceLayout;

/** The four indicator elements of the art (B8-CTL-010); none of them takes pointer input (B8-CTL-013). */
export type LampId = "power_led" | "mains_led" | "alarm_light_left" | "alarm_light_right";

/** A power or mains indicator: lit it is its glyph in the lit colour (B8-CTL-056). */
export interface GlyphLamp {
  readonly id: "power_led" | "mains_led";
  readonly element: LayoutElement;
  readonly kind: "glyph";
  /** The paths of the glyph in art units, the same strings as the art. */
  readonly paths: readonly string[];
}

/** A part of the alarm light: lit it is a glow in the crescent of the lens (B8-CTL-056). */
export interface GlowLamp {
  readonly id: "alarm_light_left" | "alarm_light_right";
  readonly element: LayoutElement;
  readonly kind: "glow";
  readonly part: AlarmPart;
}

/** One indicator: its element id, its layout element and how it is drawn when lit. */
export type Lamp = GlyphLamp | GlowLamp;

/** The indicators in the order of the groups of B8-CTL-001. */
export const LAMPS: readonly Lamp[] = [
  { id: "alarm_light_left", element: elements.alarm_light_left, kind: "glow", part: "left" },
  { id: "alarm_light_right", element: elements.alarm_light_right, kind: "glow", part: "right" },
  { id: "power_led", element: elements.power_led, kind: "glyph", paths: POWER_SYMBOL_PATHS },
  { id: "mains_led", element: elements.mains_led, kind: "glyph", paths: MAINS_GLYPH_PATHS },
];

/**
 * What a lamp over the art looks like at one moment: the colour is the stroke of a lit glyph or
 * the colour of the glow, the opacity is the stroke opacity of a glyph (1) or the peak opacity of
 * a glow.
 */
export interface LampAppearance {
  readonly lit: boolean;
  readonly colour: string;
  readonly opacity: number;
}

const FULL_BRIGHTNESS_PERCENT = 100;

const UNLIT: LampAppearance = { lit: false, colour: SCREEN_THEME.indicatorLit, opacity: 0 };

/** The fill of the right part of the alarm light by colour (B8-ALM-100, OQ-1013). */
function lightFill(colour: AlarmLightColour): string {
  switch (colour) {
    case "red":
      return SCREEN_THEME.alarmHighFill;
    case "yellow":
      return SCREEN_THEME.alarmMediumFill;
    case "blue":
      return SCREEN_THEME.alarmLowFill;
  }
}

/** The opacity of a lit alarm light part at a brightness in percent (B8-ALM-103, OQ-1472). */
function lightOpacity(lightPercent: number): number {
  return (ALARM_LIGHT_OPACITY * lightPercent) / FULL_BRIGHTNESS_PERCENT;
}

/**
 * The look of a lamp as a function of the indicators of the machine (B8-CTL-056): a lit power or
 * mains indicator is its glyph in the lit colour; a lit alarm light part is a glow in the crescent
 * of the lens with a peak of 70 % opacity times `Alarm Light %`, so the pictogram stays visible; an
 * unlit indicator is not drawn, the art shows it unlit.
 *
 * @param id - The indicator.
 * @param indicators - The indicators derived from the machine.
 * @returns Colour, opacity and whether it is lit.
 */
export function lampAppearance(id: LampId, indicators: Indicators): LampAppearance {
  switch (id) {
    case "power_led":
      return indicators.power
        ? { lit: true, colour: SCREEN_THEME.indicatorLit, opacity: 1 }
        : UNLIT;
    case "mains_led":
      return indicators.mains
        ? { lit: true, colour: SCREEN_THEME.indicatorLit, opacity: 1 }
        : UNLIT;
    case "alarm_light_left":
      return indicators.leftLight
        ? {
            lit: true,
            colour: SCREEN_THEME.alarmLightLeft,
            opacity: lightOpacity(indicators.lightPercent),
          }
        : UNLIT;
    case "alarm_light_right":
      return indicators.rightLight === undefined
        ? UNLIT
        : {
            lit: true,
            colour: lightFill(indicators.rightLight),
            opacity: lightOpacity(indicators.lightPercent),
          };
  }
}
