import { createSignal } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../Button.js";
import { Dialog } from "../Dialog.js";
import { Disclosure, DisclosureRegion, DisclosureToggle } from "../Disclosure.js";
import { InlineAlert } from "../InlineAlert.js";
import { LinkButton } from "../LinkButton.js";
import { ChevronDownIcon } from "../paper-icons.js";
import styles from "./Gallery.module.css";

import type { Component } from "solid-js";

/**
 * The split disclosure: the toggle and its region placed apart, with one muted line between them (LK-12).
 * It renders three siblings for the flex column of the links block.
 */
const PaperSplitSample: Component = () => {
  const { t } = useTranslator();
  const [split, setSplit] = createSignal(false);
  return (
    <>
      <DisclosureToggle
        label={t("controlPanel.ui.gallery.paperSplitToggle")}
        regionId="paper-disclosure-split"
        open={split()}
        onToggle={setSplit}
      />
      <p class={styles["paperNote"]}>{t("controlPanel.ui.gallery.paperSplitLine")}</p>
      <DisclosureRegion open={split()} regionId="paper-disclosure-split">
        <p>{t("controlPanel.ui.gallery.paperDisclosureBody")}</p>
      </DisclosureRegion>
    </>
  );
};

/** The card with a description of two lines, one for each line break (SX-64). */
const LinesSample: Component = () => {
  const { t } = useTranslator();
  const [lines, setLines] = createSignal(false);
  return (
    <Disclosure
      variant="card"
      label={t("controlPanel.ui.gallery.paperDisclosureLines")}
      description={t("controlPanel.ui.gallery.paperDisclosureLinesText")}
      descriptionLines
      regionId="paper-disclosure-lines"
      open={lines()}
      onToggle={setLines}
    >
      <p>{t("controlPanel.ui.gallery.paperDisclosureBody")}</p>
    </Disclosure>
  );
};

/** The toggle of a page section, a bold row with the chevron on the right (SX-79). */
const SectionSample: Component = () => {
  const { t } = useTranslator();
  const [section, setSection] = createSignal(false);
  return (
    <Disclosure
      variant="section"
      headingLevel="h3"
      label={t("controlPanel.ui.gallery.paperDisclosureSection")}
      regionId="paper-disclosure-section"
      open={section()}
      onToggle={setSection}
    >
      <p>{t("controlPanel.ui.gallery.paperDisclosureBody")}</p>
    </Disclosure>
  );
};

/**
 * The link-style action plain and with an icon, and the disclosure closed and open, as a card and as a
 * row, as the toggle of a page section, and the split disclosure: a toggle and its region placed apart with
 * a muted line between them (LK-06, LK-07, LK-10, LK-12, SX-34, SX-79).
 */
export const PaperLinkSamples: Component = () => {
  const { t } = useTranslator();
  const [closed, setClosed] = createSignal(false);
  const [open, setOpen] = createSignal(true);
  const [card, setCard] = createSignal(true);
  const [row, setRow] = createSignal(false);
  return (
    <div class={styles["paperBlock"]}>
      <h3 class={styles["subheading"]}>{t("controlPanel.ui.gallery.paperLinks")}</h3>
      <LinkButton label={t("controlPanel.ui.gallery.paperLinkPlain")} />
      <LinkButton
        label={t("controlPanel.ui.gallery.paperLinkIcon")}
        trailingIcon={<ChevronDownIcon />}
      />
      <Disclosure
        label={t("controlPanel.ui.gallery.paperDisclosureClosed")}
        regionId="paper-disclosure-closed"
        open={closed()}
        onToggle={setClosed}
      >
        <p>{t("controlPanel.ui.gallery.paperDisclosureBody")}</p>
      </Disclosure>
      <Disclosure
        label={t("controlPanel.ui.gallery.paperDisclosureOpen")}
        regionId="paper-disclosure-open"
        open={open()}
        onToggle={setOpen}
      >
        <p>{t("controlPanel.ui.gallery.paperDisclosureBody")}</p>
      </Disclosure>
      <Disclosure
        variant="card"
        label={t("controlPanel.ui.gallery.paperDisclosureCard")}
        meta={t("controlPanel.ui.gallery.paperDisclosureCardCount")}
        regionId="paper-disclosure-card"
        open={card()}
        onToggle={setCard}
      >
        <p>{t("controlPanel.ui.gallery.paperDisclosureBody")}</p>
      </Disclosure>
      <LinesSample />
      <SectionSample />
      <Disclosure
        variant="row"
        label={t("controlPanel.ui.gallery.paperDisclosureRow")}
        description={t("controlPanel.ui.gallery.paperDisclosureRowLine")}
        regionId="paper-disclosure-row"
        open={row()}
        onToggle={setRow}
      >
        <p>{t("controlPanel.ui.gallery.paperDisclosureBody")}</p>
      </Disclosure>
      <PaperSplitSample />
    </div>
  );
};

/** The error and the status line (LK-08, LK-10). */
export const PaperAlertSamples: Component = () => {
  const { t } = useTranslator();
  return (
    <div class={styles["paperBlock"]}>
      <h3 class={styles["subheading"]}>{t("controlPanel.ui.gallery.paperAlerts")}</h3>
      <InlineAlert tone="error" text={t("controlPanel.ui.gallery.paperAlertError")} />
      <InlineAlert tone="status" text={t("controlPanel.ui.gallery.paperAlertStatus")} />
    </div>
  );
};

/** The adaptive dialog, opened by a button (LK-09, LK-10). */
export const PaperDialogSample: Component = () => {
  const { t } = useTranslator();
  const [open, setOpen] = createSignal(false);
  return (
    <div class={styles["paperBlock"]}>
      <h3 class={styles["subheading"]}>{t("controlPanel.ui.gallery.paperDialog")}</h3>
      <Button
        variant="secondary"
        label={t("controlPanel.ui.gallery.paperDialogOpen")}
        onClick={() => {
          setOpen(true);
        }}
      />
      <Dialog
        open={open()}
        presentation="adaptive"
        title={t("controlPanel.ui.gallery.paperDialogTitle")}
        titleId="gallery-paper-dialog-title"
        closeLabel={t("controlPanel.ui.gallery.close")}
        onClose={() => {
          setOpen(false);
        }}
      >
        <p>{t("controlPanel.ui.gallery.paperDialogBody")}</p>
      </Dialog>
    </div>
  );
};
