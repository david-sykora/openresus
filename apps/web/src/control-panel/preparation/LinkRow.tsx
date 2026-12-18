import { LiveRegion } from "../../ui/LiveRegion.js";
import { CopyLinkButton } from "./CopyLinkButton.js";
import styles from "./link-row.module.css";
import { CopyIcon } from "./setup-icons.js";
import { createCopyFeedback } from "./use-copy-feedback.js";

import type { Component } from "solid-js";

/** Props of {@link LinkRow}. */
export interface LinkRowProps {
  /** The absolute link shown and copied. */
  readonly link: string;
  /** The accessible name of the read-only field. */
  readonly label: string;
  /** The label of the copy button while nothing was copied; "Copy" when absent. */
  readonly copyLabel?: string | undefined;
  /** The id of the element that describes the field, for assistive technology. */
  readonly describedBy?: string | undefined;
}

/**
 * The link in a read-only field with "Copy link" and its copy icon beside it (SX-77, SX-06): the
 * field is selectable, in the mono font (13 px, muted) and scrolls inside itself, so a long link
 * never widens the page. A copy the browser refused is said under the row in a live region. The row
 * carries `data-analytics-block`: it holds the instructor link, which a recording must never show
 * (AN-09).
 */
export const LinkRow: Component<LinkRowProps> = (props) => {
  const feedback = createCopyFeedback(() => props.link);
  return (
    <div class={styles["wrap"]}>
      <div class={styles["row"]} data-analytics-block="">
        <input
          class={styles["field"]}
          readOnly
          value={props.link}
          aria-label={props.label}
          aria-describedby={props.describedBy}
        />
        <CopyLinkButton
          copied={feedback.copied()}
          onCopy={feedback.copy}
          label={props.copyLabel}
          icon={<CopyIcon size={18} />}
        />
      </div>
      <LiveRegion message={feedback.failure()} />
    </div>
  );
};
