import type { Translator } from "@openresus/i18n";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { scaleMmHgOf } from "../monitoring/co2-settings.js";
import { calibrationAt, gainFactorOf } from "../monitoring/ecg-gain.js";
import { filterOf, notchShown } from "../monitoring/ecg-settings.js";
import { wavesOf } from "../monitoring/wave-config.js";
import { plainText } from "../plain-text.js";
import { CHOICE_LABELS } from "../setup-choice-keys.js";
import { heightOf } from "./layout.js";
import { restLineOffsetOf } from "./sweep.js";
import { CO2_SCALE_TOP_FROM_TOP, PX_PER_MV } from "./wave-layout.js";

import type { LeadSetting } from "../ecg-lead-table.js";
import type { Co2Settings } from "../monitoring/co2-settings.js";
import type { AutoGain } from "../monitoring/ecg-gain.js";
import type { EcgSettings } from "../monitoring/ecg-settings.js";
import type { Spo2Settings } from "../monitoring/spo2-settings.js";
import type { MonitorWaves } from "../monitoring/wave-config.js";
import type { Box } from "./layout.js";
import type { MonitorPara, RowId, RowSlot, ScreenLayout, WaveKind } from "./mode-layout.js";

/**
 * What each waveform row shows and says (D3-SCR-014, D3-SCR-030 to D3-SCR-034): the kind of the row
 * from the settings in force and the texts of its label line, its calibration bar and its CO2
 * scale.
 */

export type { MonitorWaves } from "../monitoring/wave-config.js";

/**
 * The kinds of wave 2 and wave 3 by the lead set in force (D3-ECG-240, D3-ECG-242): the `3-Lead`
 * pair `display.wave2ThreeLead` and `display.wave3ThreeLead`, the `5-Lead` pair
 * `display.wave2FiveLead` and `display.wave3FiveLead`; wave 3 naming the same waveform as wave 2
 * leaves its row empty. The `Lead Set` of the settings in force decides; a menu change of it lasts
 * until switch-off (D3-ECG-012, D3-PWR-091).
 *
 * @param profile - The setup profile in force.
 * @param leadSet - The `Lead Set` in force; the profile's by default.
 * @returns The two kinds.
 */
export function monitorWavesOf(
  profile: MonitorD3SetupProfile,
  leadSet: LeadSetting = profile.ecg.leadSet,
): MonitorWaves {
  return wavesOf(profile.display, leadSet);
}

/** What the auxiliary row of Manual Defib and AED shows by `Monitor Para.` (D3-SCR-016). */
export function auxKindOf(para: MonitorPara): WaveKind {
  switch (para) {
    case "spo2":
      return "pleth";
    case "co2":
      return "co2";
    case "nibp":
    case "off":
      return "empty";
  }
}

/**
 * What a row shows (D3-SCR-014, D3-SCR-016, D3-SCR-018): `wave1` is ECG1 in every mode, `wave2` and
 * `wave3` follow the display settings, `auxWave` follows `Monitor Para.`.
 *
 * @param id - The row.
 * @param profile - The setup profile in force.
 * @param leadSet - The `Lead Set` in force; the profile's by default.
 * @returns The kind.
 */
export function kindOfRow(
  id: RowId,
  profile: MonitorD3SetupProfile,
  leadSet: LeadSetting = profile.ecg.leadSet,
): WaveKind {
  const waves = monitorWavesOf(profile, leadSet);
  switch (id) {
    case "wave1":
      return "ecg1";
    case "wave2":
      return waves.wave2;
    case "wave3":
      return waves.wave3;
    case "auxWave":
      return auxKindOf(profile.manual.monitorPara);
  }
}

/** The texts of the label line of an ECG row (D3-SCR-031, D3-ECG-020): ECG2 has the lead and the gain only. */
export interface EcgLabels {
  readonly lead: string;
  readonly gain: string;
  readonly filter: string | undefined;
  readonly notch: string | undefined;
}

/** The calibration bar of an ECG row (D3-SCR-032): its height in px and the label at its foot. */
export interface Calibration {
  readonly heightPx: number;
  readonly text: string;
}

/** The scale of a CO2 row (D3-SCR-034): the two numbers, the y of their lines and the value of the top in mmHg. */
export interface Co2Scale {
  readonly topText: string;
  readonly zeroText: string;
  readonly topLineY: number;
  readonly zeroLineY: number;
  /** The value of the scale top in mmHg (`Scale` in the unit of the profile, D3-CO2-011). */
  readonly topMmHg: number;
}

