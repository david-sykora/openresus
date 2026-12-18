import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { limitSettingOf, withLimitSetting, withPriority } from "../alarm/alarm-settings.js";
import { setLimit } from "../alarm/limit-editing.js";
import {
  LIMIT_FIELDS,
  limitAtIndex,
  limitText,
  rangeOf,
  spinnerIndexOf,
  valuesOfRange,
} from "../alarm/limit-ranges.js";
import { entryOf } from "../lookup.js";
import { PRIORITY_ROWS } from "./alarm-priority-rows.js";
import { choiceControl } from "./controls.js";
import { placed } from "./display-controls.js";
import { changed, indexIn } from "./menu-values.js";

import type { LimitField } from "../alarm/alarm-settings.js";
import type { LimitSide } from "../alarm/limit-ranges.js";
import type { Place } from "./controls.js";
import type {
  ChoiceControl,
  ChoiceText,
  ControlSize,
  MenuDefinition,
  MenuScene,
  ValueChange,
  ValueOutcome,
} from "./menu-definition.js";
import type { NumberEntries } from "./menu-values.js";

/**
 * The controls that edit the alarm settings in force, shared by every place that shows them
 * (B8-ALM-188): the ids, the spinner and drop-down lists, the values they show and the application of
 * a value that was set (B8-ALM-165 to B8-ALM-172, B8-ALM-180 to B8-ALM-186). Every limit goes through
 * `setLimit`, so the rules of B8-ALM-186 and B8-ALM-187 hold in every place.
 */

/** The id of the spinner of one limit: `hr.high`, `spo2.low`. */
export function limitControlId(field: LimitField, side: LimitSide): string {
  return `${field}.${side}`;
}

/** The id of the `Alarm on` check box of a table row. */
export function alarmOnId(field: LimitField): string {
  return `${field}.on`;
}

/** The id of the `Alarm On`/`Alarm Off` drop-down list of a column. */
export function alarmListId(field: LimitField): string {
  return `${field}.alarm`;
}

/** The id of the `Alarm On`/`Alarm Off` drop-down list of `Apnea (CO2)` (B8-ALM-184). */
export const APNEA_LIST_ID = "apneaCo2.alarm";

/** The id of a row of `Alarm Priorities`. */
export function priorityControlId(field: string): string {
  return `priority.${field}`;
}

/** The ids of the volume spinners and of the `Alarm Light %` spinner (B8-ALM-169). */
export const VOLUME_HIGH_MEDIUM_ID = "volumeHighMedium";
export const VOLUME_LOW_ID = "volumeLow";
export const LIGHT_ID = "lightPercent";

/** The volume steps 1 to 10 (B8-ALM-170) and the light steps 10 to 100 (B8-ALM-171). */
export const VOLUME_STEPS: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
export const LIGHT_STEPS: readonly number[] = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

/** The text of a limit that is off (the word of the windows, B8-SCR-039). */
const OFF_CHOICE: ChoiceText = { kind: "key", key: "device.monitorB8.screen.limitOff" };

function choicesOf(field: LimitField, side: LimitSide): readonly ChoiceText[] {
  const range = rangeOf(field);
  const numbers: readonly ChoiceText[] = valuesOfRange(range).map((value) => ({
    kind: "text",
    text: limitText(range, value, ""),
  }));
  return side === "high" ? [...numbers, OFF_CHOICE] : [OFF_CHOICE, ...numbers];
}

/** The list of every spinner, built once: a high limit lists its values and `OFF` last, a low limit `OFF` first (B8-ALM-186, OQ-1229). */
const LIMIT_CHOICES: ReadonlyMap<string, readonly ChoiceText[]> = new Map(
  LIMIT_FIELDS.flatMap((field) =>
    (["high", "low"] as const).map((side): readonly [string, readonly ChoiceText[]] => [
      limitControlId(field, side),
      choicesOf(field, side),
    ]),
  ),
);

/** What a limit spinner has besides its alarm and side. */
export interface LimitSpinnerOptions {
  readonly enabled: boolean;
  readonly size?: ControlSize;
  readonly rowId?: string;
}

/**
 * The spinner of one limit of an alarm (B8-ALM-181 to B8-ALM-186).
 *
 * @param field - The parameter alarm.
 * @param side - The high or the low limit.
 * @param place - Column and row.
 * @param options - Whether it takes input (an alarm that is off greys it), its size and table row.
 * @returns The spinner.
 */
export function limitSpinner(
  field: LimitField,
  side: LimitSide,
  place: Place,
  options: LimitSpinnerOptions,
): ChoiceControl {
  const id = limitControlId(field, side);
  const spinner = choiceControl("spinner", id, place, undefined, LIMIT_CHOICES.get(id) ?? [], {
    enabled: options.enabled,
  });
  return placed(spinner, options.size, options.rowId);
}

/** The values of the spinners, check boxes and lists of the alarm settings (B8-ALM-188): every place reads the same settings. */
export function alarmEntries(settings: MonitorB8SetupProfile, scene: MenuScene): NumberEntries {
  const { alarms } = settings;
  const limits = LIMIT_FIELDS.flatMap((field): NumberEntries => {
    const limit = limitSettingOf(settings, field);
    const range = rangeOf(field);
    return [
      [limitControlId(field, "high"), spinnerIndexOf(range, "high", limit.high)],
      [limitControlId(field, "low"), spinnerIndexOf(range, "low", limit.low)],
      [alarmOnId(field), limit.enabled ? 1 : 0],
      [alarmListId(field), limit.enabled ? 0 : 1],
    ];
  });
  const priorities = PRIORITY_ROWS.map((row): readonly [string, number] => [
    priorityControlId(row.field),
    indexIn(row.allowed, entryOf(alarms.priority, row.field)),
  ]);
  return [
    ...limits,
    ...priorities,
    [APNEA_LIST_ID, scene.apneaAlarmOn ? 0 : 1],
    [VOLUME_HIGH_MEDIUM_ID, indexIn(VOLUME_STEPS, alarms.volumeHighMedium)],
    [VOLUME_LOW_ID, indexIn(VOLUME_STEPS, alarms.volumeLow)],
    [LIGHT_ID, indexIn(LIGHT_STEPS, alarms.lightPercent)],
  ];
}

