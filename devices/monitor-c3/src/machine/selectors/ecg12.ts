import type { TranslationKey } from "@openresus/i18n";

import { ECG12_DESTINATION_ROWS, isPreview } from "../../ecg12/index.js";
import { softkeyLineOf } from "./softkeys.js";

import type {
  Ecg12Destination,
  Ecg12Gain,
  Ecg12LowPassHz,
  Ecg12Phase,
  Ecg12Row,
  Ecg12State,
} from "../../ecg12/index.js";
import type { SoftkeyLabel } from "../../menus/softkey-label.js";
import type { MachineSnapshot } from "../snapshot.js";

/** A value of the patient dialog shown as a catalogue text (`Male`, `Female`, `---`). */
export interface Ecg12TextValue {
  readonly kind: "text";
  readonly textKey: TranslationKey;
}

/** The age of the patient dialog shown as a number (C3-L12-027). */
export interface Ecg12NumberValue {
  readonly kind: "number";
  readonly years: number;
}

/** One row of the patient dialog (C3-L12-027). */
export interface Ecg12DialogRowDisplay {
  readonly id: Ecg12Row;
  /** The label of the row: `Sex` or `Age`. */
  readonly labelKey: TranslationKey;
  readonly value: Ecg12TextValue | Ecg12NumberValue;
  /** The row is highlighted (`patientData.select`, and the row in editing). */
  readonly highlighted: boolean;
  /** The row is in editing (`menuEdit`, C3-SCR-069). */
  readonly editing: boolean;
}

/** The patient dialog (C3-L12-027): its title and its two rows. */
export interface Ecg12DialogDisplay {
  readonly titleKey: TranslationKey;
  readonly rows: readonly Ecg12DialogRowDisplay[];
}

/** One row of the destination dialog (C3-TX-004). */
export interface Ecg12DestinationRowDisplay {
  readonly name: string;
  readonly kindKey: TranslationKey;
  readonly highlighted: boolean;
}

/** The destination dialog (C3-TX-003): the title, the header texts and the visible rows. */
export interface Ecg12DestinationDisplay {
  readonly titleKey: TranslationKey;
  readonly nameKey: TranslationKey;
  readonly typeKey: TranslationKey;
  readonly rows: readonly Ecg12DestinationRowDisplay[];
}

/** What the screen draws of the diagnostic ECG (10). */
export interface Ecg12Display {
  /** The state of the region; `closed` while no 12-lead ECG is open. */
  readonly state: Ecg12Phase;
  readonly open: boolean;
  readonly gain: Ecg12Gain;
  readonly lowPassHz: Ecg12LowPassHz;
  /** Clock time at which the preview opened or restarted; the grid clears from it (C3-L12-020). */
  readonly previewStartMs: number | undefined;
  /** Milliseconds since the preview opened or restarted, in the preview states only. */
  readonly previewElapsedMs: number | undefined;
  /** Session time at which the saved window starts, from `Start` until `Cont.` or the close (C3-L12-026). */
  readonly windowStartMs: number | undefined;
  /** The centre text of band line 1: `Preview...`, `Ready for D-ECG`, `D-ECG measured` or none (C3-L12-015). */
  readonly centreTextKey: TranslationKey | undefined;
  /** The patient dialog; `undefined` outside `patientData.*`. */
  readonly dialog: Ecg12DialogDisplay | undefined;
  /** The destination dialog of `Send`; `undefined` in every other state (C3-TX-003). */
  readonly destinations: Ecg12DestinationDisplay | undefined;
  /** The seven labels of the softkey line now: those of the 12-lead ECG, or a prompt's while one covers them (order 9). */
  readonly softkeys: readonly SoftkeyLabel[];
}

const CENTRE_TEXTS: Readonly<Partial<Record<Ecg12Phase, TranslationKey>>> = {
  "preview.filling": "device.monitorC3.msg.ecg12Preview",
  "preview.ready": "device.monitorC3.msg.ecg12Ready",
  measured: "device.monitorC3.msg.ecg12Measured",
  "destination.select": "device.monitorC3.msg.ecg12Measured",
};

