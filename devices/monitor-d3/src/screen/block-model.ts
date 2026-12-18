import type { Translator } from "@openresus/i18n";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { initialAlarmSettings } from "../alarm/alarm-settings.js";
import { co2ValueText } from "../monitoring/co2-settings.js";
import { PI_BAR_FULL_PERCENT } from "../monitoring/spo2-channel.js";
import { plainText } from "../plain-text.js";
import { CHOICE_LABELS } from "../setup-choice-keys.js";
import {
  BLOCK_UNIT_RIGHT_INSET,
  SECONDARY_AWRR_CAP_OFFSET,
  SECONDARY_FI_CAP_OFFSET,
  SPO2_UNIT_X,
  VALUE_XL_MIN_BLOCK_HEIGHT,
} from "./block-layout.js";
import { limitRowOf, limitsViewOf } from "./block-limits.js";
import { heightOf } from "./layout.js";
import { NO_NIBP_HIDE, nibpPartsOf } from "./nibp-parts.js";

import type { AlarmSettings } from "../alarm/alarm-settings.js";
import type { EcgBlockContent } from "../machine/ecg-selectors.js";
import type { MeasuredContent } from "../machine/measurement-selectors.js";
import type { PatientCategory } from "../machine/trainee-settings.js";
import type { NibpModeText } from "../nibp/nibp-model.js";
import type { NibpView } from "../nibp/nibp-view.js";
import type { LimitsView } from "./block-limits.js";
import type { Box } from "./layout.js";
import type { BlockId, BlockSlot } from "./mode-layout.js";
import type { NibpHide, NibpPartsView } from "./nibp-parts.js";
import type { PaletteColours } from "./palette.js";
import type { TypeClass } from "./typography.js";

/**
 * What each parameter block says without its values (D3-SCR-039 to D3-SCR-046): its label, unit and
 * limits from the setup profile in force for the patient category in force, and the look of its
 * main value slot.
 */

/** The parameter a block belongs to: it gives the colour (D3-SCR-086); `PR` has the SpO2 colour. */
export type Parameter = "ecg" | "spo2" | "co2" | "nibp";

/** The two colour tokens of a parameter. */
export interface ParameterTokens {
  readonly value: keyof PaletteColours;
  readonly dim: keyof PaletteColours;
}

/** The tokens of the four parameters (D3-SCR-040, D3-SCR-086). */
export const PARAMETER_TOKENS: Readonly<Record<Parameter, ParameterTokens>> = {
  ecg: { value: "ecg", dim: "ecgDim" },
  spo2: { value: "spo2", dim: "spo2Dim" },
  co2: { value: "co2", dim: "co2Dim" },
  nibp: { value: "nibp", dim: "nibpDim" },
};

/** The parameter of a block. */
export function parameterOf(id: BlockId): Parameter {
  switch (id) {
    case "ecgBlock":
      return "ecg";
    case "spo2Block":
    case "prBlock":
      return "spo2";
    case "co2Block":
      return "co2";
    case "nibpBlock":
      return "nibp";
  }
}

/**
 * What the off phase of a flashing numeric hides (D3-SCR-044, D3-ALM-105): the main value and the
 * limits of a block, the `awRR` and `Fi` values of `co2Block` and the three parts of the NIBP result.
 */
export interface FlashHide extends NibpHide {
  readonly value: boolean;
  readonly high: boolean;
  readonly low: boolean;
  readonly awrr: boolean;
  readonly fi: boolean;
}

/** Nothing hidden: the state of a block whose numerics do not flash. */
export const NO_FLASH_HIDE: FlashHide = {
  value: false,
  high: false,
  low: false,
  awrr: false,
  fi: false,
  ...NO_NIBP_HIDE,
};

/** One secondary line of `co2Block`: `awRR` or `Fi` with its value (D3-CO2-001, D3-SCR-123, OQ-2423). */
export interface SecondaryView {
  readonly id: "awrr" | "fi";
  readonly label: string;
  /** The value as text, or `undefined` for no value: the bars are drawn instead. */
  readonly value: string | undefined;
  /** The first row of the capitals of the label: block top + 41 (`awRR`) or + 71 (`Fi`). */
  readonly capTop: number;
}

/** What the measuring blocks show when nothing is measured. */
export const NO_MEASURED: MeasuredContent = {
  spo2: { value: undefined, barPercent: 0 },
  pr: { value: undefined },
  co2: { etco2: undefined, awrr: undefined, fi: undefined },
};

/** What `nibpBlock` shows before the first measurement of a mission (D3-NBP-002): no value, `Manual`, the prompt. */
export const NO_NIBP_VIEW: NibpView = {
  shown: undefined,
  modeText: "manual",
  resultEpochMs: undefined,
  prompt: true,
  cuffMmHg: undefined,
};

