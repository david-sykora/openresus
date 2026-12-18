import { createMemo } from "solid-js";

import { SubStageContext } from "./stage-context.js";
import { computeSubStagePlacement } from "./sub-stage-placement.js";
import styles from "./SubStage.module.css";

import type { LayoutRect } from "../layout.js";
import type { StageSize } from "./stage-transform.js";
import type { SubStageFit, SubStagePlacement } from "./sub-stage-placement.js";
import type { Component, JSX } from "solid-js";

/** Props of {@link SubStage}. */
export interface SubStageProps {
  /**
   * Logical size of the surface the children are laid out in: the native size of the device
   * screen, for example 640 by 480 or 1280 by 1024.
   */
  readonly surface: StageSize;
  /** The stage px rectangle the surface is placed into, for example a layout `display_area`. */
  readonly area: LayoutRect;
  /**
   * How the surface fits the area: `contain` (the default) with one uniform scale and a letterbox,
   * or `fill` with one scale per axis and no letterbox.
   */
  readonly fit?: SubStageFit;
  /** Content laid out in surface px. */
  readonly children?: JSX.Element;
}

/**
 * Places a fixed logical surface into a rectangle of the stage: with one uniform
 * scale and letterboxing by default, or with one scale per axis and no letterbox
 * for `fit="fill"`. Render it inside a `FixedStage`. Children are laid out in
 * surface px; the sub-stage's own scales are available through `useSubStage`
 * (for example to size a canvas backing store).
 */
export const SubStage: Component<SubStageProps> = (props) => {
  const placement = createMemo(() =>
    computeSubStagePlacement(props.surface, props.area, props.fit),
  );

  const transformOf = (value: SubStagePlacement): string =>
    props.fit === "fill"
      ? `scale(${String(value.scaleX)}, ${String(value.scaleY)})`
      : `scale(${String(value.scale)})`;

  const subStageStyle = (): JSX.CSSProperties => ({
    left: `${String(placement().x)}px`,
    top: `${String(placement().y)}px`,
    width: `${String(props.surface.width)}px`,
    height: `${String(props.surface.height)}px`,
    transform: transformOf(placement()),
  });

  return (
    <div class={styles["subStage"]} style={subStageStyle()} data-testid="sub-stage">
      <SubStageContext.Provider
        value={{
          scale: () => placement().scale,
          scaleX: () => placement().scaleX,
          scaleY: () => placement().scaleY,
          surface: () => props.surface,
        }}
      >
        {props.children}
      </SubStageContext.Provider>
    </div>
  );
};
