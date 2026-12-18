import { DeviceSection } from "./DeviceSection.js";
import { OpenControlButton } from "./OpenControlButton.js";
import { ScenarioSection } from "./ScenarioSection.js";
import styles from "./setup-page.module.css";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { Participants } from "./use-participants.js";
import type { ScenarioListState } from "./use-scenario-list.js";
import type { Component } from "solid-js";

/** Props of {@link SetupPage}. */
export interface SetupPageProps {
  readonly client: InstructorSessionClient;
  readonly list: ScenarioListState;
  readonly participants: Participants;
  /** The instructor token, for the upload of a scenario file (SI-62). Never logged. */
  readonly token: string;
  /** From `--split` the page is the desktop column (SX-59, SX-70). */
  readonly desktop: boolean;
}

/**
 * The setup page read from top to bottom (SX-53): connect a device, choose a scenario, open the
 * control panel. "Open control panel" stands at the bottom of a phone window that is taller than
 * the content and after the content otherwise; it is never pinned (SX-69).
 */
export const SetupPage: Component<SetupPageProps> = (props) => {
  return (
    <>
      <DeviceSection participants={props.participants} desktop={props.desktop} />
      <ScenarioSection
        client={props.client}
        list={props.list}
        participants={props.participants}
        token={props.token}
      />
      <div class={styles["footer"]}>
        <OpenControlButton sessionId={props.client.session()?.sessionId ?? ""} />
      </div>
    </>
  );
};
