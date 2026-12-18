import { createMemo, createSignal, onCleanup } from "solid-js";

import styles from "./FixedStage.module.css";
import { FixedStageContext } from "./stage-context.js";
import {
  chooseStageOrientation,
  computeReservedStageTransform,
  computeStageTransform,
  fixedStageSize,
  normaliseStageReserve,
  roundStageOffset,
} from "./stage-transform.js";

import type { StageOrientation, StageSize, Viewport } from "./stage-transform.js";
import type { Component, JSX } from "solid-js";

/** Props of {@link FixedStage}. */
export interface FixedStageProps {
  /** Stage size in stage px (the landscape stage when there is a portrait stage); defaults to 1920 by 1080. */
  readonly stage?: StageSize;
  /**
   * The stage of a device without art in portrait (ADR 0029). It is used while the host is taller
   * than it is wide; without it `stage` is used at every size.
   */
  readonly portraitStage?: StageSize;
  /**
   * A bar at the bottom of the host that stays free while the portrait stage is in force (DM-20, ADR
   * 0031), in CSS px of the host: the stage is scaled and centred into the host minus this bar. A
   * negative or non-finite value is 0. The orientation is still chosen from the whole host (DM-21);
   * in landscape and without a `portraitStage` the prop changes nothing.
   */
  readonly portraitReserveBottom?: number;
  /** The device scene, laid out in stage px. */
  readonly children?: JSX.Element;
}

/**
 * Cancels the browser's context menu over the stage (TI-04): a long press with a finger opens none,
 * so it cannot cut a held press short, and neither does a right click. The event still propagates.
 *
 * @param event - The `contextmenu` event of any element inside the host.
 */
function cancelContextMenu(event: MouseEvent): void {
  event.preventDefault();
}

/**
 * Renders a fixed stage (1920 by 1080 px by default) scaled uniformly with
 * `transform: scale()` to fit its host and centred with letterboxing. The centring offset is the `left`
 * and `top` of the stage box, rounded to a whole pixel (`roundStageOffset`), not a `translate()`: at
 * scale 1 a stage that is narrower than its host (the art rectangle of a device, ADR 0026) has a
 * fractional offset, a fractional translation would resample every pixel of the stage, and the browser
 * places a transformed box on a whole pixel anyway. The box has no clip of its own, the host clips to
 * the viewport.
 *
 * With a `portraitStage` the stage is chosen by the orientation of the host (`chooseStageOrientation`)
 * and the children stay mounted when it changes; they read the orientation through `useFixedStage`.
 *
 * With a `portraitReserveBottom` the portrait stage is fitted into the host minus a free bar at the
 * bottom (DM-20..DM-22); the orientation still comes from the whole host and the context reports the
 * transform in force.
 *
 * The host switches off the browser's touch gestures for the whole scene (TI-01..TI-04): no double-tap
 * zoom, text selection, long-press callout or context menu, so a finger held on a control is not cut
 * short.
 *
 * The host fills its nearest positioned ancestor. The host size is observed
 * with a `ResizeObserver`; this component is the only code that reads the
 * viewport. The current transform is available to children through
 * `useFixedStage`.
 */
export const FixedStage: Component<FixedStageProps> = (props) => {
  const [viewport, setViewport] = createSignal<Viewport>({ width: 0, height: 0 });
  const orientation = createMemo((): StageOrientation =>
    props.portraitStage === undefined ? "landscape" : chooseStageOrientation(viewport()),
  );
  const stage = createMemo((): StageSize => {
    const portrait = props.portraitStage;
    return orientation() === "portrait" && portrait !== undefined
      ? portrait
      : (props.stage ?? fixedStageSize);
  });
  const reserve = createMemo((): number =>
    orientation() === "portrait" ? normaliseStageReserve(props.portraitReserveBottom) : 0,
  );
  const transform = createMemo(() =>
    reserve() > 0
      ? computeReservedStageTransform(viewport(), stage(), reserve())
      : computeStageTransform(viewport(), stage()),
  );

  const observeHost = (host: HTMLElement): void => {
    const observer = new ResizeObserver((entries) => {
      const latest = entries.at(-1);
      if (latest !== undefined) {
        setViewport({ width: latest.contentRect.width, height: latest.contentRect.height });
      }
    });
    observer.observe(host);
    onCleanup(() => {
      observer.disconnect();
    });
  };

  const stageStyle = (): JSX.CSSProperties => {
    const { scale, offsetX, offsetY } = transform();
    return {
      width: `${String(stage().width)}px`,
      height: `${String(stage().height)}px`,
      left: `${String(roundStageOffset(offsetX))}px`,
      top: `${String(roundStageOffset(offsetY))}px`,
      transform: `scale(${String(scale)})`,
    };
  };

  return (
    <div class={styles["host"]} ref={observeHost} onContextMenu={cancelContextMenu}>
      <div class={styles["stage"]} style={stageStyle()} data-testid="fixed-stage">
        <FixedStageContext.Provider value={{ transform, stage, orientation }}>
          {props.children}
        </FixedStageContext.Provider>
      </div>
    </div>
  );
};
