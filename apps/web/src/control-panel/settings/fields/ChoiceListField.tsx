import { Index, Show } from "solid-js";

import { useTranslator } from "../../../i18n/translator-context.js";
import { Button } from "../../../ui/Button.js";
import { Select } from "../../../ui/Select.js";
import { choiceOptions, choiceText, choiceValueOf } from "./choice-options.js";
import styles from "./fields.module.css";
import { listItems, removeAt, replaceAt } from "./list-edit.js";

import type { JsonValue } from "../json-value.js";
import type { FieldControlInput, FieldPartProps } from "./field-control-input.js";
import type { Component } from "solid-js";

/** The value a new item starts with: the last item, or the first choice. */
function newItem(input: FieldControlInput): JsonValue | undefined {
  return listItems(input.value).at(-1) ?? input.itemChoices[0]?.value;
}

/** Props of one item of the list. */
interface ItemRowProps {
  readonly input: FieldControlInput;
  readonly index: number;
  readonly item: JsonValue;
  readonly removable: boolean;
}

const ItemRow: Component<ItemRowProps> = (props) => {
  const { t } = useTranslator();
  const label = (): string => props.input.itemLabel(props.index, props.item);
  return (
    <li class={styles["listItem"]}>
      <span class={styles["itemName"]} aria-hidden="true">
        {label()}
      </span>
      <Select
        id={`${props.input.id}-${String(props.index)}`}
        label={label()}
        labelHidden
        value={choiceText(props.item)}
        options={choiceOptions(props.input.itemChoices)}
        disabled={props.input.disabled}
        invalid={props.input.invalid}
        onChange={(text) => {
          const chosen = choiceValueOf(props.input.itemChoices, text);
          if (chosen !== undefined) {
            props.input.onChange(replaceAt(listItems(props.input.value), props.index, chosen));
          }
        }}
      />
      <Show when={props.removable}>
        <Button
          label={t("controlPanel.ui.stepper.minus")}
          accessibleName={t("controlPanel.settings.list.remove", { item: label() })}
          variant="secondary"
          disabled={props.input.disabled}
          onClick={() => {
            props.input.onChange(removeAt(listItems(props.input.value), props.index));
          }}
        />
      </Show>
    </li>
  );
};

/** What an unset list (`null`) shows: that it is not set, and a button to set it. */
const UnsetRow: Component<FieldPartProps> = (props) => {
  const { t } = useTranslator();
  return (
    <div class={styles["row"]}>
      <span class={styles["muted"]}>{t("controlPanel.settings.list.unset")}</span>
      <Button
        label={t("controlPanel.settings.list.set")}
        variant="secondary"
        disabled={props.input.disabled || props.input.itemChoices.length === 0}
        onClick={() => {
          const first = props.input.itemChoices[0]?.value;
          if (first !== undefined) {
            props.input.onChange([first]);
          }
        }}
      />
    </div>
  );
};

/**
 * A list of closed choices, such as an energy protocol. A fixed-length list (a tuple) has one
 * select per position; a variable one adds and removes items; one that accepts `null` can be unset.
 */
export const ChoiceListField: Component<FieldControlInput> = (props) => {
  const { t } = useTranslator();
  const items = (): readonly JsonValue[] => listItems(props.value);
  const fixed = (): boolean => props.listBounds.minItems === props.listBounds.maxItems;
  const canAdd = (): boolean =>
    !fixed() && items().length < props.listBounds.maxItems && newItem(props) !== undefined;
  return (
    <div
      class={styles["group"]}
      role="group"
      aria-label={props.label}
      aria-describedby={props.describedBy}
    >
      <Show when={props.value !== null} fallback={<UnsetRow input={props} />}>
        <ol class={styles["list"]}>
          <Index each={items()}>
            {(item, index) => (
              <ItemRow
                input={props}
                index={index}
                item={item()}
                removable={!fixed() && items().length > props.listBounds.minItems}
              />
            )}
          </Index>
        </ol>
        <div class={styles["row"]}>
          <Show when={canAdd()}>
            <Button
              label={t("controlPanel.settings.list.add")}
              variant="secondary"
              disabled={props.disabled}
              onClick={() => {
                const next = newItem(props);
                if (next !== undefined) {
                  props.onChange([...items(), next]);
                }
              }}
            />
          </Show>
          <Show when={props.nullable}>
            <Button
              label={t("controlPanel.settings.list.clear")}
              variant="quiet"
              disabled={props.disabled}
              onClick={() => {
                props.onChange(null);
              }}
            />
          </Show>
        </div>
      </Show>
    </div>
  );
};
