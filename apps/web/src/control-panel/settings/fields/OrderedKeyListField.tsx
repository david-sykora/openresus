import { Index } from "solid-js";

import { useTranslator } from "../../../i18n/translator-context.js";
import { Button } from "../../../ui/Button.js";
import styles from "./fields.module.css";
import { listItems, moveItem } from "./list-edit.js";

import type { JsonValue } from "../json-value.js";
import type { FieldControlInput } from "./field-control-input.js";
import type { Component } from "solid-js";

/**
 * A list whose items only change order, such as the event list: each item moves up or down by one
 * place. The set of items is fixed by the profile.
 */
export const OrderedKeyListField: Component<FieldControlInput> = (props) => {
  const { t } = useTranslator();
  const items = (): readonly JsonValue[] => listItems(props.value);
  return (
    <ol class={styles["list"]} aria-label={props.label} aria-describedby={props.describedBy}>
      <Index each={items()}>
        {(item, index) => (
          <li class={styles["listItem"]}>
            <span class={styles["itemName"]}>{props.itemLabel(index, item())}</span>
            <Button
              label={t("controlPanel.settings.list.upGlyph")}
              accessibleName={t("controlPanel.settings.list.moveUp", {
                item: props.itemLabel(index, item()),
              })}
              variant="secondary"
              disabled={props.disabled || index === 0}
              onClick={() => {
                props.onChange(moveItem(items(), index, -1));
              }}
            />
            <Button
              label={t("controlPanel.settings.list.downGlyph")}
              accessibleName={t("controlPanel.settings.list.moveDown", {
                item: props.itemLabel(index, item()),
              })}
              variant="secondary"
              disabled={props.disabled || index === items().length - 1}
              onClick={() => {
                props.onChange(moveItem(items(), index, 1));
              }}
            />
          </li>
        )}
      </Index>
    </ol>
  );
};
