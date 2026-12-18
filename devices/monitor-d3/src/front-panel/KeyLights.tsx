import { For } from "solid-js";

import { FRONT_THEME } from "../screen/theme.js";
import { KEY_ROW, SHOCK_KEY } from "./geometry.js";

import type { Indicators } from "../machine/index.js";
import type { KeyArt } from "./geometry.js";
import type { LightsProps } from "./StatusLights.js";
import type { Component } from "solid-js";

/** The cap colour of a key of the key row: the Alarm Pause cap is light warm grey, lit red while its drive point says so (D3-CTL-074). */
function capFill(key: KeyArt, indicators: Indicators): string {
  if (key.id !== "alarmPause") {
    return FRONT_THEME.keyCap;
  }
  return indicators.alarmPauseLit ? FRONT_THEME.alarmPauseLit : FRONT_THEME.alarmPauseCap;
}

/**
 * The key row (D3-CTL-074, D3-CTL-075): the symbols of `nibp`, `alarmPause`, `event` and `menu`
 * backlit white in Monitor, Manual Defib and Pacer mode and dark grey otherwise; the Alarm Pause cap
 * red while its drive point says paused or off, with its peach rim in both states. The pill cap is
 * drawn again so that the new symbol covers the symbol of the art completely; `lead`, `gain`, the soft keys, the navigation knob, the energy
 * keys and Charge have no light state (D3-CTL-076) and draw nothing here.
 */
export const KeyRow: Component<LightsProps> = (props) => (
  <For each={KEY_ROW}>
    {(key) => (
      <g data-key-id={key.id} data-backlit={props.indicators().keyBacklight ? "true" : "false"}>
        <rect
          x={key.cap.x}
          y={key.cap.y}
          width={key.cap.width}
          height={key.cap.height}
          rx={key.cap.radius}
          fill={capFill(key, props.indicators())}
          stroke={key.rimWidth > 0 ? FRONT_THEME.alarmPauseRim : "none"}
          stroke-width={key.rimWidth}
          data-lit={key.id === "alarmPause" && props.indicators().alarmPauseLit ? "true" : "false"}
        />
        <path
          d={key.symbol}
          fill="none"
          stroke={
            props.indicators().keyBacklight
              ? FRONT_THEME.keySymbolBacklit
              : FRONT_THEME.keySymbolUnlit
          }
          stroke-width={key.symbolWidth}
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </g>
    )}
  </For>
);

/**
 * The Shock key (D3-CTL-073): in a lit phase of its flashing the face (r 37) is drawn brightened with a
 * light ring (r 48) just outside the white ring of the art; in a dark phase, and when it does not
 * flash, nothing is drawn and the art colours show.
 */
export const ShockKey: Component<LightsProps> = (props) => (
  <g data-key-id="shock" data-lit={props.indicators().shockLit ? "true" : "false"}>
    <circle
      cx={SHOCK_KEY.cap.cx}
      cy={SHOCK_KEY.cap.cy}
      r={SHOCK_KEY.cap.radius}
      fill={FRONT_THEME.shockLitCap}
      stroke={FRONT_THEME.shockEdge}
      stroke-width={SHOCK_KEY.edgeWidth}
      opacity={props.indicators().shockLit ? 1 : 0}
    />
    <circle
      cx={SHOCK_KEY.cap.cx}
      cy={SHOCK_KEY.cap.cy}
      r={SHOCK_KEY.ringRadius}
      fill="none"
      stroke={FRONT_THEME.shockLitRing}
      stroke-width={SHOCK_KEY.ringWidth}
      opacity={props.indicators().shockLit ? 1 : 0}
    />
    <path
      d={SHOCK_KEY.symbol}
      fill={FRONT_THEME.shockSymbol}
      opacity={props.indicators().shockLit ? 1 : 0}
    />
  </g>
);
