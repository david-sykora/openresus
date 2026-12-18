import { Show, createSignal } from "solid-js";

import { MAX_ENTRY_DOSE_TEXT_LENGTH } from "@openresus/protocol";
import type { EventCatalogueItem } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { MAX_DRUG_NAME_LENGTH, customDrugCommand } from "./entry-commands.js";
import styles from "./event-sheet.module.css";

import type { EventSheetState } from "./use-event-sheet.js";
import type { Accessor, Component } from "solid-js";

/** Props of {@link CustomDrugForm}. */
export interface CustomDrugFormProps {
  readonly item: EventCatalogueItem;
  readonly state: EventSheetState;
  /** Called after the session accepted the entry. */
  readonly onRecorded: () => void;
}

/** The fields of the form and what the form does with them. */
interface CustomDrugDraft {
  readonly name: Accessor<string>;
  readonly dose: Accessor<string>;
  readonly missing: Accessor<boolean>;
  readonly setName: (value: string) => void;
  readonly setDose: (value: string) => void;
  readonly submit: () => void;
}

function createCustomDrugDraft(props: CustomDrugFormProps): CustomDrugDraft {
  const [name, setName] = createSignal("");
  const [dose, setDose] = createSignal("");
  const [missing, setMissing] = createSignal(false);
  const submit = (): void => {
    const trimmed = name().trim();
    if (trimmed === "") {
      setMissing(true);
      return;
    }
    setMissing(false);
    const { item } = props;
    const doseText = dose().trim();
    const route = props.state.route();
    void props.state
      .record(`custom-drug:${item.id}`, (atMs) =>
        customDrugCommand(item, trimmed, doseText, route, atMs),
      )
      .then((accepted) => {
        if (accepted) {
          setName("");
          setDose("");
          props.onRecorded();
        }
      });
  };
  return {
    name,
    dose,
    missing,
    setName: (value): void => {
      setName(value);
      setMissing(false);
    },
    setDose,
    submit,
  };
}

/** "Other drug (own name)": a required name (1 to 80 characters) and an optional dose. */
export const CustomDrugForm: Component<CustomDrugFormProps> = (props) => {
  const { t } = useTranslator();
  const draft = createCustomDrugDraft(props);
  return (
    <form
      class={styles["customForm"]}
      aria-labelledby="custom-drug-heading"
      onSubmit={(event) => {
        event.preventDefault();
        draft.submit();
      }}
    >
      <h3 id="custom-drug-heading" class={styles["sectionTitle"]}>
        {t("controlPanel.events.customDrug")}
      </h3>
      <label class={styles["fieldLabel"]} for="custom-drug-name">
        {t("controlPanel.events.customDrugName")}
      </label>
      <input
        id="custom-drug-name"
        data-analytics-mask=""
        class={styles["textInput"]}
        type="text"
        maxLength={MAX_DRUG_NAME_LENGTH}
        autocomplete="off"
        value={draft.name()}
        aria-invalid={draft.missing()}
        aria-describedby="custom-drug-problem"
        onInput={(event) => {
          draft.setName(event.currentTarget.value);
        }}
      />
      <p id="custom-drug-problem" class={styles["problem"]} role="status">
        <Show when={draft.missing()}>{t("controlPanel.events.customDrugNameRequired")}</Show>
      </p>
      <label class={styles["fieldLabel"]} for="custom-drug-dose">
        {t("controlPanel.events.customDrugDose")}
      </label>
      <input
        id="custom-drug-dose"
        data-analytics-mask=""
        class={styles["textInput"]}
        type="text"
        maxLength={MAX_ENTRY_DOSE_TEXT_LENGTH}
        autocomplete="off"
        value={draft.dose()}
        onInput={(event) => {
          draft.setDose(event.currentTarget.value);
        }}
      />
      <Button
        variant="secondary"
        label={t("controlPanel.events.customDrugSave")}
        disabled={!props.state.canRecord()}
        onClick={draft.submit}
      />
    </form>
  );
};
