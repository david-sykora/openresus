import { Match, Switch } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import styles from "./connection-banner.module.css";
import { lostBarOf } from "./run-bar-model.js";

import type { InstructorLinkState } from "../client/instructor-session-client.js";
import type { Component } from "solid-js";

/** The id of the banner of the run screen, so "Send" of the desk can name it as its description (MX-56). */
export const RUN_CONNECTION_BANNER_ID = "run-connection-banner";

/** Props of {@link ConnectionBanner}. */
export interface ConnectionBannerProps {
  readonly state: InstructorLinkState;
  /** The id of the banner, so a disabled control can name it as its description (SX-14). */
  readonly id?: string;
  /** "Reload" of a connection that is over for good; loads the page again by default. */
  readonly reload?: () => void;
}

/** Loads the page again, so the panel joins with a new connection. */
function reloadPage(): void {
  window.location.reload();
}

/**
 * The notice while the connection is lost and the client joins again, and, once the connection is
 * over for good after the panel had joined, the text of the run bar with "Reload" (SX-14, MX-85).
 */
export const ConnectionBanner: Component<ConnectionBannerProps> = (props) => {
  const { t } = useTranslator();
  const lost = (): boolean =>
    props.state === "refused" || props.state === "full" || props.state === "closed";
  return (
    <Switch>
      <Match when={props.state === "reconnecting"}>
        <p id={props.id} class={styles["banner"]} role="status">
          {t("controlPanel.shell.banner")}
        </p>
      </Match>
      <Match when={lost()}>
        <div id={props.id} class={styles["banner"]} data-kind="lost" role="status">
          <p class={styles["text"]}>{lostBarOf(t, props.state).text}</p>
          <Button
            variant="primary"
            label={t("controlPanel.shell.reload")}
            onClick={() => {
              (props.reload ?? reloadPage)();
            }}
          />
        </div>
      </Match>
    </Switch>
  );
};
