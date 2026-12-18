import { useTranslator } from "../../i18n/translator-context.js";
import { LiveRegion } from "../../ui/LiveRegion.js";
import { CopyLinkButton } from "./CopyLinkButton.js";
import styles from "./participant-link.module.css";
import { CopyIcon, ExternalLinkIcon } from "./setup-icons.js";
import { createCopyFeedback } from "./use-copy-feedback.js";

import type { Component } from "solid-js";

/** Props of {@link ParticipantLink}. */
export interface ParticipantLinkProps {
  /** The absolute link `/d/<code>`; `href` and the copied text. */
  readonly link: string;
}

/** The link without its scheme, as it is shown ("127.0.0.1:5173/d/K7M3QX"). */
export function visibleLink(link: string): string {
  return link.replace(/^[a-z][a-z\d+.-]*:\/\//iu, "");
}

/**
 * The link of the participants and "Copy" in one hairline frame (SX-58): on the left an underlined
 * link in the UI font whose text is the absolute link without its scheme, cut with an ellipsis,
 * followed by an external-link icon; it opens in a new tab and is named "<link> – open in a new
 * tab". On the right the button with a copy icon, which copies the full link and says "Copied" for
 * two seconds without moving the row. A copy the browser refused is said under the row in a live
 * region. A long link never widens the page.
 */
export const ParticipantLink: Component<ParticipantLinkProps> = (props) => {
  const { t } = useTranslator();
  const feedback = createCopyFeedback(() => props.link);
  return (
    <div class={styles["wrap"]}>
      <div class={styles["row"]} data-analytics-mask="">
        <a
          class={styles["link"]}
          href={props.link}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t("controlPanel.preparation.linkOpen", { link: visibleLink(props.link) })}
        >
          <span class={styles["text"]}>{visibleLink(props.link)}</span>
          <ExternalLinkIcon class={styles["icon"]} size={18} />
        </a>
        <CopyLinkButton
          copied={feedback.copied()}
          onCopy={feedback.copy}
          icon={<CopyIcon size={18} />}
        />
      </div>
      <LiveRegion message={feedback.failure()} />
    </div>
  );
};
