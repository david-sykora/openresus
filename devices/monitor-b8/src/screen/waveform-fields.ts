import type { Translator } from "@openresus/i18n";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { messageText } from "../messages/message-text.js";
import { noMonitorViewOf } from "../monitoring/monitor-view.js";
import {
  ECG_PX_PER_MV,
  PLETH_SIZE_FACTOR,
  centreLineY,
  fieldBox,
  plethScaleOf,
  zeroLineY,
} from "./field-layout.js";

import type { LeadName } from "../ecg-lead-table.js";
import type { MessageKey } from "../messages/message-catalogue.js";
import type { EcgRowView, MonitorView } from "../monitoring/monitor-view.js";
import type { FieldId, WaveformArea } from "./field-layout.js";
import type { ScreenBox } from "./layout.js";
import type { ScreenPalette } from "./theme.js";

/** The ECG size marker: a 1 mV bar of a height with the text `1 mV` (B8-SCR-029, B8-ECG-013). */
export interface CalibrationMarker {
  readonly kind: "calibration";
  /** The bar is 1 mV high at the current size: 17, 34, 68 or 136 px (B8-ECG-012). */
  readonly heightPx: number;
  readonly text: string;
}

/** The pleth scale marker: a bracket of a height with the size number at its top (B8-SCR-030). */
export interface BracketMarker {
  readonly kind: "bracket";
  readonly heightPx: number;
  /** The factor of `spo2.size`: `1`, `2`, `4` or `8` (OQ-1426). */
  readonly number: string;
}

/** The CO2 scale: the top value and `0` at the bottom of the row (B8-CO2-005, OQ-1440). */
export interface ScaleMarker {
  readonly kind: "scale";
  /** The top value of the scale in mmHg, as text. */
  readonly top: string;
  /** The bottom value, `0`. */
  readonly bottom: string;
}

/** The flat line at the baseline (B8-ECG-018, B8-SPO-010, B8-CO2-008). */
export interface FlatTrace {
  readonly kind: "flat";
}

/** An ECG lead at a size: px per mV (B8-ECG-012). */
export interface EcgTrace {
  readonly kind: "ecg";
  readonly lead: LeadName;
  readonly pxPerMv: number;
}

/** The pleth: the peak-to-peak height of a pulse with a perfusion index of 1 % or more, in px, not limited: the sweep clips the trace at the edges of the row (B8-SPO-006). */
export interface PlethTrace {
  readonly kind: "pleth";
  readonly pulsePx: number;
}

/** The capnogram: px per mmHg of the scale (B8-CO2-006). */
export interface CapnogramTrace {
  readonly kind: "capnogram";
  readonly pxPerMmHg: number;
}

/** What the sweep of a field draws, as data; the sampler reads the patient at draw time (B8-ECG-006). */
export type TraceSpec = FlatTrace | EcgTrace | PlethTrace | CapnogramTrace;

/** A waveform field as the screen draws it. */
export interface FieldView {
  readonly id: FieldId;
  readonly box: ScreenBox;
  /** The colour of the label and the trace: a token of the palette. */
  readonly colour: keyof ScreenPalette;
  /** The waveform name with its left ink edge at +10 and its capitals at +15 (B8-SCR-028). */
  readonly label: string;
  /** The second line at +10, capitals at +41 (B8-SCR-028); `undefined` for none. */
  readonly sub: string | undefined;
  readonly marker: CalibrationMarker | BracketMarker | ScaleMarker | undefined;
  /** A text of 04 or 05 centred in the field (B8-SCR-034); `undefined` for none. */
  readonly message: string | undefined;
  /** The field has no label, no marker and no trace: ECG 2 on a 3-wire cable (B8-ECG-003). */
  readonly empty: boolean;
  /** What the sweep draws. */
  readonly trace: TraceSpec;
  /** The row of the flat line and of the foot of the pulses, in px from the top of the field (OQ-1425). */
  readonly baselineY: number;
  /** The sweep speed of the field in mm/s (B8-SCR-032). */
  readonly speedMmPerS: number;
}

