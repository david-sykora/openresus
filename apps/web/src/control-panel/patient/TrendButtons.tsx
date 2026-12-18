import { For } from "solid-js";

import type { PresetSummary } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { presetById } from "./presets.js";
import styles from "./trend-buttons.module.css";
import { trendCaption } from "./trend-caption.js";

import type { ChangeTimeMs } from "./change-time.js";
import type { Component } from "solid-js";

/** Props of {@link TrendButtons}. */
export interface TrendButtonsProps {
  readonly presets: readonly PresetSummary[];
  readonly changeTime: ChangeTimeMs;
  readonly disabled: boolean;
  readonly busy: boolean;
  readonly onApply: (presetId: string, transitionMs: ChangeTimeMs) => void;
}

/** A trend button: the preset it applies and the key of its label. */
interface TrendChoice {
  readonly presetId: string;
  readonly labelKey: "controlPanel.patient.deepenShock" | "controlPanel.patient.easeShock";
}

const CHOICES: readonly TrendChoice[] = [
  { presetId: "worsening", labelKey: "controlPanel.patient.deepenShock" },
  { presetId: "improving", labelKey: "controlPanel.patient.easeShock" },
];

function captionId(choice: TrendChoice): string {
  return `patient-trend-caption-${choice.presetId}`;
}

function labelId(choice: TrendChoice): string {
  return `patient-trend-label-${choice.presetId}`;
}

/**
 * "▼ Deepen shock" and "▲ Ease shock": the presets `worsening` and `improving` with the current
 * change time, as two left-aligned boxes. The caption of each says what it changes, built from the
 * `vitalSteps` of the preset; it stands inside the box and describes the button for assistive
 * technology.
 */
export const TrendButtons: Component<TrendButtonsProps> = (props) => {
  const { t } = useTranslator();
  const caption = (presetId: string): string | undefined => {
    const steps = presetById(props.presets, presetId)?.vitalSteps;
    return steps === undefined ? undefined : trendCaption(t, steps);
  };
  return (
    <div class={styles["row"]}>
      <For each={CHOICES}>
        {(choice) => (
          <button
            type="button"
            class={styles["box"]}
            disabled={props.disabled || props.busy}
            aria-labelledby={labelId(choice)}
            aria-describedby={
              caption(choice.presetId) === undefined ? undefined : captionId(choice)
            }
            onClick={() => {
              props.onApply(choice.presetId, props.changeTime);
            }}
          >
            <span id={labelId(choice)} class={styles["label"]}>
              {t(choice.labelKey)}
            </span>
            <span id={captionId(choice)} class={styles["caption"]}>
              {caption(choice.presetId)}
            </span>
          </button>
        )}
      </For>
    </div>
  );
};
