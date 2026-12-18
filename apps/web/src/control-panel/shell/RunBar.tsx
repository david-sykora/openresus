import { Show, createMemo } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { RUN_CONNECTION_BANNER_ID } from "./ConnectionBanner.js";
import { runBarOf } from "./run-bar-model.js";
import styles from "./run-bar.module.css";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { EndedBarModel, LostBarModel, RunBarModel } from "./run-bar-model.js";
import type { Component } from "solid-js";

/** Props of {@link RunBar}. */
export interface RunBarProps {
  readonly client: InstructorSessionClient;
  /** "Open debriefing" of the ended run was pressed. */
  readonly onOpenDebriefing: () => void;
  /** "Reload" of a connection that is over for good; loads the page again by default. */
  readonly reload?: () => void;
}

/** Loads the page again, so the panel joins with a new connection. */
function reloadPage(): void {
  window.location.reload();
}

/**
 * The bar of the shell under the phase strip (MX-83, MX-85, MX-130): the lost connection,
 * "Connection lost – reconnecting…", while the panel joins again; a connection that is over for good
 * with "Reload"; the record of the run that could
 * not be loaded; the ended run, "Run ended · m:ss · the training stays open" with "Open debriefing".
 * All are polite status messages. Nothing is drawn otherwise, and the scenario's own bar
 * (`RunStrip`) gives way while this one stands.
 */
export const RunBar: Component<RunBarProps> = (props) => {
  const { t } = useTranslator();
  const bar = createMemo(() => runBarOf(t, props.client.state(), props.client));
  const plain = createMemo((): RunBarModel | undefined => {
    const model = bar();
    return model?.kind === "offline" || model?.kind === "unread" ? model : undefined;
  });
  const lost = createMemo((): LostBarModel | undefined => {
    const model = bar();
    return model?.kind === "lost" ? model : undefined;
  });
  const ended = createMemo((): EndedBarModel | undefined => {
    const model = bar();
    return model?.kind === "ended" ? model : undefined;
  });
  return (
    <>
      <Show when={plain()}>
        {(model) => (
          <p
            id={model().kind === "offline" ? RUN_CONNECTION_BANNER_ID : undefined}
            class={styles["bar"]}
            data-kind={model().kind}
            data-modal-inert=""
            role="status"
          >
            {model().text}
          </p>
        )}
      </Show>
      <Show when={lost()}>
        {(model) => (
          <ActionBar
            id={RUN_CONNECTION_BANNER_ID}
            kind="lost"
            text={model().text}
            action={model().action}
            onAction={props.reload ?? reloadPage}
          />
        )}
      </Show>
      <Show when={ended()}>
        {(model) => (
          <ActionBar
            kind="ended"
            text={model().text}
            action={model().action}
            onAction={props.onOpenDebriefing}
          />
        )}
      </Show>
    </>
  );
};

/** Props of {@link ActionBar}. */
interface ActionBarProps {
  readonly kind: "lost" | "ended";
  readonly text: string;
  readonly action: string;
  readonly onAction: () => void;
  readonly id?: string;
}

/** A bar with its text and one primary button. */
const ActionBar: Component<ActionBarProps> = (props) => (
  <div id={props.id} class={styles["bar"]} data-kind={props.kind} data-modal-inert="" role="status">
    <p class={styles["text"]}>{props.text}</p>
    <Button
      variant="primary"
      label={props.action}
      onClick={() => {
        props.onAction();
      }}
    />
  </div>
);
