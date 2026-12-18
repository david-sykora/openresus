import type { PartialNumericVitals } from "@openresus/protocol";

import { storedPatch } from "./channel-patch.js";
import { channelScale, toDisplayValue, toStoredValue } from "./channel-units.js";
import { displayVital } from "./coalesced-vitals.js";
import { temperatureEntryBounds } from "./unit-conversion.js";

import type { PatchInputs } from "./channel-patch.js";
import type { ChannelKey } from "./channel-units.js";
import type { VitalEntryRequest } from "./vital-entry-model.js";

/**
 * The request for the exact entry of a channel (MX-44): the value now in the unit of the panel and
 * its range, and what to send when the typed value is applied. NIBP opens the entry with two
 * fields. `undefined` when the channel has no value to start from.
 *
 * @param key - The channel.
 * @param name - The name of the channel, the label of the field.
 * @param inputs - The snapshot, the held values and the units.
 * @param apply - Called with the patch of the applied value.
 */
export function entryRequestOf(
  key: ChannelKey,
  name: string,
  inputs: PatchInputs,
  apply: (patch: PartialNumericVitals) => void,
): VitalEntryRequest | undefined {
  const { vitals, targets, units } = inputs;
  if (key === "bp") {
    const systolic = displayVital(vitals.systolic, targets.systolic);
    const diastolic = displayVital(vitals.diastolic, targets.diastolic);
    if (systolic === null || diastolic === null) {
      return undefined;
    }
    return {
      kind: "bloodPressure",
      unit: units.bloodPressure,
      systolic: toDisplayValue("bp", systolic, units),
      diastolic: toDisplayValue("bp", diastolic, units),
      onApply: (nextSystolic: number, nextDiastolic: number): void => {
        apply({
          systolic: toStoredValue("bp", nextSystolic, units),
          diastolic: toStoredValue("bp", nextDiastolic, units),
        });
      },
    };
  }
  const stored = currentValue(key, inputs);
  if (stored === null) {
    return undefined;
  }
  const scale = channelScale(key, "value", units);
  return {
    kind: "single",
    name,
    value: toDisplayValue(key, stored, units),
    bounds:
      key === "temperature"
        ? temperatureEntryBounds(units.temperature)
        : { min: scale.min, max: scale.max, step: scale.step },
    onApply: (next: number): void => {
      apply(storedPatch(key, "value", toStoredValue(key, next, units), inputs));
    },
  };
}

/** The stored value the entry starts from: the held value, else the snapshot. */
function currentValue(key: ChannelKey, inputs: PatchInputs): number | null {
  const { vitals, targets } = inputs;
  switch (key) {
    case "hr":
      return displayVital(vitals.hr, targets.hr);
    case "spo2":
      return displayVital(vitals.spo2, targets.spo2);
    case "rr":
      return displayVital(vitals.rr, targets.rr);
    case "temperature":
      return displayVital(vitals.temperatureC, targets.temperatureC);
    case "etco2":
      return displayVital(vitals.etco2, targets.etco2);
    case "bp":
      return null;
    default: {
      const unexpected: never = key;
      return unexpected;
    }
  }
}
