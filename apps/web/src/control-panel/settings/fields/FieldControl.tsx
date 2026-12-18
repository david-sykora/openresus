import { Dynamic } from "solid-js/web";

import type { SetupFieldControl } from "@openresus/device-sdk";

import { BatteryField } from "./BatteryField.js";
import { ChoiceListField } from "./ChoiceListField.js";
import { SettingsError } from "./field-control-input.js";
import { NumberField } from "./NumberField.js";
import { OrderedKeyListField } from "./OrderedKeyListField.js";
import { PinField } from "./PinField.js";
import { SegmentedField } from "./SegmentedField.js";
import { SelectField } from "./SelectField.js";
import { SiteListField } from "./SiteListField.js";
import { TextField } from "./TextField.js";
import { ToggleField } from "./ToggleField.js";

import type { FieldControlInput } from "./field-control-input.js";
import type { Component } from "solid-js";

/**
 * The component of every control kind of the device SDK. The record is exhaustive: a kind the SDK
 * adds without a component here does not compile.
 */
const CONTROLS: Readonly<Record<SetupFieldControl, Component<FieldControlInput>>> = {
  toggle: ToggleField,
  segmented: SegmentedField,
  select: SelectField,
  number: NumberField,
  text: TextField,
  pin: PinField,
  energyList: ChoiceListField,
  orderedKeyList: OrderedKeyListField,
  siteList: SiteListField,
  battery: BatteryField,
};

/**
 * The component that draws one control kind.
 *
 * @param kind - The `control` of a field descriptor.
 * @returns The component.
 * @throws SettingsError `UNKNOWN_CONTROL` for a kind the form cannot draw.
 */
export function controlComponentOf(kind: string): Component<FieldControlInput> {
  const found = new Map<string, Component<FieldControlInput>>(Object.entries(CONTROLS)).get(kind);
  if (found === undefined) {
    throw new SettingsError("UNKNOWN_CONTROL", `The settings form cannot draw a "${kind}" control`);
  }
  return found;
}

/** Props of {@link FieldControl}. */
export interface FieldControlProps extends FieldControlInput {
  /** The `control` of the field descriptor. */
  readonly kind: string;
}

/** The control of one field, chosen by the descriptor's control kind. */
export const FieldControl: Component<FieldControlProps> = (props) => {
  return <Dynamic component={controlComponentOf(props.kind)} {...props} />;
};