/** One waveform row as the screen draws it. */
export interface RowView {
  readonly id: RowId;
  readonly kind: WaveKind;
  readonly box: Box;
  readonly labelCapTop: number;
  /** The y of the baseline (ECG, pleth) or of the zero line (CO2) in screen px. */
  readonly restLineY: number;
  readonly speedMmPerS: number;
  /** The px per mV of an ECG row at its gain in use (D3-ECG-021); `undefined` for the other rows. */
  readonly pxPerMv: number | undefined;
  /** The session time at which the row was created: the origin of its sweep (D3-SCR-118). */
  readonly originMs: number;
  readonly ecg: EcgLabels | undefined;
  readonly calibration: Calibration | undefined;
  /** The name of a pleth or CO2 row. */
  readonly name: string | undefined;
  readonly co2: Co2Scale | undefined;
  /** The capnogram is drawn as an area under the line, `Wave Type` `Fill` (D3-CO2-009); `false` for the other rows. */
  readonly fill: boolean;
}

/** The text of a closed choice of the setup, shown on the screen with the label of the settings form. */
function choiceText(i18n: Translator, family: string, value: string | number): string {
  const key = CHOICE_LABELS.get(`${family}.${String(value)}`);
  return key === undefined ? String(value) : plainText(i18n, key);
}

/**
 * What the rows read of the settings in force: the ECG settings and what `Auto` picked for each row
 * (D3-ECG-021, D3-ECG-024), the SpO2 and CO2 settings (D3-SPO-010, D3-CO2-009 to D3-CO2-011).
 */
export interface RowsInput {
  readonly settings: EcgSettings;
  readonly spo2: Spo2Settings;
  readonly co2: Co2Settings;
  /** The notch frequency of the profile in force, 50 or 60 Hz (D3-SET-106). */
  readonly notchHz: number;
  readonly auto1: AutoGain | undefined;
  readonly auto2: AutoGain | undefined;
}

/** The gain factor in use of an ECG row (D3-ECG-021, D3-ECG-024). */
function factorOfRow(kind: "ecg1" | "ecg2", ecg: RowsInput): number {
  return kind === "ecg1"
    ? gainFactorOf(ecg.settings.gain1, ecg.auto1)
    : gainFactorOf(ecg.settings.gain2, ecg.auto2);
}

/**
 * The calibration bar of a gain factor (D3-SCR-032, D3-ECG-025): 1 mV at the gain in use, 0.5 mV at
 * `X 4`; 52.5 px for 1 mV at `X 1`. At `Auto` it is drawn at the gain `Auto` picked (OQ-2409).
 *
 * @param factor - The gain factor in use.
 * @param i18n - The translator of the screen language.
 * @returns The height of the bar and its label.
 */
export function calibrationOf(factor: number, i18n: Translator): Calibration {
  const bar = calibrationAt(factor);
  return {
    heightPx: bar.heightPx,
    text: bar.halfMv
      ? i18n.t("device.monitorD3.screen.calibration.halfMv")
      : i18n.t("device.monitorD3.screen.calibration.oneMv"),
  };
}

/** The filter text of a filter: the labels of the settings form, and `Diagnostic` of the screen (D3-ECG-030). */
function filterText(i18n: Translator, filter: "monitor" | "therapy" | "diagnostic"): string {
  return filter === "diagnostic"
    ? i18n.t("device.monitorD3.screen.filterDiagnostic")
    : choiceText(i18n, "bandwidth", filter);
}

/** The label texts of an ECG row (D3-SCR-031, D3-ECG-020, D3-ECG-030 to D3-ECG-034); ECG2 shows no filter and no notch. */
function ecgLabelsOf(kind: "ecg1" | "ecg2", ecg: RowsInput, i18n: Translator): EcgLabels {
  const { settings } = ecg;
  const first = kind === "ecg1";
  const leadText = (lead: string): string =>
    lead === "pads" ? i18n.t("device.monitorD3.screen.leadPads") : choiceText(i18n, "lead", lead);
  return {
    lead: leadText(first ? settings.ecg1 : settings.ecg2),
    gain: choiceText(i18n, "gain", first ? settings.gain1 : settings.gain2),
    filter: first ? filterText(i18n, filterOf(settings)) : undefined,
    notch:
      first && notchShown(settings)
        ? i18n.t("device.monitorD3.screen.notch", { hz: ecg.notchHz })
        : undefined,
  };
}

