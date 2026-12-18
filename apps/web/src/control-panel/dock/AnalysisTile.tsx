import { useTranslator } from "../../i18n/translator-context.js";
import { formatRunTime } from "../shell/format-run-time.js";
import styles from "./dock.module.css";

import type { AnalysisView } from "./analysis-model.js";
import type { Component } from "solid-js";

/** Props of {@link AnalysisTile}. */
export interface AnalysisTileProps {
  readonly view: AnalysisView;
  readonly enabled: boolean;
  /** A tap: the instructor records a rhythm analysis (MX-81). */
  readonly onRecord: () => void;
}

/** The time of the tile: "–:––" while it does not count. */
function timeText(view: AnalysisView): string {
  return view.phase === "off" ? "–:––" : formatRunTime(view.elapsedMs);
}

/**
 * The analysis tile of the time card (MX-81): "since the last analysis –:––" while CPR is off,
 * "since analysis" with the time since the last analysis (RP-04) while it is on, "analyse now" from
 * 2:00; a bar of the 2:00 limit that turns to the warn colour from 1:45 and to the danger colour
 * from 2:00. A tap records an analysis.
 */
export const AnalysisTile: Component<AnalysisTileProps> = (props) => {
  const { t } = useTranslator();
  const caption = (): string => {
    switch (props.view.phase) {
      case "off":
        return t("controlPanel.run.dock.analysis.sinceLast");
      case "due":
        return t("controlPanel.run.dock.analysis.due");
      case "counting":
      case "warn":
        return t("controlPanel.run.dock.analysis.since");
      default: {
        const unexpected: never = props.view.phase;
        return unexpected;
      }
    }
  };
  return (
    <button
      type="button"
      class={styles["analysis"]}
      data-phase={props.view.phase}
      aria-label={t("controlPanel.run.dock.analysis.record", {
        caption: caption(),
        time: timeText(props.view),
      })}
      disabled={!props.enabled}
      onClick={() => {
        props.onRecord();
      }}
    >
      <span class={styles["analysisCaption"]}>{caption()}</span>
      <span class={styles["analysisTime"]}>{timeText(props.view)}</span>
      <span class={styles["bar"]} aria-hidden="true">
        <span
          class={styles["barFill"]}
          data-testid="analysis-bar"
          style={{ width: `${String(Math.round(props.view.progress * 100))}%` }}
        />
      </span>
    </button>
  );
};