function kindKeyOf(kind: Ecg12Destination["kind"]): TranslationKey {
  switch (kind) {
    case "fax":
      return "device.monitorC3.msg.ecg12KindFax";
    case "server":
      return "device.monitorC3.msg.ecg12KindServer";
    case "serverAuto":
      return "device.monitorC3.msg.ecg12KindServerAuto";
    case "email":
      return "device.monitorC3.msg.ecg12KindEmail";
  }
}

const UNSET: Ecg12TextValue = { kind: "text", textKey: "device.monitorC3.msg.ecg12Unset" };

/** The value of the `Sex` row. */
function sexValue(sex: Ecg12State["sex"]): Ecg12TextValue {
  if (sex === undefined) {
    return UNSET;
  }
  return {
    kind: "text",
    textKey: sex === "male" ? "device.monitorC3.msg.ecg12Male" : "device.monitorC3.msg.ecg12Female",
  };
}

/** The value of the `Age` row. */
function ageValue(age: Ecg12State["age"]): Ecg12TextValue | Ecg12NumberValue {
  return age === undefined ? UNSET : { kind: "number", years: age };
}

function dialogOf(ecg12: Ecg12State): Ecg12DialogDisplay | undefined {
  if (ecg12.phase !== "patientData.select" && ecg12.phase !== "patientData.edit") {
    return undefined;
  }
  const editing = ecg12.phase === "patientData.edit";
  return {
    titleKey: "device.monitorC3.msg.ecg12PatientTitle",
    rows: [
      {
        id: "sex",
        labelKey: "device.monitorC3.msg.ecg12Sex",
        value: sexValue(ecg12.sex),
        highlighted: ecg12.dialogRow === "sex",
        editing: editing && ecg12.dialogRow === "sex",
      },
      {
        id: "age",
        labelKey: "device.monitorC3.msg.ecg12Age",
        value: ageValue(ecg12.age),
        highlighted: ecg12.dialogRow === "age",
        editing: editing && ecg12.dialogRow === "age",
      },
    ],
  };
}

/** The destination dialog while `destination.select`, else `undefined` (C3-TX-003, C3-TX-004). */
function destinationsOf(
  ecg12: Ecg12State,
  destinations: readonly Ecg12Destination[],
): Ecg12DestinationDisplay | undefined {
  if (ecg12.phase !== "destination.select") {
    return undefined;
  }
  return {
    titleKey: "device.monitorC3.msg.ecg12DestinationTitle",
    nameKey: "device.monitorC3.msg.ecg12DestinationName",
    typeKey: "device.monitorC3.msg.ecg12DestinationType",
    rows: destinations
      .slice(ecg12.destTop, ecg12.destTop + ECG12_DESTINATION_ROWS)
      .map((destination, index) => ({
        name: destination.name,
        kindKey: kindKeyOf(destination.kind),
        highlighted: ecg12.destTop + index === ecg12.destRow,
      })),
  };
}

/**
 * What the screen needs of the diagnostic ECG as a function of the machine state and the clock:
 * the state, the gain, the low pass, the times the grid is drawn from, the centre text of the band,
 * the rows of the patient dialog and the labels of the softkey line (C3-L12-015, C3-L12-016,
 * C3-L12-035, C3-L12-054).
 *
 * @param snapshot - The state of the machine.
 * @param nowMs - The clock time now in milliseconds.
 * @returns The display.
 */
export function ecg12DisplayOf(snapshot: MachineSnapshot, nowMs: number): Ecg12Display {
  const { ecg12 } = snapshot.context;
  const { previewStartMs } = ecg12;
  return {
    state: ecg12.phase,
    open: ecg12.phase !== "closed",
    gain: ecg12.gain,
    lowPassHz: ecg12.lowPassHz,
    previewStartMs,
    previewElapsedMs:
      isPreview(ecg12.phase) && previewStartMs !== undefined
        ? Math.max(0, nowMs - previewStartMs)
        : undefined,
    windowStartMs: ecg12.windowStartMs,
    centreTextKey: CENTRE_TEXTS[ecg12.phase],
    dialog: dialogOf(ecg12),
    destinations: destinationsOf(ecg12, snapshot.context.setup.telemetry.destinations),
    softkeys: softkeyLineOf(snapshot).labels,
  };
}
