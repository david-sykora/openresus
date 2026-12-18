import type { Translator } from "@openresus/i18n";

import { co2ValueText } from "./text-format.js";

import type { ChannelDisplay } from "../machine/index.js";
import type { FieldId } from "../menus/field-order.js";

function numberText(value: number | undefined): string | undefined {
  return value === undefined ? undefined : String(value);
}

/**
 * The value a parameter field shows: the HR, SpO2, PR and EtCO2 (04); `undefined` shows the
 * no-value bars (C3-SCR-032). The NIBP field shows its no-result look.
 *
 * @param field - The parameter field.
 * @param channels - What the channels show.
 * @param i18n - Translator of the session language.
 * @returns The text, or `undefined`.
 */
export function parameterValueText(
  field: FieldId,
  channels: ChannelDisplay,
  i18n: Translator,
): string | undefined {
  const { ecg, spo2, co2 } = channels;
  const texts: ReadonlyMap<FieldId, string | undefined> = new Map<FieldId, string | undefined>([
    ["parameter1", numberText(ecg.hr)],
    ["parameter2", numberText(spo2.values.spo2)],
    ["parameter3", numberText(spo2.values.pr)],
    ["parameter5", co2.value === undefined ? undefined : co2ValueText(i18n, co2.value, co2.unit)],
  ]);
  return texts.get(field);
}
