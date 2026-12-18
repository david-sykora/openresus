import { Show, createMemo, untrack } from "solid-js";

import type { InstructorToken } from "@openresus/protocol";

import { BREAKPOINTS_PX } from "../../ui/breakpoints.js";
import { classNames } from "../../ui/class-names.js";
import { ConnectionBanner } from "../shell/ConnectionBanner.js";
import { useMinWidth } from "../shell/use-min-width.js";
import { LINK_REASON_ID, LinkReasonProvider } from "./link-reason.js";
import { MoreView } from "./MoreView.js";
import styles from "./setup.module.css";
import { SetupHeader } from "./SetupHeader.js";
import { SetupPage } from "./SetupPage.js";
import { SetupTitleRow } from "./SetupTitleRow.js";
import { useAlsTrainingDefault } from "./use-als-default.js";
import { createParticipants } from "./use-participants.js";
import { createScenarioList } from "./use-scenario-list.js";
import { createSetupViewControl } from "./use-setup-view.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { Component } from "solid-js";

/** Props of {@link SessionSetupScreen}. */
export interface SessionSetupScreenProps {
  readonly client: InstructorSessionClient;
  readonly token: InstructorToken;
}

/**
 * The setup route (`/control/:sessionId/setup`): the page "Training setup" (SX-53..SX-75). One page
 * read from top to bottom with no subpage: the header with the link home, the title row with
 * "More", the device section, the section "Scenario" and "Open control panel". It stays the same
 * page in every phase of the run (SX-72). Until `session:state` has arrived the shell shows its
 * quiet busy page instead of this screen, so nothing of it flashes before it is complete. Below
 * `--split` it is the phone column of at most 440 px, from it one column of 720 px (SX-70). "More"
 * is the only other view and has a history entry (SX-56). While the panel reconnects the banner
 * says so under the header and every control that sends a command is disabled with the banner as
 * its description (SX-73).
 */
export const SessionSetupScreen: Component<SessionSetupScreenProps> = (props) => {
  const client = untrack(() => props.client);
  useAlsTrainingDefault(client);
  const control = createSetupViewControl();
  const list = createScenarioList(client);
  const participants = createParticipants(client);
  const desktop = useMinWidth(BREAKPOINTS_PX.split);
  const linkReason = createMemo((): string | undefined =>
    props.client.state() === "reconnecting" ? LINK_REASON_ID : undefined,
  );
  return (
    <LinkReasonProvider value={linkReason}>
      <div class={styles["page"]} data-modal-inert="" data-region="setup">
        <div class={styles["frame"]}>
          <SetupHeader />
        </div>
        <ConnectionBanner id={LINK_REASON_ID} state={props.client.state()} />
        <div class={classNames([styles["frame"], styles["body"]])}>
          <div class={styles["column"]}>
            <SetupTitleRow
              view={control.view()}
              onOpenMore={() => {
                control.open({ kind: "more" });
              }}
              onCloseMore={control.back}
            />
            <Show
              when={control.view().kind === "more"}
              fallback={
                <SetupPage
                  client={props.client}
                  list={list}
                  participants={participants}
                  token={props.token}
                  desktop={desktop()}
                />
              }
            >
              <MoreView client={props.client} token={props.token} />
            </Show>
          </div>
        </div>
      </div>
    </LinkReasonProvider>
  );
};
