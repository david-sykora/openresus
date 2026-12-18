import { useTranslator } from "../../i18n/translator-context.js";
import { classNames } from "../../ui/class-names.js";
import { DotsIcon } from "./setup-icons.js";
import styles from "./setup-title-row.module.css";

import type { SetupView } from "./setup-view.js";
import type { Component } from "solid-js";

/** Props of {@link SetupTitleRow}. */
export interface SetupTitleRowProps {
  readonly view: SetupView;
  /** Opens "More". */
  readonly onOpenMore: () => void;
  /** Closes "More": back to the page (SX-55). */
  readonly onCloseMore: () => void;
}

/**
 * The title row under the header (SX-55): the `h1` "Training setup" (26 px on a phone, 32 px from
 * `--split`), the only `h1`, and on the right "More" with the three dots, an underlined action. On
 * the page More the `h1` says "More" and the same control is filled, `aria-current="page"` and
 * named "Close More, back to the setup"; pressing it closes the page. It is one element in both
 * states, so the keyboard focus stays on it when it opens and closes the page.
 */
export const SetupTitleRow: Component<SetupTitleRowProps> = (props) => {
  const { t } = useTranslator();
  const open = (): boolean => props.view.kind === "more";
  return (
    <div class={styles["row"]}>
      <h1 class={styles["title"]}>
        {open()
          ? t("controlPanel.preparation.moreTitle")
          : t("controlPanel.preparation.setupTitle")}
      </h1>
      <button
        type="button"
        class={classNames([styles["more"], open() ? styles["moreOpen"] : undefined])}
        aria-current={open() ? "page" : undefined}
        aria-label={open() ? t("controlPanel.preparation.closeMore") : undefined}
        onClick={() => {
          if (open()) {
            props.onCloseMore();
          } else {
            props.onOpenMore();
          }
        }}
      >
        <span>{t("controlPanel.preparation.moreLink")}</span>
        <DotsIcon />
      </button>
    </div>
  );
};
