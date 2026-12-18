import type { Translator } from "@openresus/i18n";

import { FILTER_HIGH_HZ, FILTER_LOW_HZ, GAIN_MM_PER_MV, SPEED_MM_PER_S } from "./sheet-geometry.js";

import type { TwelveLeadRecord } from "./twelve-lead-types.js";

/**
 * The texts of the header line of the sheet, in order (TL-06, TL-13): title with the record
 * number, heart rate, speed, gain, filter, acquisition time, age and sex; an age or sex the
 * device defaulted carries the suffix "(default)". Nothing else.
 *
 * @param translator - The translator of the device page.
 * @param record - The record.
 * @param recordNumber - The number of the record on this page (`#n`).
 * @param heartRate - The heart rate of the window in beats per minute, or `undefined` when unknown.
 * @returns The texts, left to right.
 */
export function headerTexts(
  translator: Translator,
  record: TwelveLeadRecord,
  recordNumber: number,
  heartRate: number | undefined,
): readonly string[] {
  const { t } = translator;
  const suffix = (defaulted: boolean): string =>
    defaulted ? ` ${t("common.deviceHost.twelveLead.defaulted")}` : "";
  const sexText =
    record.sex === "male"
      ? t("common.deviceHost.twelveLead.sexMale")
      : t("common.deviceHost.twelveLead.sexFemale");
  return [
    `${t("common.deviceHost.twelveLead.title")} ${t("common.deviceHost.twelveLead.number", { n: recordNumber })}`,
    heartRate === undefined
      ? t("common.deviceHost.twelveLead.heartRateUnknown")
      : t("common.deviceHost.twelveLead.heartRate", { hr: heartRate }),
    t("common.deviceHost.twelveLead.speed", { value: SPEED_MM_PER_S }),
    t("common.deviceHost.twelveLead.gain", { value: GAIN_MM_PER_MV }),
    t("common.deviceHost.twelveLead.filter", { low: FILTER_LOW_HZ, high: FILTER_HIGH_HZ }),
    t("common.deviceHost.twelveLead.acquired", { time: record.acquiredClockText }),
    `${t("common.deviceHost.twelveLead.age", { age: record.ageYears })}${suffix(record.ageDefaulted)}`,
    `${sexText}${suffix(record.sexDefaulted)}`,
  ];
}
