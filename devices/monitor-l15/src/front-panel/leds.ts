import type { LayoutElement } from "@openresus/device-sdk";

import { deviceLayout } from "../layout.generated.js";

import type { LedId } from "../machine/index.js";

const { elements } = deviceLayout;

/** Colours of the lamps (L15-CTL-080 to L15-CTL-090, the colours of the device art). */
export const LED_COLOURS = {
  /** Yellow-green: the key LEDs of PACER and NIBP and the auxiliary power and charging LEDs. */
  yellowGreen: "#B5D334",
  /** Green: the ON LED. */
  green: "#4CD04C",
  /** Amber: the ALARMS LED. */
  amber: "#F5A623",
  /** Red: the service LED. */
  red: "#E02020",
} as const;

/** One lamp of the front panel: the LED of the machine, its layout element and its colour. */
export interface FrontLed {
  readonly id: LedId;
  readonly element: LayoutElement;
  readonly colour: string;
}

/**
 * The 11 LEDs (L15-CTL-080 to L15-CTL-090). The colours of SHOCK, ANALYZE, CPR
 * and SYNC are not stated by the specification; they use the yellow-green of
 * the key LEDs (OQ-247). The auxiliary power LED is the plug symbol
 * (`charging_led_indicator`), the charging LED the battery symbol
 * (`battery_led_indicator`).
 */
export const FRONT_LEDS: readonly FrontLed[] = [
  { id: "on", element: elements.power_button_led, colour: LED_COLOURS.green },
  { id: "shock", element: elements.shock_button_led, colour: LED_COLOURS.yellowGreen },
  { id: "analyze", element: elements.analyze_button_led, colour: LED_COLOURS.yellowGreen },
  { id: "cpr", element: elements.cpr_button_led, colour: LED_COLOURS.yellowGreen },
  { id: "sync", element: elements.sync_button_led, colour: LED_COLOURS.yellowGreen },
  { id: "pacer", element: elements.pacer_button_led, colour: LED_COLOURS.yellowGreen },
  { id: "nibp", element: elements.nibp_button_led, colour: LED_COLOURS.yellowGreen },
  { id: "alarms", element: elements.alarms_button_led, colour: LED_COLOURS.amber },
  { id: "service", element: elements.service_led_indicator, colour: LED_COLOURS.red },
  { id: "auxiliary", element: elements.charging_led_indicator, colour: LED_COLOURS.yellowGreen },
  { id: "charging", element: elements.battery_led_indicator, colour: LED_COLOURS.yellowGreen },
];