/** The scale numbers and lines of a CO2 row (D3-SCR-034, OQ-2408): `50` and `0`, or `7.0` and `0` in kPa. */
function co2ScaleOf(
  box: Box,
  profile: MonitorD3SetupProfile,
  co2: Co2Settings,
  i18n: Translator,
): Co2Scale {
  return {
    topText: choiceText(i18n, "scale", co2.scale),
    zeroText: "0",
    topLineY: box.top + CO2_SCALE_TOP_FROM_TOP,
    zeroLineY: box.top + restLineOffsetOf("co2", heightOf(box)),
    topMmHg: scaleMmHgOf(co2.scale, profile.co2.unit),
  };
}

/**
 * The sweep speed of a kind of row, from the settings in force (D3-SET-104, D3-SET-130, D3-SET-151);
 * a change by a menu applies at once (D3-ECG-026, D3-SPO-010, D3-CO2-010).
 *
 * @param kind - What the row shows.
 * @param rows - The settings in force.
 * @returns The speed in mm/s.
 */
export function speedOf(
  kind: WaveKind,
  rows: Pick<RowsInput, "settings" | "spo2" | "co2">,
): number {
  switch (kind) {
    case "pleth":
      return rows.spo2.sweepMmPerS;
    case "co2":
      return rows.co2.sweepMmPerS;
    case "ecg1":
    case "ecg2":
    case "empty":
      return rows.settings.sweepMmPerS;
  }
}

/** The texts and the gain of the ECG rows: `undefined` fields for a row that is not an ECG row. */
interface EcgPart {
  readonly pxPerMv: number | undefined;
  readonly ecg: EcgLabels | undefined;
  readonly calibration: Calibration | undefined;
}

/** What an ECG row shows besides the box: its gain, label texts and calibration bar (D3-SCR-031, D3-SCR-032). */
function ecgPartOf(kind: WaveKind, rows: RowsInput, i18n: Translator): EcgPart {
  if (kind !== "ecg1" && kind !== "ecg2") {
    return { pxPerMv: undefined, ecg: undefined, calibration: undefined };
  }
  return {
    pxPerMv: PX_PER_MV * factorOfRow(kind, rows),
    ecg: ecgLabelsOf(kind, rows, i18n),
    calibration: calibrationOf(factorOfRow(kind, rows), i18n),
  };
}

/** The view of one row. */
function rowViewOf(
  slot: RowSlot,
  profile: MonitorD3SetupProfile,
  rows: RowsInput,
  i18n: Translator,
  originMs: number,
): RowView {
  const kind = kindOfRow(slot.id, profile, rows.settings.leadSet);
  return {
    id: slot.id,
    kind,
    box: slot.box,
    labelCapTop: slot.labelCapTop,
    restLineY: slot.box.top + (kind === "empty" ? 0 : restLineOffsetOf(kind, heightOf(slot.box))),
    speedMmPerS: speedOf(kind, rows),
    originMs,
    ...ecgPartOf(kind, rows, i18n),
    name: kind === "pleth" || kind === "co2" ? choiceText(i18n, "wave", kind) : undefined,
    co2: kind === "co2" ? co2ScaleOf(slot.box, profile, rows.co2, i18n) : undefined,
    fill: kind === "co2" && rows.co2.waveType === "fill",
  };
}

/**
 * The rows of a layout with their kinds and texts. A row that the settings leave empty is in the
 * list with kind `empty` and draws nothing (D3-SCR-014).
 *
 * @param layout - The layout of the mode.
 * @param profile - The setup profile in force.
 * @param ecg - The ECG settings in force and what `Auto` picked.
 * @param i18n - The translator of the screen language.
 * @param originOf - The sweep origin of a row, in session time.
 * @returns One view per row of the layout.
 */
export function rowViewsOf(
  layout: ScreenLayout,
  profile: MonitorD3SetupProfile,
  ecg: RowsInput,
  i18n: Translator,
  originOf: (id: RowId) => number,
): readonly RowView[] {
  return layout.rows.map((slot) => rowViewOf(slot, profile, ecg, i18n, originOf(slot.id)));
}
