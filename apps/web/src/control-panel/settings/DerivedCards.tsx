import { For, Show } from "solid-js";

import type { DerivedSetupShortcut, DerivedSetupValue } from "@openresus/device-sdk";

import { useTranslator } from "../../i18n/translator-context.js";
import { SegmentedControl } from "../../ui/SegmentedControl.js";
import { textOf, valueLabel } from "./field-view.js";
import { readPath } from "./profile-path.js";
import styles from "./settings.module.css";

import type { FormContext } from "./form-context.js";
import type { JsonValue } from "./json-value.js";
import type { Component } from "solid-js";

/** Props of one derived value card. */
interface DerivedCardProps {
  readonly form: FormContext;
  readonly derived: DerivedSetupValue<unknown>;
  readonly profile: JsonValue;
}

function resultLabel(
  form: FormContext,
  derived: DerivedSetupValue<unknown>,
  result: string,
): string {
  const key = form.model.labels?.derivedResult(derived.id, result);
  return key === undefined ? result : textOf(form.model.translator, key);
}

/** The inputs of the derived value with their current values: "Label = value". */
function explanation(
  form: FormContext,
  derived: DerivedSetupValue<unknown>,
  profile: JsonValue,
): string {
  const { t } = form.model.translator;
  return derived.fromPaths
    .map((path) => {
      const field = form.fields.find((candidate) => candidate.path === path);
      return t("controlPanel.settings.derived.input", {
        label: field === undefined ? path : textOf(form.model.translator, field.labelKey),
        value: valueLabel(form.model, path, readPath(profile, path)),
      });
    })
    .join(" · ");
}

const DerivedCard: Component<DerivedCardProps> = (props) => {
  const { t } = useTranslator();
  const result = (): string => props.derived.compute(props.profile);
  const shortcuts = (): readonly DerivedSetupShortcut[] => props.derived.shortcuts(props.profile);
  return (
    <section class={styles["derived"]} aria-labelledby={`derived-${props.derived.id}`}>
      <div class={styles["derivedMain"]}>
        <h3 id={`derived-${props.derived.id}`} class={styles["derivedTitle"]}>
          {textOf(props.form.model.translator, props.derived.labelKey)}
          <span class={styles["derivedNote"]}>
            {" "}
            {t("controlPanel.settings.derived.computed", { count: props.derived.fromPaths.length })}
          </span>
        </h3>
        <p class={styles["derivedValue"]}>{resultLabel(props.form, props.derived, result())}</p>
        <p class={styles["fieldHint"]}>{explanation(props.form, props.derived, props.profile)}</p>
      </div>
      <div class={styles["derivedShortcuts"]}>
        <p class={styles["fieldHint"]}>{t("controlPanel.settings.derived.shortcut")}</p>
        <SegmentedControl
          label={t("controlPanel.settings.derived.shortcutName", {
            label: textOf(props.form.model.translator, props.derived.labelKey),
          })}
          labelHidden
          value={result()}
          options={shortcuts().map((shortcut) => ({
            value: shortcut.value,
            label: resultLabel(props.form, props.derived, shortcut.value),
          }))}
          disabled={!props.form.canEdit()}
          onChange={(value) => {
            const chosen = shortcuts().find((shortcut) => shortcut.value === value);
            if (chosen !== undefined) {
              props.form.draft.applyChanges(chosen.changes);
            }
          }}
        />
      </div>
    </section>
  );
};

/** Props of {@link DerivedCards}. */
export interface DerivedCardsProps {
  readonly form: FormContext;
}

/** The derived values of the model as read-only cards with shortcuts. */
export const DerivedCards: Component<DerivedCardsProps> = (props) => {
  return (
    <Show when={props.form.draft.validDraft()}>
      {(profile) => (
        <For each={props.form.derived}>
          {(derived) => <DerivedCard form={props.form} derived={derived} profile={profile()} />}
        </For>
      )}
    </Show>
  );
};
