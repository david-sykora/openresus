import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import styles from "./desk-draft-bar.module.css";

import type { Component } from "solid-js";

/** Props of {@link DeskDraftBar}. */
export interface DeskDraftBarProps {
  /** The number of changed channels (MX-56). */
  readonly count: number;
  /** The width class of the window: the phone says "Cancel" where the tablet says "Discard changes". */
  readonly compact: boolean;
  /** "Send" is off while the panel is not joined or a send is in flight. */
  readonly sendDisabled: boolean;
  /** A `setVitals` of the drafts is in flight: "Send" is `aria-busy`. */
  readonly sending: boolean;
  /** The id of the connection banner that describes why "Send" is off, while it is shown. */
  readonly describedBy: string | undefined;
  readonly onCancel: () => void;
  readonly onSend: () => void;
}

/**
 * The bar under the header of the desk while drafts exist (MX-56): a warn dot, "n unsent changes",
 * the quiet "Discard changes" that removes every draft and the primary "Send". The count is words,
 * not only the dot (UI-32). On the phone the count is cut with an ellipsis and the quiet button
 * reads "Cancel"; its name stays "Discard changes".
 */
export const DeskDraftBar: Component<DeskDraftBarProps> = (props) => {
  const { t } = useTranslator();
  return (
    <div class={styles["bar"]} role="group" aria-label={t("controlPanel.patient.draftsBar")}>
      <span class={styles["dot"]} aria-hidden="true" />
      <span
        class={styles["count"]}
        title={t("controlPanel.patient.draftsCount", { count: props.count })}
      >
        {t("controlPanel.patient.draftsCount", { count: props.count })}
      </span>
      <span class={styles["discard"]}>
        <Button
          variant="quiet"
          label={
            props.compact
              ? t("controlPanel.patient.draftsCancelShort")
              : t("controlPanel.patient.draftsCancel")
          }
          accessibleName={t("controlPanel.patient.draftsCancel")}
          onClick={props.onCancel}
        />
      </span>
      <Button
        variant="primary"
        label={t("controlPanel.patient.draftsSend")}
        disabled={props.sendDisabled}
        busy={props.sending}
        describedBy={props.describedBy}
        onClick={props.onSend}
      />
    </div>
  );
};
