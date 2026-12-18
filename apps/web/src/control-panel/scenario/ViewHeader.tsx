import { Show } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { LiveRegion } from "../../ui/LiveRegion.js";
import { SegmentedControl } from "../../ui/SegmentedControl.js";
import { StatusBadge } from "../../ui/StatusBadge.js";
import styles from "./scenario-view.module.css";

import type { Component } from "solid-js";

/** Props of {@link ViewHeader}. */
export interface ViewHeaderProps {
  /** "male, 62 years, 80 kg"; `undefined` for a scenario this build does not have. */
  readonly patient: string | undefined;
  /** "met 3/12 · late 0". */
  readonly counts: string;
  readonly mode: "auto" | "ask";
  /** The instructor ended the scenario: the badge says so, the toggle and the button are gone. */
  readonly stopped: boolean;
  /** An answer is awaited or the panel is not joined. */
  readonly disabled: boolean;
  /** The words of the last refusal or the offline notice, in a live region under the counts. */
  readonly message: string;
  readonly onMode: (mode: "auto" | "ask") => void;
  readonly onEnd: () => void;
}

/**
 * The header of the tasks panel (SV-01, SV-02): the patient of the scenario as a badge, the counts,
 * the toggle "Automatic | Ask" and "End scenario" (a danger outline).
 */
export const ViewHeader: Component<ViewHeaderProps> = (props) => {
  const { t } = useTranslator();
  return (
    <header class={styles["header"]}>
      <div class={styles["headerText"]}>
        <div class={styles["headerLine"]}>
          <Show when={props.patient}>
            {(patient) => <StatusBadge label={patient()} tone="neutral" />}
          </Show>
          <Show when={props.stopped}>
            <StatusBadge label={t("controlPanel.scenario.view.ended")} tone="warn" />
          </Show>
          <span class={styles["counts"]}>{props.counts}</span>
        </div>
        <LiveRegion message={props.message} />
      </div>
      <div class={styles["headerActions"]}>
        <SegmentedControl
          label={t("controlPanel.scenario.view.mode.group")}
          labelHidden
          value={props.mode}
          disabled={props.disabled || props.stopped}
          options={[
            { value: "auto", label: t("controlPanel.scenario.view.mode.auto") },
            { value: "ask", label: t("controlPanel.scenario.view.mode.ask") },
          ]}
          onChange={(value) => {
            props.onMode(value === "ask" ? "ask" : "auto");
          }}
        />
        <Show when={!props.stopped}>
          <Button
            variant="danger"
            label={t("controlPanel.scenario.view.end")}
            disabled={props.disabled}
            onClick={props.onEnd}
          />
        </Show>
      </div>
    </header>
  );
};
