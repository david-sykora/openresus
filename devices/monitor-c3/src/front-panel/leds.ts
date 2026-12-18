import type { LayoutElement } from "@openresus/device-sdk";

import { deviceLayout } from "../layout.generated.js";

import type { Leds } from "../machine/index.js";

const { elements } = deviceLayout;

/** The fill of a dark LED: the art's dark LED (C3-CTL-055). */
export const LED_DARK_FILL = "#67686D";
/** Green of the operating status LED and of the power LED (C3-CTL-042, C3-CTL-043). */
export const LED_GREEN = "#DDEE3C";
/** Orange of the power LED while an inserted battery is below 100 % (C3-CTL-043, OQ-573). */
export const LED_ORANGE = "#FFA030";
/** The red tint over the jog-dial cap while its light is lit (C3-CTL-055, OQ-523). */
export const JOG_LIGHT_TINT = "#FF2A1A";
/** The opacity of the jog-dial tint (C3-CTL-055). */
export const JOG_LIGHT_OPACITY = 0.7;

/** The three light sources of the front (C3-CTL-008). */
export type LedId = "operating" | "power" | "jogdial";

/** One light source: its machine name and its layout element (C3-CTL-004, C3-CTL-005). */
export interface FrontLed {
  readonly id: LedId;
  readonly element: LayoutElement;
}

/**
 * The two status LEDs and the jog-dial light, in the order of the groups of C3-CTL-001. No key
 * has an LED (C3-CTL-008); the LEDs of the patient module and of the therapy module are
 * not on the art and not modelled.
 */
export const FRONT_LEDS: readonly FrontLed[] = [
  { id: "power", element: elements.led_power },
  { id: "operating", element: elements.led_operating },
  { id: "jogdial", element: elements.led_jogdial },
];

/** What a lamp over the art looks like at one moment. */
export interface LampAppearance {
  readonly colour: string;
  readonly opacity: number;
  /** Whether the light is on. */
  readonly lit: boolean;
}

const DARK: LampAppearance = { colour: LED_DARK_FILL, opacity: 1, lit: false };

/**
 * The look of a lamp as a function of the LEDs of the machine (C3-CTL-055): the two status LEDs are
 * always drawn, dark or in their colour, so that the state painted into the art never shows
 * through; the jog-dial light is drawn only while lit, as a red tint over the whole cap.
 *
 * @param id - The light source.
 * @param leds - The LEDs derived from the machine.
 * @returns Colour, opacity and whether it is lit.
 */
export function lampAppearance(id: LedId, leds: Leds): LampAppearance {
  switch (id) {
    case "operating":
      return leds.operating === "lit" ? { colour: LED_GREEN, opacity: 1, lit: true } : DARK;
    case "power":
      if (leds.power === "off") {
        return DARK;
      }
      return { colour: leds.power === "green" ? LED_GREEN : LED_ORANGE, opacity: 1, lit: true };
    case "jogdial":
      return leds.jogdial === "lit"
        ? { colour: JOG_LIGHT_TINT, opacity: JOG_LIGHT_OPACITY, lit: true }
        : { colour: JOG_LIGHT_TINT, opacity: 0, lit: false };
  }
}
