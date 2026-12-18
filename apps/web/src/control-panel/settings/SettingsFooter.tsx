import { Show } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { textOf } from "./field-view.js";
import styles from "./settings.module.css";

import type { SaveErrorKind } from "./save-error.js";
import type { FormField } from "./setup-form-model.js";
import type { Component } from "solid-js";

/** Props of {@link SettingsFooter}. */
export interface SettingsFooterProps {
  /** The changed fields, in descriptor order. */
  readonly changedFields: readonly FormField[];
  /** The label of the device the profile is applied to. */
  readonly deviceLabel: string;
  readonly valid: boolean;
  readonly busy: boolean;
  /** The save button has something to do: the profile has changes, or it is built-in. */
  readonly canSave: boolean;
  /** The apply button can reach the device. */
  readonly canApply: boolean;
  readonly error: SaveErrorKind | undefined;
  readonly onDiscard: () => void;
  readonly onSave: () => void;
  readonly onSaveAndApply: () => void;
}

/**
 * The footer: how many settings changed and when they apply (next power-on, with the changed
 * fields that apply at once named in brackets), then the buttons (ST-06, ST-08).
 */
export const SettingsFooter: Component<SettingsFooterProps> = (props) => {
  const translator = useTranslator();
  const { t } = translator;
  const immediate = (): string =>
    props.changedFields
      .filter((field) => field.applies === "immediately")
      .map((field) => textOf(translator, field.labelKey))
      .join(", ");
  const summary = (): string => {
    if (props.changedFields.length === 0) {
      return t("controlPanel.settings.footer.none");
    }
    const changes = t("controlPanel.settings.changes", { count: props.changedFields.length });
    return immediate() === ""
      ? t("controlPanel.settings.footer.nextPowerOn", { changes })
      : t("controlPanel.settings.footer.withImmediate", { changes, fields: immediate() });
  };
  return (
    <footer class={styles["footer"]}>
      <div class={styles["footerText"]}>
        <p class={styles["footerSummary"]}>{summary()}</p>
        <Show when={!props.valid}>
          <p class={styles["fieldError"]}>{t("controlPanel.settings.footer.invalid")}</p>
        </Show>
        <Show when={props.error}>
          {(kind) => (
            <p class={styles["fieldError"]} role="alert">
              {t(`controlPanel.settings.saveError.${kind()}`)}
            </p>
          )}
        </Show>
      </div>
      <div class={styles["footerButtons"]}>
        <Button
          label={t("controlPanel.settings.footer.discard")}
          variant="secondary"
          disabled={props.changedFields.length === 0 || props.busy}
          onClick={props.onDiscard}
        />
        <Button
          label={t("controlPanel.settings.footer.save")}
          variant="secondary"
          disabled={!props.valid || !props.canSave}
          busy={props.busy}
          onClick={props.onSave}
        />
        <Button
          label={t("controlPanel.settings.footer.saveApply", { device: props.deviceLabel })}
          variant="primary"
          disabled={!props.valid || !props.canApply}
          busy={props.busy}
          onClick={props.onSaveAndApply}
        />
      </div>
    </footer>
  );
};
