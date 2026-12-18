import { parseEntryNumber } from "./parse-entry.js";
import { pressureEntryBounds } from "./unit-conversion.js";
import { bloodPressureValid, vitalEntryValid } from "./vital-math.js";

import type { PressureUnit } from "../shell/units-store.js";
import type { VitalBounds } from "./vital-math.js";

/** A single-value vital entry. */
export interface SingleEntryRequest {
  readonly kind: "single";
  readonly name: string;
  readonly value: number;
  readonly bounds: VitalBounds;
  readonly onApply: (value: number) => void;
}

/** A blood-pressure entry. The values are typed and applied in `unit`. */
export interface BloodPressureEntryRequest {
  readonly kind: "bloodPressure";
  /** The unit of the two fields (PV-10). */
  readonly unit: PressureUnit;
  readonly systolic: number;
  readonly diastolic: number;
  readonly onApply: (systolic: number, diastolic: number) => void;
}

/** Open typed-entry request. */
export type VitalEntryRequest = SingleEntryRequest | BloodPressureEntryRequest;

/** Draft fields of the entry dialog. */
export interface EntryDraftState {
  readonly draft: () => string;
  readonly draftDia: () => string;
  readonly setDraft: (value: string) => void;
  readonly setDraftDia: (value: string) => void;
  readonly setInvalid: (value: boolean) => void;
}

/** Loads the open request into the draft fields. */
export function syncEntryDraft(
  request: VitalEntryRequest | undefined,
  state: EntryDraftState,
): void {
  if (request === undefined) {
    return;
  }
  state.setInvalid(false);
  if (request.kind === "single") {
    state.setDraft(String(request.value));
    state.setDraftDia("");
    return;
  }
  state.setDraft(String(request.systolic));
  state.setDraftDia(String(request.diastolic));
}

/** Whether a typed pair lies in the bounds of the request's unit and the diastolic does not pass the systolic (PV-10). */
function pairValid(
  request: BloodPressureEntryRequest,
  systolic: number,
  diastolic: number,
): boolean {
  if (request.unit === "mmHg") {
    return bloodPressureValid(systolic, diastolic);
  }
  const bounds = pressureEntryBounds(request.unit);
  return (
    vitalEntryValid(systolic, bounds.systolic) &&
    vitalEntryValid(diastolic, bounds.diastolic) &&
    diastolic <= systolic
  );
}

/** Validates and applies the draft, or marks it invalid. */
export function tryApplyEntry(
  request: VitalEntryRequest,
  draft: string,
  draftDia: string,
  setInvalid: (value: boolean) => void,
  onClose: () => void,
): void {
  if (request.kind === "single") {
    const value = parseEntryNumber(draft);
    if (value === undefined || !vitalEntryValid(value, request.bounds)) {
      setInvalid(true);
      return;
    }
    request.onApply(value);
    onClose();
    return;
  }
  const systolic = parseEntryNumber(draft);
  const diastolic = parseEntryNumber(draftDia);
  if (
    systolic === undefined ||
    diastolic === undefined ||
    !pairValid(request, systolic, diastolic)
  ) {
    setInvalid(true);
    return;
  }
  request.onApply(systolic, diastolic);
  onClose();
}
