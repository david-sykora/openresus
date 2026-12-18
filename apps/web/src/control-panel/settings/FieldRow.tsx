import { Show, createMemo, untrack } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { controlInputOf, textOf, valueOfField } from "./field-view.js";
import { FieldControl } from "./fields/FieldControl.js";
import { jsonEqual } from "./profile-path.js";
import styles from "./settings.module.css";

import type { FieldErrorKind } from "./field-errors.js";
import type { FormContext } from "./form-context.js";
import type { JsonValue } from "./json-value.js";
import type { FormField } from "./setup-form-model.js";
import type { Component } from "solid-js";

/** Props of {@link FieldRow}. */
export interface FieldRowProps {
  readonly form: FormContext;
  readonly field: FormField;
}

/** Controls that can hold `null`; the others are never probed for it. */
function mayBeNull(field: FormField): boolean {
  return field.control === "text" || field.control === "energyList";
}

/** The ids that tie a field's texts to its control. */
interface FieldIds {
  readonly control: string;
  readonly hint: string;
  readonly error: string;
}

function idsOf(field: FormField): FieldIds {
  const control = `settings-field-${field.path}`;
  return { control, hint: `${control}-hint`, error: `${control}-error` };
}

/** What changes in a row while the draft is edited. */
interface RowState {
  readonly changed: () => boolean;
  /** The field is greyed because `enabledWhen` says so. */
  readonly ruleDisabled: () => boolean;
  readonly error: () => FieldErrorKind | undefined;
  readonly describedBy: () => string | undefined;
}

function createRowState(form: FormContext, field: FormField, ids: FieldIds): RowState {
  const ruleDisabled = (): boolean => {
    const valid = form.draft.validDraft();
    return valid !== undefined && field.enabledWhen?.(valid) === false;
  };
  const error = (): FieldErrorKind | undefined => form.draft.errors().byPath.get(field.path);
  return {
    changed: () => form.draft.changed().has(field.path),
    ruleDisabled,
    error,
    describedBy: (): string | undefined => {
      const present = [
        field.hintKey !== undefined || ruleDisabled() ? ids.hint : undefined,
        error() === undefined ? undefined : ids.error,
      ].filter((item): item is string => item !== undefined);
      return present.length === 0 ? undefined : present.join(" ");
    },
  };
}

/** Props of the label, hint and error of a row. */
interface FieldTextProps {
  readonly field: FormField;
  readonly ids: FieldIds;
  readonly state: RowState;
}

const FieldText: Component<FieldTextProps> = (props) => {
  const translator = useTranslator();
  const { t } = translator;
  return (
    <div class={styles["fieldText"]}>
      <span class={styles["fieldLabel"]}>
        {textOf(translator, props.field.labelKey)}
        <Show when={props.state.changed()}>
          <span class={styles["changedMark"]}> {t("controlPanel.settings.changed")}</span>
        </Show>
      </span>
      <Show when={props.field.hintKey !== undefined || props.state.ruleDisabled()}>
        <p id={props.ids.hint} class={styles["fieldHint"]}>
          <Show when={props.field.hintKey}>{(key) => textOf(translator, key())}</Show>
          <Show when={props.state.ruleDisabled()}> {t("controlPanel.settings.disabledHint")}</Show>
        </p>
      </Show>
      <Show when={props.state.error()}>
        {(kind) => (
          <p id={props.ids.error} class={styles["fieldError"]}>
            {t(`controlPanel.settings.error.${kind()}`)}
          </p>
        )}
      </Show>
    </div>
  );
};

/**
 * One row of the generated form: the bold label with "changed", the hint, the error and the control
 * the descriptor asks for.
 */
export const FieldRow: Component<FieldRowProps> = (props) => {
  const translator = useTranslator();
  const form = untrack(() => props.form);
  const field = untrack(() => props.field);
  const ids = idsOf(field);
  const state = createRowState(form, field, ids);
  const value = createMemo(() => valueOfField(form.draft.draft(), field), undefined, {
    equals: (previous, next) => jsonEqual(previous, next),
  });
  const input = createMemo(() => {
    const valid: JsonValue = form.draft.validDraft() ?? {};
    return controlInputOf(form.model, field, {
      value: value(),
      validDraft: mayBeNull(field) ? valid : {},
      disabled: !form.canEdit() || state.ruleDisabled(),
      invalid: state.error() !== undefined,
      onChange: (next) => {
        form.draft.setValue(field.path, next);
      },
    });
  });
  return (
    <div
      class={styles["fieldRow"]}
      data-changed={state.changed()}
      data-testid={`setting-${field.path}`}
    >
      <FieldText field={field} ids={ids} state={state} />
      <div class={styles["fieldControl"]}>
        <FieldControl
          kind={field.control}
          id={ids.control}
          label={textOf(translator, field.labelKey)}
          describedBy={state.describedBy()}
          value={input().value}
          choices={input().choices}
          itemChoices={input().itemChoices}
          bounds={input().bounds}
          acceptsOff={input().acceptsOff}
          listBounds={input().listBounds}
          nullable={input().nullable}
          itemLabel={input().itemLabel}
          disabled={input().disabled}
          invalid={input().invalid}
          onChange={input().onChange}
        />
      </div>
    </div>
  );
};
