import { AnalysisTile } from "./AnalysisTile.js";
import styles from "./dock.module.css";
import { RunSide } from "./RunSide.js";
import { runRowOf } from "./timer-model.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { AnalysisView } from "./analysis-model.js";
import type { Component } from "solid-js";

/** Props of {@link TimeCard}. */
export interface TimeCardProps {
  readonly client: InstructorSessionClient;
  readonly enabled: boolean;
  /** The session time now. */
  readonly nowMs: number;
  readonly analysis: AnalysisView;
}

/**
 * The time card of the dock (MX-81): on the left the analysis tile, a hairline, on the right the
 * run side with the run time and the start, pause or resume button. From 700 px it is one card;
 * below it the two parts are two cards of the dock. `data-state` is the look of the run (`ready`,
 * `running`, `paused`), which tints the paused card.
 */
export const TimeCard: Component<TimeCardProps> = (props) => (
  <div class={styles["timeCard"]} data-state={runRowOf(props.client.sessionState()?.run)}>
    <AnalysisTile
      view={props.analysis}
      enabled={props.enabled}
      onRecord={() => {
        if (props.enabled) {
          void props.client.send({ type: "recordAnalysis" });
        }
      }}
    />
    <span class={styles["hairline"]} aria-hidden="true" />
    <RunSide client={props.client} enabled={props.enabled} nowMs={props.nowMs} />
  </div>
);
