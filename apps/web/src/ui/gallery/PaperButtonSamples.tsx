import { createSignal } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../Button.js";
import { InlineAlert } from "../InlineAlert.js";
import { CheckIcon, ChevronDownIcon } from "../paper-icons.js";
import { TextField } from "../TextField.js";
import styles from "./Gallery.module.css";

import type { Component } from "solid-js";

/**
 * The ink button in its states: normal, focus, busy with and without a spinner and disabled (LK-02,
 * LK-10, LK-12), and the outline
 * button beside it, normal and disabled (SX-18).
 */
export const PaperInkSamples: Component = () => {
  const { t } = useTranslator();
  return (
    <div class={styles["paperBlock"]}>
      <h3 class={styles["subheading"]}>{t("controlPanel.ui.gallery.paperButtons")}</h3>
      <Button variant="ink" block label={t("controlPanel.ui.gallery.paperInkNormal")} />
      <Button
        variant="ink"
        block
        sample="focus"
        label={t("controlPanel.ui.gallery.paperInkFocus")}
      />
      <Button variant="ink" block busy label={t("controlPanel.ui.gallery.paperInkBusy")} />
      <Button
        variant="ink"
        block
        busy
        spinner={false}
        label={t("controlPanel.ui.gallery.paperInkBusyPlain")}
      />
      <Button variant="ink" block disabled label={t("controlPanel.ui.gallery.paperInkDisabled")} />
      <Button variant="outline" label={t("controlPanel.ui.gallery.paperOutlineNormal")} />
      <Button
        variant="outline"
        disabled
        label={t("controlPanel.ui.gallery.paperOutlineDisabled")}
      />
      <Button
        variant="outline"
        leadingIcon={<CheckIcon />}
        label={t("controlPanel.ui.gallery.paperOutlineIcon")}
      />
      <Button
        variant="outline"
        tall
        expanded={false}
        trailingIcon={<ChevronDownIcon />}
        label={t("controlPanel.ui.gallery.paperOutlineToggle")}
      />
    </div>
  );
};

/** The code field empty, filled and invalid with its error line, and the search field (LK-03, LK-08, LK-10, SX-34). */
export const PaperCodeSamples: Component = () => {
  const { t } = useTranslator();
  const [empty, setEmpty] = createSignal("");
  const [filled, setFilled] = createSignal(t("controlPanel.ui.gallery.paperCodeValue"));
  const [invalid, setInvalid] = createSignal(t("controlPanel.ui.gallery.paperCodeValue"));
  const [query, setQuery] = createSignal("");
  return (
    <div class={styles["paperBlock"]}>
      <h3 class={styles["subheading"]}>{t("controlPanel.ui.gallery.paperFields")}</h3>
      <TextField
        id="paper-code-empty"
        variant="code"
        capitals
        label={t("controlPanel.ui.gallery.paperCodeEmpty")}
        value={empty()}
        onInput={setEmpty}
      />
      <TextField
        id="paper-code-filled"
        variant="code"
        capitals
        label={t("controlPanel.ui.gallery.paperCodeFilled")}
        value={filled()}
        onInput={setFilled}
      />
      <TextField
        id="paper-code-invalid"
        variant="code"
        capitals
        invalid
        describedBy="paper-code-error"
        label={t("controlPanel.ui.gallery.paperCodeInvalid")}
        value={invalid()}
        onInput={setInvalid}
      />
      <InlineAlert
        id="paper-code-error"
        tone="error"
        text={t("controlPanel.ui.gallery.paperCodeError")}
      />
      <TextField
        id="paper-search"
        variant="search"
        label={t("controlPanel.ui.gallery.paperSearchLabel")}
        placeholder={t("controlPanel.ui.gallery.paperSearchPlaceholder")}
        value={query()}
        onInput={setQuery}
      />
    </div>
  );
};
