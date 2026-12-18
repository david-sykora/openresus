import type { TranslationKey, Translator } from "@openresus/i18n";
import type { MonitorC3SetupProfile } from "@openresus/protocol";

import { plainText } from "../plain-text.js";
import { PARAMETER_FIELD_IDS } from "./geometry.js";
import { LIMIT_OFF_TEXT, co2ValueText } from "./text-format.js";

import type { FieldId } from "../menus/field-order.js";
import type { Co2Unit } from "../monitoring/co2.js";

/** The colour token of a parameter (C3-SCR-076): the HR field is `ecg`, SpO2 and PR are `spo2`. */
export type ParameterToken = "ecg" | "spo2" | "nibp" | "co2";

/** The look of the value area: the SpO2 field has the pulse bar, the NIBP field two numbers. */
export type ParameterKind = "plain" | "spo2" | "nibp";

/** The limits printed in a field, upper above lower (C3-SCR-021, C3-ALM-003). */
export interface PrintedLimits {
  readonly upper: string;
  readonly lower: string;
}

/** What one parameter field of the fixed view prints: label, unit and limits as texts. */
export interface ParameterView {
  readonly field: FieldId;
  readonly label: string;
  readonly unit: string;
  readonly token: ParameterToken;
  readonly kind: ParameterKind;
  /** `undefined` for the NIBP field, which has no limits column (C3-ALM-003). */
  readonly limits: PrintedLimits | undefined;
}

/** A limit of the profile: a number, or `off` (C3-SCR-032). */
type LimitValue = number | "off";

/** The limits of the profile for one parameter and how they are printed. */
interface LimitPair {
  readonly low: LimitValue;
  readonly high: LimitValue;
}

/** The fixed part of a field: its position, label, unit and colour (C3-SCR-076). */
interface ParameterSpec {
  readonly labelKey: TranslationKey;
  readonly unitKey: TranslationKey;
  readonly token: ParameterToken;
  readonly kind: ParameterKind;
}

const SPECS: readonly ParameterSpec[] = [
  {
    labelKey: "device.monitorC3.field.hr",
    unitKey: "device.monitorC3.unit.perMin",
    token: "ecg",
    kind: "plain",
  },
  {
    labelKey: "device.monitorC3.field.spo2",
    unitKey: "device.monitorC3.unit.percent",
    token: "spo2",
    kind: "spo2",
  },
  {
    labelKey: "device.monitorC3.field.pr",
    unitKey: "device.monitorC3.unit.perMin",
    token: "spo2",
    kind: "plain",
  },
  {
    labelKey: "device.monitorC3.field.nibp",
    unitKey: "device.monitorC3.unit.mmHg",
    token: "nibp",
    kind: "nibp",
  },
  {
    labelKey: "device.monitorC3.field.co2",
    unitKey: "device.monitorC3.unit.mmHg",
    token: "co2",
    kind: "plain",
  },
];

function limitText(limit: LimitValue): string {
  return limit === "off" ? LIMIT_OFF_TEXT : String(limit);
}

function printed(pair: LimitPair): PrintedLimits {
  return { upper: limitText(pair.high), lower: limitText(pair.low) };
}

function co2Limit(i18n: Translator, limit: LimitValue, unit: Co2Unit): string {
  return limit === "off" ? LIMIT_OFF_TEXT : co2ValueText(i18n, limit, unit);
}

/**
 * The limits printed in the fields, from the setup profile at the switch-on (C3-ALM-003): HR,
 * SpO2, PR and CO2 (CO2 in the unit of the field, kPa with one decimal, C3-SET-139); the NIBP
 * field has none.
 */
function printedLimits(
  setup: MonitorC3SetupProfile,
  co2Unit: Co2Unit,
  i18n: Translator,
): readonly (PrintedLimits | undefined)[] {
  const { alarms } = setup;
  const { co2LimitsMmHg: co2Pair } = alarms;
  return [
    printed(alarms.hrLimitsPerMin),
    printed(alarms.spo2LimitsPercent),
    printed(alarms.prLimitsPerMin),
    undefined,
    {
      upper: co2Limit(i18n, co2Pair.high, co2Unit),
      lower: co2Limit(i18n, co2Pair.low, co2Unit),
    },
  ];
}

/**
 * The five parameter fields of the fixed monitoring view with the texts they print (C3-SCR-075,
 * C3-SCR-076): label, unit, colour and the limits of the setup profile. The CO2 unit is the unit
 * of the CO2 field, set by `co2.unit` at the switch-on and by the context menu (C3-CO2-008).
 *
 * @param setup - The setup profile in force.
 * @param co2Unit - The unit of the CO2 field.
 * @param i18n - Translator of the session language.
 * @returns The fields from left to right.
 */
export function parameterViews(
  setup: MonitorC3SetupProfile,
  co2Unit: Co2Unit,
  i18n: Translator,
): readonly ParameterView[] {
  const limits = printedLimits(setup, co2Unit, i18n);
  return SPECS.map((spec, index): ParameterView => ({
    field: PARAMETER_FIELD_IDS.at(index) ?? "parameter1",
    label: plainText(i18n, spec.labelKey),
    unit:
      spec.token === "co2" && co2Unit === "kPa"
        ? plainText(i18n, "device.monitorC3.unit.kPa")
        : plainText(i18n, spec.unitKey),
    token: spec.token,
    kind: spec.kind,
    limits: limits.at(index),
  }));
}
