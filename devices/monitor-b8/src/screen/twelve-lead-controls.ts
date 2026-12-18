import { entryOf } from "../lookup.js";
import { choiceControl } from "../menus/controls.js";
import { NO_VALUES } from "../menus/menu-definition.js";
import { SEX_CHOICES } from "../twelve-lead/twelve-lead-settings.js";

import type {
  ChoiceControl,
  ChoiceText,
  ControlDefinition,
  PanelValues,
} from "../menus/menu-definition.js";
import type { ViewKey } from "../twelve-lead/twelve-lead-keys.js";
import type { SettingsDraft } from "../twelve-lead/twelve-lead-state.js";

/** The id of the list `Gender` among the controls of the settings panel. */
export const GENDER_CONTROL = "gender";

/** The id of the spinner `Age`. */
const AGE_CONTROL = "age";

/** The place of a control that the 12-lead view puts by its own box (B8-L12-005, OQ-1488); the box overrides it. */
const OFF_GRID = { x: 0, row: 0 } as const;

/**
 * The control that draws a key of the view: a button (with a chevron where the key opens a panel or
 * a menu) or the check box `Stabilize Baseline` (B8-SCR-073, B8-SCR-075, B8-L12-009). The function of
 * the control is not used: the targets of the view carry it.
 *
 * @param key - The key.
 * @returns The control, at no place of the grid.
 */
export function controlOfKey(key: ViewKey): ControlDefinition {
  if (key.checkbox) {
    return {
      kind: "checkbox",
      id: key.id,
      ...OFF_GRID,
      enabled: key.enabled,
      labelKey: key.labelKey,
    };
  }
  return {
    kind: "button",
    id: key.id,
    ...OFF_GRID,
    enabled: key.enabled,
    labelKey: key.labelKey,
    chevron: key.chevron,
    icon: undefined,
    outcome: { kind: "notice" },
  };
}

/**
 * What the keys show besides their state: the check mark of `Stabilize Baseline` (B8-L12-022).
 *
 * @param keys - The keys of the open state.
 * @returns The panel values.
 */
export function keyValuesOf(keys: readonly ViewKey[]): PanelValues {
  return {
    ...NO_VALUES,
    numbers: new Map(
      keys.filter((key) => key.checkbox).map((key) => [key.id, key.checked ? 1 : 0]),
    ),
  };
}

const SEX_TEXT = {
  male: "device.monitorB8.twelveLead.choice.male",
  female: "device.monitorB8.twelveLead.choice.female",
} as const;

/** The rows of the list `Gender`: `Male`, `Female` (B8-L12-024). */
const SEX_ROWS: readonly ChoiceText[] = SEX_CHOICES.map((sex): ChoiceText => ({
  kind: "key",
  key: entryOf(SEX_TEXT, sex),
}));

/** The text of an unset value: `---` (B8-L12-024). */
const UNSET_CHOICE: ChoiceText = { kind: "key", key: "device.monitorB8.twelveLead.choice.unset" };

/** The list `Gender` with its two rows, for the open list (B8-L12-024). */
export const GENDER_LIST: ChoiceControl = choiceControl(
  "list",
  GENDER_CONTROL,
  OFF_GRID,
  "device.monitorB8.twelveLead.field.gender",
  SEX_ROWS,
);

/** A field of the settings panel as it is drawn: the control and the values it shows. */
export interface FieldControl {
  readonly control: ChoiceControl;
  readonly values: PanelValues;
}

/**
 * The list `Gender` as the field shows it: the sex that was chosen, or `---` while none is.
 *
 * @param draft - The values being entered.
 * @returns The control and its values.
 */
export function genderFieldOf(draft: SettingsDraft): FieldControl {
  const index = draft.sex === undefined ? -1 : SEX_CHOICES.indexOf(draft.sex);
  const chosen = SEX_ROWS.at(index);
  const shown = index < 0 || chosen === undefined ? UNSET_CHOICE : chosen;
  return { control: { ...GENDER_LIST, choices: [shown] }, values: NO_VALUES };
}

/**
 * The spinner `Age` as the field shows it: the age in years, or `---` while none is (B8-L12-024).
 *
 * @param draft - The values being entered.
 * @returns The control and its values.
 */
export function ageFieldOf(draft: SettingsDraft): FieldControl {
  const shown: ChoiceText =
    draft.ageYears === undefined ? UNSET_CHOICE : { kind: "text", text: String(draft.ageYears) };
  return {
    control: choiceControl(
      "spinner",
      AGE_CONTROL,
      OFF_GRID,
      "device.monitorB8.twelveLead.field.age",
      [shown],
    ),
    values: NO_VALUES,
  };
}
