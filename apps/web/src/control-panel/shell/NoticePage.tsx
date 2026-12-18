import { Show, createContext, useContext } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { useTranslator } from "../../i18n/translator-context.js";
import { SetupHeader } from "../preparation/SetupHeader.js";
import styles from "./NoticePage.module.css";

import type { Component } from "solid-js";

/** Which quiet page the shell is showing. */
export type NoticeKind = "connecting" | "refused" | "missing" | "ended";

/** Props of {@link NoticePage}. */
export interface NoticePageProps {
  readonly kind: NoticeKind;
  /**
   * With `refused`: the training already has the most instructors, so the page says that instead of
   * a refused link (MX-85).
   */
  readonly full?: boolean;
}

/**
 * Whether the notice stands under the plain header of the setup route (SX-14). The control route sets
 * it for the setup and not for the run screen; a notice outside a route has none.
 */
export const NoticeHeaderContext = createContext(false);

/** The two lines of a notice: what is going on and one explanation. */
interface NoticeLines {
  readonly title: string;
  readonly hint: string;
}

function noticeLines(kind: NoticeKind, full: boolean, t: Translator["t"]): NoticeLines {
  if (kind === "refused" && full) {
    return { title: t("controlPanel.shell.full"), hint: t("controlPanel.shell.fullHint") };
  }
  switch (kind) {
    case "connecting":
      return {
        title: t("controlPanel.shell.connecting"),
        hint: t("controlPanel.shell.connectingHint"),
      };
    case "refused":
      return {
        title: t("controlPanel.shell.refused"),
        hint: t("controlPanel.shell.refusedHint"),
      };
    case "missing":
      return {
        title: t("controlPanel.shell.missing"),
        hint: t("controlPanel.shell.missingHint"),
      };
    case "ended":
      return { title: t("controlPanel.shell.ended"), hint: t("controlPanel.shell.endedHint") };
    default: {
      const unexpected: never = kind;
      return unexpected;
    }
  }
}

/** Props of the badge icon. */
interface NoticeIconProps {
  readonly kind: Exclude<NoticeKind, "connecting">;
}

/** The 22 px stroke icon of a badge: a cross, a link or a check. */
const NoticeIcon: Component<NoticeIconProps> = (props) => (
  <svg
    class={styles["icon"]}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2.2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <Show
      when={props.kind === "missing"}
      fallback={
        <Show when={props.kind === "refused"} fallback={<path d="M5 12.5l4.5 4.5L19 7.5" />}>
          <path d="M6 6l12 12M18 6L6 18" />
        </Show>
      }
    >
      <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" />
    </Show>
  </svg>
);

/**
 * A centred page that says in one line what is going on and why (RS-03): the
 * spinner of a route that loads (connecting) or a round badge, the title, one muted line and, but
 * not while connecting, a link home. On the setup route it stands under the plain header (SX-14).
 */
export const NoticePage: Component<NoticePageProps> = (props) => {
  const { t } = useTranslator();
  const withHeader = useContext(NoticeHeaderContext);
  const lines = (): NoticeLines => noticeLines(props.kind, props.full === true, t);
  return (
    <div class={withHeader ? styles["withHeader"] : styles["alone"]}>
      <Show when={withHeader}>
        <div class={styles["headerFrame"]}>
          <SetupHeader />
        </div>
      </Show>
      <main class={styles["notice"]} data-kind={props.kind}>
        <div class={styles["content"]}>
          <Show
            when={props.kind !== "connecting" ? props.kind : undefined}
            fallback={<span class={styles["spinner"]} aria-hidden="true" />}
          >
            {(kind) => (
              <span class={styles["badge"]} data-kind={kind()} aria-hidden="true">
                <NoticeIcon kind={kind()} />
              </span>
            )}
          </Show>
          <h1 class={styles["title"]}>{lines().title}</h1>
          <p class={styles["hint"]}>{lines().hint}</p>
          <Show when={props.kind !== "connecting"}>
            <a class={styles["home"]} href="/">
              {t("controlPanel.shell.home")}
            </a>
          </Show>
        </div>
      </main>
    </div>
  );
};