/** The text of the settings, which is the screen text as well: lead names and temperature labels. */
interface FieldSource {
  readonly settings: MonitorB8SetupProfile;
  readonly area: WaveformArea;
  readonly i18n: Translator;
  readonly view: MonitorView;
}

function messageOf(key: MessageKey | undefined, i18n: Translator): string | undefined {
  return key === undefined ? undefined : messageText(key, i18n);
}

function ecgField(id: "ecg1" | "ecg2", source: FieldSource): FieldView {
  const { settings, area, i18n, view } = source;
  const box = fieldBox(id, area);
  const row: EcgRowView = id === "ecg1" ? view.ecg[0] : view.ecg[1];
  const pxPerMv = ECG_PX_PER_MV[settings.ecg.size];
  return {
    id,
    box,
    colour: "ecg",
    label: row.lead,
    sub: id === "ecg1" ? i18n.t("device.monitorB8.screen.waveFilter") : undefined,
    message: messageOf(row.message, i18n),
    empty: row.empty,
    trace: row.flat || row.empty ? { kind: "flat" } : { kind: "ecg", lead: row.lead, pxPerMv },
    marker: {
      kind: "calibration",
      heightPx: pxPerMv,
      text: i18n.t("device.monitorB8.screen.waveCalibration"),
    },
    baselineY: centreLineY(box.height),
    speedMmPerS: settings.ecg.hemoSweepSpeedMmPerS,
  };
}

function plethField(source: FieldSource): FieldView {
  const { settings, area, i18n, view } = source;
  const box = fieldBox("pleth", area);
  const factor = PLETH_SIZE_FACTOR[settings.spo2.size];
  const scale = plethScaleOf(box.height, factor);
  return {
    id: "pleth",
    box,
    colour: "spo2",
    label: i18n.t("device.monitorB8.screen.wavePleth"),
    sub: undefined,
    message: undefined,
    empty: false,
    trace: view.pleth.flat ? { kind: "flat" } : { kind: "pleth", pulsePx: scale.pulsePx },
    marker: { kind: "bracket", heightPx: scale.heightPx, number: String(factor) },
    baselineY: scale.baselineY,
    speedMmPerS: settings.ecg.hemoSweepSpeedMmPerS,
  };
}

function co2Field(source: FieldSource): FieldView {
  const { settings, area, i18n, view } = source;
  const box = fieldBox("co2", area);
  const scaleMax = settings.co2.scaleMaxMmHg;
  return {
    id: "co2",
    box,
    colour: "co2",
    label: i18n.t("device.monitorB8.screen.waveCo2"),
    sub: undefined,
    message: messageOf(view.capnogram.message, i18n),
    empty: false,
    trace: view.capnogram.flat
      ? { kind: "flat" }
      : { kind: "capnogram", pxPerMmHg: zeroLineY(box.height) / scaleMax },
    marker: { kind: "scale", top: String(scaleMax), bottom: "0" },
    baselineY: zeroLineY(box.height),
    speedMmPerS: settings.co2.sweepSpeedMmPerS,
  };
}

/**
 * The four waveform fields of the factory page for the settings in force and the waveform area
 * (B8-SCR-011, B8-SCR-027): the labels, markers, texts and the trace of each from what the
 * channels show (B8-ECG-010 to B8-ECG-018, B8-SPO-006, B8-CO2-005, B8-CO2-006).
 *
 * @param settings - The settings in force.
 * @param area - The waveform area, which a menu panel narrows (B8-SCR-033).
 * @param i18n - Translator of the session language.
 * @param view - What the channels show; a monitor that has measured nothing when omitted.
 * @returns The fields in the order of the page: ECG 1, ECG 2, pleth, CO2.
 */
export function fieldsOf(
  settings: MonitorB8SetupProfile,
  area: WaveformArea,
  i18n: Translator,
  view: MonitorView = noMonitorViewOf(settings),
): readonly FieldView[] {
  const source: FieldSource = { settings, area, i18n, view };
  return [ecgField("ecg1", source), ecgField("ecg2", source), plethField(source), co2Field(source)];
}
