import type { SchemaChoice } from "@openresus/device-sdk";

import type { FieldChoice } from "./field-control-input.js";

/** One option of a select or segmented control: the choice as text, and its label. */
export interface ChoiceOption {
  readonly value: string;
  readonly label: string;
}

/**
 * Turns choices into the options of the shared select and segmented controls.
 *
 * @param choices - The choices of a field.
 * @returns The options; a choice's value is its text.
 */
export function choiceOptions(choices: readonly FieldChoice[]): readonly ChoiceOption[] {
  return choices.map((choice) => ({ value: String(choice.value), label: choice.label }));
}

/**
 * Finds the choice a control reported.
 *
 * @param choices - The choices of a field.
 * @param text - The option value a control reported.
 * @returns The typed value (a number stays a number), or `undefined` for an unknown option.
 */
export function choiceValueOf(
  choices: readonly FieldChoice[],
  text: string,
): SchemaChoice | undefined {
  return choices.find((choice) => String(choice.value) === text)?.value;
}

/**
 * The option value for a draft value.
 *
 * @param value - The draft's value of a choice field.
 * @returns The text a control compares, or an empty text when the value is not a choice.
 */
export function choiceText(value: unknown): string {
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}
