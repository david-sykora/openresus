import { FRONT_THEME } from "../screen/theme.js";
import {
  LAMP_LENS_PATH,
  LIT_GLYPH_STROKE,
  OK_TICK_PATH,
  SERVICE_CROSS_PATH,
  STATUS_BARS,
} from "./geometry.js";

import type { Indicators, LampColour } from "../machine/index.js";
import type { Accessor, Component } from "solid-js";

/** Props of the parts that follow the indicators. */
export interface LightsProps {
  /** The indicators at the current instant. */
  readonly indicators: Accessor<Indicators>;
}

/** The tint of the alarm lamp lens in a lamp colour (D3-CTL-070, OQ-2401). */
function lampTint(colour: LampColour): string {
  return colour === "red" ? FRONT_THEME.lampRed : FRONT_THEME.lampYellow;
}

/**
 * The alarm lamp (D3-CTL-070): the lens of the art is off-white; lit, a tint in the lamp colour at 70 %
 * opacity covers it exactly (the same outline), and a flashing lamp is lit in the phases its drive point gives. The element is
 * always there and says in `data-lit` whether it is lit; it takes no pointer input (D3-CTL-013).
 */
export const AlarmLamp: Component<LightsProps> = (props) => (
  <path
    d={LAMP_LENS_PATH}
    fill={lampTint(props.indicators().lamp.colour)}
    fill-opacity={props.indicators().lamp.colour === "none" ? 0 : FRONT_THEME.lampTintOpacity}
    data-led-id="alarmLamp"
    data-lit={props.indicators().lamp.colour === "none" ? "false" : "true"}
    data-colour={props.indicators().lamp.colour}
  />
);

/** The bar colour of `ledBattery`. */
function batteryBar(indicators: Indicators): string | undefined {
  switch (indicators.ledBattery) {
    case "green":
      return FRONT_THEME.green;
    case "amber":
      return FRONT_THEME.amber;
    case "off":
      return undefined;
  }
}

/**
 * The four indicators of the status window (D3-CTL-071, D3-CTL-072, D3-PWR-060 to D3-PWR-063): a
 * lit `ledAc` and `ledBattery` draw a green or amber bar under their glyph, a lit `ledService` its
 * cross in red and a lit `ledOk` its tick in green; unlit ones draw nothing, the grey glyphs of the
 * art show. Every element is always there and says in `data-lit` whether it is lit.
 */
export const StatusWindow: Component<LightsProps> = (props) => (
  <>
    <rect
      x={STATUS_BARS.ledAc.x}
      y={STATUS_BARS.ledAc.y}
      width={STATUS_BARS.ledAc.width}
      height={STATUS_BARS.ledAc.height}
      rx={STATUS_BARS.ledAc.radius}
      fill={FRONT_THEME.green}
      fill-opacity={props.indicators().ledAc ? 1 : 0}
      data-led-id="ledAc"
      data-lit={props.indicators().ledAc ? "true" : "false"}
    />
    <rect
      x={STATUS_BARS.ledBattery.x}
      y={STATUS_BARS.ledBattery.y}
      width={STATUS_BARS.ledBattery.width}
      height={STATUS_BARS.ledBattery.height}
      rx={STATUS_BARS.ledBattery.radius}
      fill={batteryBar(props.indicators()) ?? FRONT_THEME.green}
      fill-opacity={batteryBar(props.indicators()) === undefined ? 0 : 1}
      data-led-id="ledBattery"
      data-lit={batteryBar(props.indicators()) === undefined ? "false" : "true"}
      data-colour={props.indicators().ledBattery}
    />
    <path
      d={SERVICE_CROSS_PATH}
      fill="none"
      stroke={props.indicators().ledService ? FRONT_THEME.red : "none"}
      stroke-width={LIT_GLYPH_STROKE}
      stroke-linecap="round"
      stroke-linejoin="round"
      data-led-id="ledService"
      data-lit={props.indicators().ledService ? "true" : "false"}
    />
    <path
      d={OK_TICK_PATH}
      fill="none"
      stroke={props.indicators().ledOk ? FRONT_THEME.green : "none"}
      stroke-width={LIT_GLYPH_STROKE}
      stroke-linecap="round"
      stroke-linejoin="round"
      data-led-id="ledOk"
      data-lit={props.indicators().ledOk ? "true" : "false"}
    />
  </>
);
