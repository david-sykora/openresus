import { Index, Show } from "solid-js";

import styles from "./desk-channel.module.css";
import { ChannelFader, ForceButton, StepButton } from "./DeskChannelParts.js";

import type { ChannelModel, StepperModel } from "./channel-model.js";
import type { StepDelta, StepScope } from "./channel-patch.js";
import type { ChannelActions } from "./DeskChannelParts.js";
import type { Component, JSX } from "solid-js";

export type { ChannelActions } from "./DeskChannelParts.js";

/** Props of {@link DeskChannel}. */
export interface DeskChannelProps {
  readonly channel: ChannelModel;
  /** `column` from 700 px: a card with vertical faders; `row` below it: a row with horizontal sliders (MX-46). */
  readonly layout: "column" | "row";
  /** A patient command is in flight; it disables "Force value" (VO-03). */
  readonly busy: boolean;
  /** The panel is joined. */
  readonly enabled: boolean;
  readonly actions: ChannelActions;
  /** The sensor switch of the channel, or the dashed placeholder of RR, which starts the channel (MX-61). */
  readonly sensor: JSX.Element;
  /** The sliders icon beside the name; `undefined` for a channel without advanced settings (MX-67). */
  readonly advanced: JSX.Element | undefined;
}

/**
 * The sensor, the name (with the sliders icon), the value button and the note, which both layouts draw
 * alike: the layout decides where each stands (MX-46, MX-61, MX-67). The name row is the target of the
 * icon, so a tap anywhere in it opens the advanced settings (MX-67).
 */
const Head: Component<DeskChannelProps> = (props) => {
  const note = (): ChannelModel["note"] => props.channel.note;
  return (
    <>
      <div class={styles["sensor"]}>{props.sensor}</div>
      <div class={styles["nameRow"]}>
        <span class={styles["name"]} data-tone={props.channel.nameTone}>
          {props.channel.name}
        </span>
        <Show when={props.advanced}>
          <span class={styles["advanced"]}>{props.advanced}</span>
        </Show>
      </div>
      <button
        type="button"
        class={styles["value"]}
        aria-label={props.channel.valueLabel}
        data-draft={props.channel.draft ? "" : undefined}
        data-sensor-off={props.channel.sensorOff ? "" : undefined}
        disabled={!props.channel.entryEnabled}
        onClick={() => {
          props.actions.onEdit(props.channel.key);
        }}
      >
        {props.channel.valueText}
      </button>
      <span class={styles["note"]} data-tone={note().tone} data-kind={note().kind}>
        {note().text}
      </span>
    </>
  );
};

/** One channel as a card: the faders side by side, then − and + (or "Force value"), from 700 px (MX-40, MX-46). */
const ColumnChannel: Component<DeskChannelProps> = (props) => {
  return (
    <div
      class={styles["channel"]}
      role="group"
      aria-label={props.channel.name}
      data-key={props.channel.key}
      data-draft={props.channel.draft ? "" : undefined}
    >
      <Head {...props} />
      <div class={styles["faders"]}>
        <Index each={props.channel.faders}>
          {(fader) => (
            <div class={styles["faderCell"]}>
              <ChannelFader
                channel={props.channel}
                fader={fader()}
                orientation="vertical"
                actions={props.actions}
              />
              <Show when={fader().endLabel}>
                {(label) => (
                  <span class={styles["endLabel"]} aria-hidden="true">
                    {label()}
                  </span>
                )}
              </Show>
            </div>
          )}
        </Index>
      </div>
      <div class={styles["steps"]}>
        <Show
          when={props.channel.offerForce}
          fallback={
            <>
              <StepButton
                stepper={props.channel.stepper}
                direction="decrease"
                onStep={(delta) => {
                  props.actions.onStep(props.channel.key, "channel", delta);
                }}
              />
              <StepButton
                stepper={props.channel.stepper}
                direction="increase"
                onStep={(delta) => {
                  props.actions.onStep(props.channel.key, "channel", delta);
                }}
              />
            </>
          }
        >
          <ForceButton enabled={props.enabled} busy={props.busy} actions={props.actions} />
        </Show>
      </div>
    </div>
  );
};

/** Props of {@link RowLine}. */
interface RowLineProps extends DeskChannelProps {
  readonly fader: ChannelModel["faders"][number];
}

/** One line "− [min track max] +" of the phone; a pressure line has its letter and the steps of its pressure (MX-46). */
const RowLine: Component<RowLineProps> = (props) => {
  const stepper = (): StepperModel =>
    props.channel.faders.length > 1 ? props.fader.stepper : props.channel.stepper;
  const scope = (): StepScope => (props.fader.id === "value" ? "channel" : props.fader.id);
  const step = (delta: StepDelta): void => {
    props.actions.onStep(props.channel.key, scope(), delta);
  };
  return (
    <div class={styles["line"]}>
      <Show when={!props.channel.offerForce}>
        <StepButton stepper={stepper()} direction="decrease" onStep={step} />
      </Show>
      <Show when={props.fader.endLabel}>
        {(label) => (
          <span class={styles["lineLabel"]} aria-hidden="true">
            {label()}
          </span>
        )}
      </Show>
      <ChannelFader
        channel={props.channel}
        fader={props.fader}
        orientation="horizontal"
        actions={props.actions}
      />
      <Show when={!props.channel.offerForce}>
        <StepButton stepper={stepper()} direction="increase" onStep={step} />
      </Show>
    </div>
  );
};

/**
 * One channel as a row of the phone: the sensor switch at the start, the name and the note beside
 * it, the value and the sliders icon at the right and under them one line "− [min track max] +" per
 * fader (NIBP has "S" and "D", each with the − and + of its pressure), so a fader is never narrower
 * than the width of the window allows (MX-46, MX-61).
 */
const RowChannel: Component<DeskChannelProps> = (props) => {
  return (
    <div
      class={styles["row"]}
      role="group"
      aria-label={props.channel.name}
      data-key={props.channel.key}
      data-draft={props.channel.draft ? "" : undefined}
    >
      <Head {...props} />
      <Index each={props.channel.faders}>{(fader) => <RowLine {...props} fader={fader()} />}</Index>
      <Show when={props.channel.offerForce}>
        <div class={styles["rowForce"]}>
          <ForceButton enabled={props.enabled} busy={props.busy} actions={props.actions} />
        </div>
      </Show>
    </div>
  );
};

/**
 * One channel of the mixing desk (MX-40): its sensor switch on top (MX-61), its name in the vital
 * colour or the text colour with the sliders icon of its advanced settings (MX-67), the value as a
 * button to the exact entry, one note, a fader between its limits and − and +. A channel with an
 * unsent draft has a 2 px warn frame, the value in the warn colour and "now …" as its note (MX-55);
 * one whose sensor is off has a grey value and the note "monitor shows nothing" (MX-62). Which of
 * the two layouts is drawn is decided by the width of the window (MX-46); the model decides
 * everything else.
 */
export const DeskChannel: Component<DeskChannelProps> = (props) => {
  return (
    <Show when={props.layout === "column"} fallback={<RowChannel {...props} />}>
      <ColumnChannel {...props} />
    </Show>
  );
};
