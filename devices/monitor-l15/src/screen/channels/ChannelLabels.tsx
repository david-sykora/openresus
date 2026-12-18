import { For, Show, createMemo } from "solid-js";

import { DEFAULT_SIZE_INDEX, sizeText } from "../../monitoring/index.js";
import { plainText } from "../../plain-text.js";
import { useScreen } from "../screen-context.js";
import { ScreenText } from "../ScreenText.js";
import { CHANNEL_LABEL, CO2_MARGIN_PX, CO2_TICKS } from "./channel-geometry.js";
import { planChannels } from "./channel-plan.js";

import type { ChannelPlan } from "./channel-plan.js";
import type { Component } from "solid-js";

/** Props of the views of one channel. */
interface ChannelProps {
  readonly plan: ChannelPlan;
}

/** Width in px of a digit of the scale numbers, for the overline of the top number. */
const SCALE_DIGIT_PX = 7;

/** Half the height of a gap of the initialising line: more than the stroke of the trace, less than the distance to a tick, in px. */
const INIT_GAP_HALF_HEIGHT_PX = 3;

/** Baseline of the scale numbers below their tick and above the zero line, in px. */
const SCALE_NUMBER_OFFSET = 11;

/**
 * The label of channel 2 or 3 (L15-SCR-089): right aligned at x 631 near the
 * top of the channel, in the trace colour: `SpO2` or an ECG lead. A CO2
 * channel has no label here: the `CO2` of its scale is the label.
 */
const ChannelName: Component<ChannelProps> = (props) => {
  const screen = useScreen();
  const text = createMemo(() => {
    switch (props.plan.kind) {
      case "pleth":
        return plainText(screen.i18n, "device.monitorL15.screen.header.spo2");
      case "capnogram":
        return "";
      case "ecg":
      case "cascade": {
        const lead = props.plan.source ?? screen.snapshot().context.settings.channel1;
        const size =
          props.plan.source === undefined
            ? sizeText(screen.snapshot().context.monitoring.ecg.sizeIndex)
            : sizeText(DEFAULT_SIZE_INDEX);
        return screen.i18n.t("device.monitorL15.screen.leadSize", {
          lead:
            lead === "paddles" ? screen.i18n.t("device.monitorL15.menu.lead.row.paddles") : lead,
          size,
        });
      }
    }
  });
  return (
    <Show when={text() !== ""}>
      <ScreenText
        textClass="channelLabel"
        x={CHANNEL_LABEL.x}
        y={props.plan.rect.y + CHANNEL_LABEL.baselineBelowTop}
        anchor="end"
        fill={props.plan.colour}
      >
        {text()}
      </ScreenText>
    </Show>
  );
};

/** The screen y of a value of the CO2 scale. */
function scaleY(plan: ChannelPlan, mmHg: number): number {
  return plan.rect.y + plan.baselineY - mmHg * plan.gainPxPerUnit;
}

/** Props of {@link Co2InitGaps}. */
interface Co2InitGapsProps extends ChannelProps {
  /** The colour of the screen behind the channel. */
  readonly background: string;
}

/**
 * The gaps of the dashed line a CO2 channel draws while the module initialises
 * (L15-CO2-001). The sweep draws a solid line at mid scale; the gaps are
 * background over it, so the dashes appear at the write point (18 px dash,
 * 18 px gap, starting with a dash at the left edge).
 */
const Co2InitGaps: Component<Co2InitGapsProps> = (props) => {
  const gaps = (): readonly number[] => {
    const { dashPx, gapPx } = props.plan.dash;
    const pitch = dashPx + gapPx;
    return Array.from(
      { length: Math.ceil((props.plan.rect.width - dashPx) / pitch) },
      (_unused, index) => index * pitch + dashPx,
    );
  };
  const midY = (): number => Math.round(scaleY(props.plan, props.plan.scaleMaxMmHg / 2));
  return (
    <g data-testid="co2-init-gaps">
      <For each={gaps()}>
        {(offset) => (
          <rect
            x={props.plan.rect.x + offset}
            y={midY() - INIT_GAP_HALF_HEIGHT_PX}
            width={Math.min(props.plan.dash.gapPx, props.plan.rect.width - offset)}
            height={2 * INIT_GAP_HALF_HEIGHT_PX}
            fill={props.background}
          />
        )}
      </For>
    </g>
  );
};

