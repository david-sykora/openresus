import { createUniqueId } from "solid-js";

import type { InstructorToken } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { controlLink } from "../../landing/links.js";
import { QrCode } from "../../ui/QrCode.js";
import styles from "./control-link-section.module.css";
import { LinkRow } from "./LinkRow.js";
import { MoreSection } from "./MoreSection.js";

import type { Component } from "solid-js";

/** Props of {@link ControlLinkSection}. */
export interface ControlLinkSectionProps {
  readonly sessionId: string;
  readonly token: InstructorToken;
}

/**
 * "Control from another device" (SX-77): the QR code of the control link at 160 px, the label line
 * "Control panel link · instructor only" (its caption on a phone, which also describes the link for
 * assistive technology), the read-only link, "Copy link" and the note to save it. On a phone they
 * stand in one column with the QR code centred; from `--split` the QR code is on the left and the
 * label line, the link and the note on the right. The token is in the link and nowhere else on the
 * page.
 */
export const ControlLinkSection: Component<ControlLinkSectionProps> = (props) => {
  const { t } = useTranslator();
  const captionId = createUniqueId();
  const link = (): string => controlLink(window.location.origin, props.sessionId, props.token);
  return (
    <MoreSection title={t("controlPanel.preparation.controlSection")} loose>
      <div class={styles["layout"]}>
        <figure class={styles["figure"]}>
          <div class={styles["qr"]}>
            <QrCode
              text={link()}
              label={t("controlPanel.preparation.controlQrLabel")}
              showText={false}
              size="medium"
            />
          </div>
          <figcaption id={captionId} class={styles["caption"]}>
            {t("controlPanel.preparation.controlLabel")}
          </figcaption>
        </figure>
        <div class={styles["link"]}>
          <LinkRow
            link={link()}
            label={t("controlPanel.preparation.controlTitle")}
            copyLabel={t("controlPanel.preparation.copyLink")}
            describedBy={captionId}
          />
        </div>
        <p class={styles["note"]}>{t("controlPanel.preparation.controlKeep")}</p>
      </div>
    </MoreSection>
  );
};
