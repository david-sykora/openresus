import { schemaChoiceValues } from "@openresus/device-sdk";
import type { SchemaChoice, SetupLabelLookups } from "@openresus/device-sdk";
import type { TranslationKey, Translator } from "@openresus/i18n";

import { titleText } from "../../device-host/title-text.js";
import {
  acceptsNull,
  acceptsOff,
  itemChoices,
  kindsOf,
  listBounds,
  numberBounds,
} from "./field-schema.js";
import { readPath } from "./profile-path.js";

import type { FieldChoice, FieldControlInput } from "./fields/field-control-input.js";
import type { JsonValue } from "./json-value.js";
import type { FormField } from "./setup-form-model.js";
import type { ZodType } from "zod";

/** What the form knows about the model it draws. */
export interface FormModel {
  /** The setup profile schema of the model. */
  readonly schema: ZodType;
  /** Label lookups of the model; absent when it has none. */
  readonly labels: SetupLabelLookups | undefined;
  /** The translator of the page. */
  readonly translator: Translator;
}

/**
 * The text of a catalogue key.
 *
 * @param translator - The translator of the page.
 * @param key - A key that needs no parameters.
 * @returns The text.
 */
export function textOf(translator: Translator, key: TranslationKey): string {
  return titleText(translator, key);
}

/**
 * The visible label of a value of a field: the device's label for it, or the value itself when the
 * device has none (a metronome ratio, an event key it does not name).
 *
 * @param model - Schema, lookups and translator.
 * @param path - Dot path of the field.
 * @param value - A choice or an item of the field.
 * @returns The label.
 */
export function valueLabel(model: FormModel, path: string, value: JsonValue | undefined): string {
  if (typeof value !== "string" && typeof value !== "number") {
    return "";
  }
  const key = model.labels?.option(path, value);
  return key === undefined ? String(value) : textOf(model.translator, key);
}

function labelled(model: FormModel, path: string, values: readonly SchemaChoice[]): FieldChoice[] {
  return values.map((value) => ({ value, label: valueLabel(model, path, value) }));
}

/**
 * The visible label of a group: the device's name for it, or the id.
 *
 * @param model - Schema, lookups and translator.
 * @param group - A group of the descriptors.
 * @returns The label.
 */
export function groupLabel(model: FormModel, group: string): string {
  const key = model.labels?.group(group);
  return key === undefined ? group : textOf(model.translator, key);
}

/** The label of one item of a list field: "Shock 2" for an energy list, the key's label for an ordered list. */
function itemLabelOf(
  model: FormModel,
  field: FormField,
  position: number,
  value: JsonValue,
): string {
  const { t } = model.translator;
  if (field.control === "energyList") {
    return t("controlPanel.settings.list.shock", { number: String(position + 1) });
  }
  return valueLabel(model, field.path, value);
}

/** What changes while a field is edited. */
export interface FieldState {
  /** The draft's value at the field's path. */
  readonly value: JsonValue | undefined;
  /** A profile that satisfies the schema, to test `null` against. */
  readonly validDraft: JsonValue;
  readonly disabled: boolean;
  readonly invalid: boolean;
  /** Called with the new value of the field. */
  readonly onChange: (value: JsonValue) => void;
}

/** The kinds a battery field allows, as choices; none for any other control (CC-10). */
function batteryKinds(model: FormModel, field: FormField): FieldChoice[] {
  return field.control === "battery"
    ? kindsOf(model.schema, field.path).map((kind) => ({ value: kind, label: kind }))
    : [];
}

/**
 * Everything a control of a field needs: its value, choices, bounds and labels.
 *
 * @param model - Schema, lookups and translator.
 * @param field - The field descriptor.
 * @param state - The field's current state.
 * @returns The input of the control, without the id and the accessible texts, which the row adds.
 */
export function controlInputOf(
  model: FormModel,
  field: FormField,
  state: FieldState,
): Omit<FieldControlInput, "id" | "label" | "describedBy"> {
  const closed = field.control === "select" || field.control === "segmented";
  const listed = field.control === "energyList";
  return {
    value: state.value,
    choices: closed
      ? labelled(model, field.path, schemaChoiceValues(model.schema, field.path))
      : batteryKinds(model, field),
    itemChoices: listed ? labelled(model, field.path, itemChoices(model.schema, field.path)) : [],
    bounds: numberBounds(model.schema, field.path),
    acceptsOff: field.control === "number" && acceptsOff(model.schema, field.path),
    listBounds: listBounds(model.schema, field.path),
    nullable: acceptsNull(model.schema, state.validDraft, field.path),
    itemLabel: (position, value) => itemLabelOf(model, field, position, value),
    disabled: state.disabled,
    invalid: state.invalid,
    onChange: state.onChange,
  };
}

/**
 * The texts a search looks in: the translated label and hint of a field.
 *
 * @param translator - The translator of the page.
 * @param field - The field descriptor.
 * @returns The label, then the hint when there is one.
 */
export function searchTexts(translator: Translator, field: FormField): readonly string[] {
  const label = textOf(translator, field.labelKey);
  return field.hintKey === undefined ? [label] : [label, textOf(translator, field.hintKey)];
}

/**
 * The value of a field in a profile.
 *
 * @param profile - The draft.
 * @param field - The field descriptor.
 * @returns The value, or `undefined` when the profile lacks it.
 */
export function valueOfField(
  profile: JsonValue | undefined,
  field: FormField,
): JsonValue | undefined {
  return profile === undefined ? undefined : readPath(profile, field.path);
}
