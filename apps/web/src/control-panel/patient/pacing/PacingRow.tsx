import type { PacingResponse } from "@openresus/protocol";

import { useTranslator } from "../../../i18n/translator-context.js";
import { pacingSummary } from "./pacing-summary.js";
import styles from "./pacing.module.css";

import type { Component } from "solid-js";

/** Props of {@link PacingRow} (MX-32). */
export interface PacingRowProps {
  /** `snapshot.pacingResponse`; `undefined` before the first snapshot. */
  readonly response: PacingResponse | undefined;
  /** Opens the Pacing dialog. */
  readonly onOpen: () => void;
}

/**
 * The row "Pacing · threshold 70 mA · mechanical capture yes" at the end of "Advanced": one touch
 * target at least 44 px high with a chevron, which opens the Pacing dialog. It stays usable while
 * the panel is not joined, because the dialog shows the readout read-only (MX-36).
 */
export const PacingRow: Component<PacingRowProps> = (props) => {
  const { t } = useTranslator();
  return (
    <button
      type="button"
      class={styles["summaryRow"]}
      aria-haspopup="dialog"
      onClick={() => {
        props.onOpen();
      }}
    >
      <span class={styles["summaryText"]}>{pacingSummary(t, props.response)}</span>
      <span class={styles["summaryChevron"]} aria-hidden="true">
        {"›"}
      </span>
    </button>
  );
};
