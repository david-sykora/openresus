import { Show } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import styles from "./strip-bar.module.css";

import type { BoxModel } from "./box-model.js";
import type { BoxActions } from "./card-actions.js";
import type { StripBarModel } from "./strip-bar-model.js";
import type { Component } from "solid-js";

/** Props of {@link StripBar}. */
export interface StripBarProps {
  readonly bar: StripBarModel;
  readonly actions: BoxActions;
  /** The buttons are greyed: the panel is not joined or an answer is awaited. */
  readonly disabled: boolean;
  /** A command of the scenario is in flight (`aria-busy` on the buttons). */
  readonly busy: boolean;
  /** "Set from the phase" of the override bar. */
  readonly onReapply: () => void;
}

/** Props of the parts of the bar. */
interface TransitionPartProps {
  readonly box: BoxModel;
  readonly actions: BoxActions;
  readonly disabled: boolean;
  readonly busy: boolean;
}

/** Props of the override part. */
interface OverridePartProps extends StripBarProps {
  readonly text: string;
}

/** "Cancel" and "Now" for a pending transition, "Reject" and "Confirm" for a proposal. */
const TransitionButtons: Component<TransitionPartProps> = (props) => {
  const { t } = useTranslator();
  return (
    <div class={styles["buttons"]}>
      <Button
        variant="secondary"
        label={
          props.box.kind === "pending"
            ? t("controlPanel.scenario.card.cancel")
            : t("controlPanel.scenario.card.reject")
        }
        disabled={props.disabled}
        busy={props.busy}
        onClick={props.actions.reject}
      />
      <Button
        variant="primary"
        label={
          props.box.kind === "pending"
            ? t("controlPanel.scenario.card.now")
            : t("controlPanel.scenario.card.confirm")
        }
        disabled={props.disabled}
        busy={props.busy}
        onClick={() => {
          if (props.box.kind === "pending") {
            props.actions.now(props.box);
          } else {
            props.actions.confirm();
          }
        }}
      />
    </div>
  );
};

/**
 * The pending transition or the proposal (MX-15): the caption with the countdown of a pending one,
 * "→ target · Why: reason" and two buttons. A proposal is a polite live region, so it is announced
 * when it appears; the countdown changes every second and is hidden from assistive technology.
 */
const TransitionPart: Component<TransitionPartProps> = (props) => (
  <div
    class={styles["bar"]}
    data-modal-inert=""
    data-kind={props.box.kind}
    data-deterioration={props.box.deterioration ? "true" : undefined}
    role={props.box.kind === "proposal" ? "status" : "group"}
    aria-label={props.box.kind === "proposal" ? undefined : props.box.caption}
  >
    <div class={styles["text"]}>
      <p class={styles["caption"]}>
        {props.box.caption}
        <Show when={props.box.countdown}>
          {(countdown) => (
            <>
              {" "}
              <span class={styles["countdown"]} aria-hidden="true">
                {countdown()}
              </span>
            </>
          )}
        </Show>
      </p>
      <p class={styles["target"]}>
        <strong>{props.box.target}</strong>
        {" · "}
        {props.box.reason}
      </p>
    </div>
    <TransitionButtons {...props} />
  </div>
);

/** The manual override (MX-16): the words and "Set from the phase". */
const OverridePart: Component<OverridePartProps> = (props) => {
  const { t } = useTranslator();
  return (
    <div
      class={styles["bar"]}
      data-modal-inert=""
      data-kind="override"
      role="group"
      aria-label={props.text}
    >
      <p class={styles["override"]}>{props.text}</p>
      <Button
        variant="secondary"
        label={t("controlPanel.scenario.bar.apply")}
        disabled={props.disabled}
        busy={props.busy}
        onClick={props.onReapply}
      />
    </div>
  );
};

/**
 * The bar under the phase strip (MX-15, MX-16): a pending automatic transition, a proposal, or the
 * manual override. It renders the model and emits the commands; it decides nothing (UI-41).
 */
export const StripBar: Component<StripBarProps> = (props) => (
  <Show
    when={props.bar.kind === "transition" ? props.bar : undefined}
    fallback={
      <Show when={props.bar.kind === "override" ? props.bar : undefined}>
        {(override) => <OverridePart {...props} text={override().text} />}
      </Show>
    }
  >
    {(transition) => (
      <TransitionPart
        box={transition().box}
        actions={props.actions}
        disabled={props.disabled}
        busy={props.busy}
      />
    )}
  </Show>
);