/** The key of the mode text of `nibpBlock` (D3-NBP-005). */
function nibpModeLabel(mode: NibpModeText, i18n: Translator): string {
  switch (mode) {
    case "manual":
      return i18n.t("device.monitorD3.screen.nibpMode.manual");
    case "auto":
      return i18n.t("device.monitorD3.screen.nibpMode.auto");
    case "stat":
      return i18n.t("device.monitorD3.screen.nibpMode.stat");
  }
}

/** The parts of `nibpBlock` (D3-NBP-001 to D3-NBP-005), `undefined` for the other blocks. */
function nibpOf(
  slot: BlockSlot,
  nibp: NibpView,
  i18n: Translator,
  hide: NibpHide,
): NibpPartsView | undefined {
  return slot.id === "nibpBlock"
    ? nibpPartsOf(
        nibp,
        slot.box,
        {
          mode: nibpModeLabel(nibp.modeText, i18n),
          cuff: i18n.t("device.monitorD3.screen.block.cuff"),
          prompt: i18n.t("device.monitorD3.msg.pressTheNibpButton"),
        },
        hide,
      )
    : undefined;
}

/** One parameter block as the screen draws it. */
export interface BlockView {
  readonly id: BlockId;
  readonly box: Box;
  readonly parameter: Parameter;
  readonly label: string;
  readonly unit: string;
  /** The x at which the unit is right-aligned. */
  readonly unitX: number;
  /** The last x that the main value slot may reach: the right edge of the unit, x 660 in the SpO2 block (OQ-2412). */
  readonly valueRight: number;
  /** The limits, or `undefined` while the alarm of the parameter is off (the cross is drawn instead). */
  readonly limits: LimitsView | undefined;
  readonly alarmOff: boolean;
  /** The type class of the main value, or `undefined` for a block that has no main value slot (NIBP: its parts are in `nibp`). */
  readonly valueClass: TypeClass | undefined;
  /** The main value as text (the HR), or `undefined` for no value: the three bars are drawn instead (D3-SCR-042). */
  readonly value: string | undefined;
  /** The heart is drawn (D3-SCR-045, D3-ECG-045). */
  readonly heart: boolean;
  /** The `PVCs` line of the ECG block while `Arrhythmia` is on (D3-ECG-040, OQ-2423); `undefined` otherwise. */
  readonly pvcs: PvcsView | undefined;
  /** How full the perfusion meter of `spo2Block` is, 0 to 1 (D3-SPO-011); `undefined` for the other blocks. */
  readonly barFill: number | undefined;
  /** The `awRR` and `Fi` lines of `co2Block` (D3-CO2-001); empty for the other blocks. */
  readonly secondary: readonly SecondaryView[];
  /** The mode text, the values, the time, the prompt and `Cuff` of `nibpBlock` (D3-NBP-001 to D3-NBP-005); `undefined` for the other blocks. */
  readonly nibp: NibpPartsView | undefined;
  readonly hide: FlashHide;
}

/** The `PVCs` line: its label and the value as text, or `undefined` for no value (D3-ECG-046). */
export interface PvcsView {
  readonly label: string;
  readonly value: string | undefined;
}

/** The label and the unit of a block (D3-SCR-039). */
function labelOf(id: BlockId, i18n: Translator): string {
  switch (id) {
    case "ecgBlock":
      return i18n.t("device.monitorD3.screen.block.ecg");
    case "spo2Block":
      return i18n.t("device.monitorD3.screen.block.spo2");
    case "prBlock":
      return i18n.t("device.monitorD3.screen.block.pr");
    case "co2Block":
      return i18n.t("device.monitorD3.screen.block.co2");
    case "nibpBlock":
      return i18n.t("device.monitorD3.screen.block.nibp");
  }
}

function unitOf(id: BlockId, profile: MonitorD3SetupProfile, i18n: Translator): string {
  switch (id) {
    case "ecgBlock":
    case "prBlock":
      return i18n.t("device.monitorD3.screen.unit.bpm");
    case "spo2Block":
      return i18n.t("device.monitorD3.screen.unit.percent");
    case "co2Block": {
      const key = CHOICE_LABELS.get(`pressureUnit.${profile.co2.unit}`);
      return key === undefined ? profile.co2.unit : plainText(i18n, key);
    }
    case "nibpBlock":
      return plainText(i18n, "device.monitorD3.setup.choices.pressureUnit.mmHg");
  }
}

/** The type class of the main value slot (D3-SCR-041). */
function valueClassOf(id: BlockId, box: Box): TypeClass | undefined {
  switch (id) {
    case "ecgBlock":
      return heightOf(box) >= VALUE_XL_MIN_BLOCK_HEIGHT ? "valueXL" : "valueL";
    case "spo2Block":
    case "co2Block":
      return "valueL";
    case "prBlock":
      return "valueM";
    case "nibpBlock":
      return undefined;
  }
}

/** The x at which the unit is right-aligned: block right - 7, x 660 in the SpO2 block (D3-SCR-039). */
function unitXOf(slot: BlockSlot): number {
  return slot.id === "spo2Block" ? SPO2_UNIT_X : slot.box.right - BLOCK_UNIT_RIGHT_INSET;
}

