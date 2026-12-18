import { Index, Show, createSignal } from "solid-js";
import { z } from "zod";

import { useTranslator } from "../../../i18n/translator-context.js";
import { Button } from "../../../ui/Button.js";
import styles from "./fields.module.css";
import { listItems, removeAt, replaceAt } from "./list-edit.js";

import type { FieldControlInput, FieldPartProps } from "./field-control-input.js";
import type { Component } from "solid-js";

/** An entry with a name, such as a destination of MonitorC3 (`{ name, kind }`, C3-SET-157). */
const NamedItemSchema = z.looseObject({ name: z.string() });

/** The text of a list item: the item itself, or the `name` of an entry with a name. */
function itemText(item: unknown): readonly string[] {
  if (typeof item === "string") {
    return [item];
  }
  const named = NamedItemSchema.safeParse(item);
  return named.success ? [named.data.name] : [];
}

/**
 * The sites of the value: its text items, and the names of its entries with a name. A list of
 * entries is shown by name and cannot be edited here: the field of such a list is disabled
 * (C3-SET-156), and a change would replace the entries by their names.
 */
function sitesOf(input: FieldControlInput): readonly string[] {
  return listItems(input.value).flatMap(itemText);
}

/** Props of one site of the list. */
interface SiteRowProps {
  readonly input: FieldControlInput;
  readonly index: number;
  readonly site: string;
}

const SiteRow: Component<SiteRowProps> = (props) => {
  const { t } = useTranslator();
  return (
    <li class={styles["listItem"]}>
      <input
        type="text"
        class={styles["textInput"]}
        data-analytics-mask=""
        aria-label={t("controlPanel.settings.list.item", { number: String(props.index + 1) })}
        aria-invalid={props.input.invalid}
        disabled={props.input.disabled}
        value={props.site}
        onInput={(event) => {
          props.input.onChange(
            replaceAt(sitesOf(props.input), props.index, event.currentTarget.value),
          );
        }}
      />
      <Button
        label={t("controlPanel.ui.stepper.minus")}
        accessibleName={t("controlPanel.settings.list.remove", { item: props.site })}
        variant="secondary"
        disabled={props.input.disabled}
        onClick={() => {
          props.input.onChange(removeAt(sitesOf(props.input), props.index));
        }}
      />
    </li>
  );
};

/** The entry that adds a site. */
const AddSite: Component<FieldPartProps> = (props) => {
  const { t } = useTranslator();
  const [added, setAdded] = createSignal("");
  const canAdd = (): boolean =>
    added().trim() !== "" &&
    sitesOf(props.input).length < props.input.listBounds.maxItems &&
    !props.input.disabled;
  const add = (): void => {
    if (canAdd()) {
      props.input.onChange([...sitesOf(props.input), added().trim()]);
      setAdded("");
    }
  };
  return (
    <div class={styles["row"]}>
      <input
        type="text"
        class={styles["textInput"]}
        data-analytics-mask=""
        aria-label={t("controlPanel.settings.list.siteName")}
        disabled={props.input.disabled}
        value={added()}
        onInput={(event) => {
          setAdded(event.currentTarget.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            add();
          }
        }}
      />
      <Button
        label={t("controlPanel.settings.list.siteAdd")}
        variant="secondary"
        disabled={!canAdd()}
        onClick={add}
      />
    </div>
  );
};

/** A list of free texts, such as the receiving stations: edit, remove, add. */
export const SiteListField: Component<FieldControlInput> = (props) => {
  const { t } = useTranslator();
  return (
    <div
      class={styles["group"]}
      role="group"
      aria-label={props.label}
      aria-describedby={props.describedBy}
    >
      <ul class={styles["list"]}>
        <Index
          each={sitesOf(props)}
          fallback={<li class={styles["muted"]}>{t("controlPanel.settings.list.noSites")}</li>}
        >
          {(site, index) => <SiteRow input={props} index={index} site={site()} />}
        </Index>
      </ul>
      <Show when={!props.disabled}>
        <AddSite input={props} />
      </Show>
    </div>
  );
};
