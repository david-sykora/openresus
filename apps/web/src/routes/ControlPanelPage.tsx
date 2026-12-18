import { useParams } from "@solidjs/router";
import { Show, untrack } from "solid-js";

import type { InstructorToken, SessionId } from "@openresus/protocol";

import { ControlShell } from "../control-panel/shell/ControlShell.js";
import { NoticeHeaderContext, NoticePage } from "../control-panel/shell/NoticePage.js";
import { readSessionId, takeControlToken } from "../control-panel/shell/token-store.js";
import { useServices } from "../services/services-context.js";
import styles from "./ControlPanelPage.module.css";

import type { ControlShellMode } from "../control-panel/shell/ControlShell.js";
import type { Component } from "solid-js";

/** A session the page can join. */
interface JoinedSession {
  readonly sessionId: SessionId;
  readonly token: InstructorToken;
}

/** Props of a control route page. */
export interface ControlPanelPageProps {
  readonly mode: ControlShellMode;
}

function joinedSession(
  sessionText: string | undefined,
  token: InstructorToken | undefined,
): JoinedSession | undefined {
  const sessionId = readSessionId(sessionText);
  if (sessionId === undefined || token === undefined) {
    return undefined;
  }
  return { sessionId, token };
}

/**
 * The control panel of one session. A `#t=` fragment is stored and removed
 * before the client is created (CP-01); the query of the address stays, because the setup
 * route reads its subpage from it (SX-12). The full-page notices of the setup route stand under the
 * plain header (SX-14).
 */
export const ControlPanelPage: Component<ControlPanelPageProps> = (props) => {
  const services = useServices();
  const params = useParams();
  const token = takeControlToken(params["sessionId"], services.sessionStore);
  const session = joinedSession(params["sessionId"], token);
  return (
    <main class={styles["host"]}>
      <NoticeHeaderContext.Provider value={untrack(() => props.mode === "setup")}>
        <Show when={session} fallback={<NoticePage kind="missing" />}>
          {(value) => (
            <ControlShell sessionId={value().sessionId} token={value().token} mode={props.mode} />
          )}
        </Show>
      </NoticeHeaderContext.Provider>
    </main>
  );
};

/** Run-screen route (`/control/:sessionId`). */
export const ControlRunPage: Component = () => {
  return <ControlPanelPage mode="run" />;
};

/** Setup/connection route (`/control/:sessionId/setup`). */
export const ControlSetupPage: Component = () => {
  return <ControlPanelPage mode="setup" />;
};