/** The unnumbered ticks every 10 mmHg, x 628..639. */
const Co2Ticks: Component<ChannelProps> = (props) => {
  const ticks = (): readonly number[] => {
    const count = Math.floor(props.plan.scaleMaxMmHg / CO2_TICKS.everyMmHg);
    return Array.from({ length: count + 1 }, (_unused, index) => index * CO2_TICKS.everyMmHg);
  };
  return (
    <For each={ticks()}>
      {(mmHg) => (
        <rect
          x={CO2_TICKS.left}
          y={Math.round(scaleY(props.plan, mmHg))}
          width={CO2_TICKS.right - CO2_TICKS.left}
          height={1}
          fill={props.plan.colour}
        />
      )}
    </For>
  );
};

/** The scale of a CO2 channel (L15-SCR-092): ticks every 10 mmHg, the top number with an overline, `CO2` and `0`. */
const Co2Scale: Component<ChannelProps> = (props) => {
  const screen = useScreen();
  const yOf = (mmHg: number): number => scaleY(props.plan, mmHg);
  const maxText = (): string => String(props.plan.scaleMaxMmHg);
  const labelY = (): number => (yOf(props.plan.scaleMaxMmHg) + yOf(0)) / 2;
  return (
    <g data-testid="co2-scale">
      <Co2Ticks plan={props.plan} />
      <ScreenText
        textClass="channelLabel"
        x={CO2_TICKS.right}
        y={yOf(props.plan.scaleMaxMmHg) + SCALE_NUMBER_OFFSET + CO2_MARGIN_PX}
        anchor="end"
        fill={props.plan.colour}
      >
        {maxText()}
      </ScreenText>
      <rect
        x={CO2_TICKS.right - maxText().length * SCALE_DIGIT_PX}
        y={Math.round(yOf(props.plan.scaleMaxMmHg)) + CO2_MARGIN_PX}
        width={maxText().length * SCALE_DIGIT_PX}
        height={1}
        fill={props.plan.colour}
        data-testid="co2-scale-overline"
      />
      <ScreenText
        textClass="channelLabel"
        x={CO2_TICKS.right}
        y={labelY() + SCALE_NUMBER_OFFSET / 2}
        anchor="end"
        fill={props.plan.colour}
      >
        {plainText(screen.i18n, "device.monitorL15.screen.header.co2")}
      </ScreenText>
      <ScreenText
        textClass="channelLabel"
        x={CO2_TICKS.right}
        y={yOf(0) - CO2_MARGIN_PX - 1}
        anchor="end"
        fill={props.plan.colour}
      >
        0
      </ScreenText>
    </g>
  );
};

/**
 * The labels of the channels 2 and 3 and the CO2 scale, drawn in the SVG over
 * the canvases (L15-SCR-089, L15-SCR-092). The label of channel 1 is the lead
 * label of the home screen.
 */
export const ChannelLabels: Component = () => {
  const screen = useScreen();
  const lower = createMemo(() =>
    planChannels({
      settings: screen.snapshot().context.settings,
      monitoring: screen.monitoring(),
      patient: screen.patient(),
      palette: screen.palette(),
    }).filter((plan) => plan.id !== "channel1"),
  );
  return (
    <For each={lower()}>
      {(plan) => (
        <g data-testid={`label-${plan.id}`}>
          <ChannelName plan={plan} />
          <Show when={plan.initializing}>
            <Co2InitGaps plan={plan} background={screen.palette().background} />
          </Show>
          <Show when={plan.kind === "capnogram"}>
            <Co2Scale plan={plan} />
          </Show>
        </g>
      )}
    </For>
  );
};
