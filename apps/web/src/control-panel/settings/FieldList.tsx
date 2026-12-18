import { For, Show } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { groupLabel } from "./field-view.js";
import { FieldRow } from "./FieldRow.js";
import styles from "./settings.module.css";

import type { FormContext } from "./form-context.js";
import type { FieldSection } from "./setup-form-model.js";
import type { Component } from "solid-js";

/** Props of {@link FieldList}. */
export interface FieldListProps {
  readonly form: FormContext;
  readonly sections: readonly FieldSection[];
  /** Show the group name above each section (search results). */
  readonly headings: boolean;
}

/** The fields the group and search select, grouped. */
export const FieldList: Component<FieldListProps> = (props) => {
  const { t } = useTranslator();
  return (
    <Show
      when={props.sections.length > 0}
      fallback={
        <p class={styles["empty"]} role="status">
          {t("controlPanel.settings.empty")}
        </p>
      }
    >
      <For each={props.sections}>
        {(section) => (
          <section
            class={styles["section"]}
            aria-label={groupLabel(props.form.model, section.group)}
          >
            <Show when={props.headings}>
              <h3 class={styles["sectionTitle"]}>{groupLabel(props.form.model, section.group)}</h3>
            </Show>
            <For each={section.fields}>
              {(field) => <FieldRow form={props.form} field={field} />}
            </For>
          </section>
        )}
      </For>
    </Show>
  );
};
