import type { PartialNumericVitals, PatientTrends, Vitals } from "@openresus/protocol";

import { toDisplayValue, toStoredValue } from "./channel-units.js";
import { displayVital, stepBaseVital } from "./coalesced-vitals.js";
import { trendForVital } from "./trends.js";
import { stepDia, stepEtco2, stepScalar, stepSys } from "./vital-actions.js";
import { DIASTOLIC_BOUNDS, SYSTOLIC_BOUNDS, steppedVital } from "./vital-math.js";

import type { Units } from "../shell/units-store.js";
import type { ChannelKey, FaderId } from "./channel-units.js";
import type { VitalTargets } from "./coalesced-vitals.js";

/** What a patch is made from: the snapshot, the values held locally, the running trends and the units. */
export interface PatchInputs {
  readonly vitals: Vitals;
  readonly targets: VitalTargets;
  readonly trends: PatientTrends | undefined;
  readonly nowMs: number;
  readonly units: Units;
}

/** What a − or + moves: the whole channel (both pressures of NIBP), or one fader. */
export type StepScope = "channel" | FaderId;

/** The direction of a − or + press. */
export type StepDelta = -1 | 1;

function trendEnd(
  inputs: PatchInputs,
  vital: "hr" | "spo2" | "rr" | "temperatureC" | "etco2" | "systolic" | "diastolic",
): number | undefined {
  return trendForVital(inputs.trends, vital, inputs.nowMs)?.to;
}

/** Both pressures one step, as far as each can move; the diastolic never passes the systolic (MX-40). */
function stepBothPressures(
  inputs: PatchInputs,
  delta: StepDelta,
): PartialNumericVitals | undefined {
  const systolic = stepBaseVital(
    inputs.vitals.systolic,
    inputs.targets.systolic,
    trendEnd(inputs, "systolic"),
  );
  const diastolic = stepBaseVital(
    inputs.vitals.diastolic,
    inputs.targets.diastolic,
    trendEnd(inputs, "diastolic"),
  );
  if (systolic === null || diastolic === null) {
    return undefined;
  }
  const nextSystolic = steppedVital(systolic, delta, SYSTOLIC_BOUNDS) ?? systolic;
  const nextDiastolic = steppedVital(diastolic, delta, DIASTOLIC_BOUNDS) ?? diastolic;
  const moved = nextSystolic !== systolic || nextDiastolic !== diastolic;
  if (!moved || nextDiastolic > nextSystolic) {
    return undefined;
  }
  return {
    ...(nextSystolic === systolic ? {} : { systolic: nextSystolic }),
    ...(nextDiastolic === diastolic ? {} : { diastolic: nextDiastolic }),
  };
}

function stepPressure(
  scope: StepScope,
  inputs: PatchInputs,
  delta: StepDelta,
): PartialNumericVitals | undefined {
  const { vitals, targets } = inputs;
  const trendSystolic = trendEnd(inputs, "systolic");
  const trendDiastolic = trendEnd(inputs, "diastolic");
  switch (scope) {
    case "systolic":
      return stepSys(vitals, targets, delta, trendSystolic, trendDiastolic);
    case "diastolic":
      return stepDia(vitals, targets, delta, trendSystolic, trendDiastolic);
    case "channel":
    case "value":
      return stepBothPressures(inputs, delta);
    default: {
      const unexpected: never = scope;
      return unexpected;
    }
  }
}

/**
 * The patch a − or + press leads to, or `undefined` when the value is at its limit or cannot be
 * stepped (MX-41): the steps are fixed (heart rate 5, SpO2 1, pressures 5 mmHg, EtCO2 1 mmHg or 0.1
 * kPa, respiratory rate 1, temperature 0.1 °C). The step starts from the held value, else the end
 * of a running trend, else the snapshot. The − and + of NIBP move both pressures; on the phone each
 * pressure line has its own pair, which moves that pressure.
 *
 * @param key - The channel.
 * @param scope - What the press moves.
 * @param delta - Down or up.
 * @param inputs - The snapshot, the held values, the trends and the units.
 */
