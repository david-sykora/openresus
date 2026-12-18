import { Show, createMemo } from "solid-js";

import styles from "./FrontPanel.module.css";
import { lampAppearance } from "./indicators.js";
import { lampViewBox } from "./lamp-shapes.js";
import { GlowShape, GlyphShape } from "./LampShape.js";

import type { Indicators } from "../machine/index.js";
import type { Lamp, LampAppearance } from "./indicators.js";
import type { Accessor, Component, JSX } from "solid-js";

/** Props of {@link IndicatorLamp}. */
export interface IndicatorLampProps {
  readonly lamp: Lamp;
  /** The indicators derived from the machine at the current instant. */
  readonly indicators: Accessor<Indicators>;
}

/** Whether two appearances draw the same lamp: the lamp is drawn again only when what it shows changes, not at every tick. */
function sameAppearance(left: LampAppearance, right: LampAppearance): boolean {
  return left.lit === right.lit && left.colour === right.colour && left.opacity === right.opacity;
}

/** The drawing of a lit lamp in art units: the glyph of an indicator or the glow of an alarm light part. */
function shape(lamp: Lamp, appearance: LampAppearance): JSX.Element {
  return lamp.kind === "glyph" ? (
    <GlyphShape paths={lamp.paths} colour={appearance.colour} />
  ) : (
    <GlowShape
      part={lamp.part}
      colour={appearance.colour}
      peak={appearance.opacity}
      gradientId={`b8-lamp-glow-${lamp.part}`}
    />
  );
}

/**
 * One lamp over the device art (B8-CTL-056): it follows the indicators of the machine in the same
 * frame and never takes pointer input (B8-CTL-013), so a press on the power symbol reaches the
 * button under it. Unlit it draws nothing; lit it draws in art units over its layout element.
 */
export const IndicatorLamp: Component<IndicatorLampProps> = (props) => {
  const appearance = createMemo(
    () => lampAppearance(props.lamp.id, props.indicators()),
    undefined,
    {
      equals: sameAppearance,
    },
  );
  const box = (): JSX.CSSProperties => {
    const { x, y, width, height } = props.lamp.element;
    return {
      left: `${String(x)}px`,
      top: `${String(y)}px`,
      width: `${String(width)}px`,
      height: `${String(height)}px`,
    };
  };
  return (
    <div
      class={styles["lamp"]}
      style={box()}
      data-led-id={props.lamp.id}
      data-lit={appearance().lit ? "true" : "false"}
      aria-hidden="true"
    >
      <Show when={appearance().lit}>
        <svg
          class={styles["shape"]}
          width={props.lamp.element.width}
          height={props.lamp.element.height}
          viewBox={lampViewBox(props.lamp.element)}
          preserveAspectRatio="none"
        >
          {shape(props.lamp, appearance())}
        </svg>
      </Show>
    </div>
  );
};
