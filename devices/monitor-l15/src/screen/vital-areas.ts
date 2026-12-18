import type { TranslationKey } from "@openresus/i18n";
import type { PatientSnapshot } from "@openresus/protocol";

import { ADVISORY_BLINK_MS } from "../monitoring/index.js";
import { boxParameter, co2Values, spo2Box, spo2Measuring, spo2Shown } from "./monitoring-values.js";
import { areaHeight } from "./vital-layout.js";
import {
  blank,
  dashes,
  etco2Value,
  heartRateValue,
  pulseBarFill,
  temperatureValue,
  text,
} from "./vital-rules.js";

import type { MonitoringView, NibpView, RestorableSettings } from "../machine/index.js";
import type { SetupProfile } from "../setup-profile.js";
import type { Spo2Box, Spo2Parameter } from "./monitoring-values.js";
import type { ValueState } from "./vital-rules.js";

/**
 * What the vital column shows (L15-SCR-019, L15-SCR-030 to L15-SCR-036,
 * L15-SCR-080 to L15-SCR-087), worked out from the patient, the setup and the
 * machine state; and where the visible areas stand (dynamic stacking, OQ-173).
 */

/** A header label: a text of the catalogue. */
export interface HeaderLabel {
  readonly kind: "key";
  readonly key: TranslationKey;
}

/** Fields every area has. */
export interface AreaBase {
  readonly header: HeaderLabel;
  /** Catalogue key of the unit shown right in the header; `undefined` for none. */
  readonly unit: TranslationKey | undefined;
  /** The area uses the colour of its waveform (L15-SCR-031); otherwise it is grey. */
  readonly coloured: boolean;
}

export interface HrArea extends AreaBase {
  readonly id: "hr";
  readonly value: ValueState;
}

export interface Spo2Area extends AreaBase {
  readonly id: "spo2";
  readonly value: ValueState;
  /** Fill of the pulse strength bar, 0 to 1. */
  readonly pulseFill: number;
  /** The parameter the number is: SpO2, or COHb or MetHb in a box. */
  readonly parameter: Spo2Parameter;
  readonly box: Spo2Box;
  /** The number of an advisory is drawn dark; it toggles with white at 1 Hz (L15-SPO-009). */
  readonly numberDark: boolean;
}

export interface Co2Area extends AreaBase {
  readonly id: "co2";
  readonly value: ValueState;
  /** The RR as text, or `--` without a rate; the view adds the `RR` suffix. */
  readonly rr: string;
}

export interface TempArea extends AreaBase {
  readonly id: "temp";
  readonly value: ValueState;
}

export interface NibpArea extends AreaBase {
  readonly id: "nibp";
  readonly systolic: ValueState;
  readonly diastolic: ValueState;
  readonly mean: ValueState;
  /** The `MM:SS` countdown of an interval; `undefined` for none. */
  readonly countdown: string | undefined;
}

export type { Spo2Box, Spo2Parameter } from "./monitoring-values.js";

/** One vital area. */
export type VitalArea = HrArea | Spo2Area | Co2Area | TempArea | NibpArea;

/** What the areas are worked out from. */
export interface VitalInputs {
  readonly patient: PatientSnapshot | undefined;
  readonly setup: SetupProfile;
  readonly settings: RestorableSettings;
  /** SpO2 values show: the module is ready after power on (L15-PWR-008). */
  readonly spo2Ready: boolean;
  /** What the ecg, spo2 and co2 regions say (L15-ECG-013, L15-SPO-005, L15-CO2-002). */
  readonly monitoring: MonitoringView;
  /** Session clock time in milliseconds; the aging of the CO2 values and the advisory blink read it. */
  readonly nowMs: number;
  /** What the nibp region says; `undefined` before a machine exists (dashes). */
  readonly nibp: NibpView | undefined;
}

/** A visible area and its place in the column. */
export interface PlacedArea {
  readonly area: VitalArea;
  readonly top: number;
  readonly height: number;
}

const HEADER = {
  hr: { kind: "key", key: "device.monitorL15.screen.header.hr" },
  prSpo2: { kind: "key", key: "device.monitorL15.screen.header.prSpo2" },
  cohb: { kind: "key", key: "device.monitorL15.menu.spo2.value.cohb" },
  methb: { kind: "key", key: "device.monitorL15.menu.spo2.value.methb" },
  spo2: { kind: "key", key: "device.monitorL15.screen.header.spo2" },
  co2: { kind: "key", key: "device.monitorL15.screen.header.co2" },
  temp: { kind: "key", key: "device.monitorL15.screen.header.temp" },
  nibp: { kind: "key", key: "device.monitorL15.screen.header.nibp" },
} as const satisfies Record<string, HeaderLabel>;

const UNIT_MMHG = "device.monitorL15.screen.unit.mmHg";

function shownInChannel(settings: RestorableSettings, waveform: "spo2" | "co2"): boolean {
  return settings.channel2 === waveform || settings.channel3 === waveform;
}

/**
 * The HR area is always green, also while channel 1 shows the dashed baseline
 * (L15-SCR-031). The value comes from the heart rate of the machine while the
 * ECG is sensed, from the pulse of the SpO2 probe when it is not (L15-ECG-013).
 */
