import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { Fader } from "../../ui/Fader.js";
import styles from "./desk-channel.module.css";

import type {
  ChannelKey,
  ChannelModel,
  FaderId,
  FaderModel,
  StepperModel,
} from "./channel-model.js";
import type { StepDelta, StepScope } from "./channel-patch.js";
import type { Component } from "solid-js";

/** What a channel reports back to the desk; each call names the channel. */
export interface ChannelActions {
  /** A fader moved to `value` (in the unit of the panel): every changed value of a drag and of a key press. */
  readonly onInput: (key: ChannelKey, id: FaderId, value: number) => void;
  /** A fader was released, or a key press ended; `viaPointer` tells a release from a key press. */
  readonly onCommit: (key: ChannelKey, id: FaderId, value: number, viaPointer: boolean) => void;
  readonly onStep: (key: ChannelKey, scope: StepScope, delta: StepDelta) => void;
  /** The value button was pressed: the exact entry (MX-44). */
  readonly onEdit: (key: ChannelKey) => void;
  /** "Force value" was pressed (VO-03). */
  readonly onForce: () => void;
}

/** Props of {@link ChannelFader}. */
export interface ChannelFaderProps {
  readonly channel: ChannelModel;
  readonly fader: FaderModel;
  readonly orientation: "vertical" | "horizontal";
  readonly actions: ChannelActions;
}

/**
 * The slider of one fader; it remembers whether the primary pointer is down on an operable fader, to
 * tell a release from a key press. The flag is cleared by the release, by a cancel and when the pointer
 * capture is lost, so a press elsewhere never makes a later key press count as a release.
 */
export const ChannelFader: Component<ChannelFaderProps> = (props) => {
  let pointerDown = false;
  return (
    <div
      class={styles["faderBox"]}
      onPointerDown={(event) => {
        pointerDown = event.button === 0 && props.fader.tone !== "disabled";
      }}
      onPointerUp={() => {
        pointerDown = false;
      }}
      onPointerCancel={() => {
        pointerDown = false;
      }}
      onLostPointerCapture={() => {
        pointerDown = false;
      }}
    >
      <Fader
        label={props.fader.label}
        valueText={props.fader.valueText}
        orientation={props.orientation}
        min={props.fader.scale.min}
        max={props.fader.scale.max}
        step={props.fader.scale.step}
        largeStep={props.fader.scale.largeStep}
        value={props.fader.value}
        decimals={props.fader.scale.decimals}
        tone={props.fader.tone}
        target={props.fader.target}
        smooth={props.fader.smooth}
        onInput={(value) => {
          props.actions.onInput(props.channel.key, props.fader.id, value);
        }}
        onCommit={(value) => {
          const viaPointer = pointerDown;
          pointerDown = false;
          props.actions.onCommit(props.channel.key, props.fader.id, value, viaPointer);
        }}
      />
    </div>
  );
};

/** Props of {@link StepButton}. */
export interface StepButtonProps {
  readonly stepper: StepperModel;
  readonly direction: "decrease" | "increase";
  readonly onStep: (delta: StepDelta) => void;
}

/** One of − and +: ink outlined, at least 44 px (MX-51). */
export const StepButton: Component<StepButtonProps> = (props) => {
  const { t } = useTranslator();
  const down = (): boolean => props.direction === "decrease";
  return (
    <Button
      variant="outline"
      label={down() ? t("controlPanel.ui.stepper.minus") : t("controlPanel.ui.stepper.plus")}
      accessibleName={down() ? props.stepper.decreaseLabel : props.stepper.increaseLabel}
      disabled={!(down() ? props.stepper.canDecrease : props.stepper.canIncrease)}
      onClick={() => {
        props.onStep(down() ? -1 : 1);
      }}
    />
  );
};

/** Props of {@link ForceButton}. */
export interface ForceButtonProps {
  readonly enabled: boolean;
  /** A patient command is in flight. */
  readonly busy: boolean;
  readonly actions: ChannelActions;
}

/** "Force value" in place of − and + (MX-42, VO-03). */
export const ForceButton: Component<ForceButtonProps> = (props) => {
  const { t } = useTranslator();
  return (
    <Button
      variant="outline"
      label={t("controlPanel.patient.forceValue")}
      disabled={!props.enabled}
      busy={props.busy}
      onClick={() => {
        props.actions.onForce();
      }}
    />
  );
};
