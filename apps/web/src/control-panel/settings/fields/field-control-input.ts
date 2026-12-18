import type { SchemaChoice } from "@openresus/device-sdk";
import { AppError } from "@openresus/kernel";

import type { ListBounds, NumberBounds } from "../field-schema.js";
import type { JsonValue } from "../json-value.js";

/** Machine-readable reason of a {@link SettingsError}. */
export type SettingsErrorCode = "UNKNOWN_CONTROL";

/** Error raised when the settings form cannot draw a field. Branch on {@link SettingsError.code}. */
export class SettingsError extends AppError<SettingsErrorCode> {}

/** One value a select, a segmented control or a list item can take, with its visible label. */
export interface FieldChoice {
  /** The value written to the draft. */
  readonly value: SchemaChoice;
  /** Visible label. */
  readonly label: string;
}

/** What every control of a field has. */
export interface FieldControlBase {
  /** Id of the control (or of its group). Unique in the form. */
  readonly id: string;
  /** The field label: the accessible name. */
  readonly label: string;
  /** Id of the hint element that describes the field. */
  readonly describedBy: string | undefined;
  /** The control is greyed (`enabledWhen`, or the editor cannot write). */
  readonly disabled: boolean;
  /** The field has an error. */
  readonly invalid: boolean;
}

/** Everything a control of any kind may need; each kind reads what it uses. */
export interface FieldControlInput extends FieldControlBase {
  /** The draft's value at the field's path; `undefined` when the profile lacks it. */
  readonly value: JsonValue | undefined;
  /** Choices of a select or segmented control, or the kinds a battery control offers (all when empty). */
  readonly choices: readonly FieldChoice[];
  /** Choices of the items of a list control. */
  readonly itemChoices: readonly FieldChoice[];
  /** Range and step of a number control. */
  readonly bounds: NumberBounds;
  /** Whether a number control also accepts `off`, which it shows as a switch (CC-10). */
  readonly acceptsOff: boolean;
  /** Item limits of a list control. */
  readonly listBounds: ListBounds;
  /** Whether the field accepts `null`. */
  readonly nullable: boolean;
  /** Visible label of one item of a list control, from its position and value. */
  readonly itemLabel: (position: number, value: JsonValue) => string;
  /** Called with the new value of the whole field. */
  readonly onChange: (value: JsonValue) => void;
}

/** Props of a part of a control that only needs the field's input. */
export interface FieldPartProps {
  /** The input of the whole control. */
  readonly input: FieldControlInput;
}