function hrArea(input: VitalInputs): HrArea {
  const { patient, monitoring } = input;
  const probe = patient?.attachments.spo2Probe === true;
  const base = { id: "hr", unit: undefined, coloured: true } as const;
  if (monitoring.hrSource === "ecg") {
    return {
      ...base,
      header: HEADER.hr,
      value: monitoring.hrBpm === undefined ? dashes() : heartRateValue(monitoring.hrBpm),
    };
  }
  return {
    ...base,
    header: probe ? HEADER.prSpo2 : HEADER.hr,
    value:
      monitoring.hrSource === "prSpo2" && patient !== undefined
        ? heartRateValue(patient.vitals.hr)
        : dashes(),
  };
}

function spo2Header(parameter: Spo2Parameter): HeaderLabel {
  switch (parameter) {
    case "spo2":
      return HEADER.spo2;
    case "cohb":
      return HEADER.cohb;
    case "methb":
      return HEADER.methb;
  }
}

function spo2Area(input: VitalInputs): Spo2Area {
  const { patient, monitoring } = input;
  const measuring = spo2Measuring(input);
  const box = spo2Box(monitoring);
  const parameter = boxParameter(monitoring, box);
  return {
    id: "spo2",
    header: spo2Header(parameter),
    unit: "device.monitorL15.screen.unit.percent",
    coloured: shownInChannel(input.settings, "spo2"),
    value: measuring ? spo2Shown(patient, parameter) : dashes(),
    pulseFill: measuring ? pulseBarFill(patient?.vitals.perfusionIndex ?? null) : 0,
    parameter,
    box,
    numberDark: Math.floor(input.nowMs / ADVISORY_BLINK_MS) % 2 === 0,
  };
}

function co2Unit(unit: SetupProfile["monitoring"]["co2Units"]): TranslationKey {
  switch (unit) {
    case "mmHg":
      return UNIT_MMHG;
    case "kPa":
      return "device.monitorL15.screen.unit.kPa";
    case "volPercent":
      return "device.monitorL15.screen.unit.volPercent";
  }
}

function co2Area(input: VitalInputs, patient: PatientSnapshot): Co2Area {
  const unit = input.setup.monitoring.co2Units;
  const values = co2Values(input.monitoring, input.nowMs, patient);
  return {
    id: "co2",
    header: HEADER.co2,
    unit: co2Unit(unit),
    coloured: shownInChannel(input.settings, "co2"),
    value: etco2Value(values.etco2, unit),
    rr: values.rr,
  };
}

function tempArea(input: VitalInputs, patient: PatientSnapshot): TempArea {
  const unit = input.setup.monitoring.temperatureUnit;
  return {
    id: "temp",
    header: HEADER.temp,
    unit:
      unit === "celsius"
        ? "device.monitorL15.screen.unit.celsius"
        : "device.monitorL15.screen.unit.fahrenheit",
    coloured: false,
    value: temperatureValue(patient.vitals.temperatureC, unit),
  };
}

/**
 * The NIBP area (L15-SCR-085, SC-118 to SC-122): the live cuff number alone while measuring, else the
 * result, or dashes in all three positions, and the countdown of an interval.
 */
function nibpArea(view: NibpView | undefined): NibpArea {
  const base = { id: "nibp", header: HEADER.nibp, unit: UNIT_MMHG, coloured: false } as const;
  if (view?.liveMmHg !== undefined) {
    return {
      ...base,
      systolic: text(String(view.liveMmHg)),
      diastolic: blank(),
      mean: blank(),
      countdown: undefined,
    };
  }
  const { result } = view ?? { result: undefined };
  if (result === undefined) {
    return {
      ...base,
      systolic: dashes(),
      diastolic: dashes(),
      mean: dashes(),
      countdown: view?.countdown,
    };
  }
  return {
    ...base,
    systolic: text(String(result.systolic)),
    diastolic: text(String(result.diastolic)),
    mean: text(String(result.mean)),
    countdown: view?.countdown,
  };
}

/**
 * The areas that are drawn, top to bottom (L15-SCR-019, L15-SCR-030, L15-SCR-087,
 * OQ-173, OQ-249): the HR area always; every other area only while its sensor
 * is attached: SpO2 with the probe, CO2 with the line, TEMP in the place of P2
 * with the temperature probe (L15-SCR-086), NIBP with the cuff.
 *
 * There is no pressure channel in 1.0 (invasive pressure is a feature idea in
 * docs/ideas.md; OQ-240): the patient has no pressure transducer, so the P1 and
 * P2 areas are never drawn. Their places stay in the layout (L15-SCR-019), and
 * the speed dial outline still reaches them, dashed like every hidden area
 * (L15-SCR-087).
 *
 * @param input - The patient, the setup and the machine state.
 * @returns The visible areas in column order.
 */
export function deriveVitalAreas(input: VitalInputs): readonly VitalArea[] {
  const { patient } = input;
  const areas: VitalArea[] = [hrArea(input)];
  if (patient !== undefined) {
    const { attachments } = patient;
    if (attachments.spo2Probe) {
      areas.push(spo2Area(input));
    }
    if (attachments.co2Line) {
      areas.push(co2Area(input, patient));
    }
    if (attachments.tempProbe) {
      areas.push(tempArea(input, patient));
    }
    if (attachments.nibpCuff) {
      areas.push(nibpArea(input.nibp));
    }
  }
  return areas;
}

/**
 * Stacks the visible areas without gaps from the top of the screen (OQ-173).
 *
 * @param areas - The visible areas in column order.
 * @returns Each area with its top and height.
 */
export function stackAreas(areas: readonly VitalArea[]): readonly PlacedArea[] {
  let top = 0;
  return areas.map((area) => {
    const height = areaHeight(area.id);
    const placed: PlacedArea = { area, top, height };
    top += height;
    return placed;
  });
}
