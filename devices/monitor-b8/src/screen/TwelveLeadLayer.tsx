import { Show, createMemo } from "solid-js";

import type { FrameScheduler } from "@openresus/device-sdk/sweep";
import type { Translator } from "@openresus/i18n";
import type { Clock } from "@openresus/kernel";

import { twelveLeadViewOf } from "../machine/index.js";
import { SCREEN_SURFACE } from "./layout.js";
import styles from "./Screen.module.css";
import { LiveTraces } from "./TwelveLeadTraces.js";
import { TwelveLeadView } from "./TwelveLeadView.js";

import type { MachineSnapshot } from "../machine/index.js";
import type { TwelveLeadSources } from "../twelve-lead/twelve-lead-sources.js";
import type { TwelveLeadScreenView } from "../twelve-lead/twelve-lead-view.js";
import type { Accessor, Component } from "solid-js";

/** Props of {@link TwelveLeadLayer}. */
export interface TwelveLeadLayerProps {
  readonly snapshot: Accessor<MachineSnapshot>;
  /** What the traces are drawn from: the signal history and the records (B8-L12-010, B8-L12-017). */
  readonly sources: TwelveLeadSources;
  /** The injected session clock; the sweeps of the live traces draw for its time (B8-SCR-005). */
  readonly clock: Clock;
  readonly scheduler?: FrameScheduler;
  readonly i18n: Translator;
}

/** Whether two views are the same picture: the view is redrawn only when something it shows changes. */
function sameView(
  left: TwelveLeadScreenView | undefined,
  right: TwelveLeadScreenView | undefined,
): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/**
 * The 12-lead view over x 0..1279, y 108..856, which covers the waveform area, the upper windows
 * and the top of the lower row (B8-L12-005): a layer of vector drawing and, above it, the canvases
 * of the live traces. It comes after the sweeps of the main waveforms, which keep sweeping under it
 * (B8-L12-011), and below the touch layer. It renders machine selectors (UI-41).
 */
export const TwelveLeadLayer: Component<TwelveLeadLayerProps> = (props) => {
  const view = createMemo(() => twelveLeadViewOf(props.snapshot().context), undefined, {
    equals: sameView,
  });
  const focus = (): string | undefined => props.snapshot().context.focus;
  return (
    <Show when={view()}>
      {(open) => (
        <>
          <svg
            class={styles["layer"]}
            width={SCREEN_SURFACE.width}
            height={SCREEN_SURFACE.height}
            viewBox={`0 0 ${String(SCREEN_SURFACE.width)} ${String(SCREEN_SURFACE.height)}`}
            data-testid="twelve-lead-layer"
          >
            <TwelveLeadView
              view={open()}
              sources={props.sources}
              focus={focus()}
              i18n={props.i18n}
            />
          </svg>
          <LiveTraces
            view={open()}
            sources={props.sources}
            clock={props.clock}
            {...(props.scheduler === undefined ? {} : { scheduler: props.scheduler })}
          />
        </>
      )}
    </Show>
  );
};