/** What a control id of the limit controls stands for. */
interface LimitControlRef {
  readonly field: LimitField;
  readonly part: LimitSide | "on" | "alarm";
}

const LIMIT_PARTS = ["high", "low", "on", "alarm"] as const;

const LIMIT_REFS: ReadonlyMap<string, LimitControlRef> = new Map(
  LIMIT_FIELDS.flatMap((field) =>
    LIMIT_PARTS.map((part): readonly [string, LimitControlRef] => [
      `${field}.${part}`,
      { field, part },
    ]),
  ),
);

function applyLimitControl(
  settings: MonitorB8SetupProfile,
  ref: LimitControlRef,
  value: number,
): ValueOutcome {
  switch (ref.part) {
    case "high":
    case "low": {
      const limit = limitAtIndex(rangeOf(ref.field), ref.part, value);
      return changed(
        limit === undefined ? settings : setLimit(settings, ref.field, ref.part, limit),
      );
    }
    case "on":
      return changed(withLimitSetting(settings, ref.field, { enabled: value === 1 }));
    case "alarm":
      return changed(withLimitSetting(settings, ref.field, { enabled: value === 0 }));
  }
}

/** The volume or light value of a step list, `undefined` for an index outside it. */
function stepAt(steps: readonly number[], index: number): number | undefined {
  return steps.at(index);
}

function applyAudibleVisual(
  settings: MonitorB8SetupProfile,
  change: ValueChange,
): ValueOutcome | undefined {
  const { alarms } = settings;
  switch (change.control) {
    case VOLUME_HIGH_MEDIUM_ID: {
      const volume = stepAt(VOLUME_STEPS, change.value);
      return volume === undefined
        ? undefined
        : {
            ...changed({ ...settings, alarms: { ...alarms, volumeHighMedium: volume } }),
            alarmPreview: { preview: "alarmHighMedium", volume },
          };
    }
    case VOLUME_LOW_ID: {
      const volume = stepAt(VOLUME_STEPS, change.value);
      return volume === undefined
        ? undefined
        : {
            ...changed({ ...settings, alarms: { ...alarms, volumeLow: volume } }),
            alarmPreview: { preview: "alarmLow", volume },
          };
    }
    case LIGHT_ID: {
      const lightPercent = stepAt(LIGHT_STEPS, change.value);
      return lightPercent === undefined
        ? undefined
        : changed({ ...settings, alarms: { ...alarms, lightPercent } });
    }
    default:
      return undefined;
  }
}

function applyPriority(
  settings: MonitorB8SetupProfile,
  change: ValueChange,
): ValueOutcome | undefined {
  const row = PRIORITY_ROWS.find((entry) => priorityControlId(entry.field) === change.control);
  const priority = row?.allowed.at(change.value);
  return row === undefined || priority === undefined
    ? undefined
    : changed(withPriority(settings, row.field, priority));
}

/**
 * Applies a value that was set in one of the alarm controls (B8-ALM-168, B8-ALM-170 to B8-ALM-172,
 * B8-ALM-181 to B8-ALM-186): a limit through the rules of limit editing, the on/off state, a
 * priority, a volume (with its preview) or the alarm light. `Apnea (CO2)` is not a setting of the
 * profile, so its outcome carries the new state (OQ-1477).
 *
 * @param settings - The settings in force.
 * @param change - The value that was set.
 * @returns The outcome, or `undefined` for a control that is not an alarm control.
 */
export function applyAlarmChange(
  settings: MonitorB8SetupProfile,
  change: ValueChange,
): ValueOutcome | undefined {
  if (change.control === APNEA_LIST_ID) {
    return { ...changed(settings), apneaAlarm: change.value === 0 };
  }
  const ref = LIMIT_REFS.get(change.control);
  if (ref !== undefined) {
    return applyLimitControl(settings, ref, change.value);
  }
  return applyAudibleVisual(settings, change) ?? applyPriority(settings, change);
}

/**
 * A menu's value reader with the values of the alarm controls added, so that the alarm tab of a
 * parameter menu shows what every other place shows (B8-ALM-188).
 *
 * @param base - The values of the menu without its alarm tab.
 * @returns The reader for the menu.
 */
export function withAlarmValues(base: ValuesOf): ValuesOf {
  return (settings, scene) => {
    const values = base(settings, scene);
    return { ...values, numbers: new Map([...values.numbers, ...alarmEntries(settings, scene)]) };
  };
}

/**
 * A menu's application of a value, with the alarm controls first (B8-ALM-181 to B8-ALM-186).
 *
 * @param base - The application of the menu without its alarm tab.
 * @returns The application for the menu.
 */
export function withAlarmApply(base: ApplyValue): ApplyValue {
  return (settings, change, scene) =>
    applyAlarmChange(settings, change) ?? base(settings, change, scene);
}

/** The value reader of a menu. */
export type ValuesOf = NonNullable<MenuDefinition["valuesOf"]>;

/** The application of a value of a menu. */
export type ApplyValue = NonNullable<MenuDefinition["apply"]>;
