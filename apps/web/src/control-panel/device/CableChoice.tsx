import { For } from "solid-js";

import type { EcgLeadSet } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { itemAt, nextRovingIndex } from "../../ui/roving-index.js";
import { cableOptionLabelOf, cableSubtitleOf } from "./device-labels.js";
import styles from "./device.module.css";

import type { Component } from "solid-js";

/** The cables in the order of the cards. */
const CABLES: readonly EcgLeadSet[] = ["none", "limb3", "limb5", "twelveLead"];

/** Props of {@link CableChoice}. */
export interface CableChoiceProps {
  /** The cable of the form. */
  readonly value: EcgLeadSet;
  readonly disabled: boolean;
  readonly onChoose: (cable: EcgLeadSet) => void;
}

function moveCable(
  event: KeyboardEvent,
  value: EcgLeadSet,
  onChoose: (c: EcgLeadSet) => void,
): void {
  const next = nextRovingIndex(Math.max(CABLES.indexOf(value), 0), CABLES.length, event.key);
  const chosen = next === undefined ? undefined : itemAt(CABLES, next);
  if (chosen === undefined || next === undefined) {
    return;
  }
  event.preventDefault();
  onChoose(chosen);
  const group = event.currentTarget;
  if (group instanceof HTMLElement) {
    const button = itemAt([...group.querySelectorAll("[role='radio']")], next);
    if (button instanceof HTMLElement) {
      button.focus();
    }
  }
}

/**
 * "Cable" as four choice cards, each a `role="radio"`: None (cable disconnected), 3 leads (3
 * electrodes), 5 leads (5 electrodes) and 12 leads (10 electrodes). Arrow keys move the choice
 * (CR-21, EL-03).
 */
export const CableChoice: Component<CableChoiceProps> = (props) => {
  const { t } = useTranslator();
  const captionId = "device-cable-caption";
  return (
    <div class={styles["cableBlock"]}>
      <span id={captionId} class={styles["cableCaption"]}>
        {t("controlPanel.device.cable")}
      </span>
      <div
        class={styles["cableChoice"]}
        role="radiogroup"
        aria-labelledby={captionId}
        onKeyDown={(event) => {
          if (!props.disabled) {
            moveCable(event, props.value, props.onChoose);
          }
        }}
      >
        <For each={CABLES}>
          {(cable) => (
            <button
              type="button"
              role="radio"
              class={styles["cableCard"]}
              aria-checked={cable === props.value}
              aria-label={cableOptionLabelOf(t, cable)}
              aria-describedby={`device-cable-sub-${cable}`}
              tabIndex={cable === props.value ? 0 : -1}
              disabled={props.disabled}
              onClick={() => {
                props.onChoose(cable);
              }}
            >
              <span class={styles["cableName"]}>{cableOptionLabelOf(t, cable)}</span>
              <span id={`device-cable-sub-${cable}`} class={styles["cableSub"]}>
                {cableSubtitleOf(t, cable)}
              </span>
            </button>
          )}
        </For>
      </div>
    </div>
  );
};
