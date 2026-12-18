import { For, Show, createMemo, untrack } from "solid-js";

import { SweepCanvas } from "@openresus/device-sdk/sweep";
import type { FrameScheduler } from "@openresus/device-sdk/sweep";
import type { Clock } from "@openresus/kernel";
import type { PatientSnapshot } from "@openresus/protocol";

import { selectDisplayMode, selectMonitoring } from "../../machine/index.js";
import { SCREEN_SURFACE } from "../layout.js";
import { paletteOf } from "../theme.js";
import { buildSweepConfig } from "./channel-config.js";
import { planChannels } from "./channel-plan.js";
import { createChannelSources } from "./channel-sources.js";
import styles from "./ChannelLayer.module.css";

import type { MachineSnapshot } from "../../machine/index.js";
import type { ChannelId, ChannelPlan } from "./channel-plan.js";
import type { Accessor, Component } from "solid-js";

/** Props of {@link ChannelLayer}. */
export interface ChannelLayerProps {
  readonly snapshot: Accessor<MachineSnapshot>;
  readonly patient: Accessor<PatientSnapshot | undefined>;
  /** The session clock; the sweeps draw for its time. */
  readonly clock: Clock;
  /** Triggers the frames; the display refresh by default, a manual one in tests. */
  readonly scheduler?: FrameScheduler;
}

const CHANNELS: readonly ChannelId[] = ["channel1", "channel2", "channel3"];

/** Whether two plans of a channel draw the same (they are plain data). */
function samePlan(left: ChannelPlan | undefined, right: ChannelPlan | undefined): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/**
 * The waveform channels of the home screen (L15-SCR-003, L15-SCR-004, L15-SCR-061):
 * one canvas for each channel that is drawn, under the SVG of the screen, which
 * leaves the channel areas open (L15-SCR-016 to L15-SCR-018). The traces read
 * the patient and the machine timeline when a frame draws; a canvas is made
 * again only when its plan changes, for example when a lead comes off.
 */
export const ChannelLayer: Component<ChannelLayerProps> = (props) => {
  const palette = createMemo(() => paletteOf(selectDisplayMode(props.snapshot())));
  const monitoring = createMemo(() => selectMonitoring(props.snapshot()));
  const plans = createMemo(() =>
    planChannels({
      settings: props.snapshot().context.settings,
      monitoring: monitoring(),
      patient: props.patient(),
      palette: palette(),
      shockAtMs: props.snapshot().context.therapy.shockAtMs,
    }),
  );
  const sources = createChannelSources(
    () => props.snapshot(),
    () => props.patient(),
  );
  return (
    <div
      class={styles["layer"]}
      style={{
        background: palette().background,
        width: `${String(SCREEN_SURFACE.width)}px`,
        height: `${String(SCREEN_SURFACE.height)}px`,
      }}
      data-testid="channel-layer"
    >
      <For each={CHANNELS}>
        {(id) => {
          const plan = createMemo(() => plans().find((entry) => entry.id === id), undefined, {
            equals: samePlan,
          });
          return (
            <Show when={plan()}>
              {(current) => {
                const config = createMemo(() => {
                  const planNow = current();
                  return untrack(() => buildSweepConfig(planNow, sources));
                });
                return (
                  <SweepCanvas
                    config={config()}
                    clock={props.clock}
                    {...(props.scheduler === undefined ? {} : { scheduler: props.scheduler })}
                  />
                );
              }}
            </Show>
          );
        }}
      </For>
    </div>
  );
};