/** The main value of a block as text (D3-SCR-041): the HR, SpO2, PR or EtCO2, `undefined` for no value. */
function mainValueOf(
  id: BlockId,
  profile: MonitorD3SetupProfile,
  ecg: EcgBlockContent,
  measured: MeasuredContent,
): string | undefined {
  const text = (value: number | undefined): string | undefined =>
    value === undefined ? undefined : String(value);
  switch (id) {
    case "ecgBlock":
      return text(ecg.hr);
    case "spo2Block":
      return text(measured.spo2.value);
    case "prBlock":
      return text(measured.pr.value);
    case "co2Block":
      return measured.co2.etco2 === undefined
        ? undefined
        : co2ValueText(measured.co2.etco2, profile.co2.unit);
    case "nibpBlock":
      return undefined;
  }
}

/** The `awRR` and `Fi` lines of `co2Block` (D3-CO2-001, OQ-2423). */
function secondaryOf(
  slot: BlockSlot,
  profile: MonitorD3SetupProfile,
  measured: MeasuredContent,
  i18n: Translator,
): readonly SecondaryView[] {
  if (slot.id !== "co2Block") {
    return [];
  }
  const { awrr, fi } = measured.co2;
  return [
    {
      id: "awrr",
      label: i18n.t("device.monitorD3.screen.block.awrr"),
      value: awrr === undefined ? undefined : String(awrr),
      capTop: slot.box.top + SECONDARY_AWRR_CAP_OFFSET,
    },
    {
      id: "fi",
      label: i18n.t("device.monitorD3.screen.block.fi"),
      value: fi === undefined ? undefined : co2ValueText(fi, profile.co2.unit),
      capTop: slot.box.top + SECONDARY_FI_CAP_OFFSET,
    },
  ];
}

/** The `PVCs` line of the ECG block while `Arrhythmia` is on (D3-ECG-040). */
function pvcsOf(ecg: EcgBlockContent, i18n: Translator): PvcsView | undefined {
  return ecg.pvcs === undefined
    ? undefined
    : {
        label: i18n.t("device.monitorD3.screen.block.pvcs"),
        value: ecg.pvcs.value === undefined ? undefined : String(ecg.pvcs.value),
      };
}

/** How full the perfusion meter (D3-SCR-122) is, 0 to 1 (D3-SPO-011). */
function barFillOf(measured: MeasuredContent): number {
  return Math.min(Math.max(measured.spo2.barPercent / PI_BAR_FULL_PERCENT, 0), 1);
}

/**
 * The view of one block.
 *
 * @param slot - The block of the layout.
 * @param profile - The setup profile in force.
 * @param category - The patient category in force: the limits are those of this category.
 * @param i18n - The translator of the screen language.
 * @param ecg - The content of the ECG block (D3-ECG-040).
 * @param measured - The content of the SpO2, PR and CO2 blocks (D3-SPO-001, D3-SPO-002, D3-CO2-001); no values by default.
 * @param nibp - What `nibpBlock` shows of the measurement (D3-NBP-001 to D3-NBP-005); the state before the first measurement by default.
 * @param alarms - The alarm settings in force: the limits and `alarms.showLimits` (D3-ALM-012); the profile's own by default.
 * @param hide - What the not drawn phase of a flashing numeric hides (D3-ALM-105); nothing by default.
 * @returns What the block draws.
 */
export function blockViewOf(
  slot: BlockSlot,
  profile: MonitorD3SetupProfile,
  category: PatientCategory,
  i18n: Translator,
  ecg: EcgBlockContent,
  measured: MeasuredContent = NO_MEASURED,
  nibp: NibpView = NO_NIBP_VIEW,
  alarms: AlarmSettings = initialAlarmSettings(profile.alarms),
  hide: FlashHide = NO_FLASH_HIDE,
): BlockView {
  const isEcg = slot.id === "ecgBlock";
  const row = limitRowOf(slot.id, alarms, category);
  const kpa = slot.id === "co2Block" && profile.co2.unit === "kPa";
  return {
    id: slot.id,
    box: slot.box,
    parameter: parameterOf(slot.id),
    label: labelOf(slot.id, i18n),
    unit: unitOf(slot.id, profile, i18n),
    unitX: unitXOf(slot),
    valueRight: unitXOf(slot),
    limits: limitsViewOf(row, alarms.showLimits, kpa),
    alarmOff: !row.enabled,
    valueClass: valueClassOf(slot.id, slot.box),
    value: mainValueOf(slot.id, profile, ecg, measured),
    heart: isEcg && ecg.heart,
    pvcs: isEcg ? pvcsOf(ecg, i18n) : undefined,
    barFill: slot.id === "spo2Block" ? barFillOf(measured) : undefined,
    secondary: secondaryOf(slot, profile, measured, i18n),
    nibp: nibpOf(slot, nibp, i18n, hide),
    hide,
  };
}
