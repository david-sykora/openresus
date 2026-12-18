import { Show, onCleanup, onMount, untrack } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import styles from "./area-frame.module.css";

import type { Component, JSX } from "solid-js";

/** Id of the title of the frame; its content is labelled by it. */
export const AREA_FRAME_TITLE_ID = "frame-title";

/** Props of {@link AreaFrame}. */
export interface AreaFrameProps {
  /** "Debriefing" or "Settings of monitor <name>". */
  readonly title: string;
  /** The panel is joined to the session; the content is dimmed while it is not (MX-85). */
  readonly enabled: boolean;
  /** The run has ended and the dock is gone, so the hint "run continues" is left out. */
  readonly runEnded?: boolean;
  /** "← Back to the run" was pressed. */
  readonly onBack: () => void;
  /** The control that opened the frame, which gets the focus back when the frame closes. */
  readonly opener?: (() => HTMLElement | undefined) | undefined;
  readonly children: JSX.Element;
}

/**
 * Gives the focus to the title of the frame when it opens and, when it closes, back to the control that
 * opened it, or to the content of the screen when that control is gone or hidden (UI-23).
 */
function useFrameFocus(
  title: () => HTMLElement | undefined,
  opener: (() => HTMLElement | undefined) | undefined,
): void {
  onMount(() => {
    title()?.focus();
  });
  onCleanup(() => {
    const target = opener?.();
    // The screen is shown again in the same update, so the focus moves after it.
    queueMicrotask(() => {
      const usable = target?.isConnected === true && target.closest("[hidden]") === null;
      const fallback = document.querySelector<HTMLElement>('[data-region="content"]');
      (usable ? target : fallback)?.focus();
    });
  });
}

/**
 * The frame over the area between the header and the dock (MX-94): "← Back to the run", the title
 * and, while the run has not ended, the muted hint "run continues · bottom bar stays active" in a
 * head row, and the content, which scrolls inside the frame, below it. The dock and the header stay
 * usable; the strip and the bar are covered. After the end of the run the dock is gone, so the
 * hint is left out.
 */
export const AreaFrame: Component<AreaFrameProps> = (props) => {
  const { t } = useTranslator();
  let heading: HTMLHeadingElement | undefined;
  useFrameFocus(
    () => heading,
    untrack(() => props.opener),
  );
  return (
    <div
      class={styles["frame"]}
      data-modal-inert=""
      data-region="frame"
      data-enabled={props.enabled}
    >
      <div class={styles["head"]}>
        <Button label={t("controlPanel.frame.back")} variant="secondary" onClick={props.onBack} />
        <h2
          id={AREA_FRAME_TITLE_ID}
          ref={(element) => {
            heading = element;
          }}
          tabIndex={-1}
          class={styles["title"]}
        >
          {props.title}
        </h2>
        <Show when={props.runEnded !== true}>
          <p class={styles["hint"]}>{t("controlPanel.frame.hint")}</p>
        </Show>
      </div>
      <div class={styles["body"]}>{props.children}</div>
    </div>
  );
};