export function stepPatch(
  key: ChannelKey,
  scope: StepScope,
  delta: StepDelta,
  inputs: PatchInputs,
): PartialNumericVitals | undefined {
  const { vitals, targets } = inputs;
  switch (key) {
    case "hr":
      return stepScalar(vitals, targets, "hr", delta, trendEnd(inputs, "hr"));
    case "spo2":
      return stepScalar(vitals, targets, "spo2", delta, trendEnd(inputs, "spo2"));
    case "rr":
      return stepScalar(vitals, targets, "rr", delta, trendEnd(inputs, "rr"));
    case "temperature":
      return stepScalar(vitals, targets, "temperatureC", delta, trendEnd(inputs, "temperatureC"));
    case "etco2":
      return stepEtco2(vitals, targets, inputs.units.etco2, delta, trendEnd(inputs, "etco2"));
    case "bp":
      return stepPressure(scope, inputs, delta);
    default: {
      const unexpected: never = key;
      return unexpected;
    }
  }
}

/**
 * The stored value of a fader value, moved by 1 when the value differs from the one shown but
 * rounds back to the stored value: a step of 0.1 kPa is smaller than the whole mmHg of the pressures
 * and of EtCO2, so a fine step would otherwise leave the fader where it was (MX-41).
 */
function storedOfFader(key: ChannelKey, shown: number, held: number | null, units: Units): number {
  const stored = toStoredValue(key, shown, units);
  if (held === null || stored !== held) {
    return stored;
  }
  return stored + Math.sign(shown - toDisplayValue(key, held, units));
}

/** The value a fader of a whole-mmHg vital stands at: the held one, else the snapshot. */
function heldOf(key: ChannelKey, id: FaderId, inputs: PatchInputs): number | null {
  const { vitals, targets } = inputs;
  if (key === "etco2") {
    return displayVital(vitals.etco2, targets.etco2);
  }
  if (key === "bp") {
    return id === "diastolic"
      ? displayVital(vitals.diastolic, targets.diastolic)
      : displayVital(vitals.systolic, targets.systolic);
  }
  return null;
}

/** The pressure patch of a dragged value: the systolic never below the diastolic and the other way round (MX-41). */
function pressurePatch(id: FaderId, stored: number, inputs: PatchInputs): PartialNumericVitals {
  const { vitals, targets } = inputs;
  if (id === "diastolic") {
    const systolic = displayVital(vitals.systolic, targets.systolic);
    return { diastolic: systolic === null ? stored : Math.min(stored, systolic) };
  }
  const diastolic = displayVital(vitals.diastolic, targets.diastolic);
  return { systolic: diastolic === null ? stored : Math.max(stored, diastolic) };
}

/**
 * The patch of a value in the stored unit (whole mmHg, °C with one decimal, whole numbers for the
 * rest). A systolic value below the held diastolic is raised to it and a diastolic above the held
 * systolic lowered to it (MX-41).
 *
 * @param key - The channel.
 * @param id - The fader; the pressure has "systolic" and "diastolic", the others "value".
 * @param stored - The value in the stored unit.
 * @param inputs - The snapshot, the held values and the units.
 */
export function storedPatch(
  key: ChannelKey,
  id: FaderId,
  stored: number,
  inputs: PatchInputs,
): PartialNumericVitals {
  switch (key) {
    case "hr":
      return { hr: stored };
    case "spo2":
      return { spo2: stored };
    case "rr":
      return { rr: stored };
    case "temperature":
      return { temperatureC: stored };
    case "etco2":
      return { etco2: stored };
    case "bp":
      return pressurePatch(id, stored, inputs);
    default: {
      const unexpected: never = key;
      return unexpected;
    }
  }
}

/**
 * The patch a fader value leads to: the value in the unit of the panel converted to the stored unit
 * (PV-10). A fine step of 0.1 kPa that rounds back to the stored mmHg moves it by 1 mmHg. A systolic
 * value below the held diastolic is raised to it and a diastolic above the held systolic lowered to
 * it (MX-41).
 *
 * @param key - The channel.
 * @param id - The fader.
 * @param shown - The value in the unit of the panel.
 * @param inputs - The snapshot, the held values and the units.
 */
export function faderPatch(
  key: ChannelKey,
  id: FaderId,
  shown: number,
  inputs: PatchInputs,
): PartialNumericVitals {
  return storedPatch(
    key,
    id,
    storedOfFader(key, shown, heldOf(key, id, inputs), inputs.units),
    inputs,
  );
}
