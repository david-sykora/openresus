import { For, Show, createMemo } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { useTextLocale } from "../../i18n/use-text-locale.js";
import { InfoCircleIcon } from "../../ui/paper-icons.js";
import styles from "./import-card.module.css";
import { languageLines, warningSentences } from "./import-extras-model.js";

import type { ImportedScenarioEntry } from "../client/scenario-catalogue.js";
import type { Component } from "solid-js";

/** Props of {@link ImportPreviewExtras}. */
export interface ImportPreviewExtrasProps {
  readonly entry: ImportedScenarioEntry;
}

/**
 * What the preview of an imported scenario adds after "Phases and transitions" (SI-64): the
 * languages of the file and, when a language of the app is missing, which language its texts show;
 * a note with one sentence per warning (`role="note"`, not `deteriorationWithoutRecovery`); and the
 * muted line that only the format is checked.
 */
export const ImportPreviewExtras: Component<ImportPreviewExtrasProps> = (props) => {
  const translator = useTranslator();
  const { t } = translator;
  const locale = useTextLocale();
  const lines = createMemo(() => languageLines(translator, props.entry.languages));
  const warnings = createMemo(() =>
    warningSentences(
      t,
      locale(),
      props.entry.definition,
      props.entry.warnings.filter((warning) => warning.code !== "deteriorationWithoutRecovery"),
    ),
  );
  return (
    <div class={styles["extras"]}>
      <p class={styles["languages"]}>
        {lines().languages}
        <Show when={lines().fallback}>{(text) => ` ${text()}`}</Show>
      </p>
      <Show when={warnings().length > 0}>
        <div class={styles["note"]} role="note">
          <InfoCircleIcon class={styles["noteIcon"]} />
          <div class={styles["noteBody"]}>
            <p class={styles["noteTitle"]}>
              {t("controlPanel.preparation.scenario.import.warnings.title")}
            </p>
            <ul class={styles["warnings"]}>
              <For each={warnings()}>{(sentence) => <li>{sentence}</li>}</For>
            </ul>
          </div>
        </div>
      </Show>
      <p class={styles["formatOnly"]}>{t("controlPanel.preparation.scenario.import.formatOnly")}</p>
    </div>
  );
};
