import { categoryKeyOf } from "../alarm/alarm-settings.js";
import { entryOf } from "../lookup.js";
import { KPA_PER_MMHG } from "../monitoring/co2-settings.js";

import type { ParaRowId } from "../alarm/alarm-catalogue.js";
import type { AlarmSettings } from "../alarm/alarm-settings.js";
import type { PatientCategory } from "../machine/trainee-settings.js";
import type { BlockId } from "./mode-layout.js";

/** The two limits of a block as drawn (D3-SCR-040): the high above the low. */
export interface LimitsView {
  readonly high: string;
  readonly low: string;
}
/** The limits of a block of the setup profile: mmHg for CO2 values. */
export interface LimitRow {
  readonly enabled: boolean;
  readonly high: number;
  readonly low: number;
}

/** The row of the `Para. Alarm` table a block draws the limits of (OQ-2410 for NIBP). */
const BLOCK_ROWS: Readonly<Record<BlockId, ParaRowId>> = {
  ecgBlock: "hr",
  spo2Block: "spo2",
  prBlock: "pr",
  co2Block: "etco2",
  nibpBlock: "nibpSys",
};

/** The three rows of the NIBP block (D3-ALM-194). */
const NIBP_ROWS: readonly ParaRowId[] = ["nibpSys", "nibpMean", "nibpDia"];

/** Whether the alarms of a block are on: the NIBP block draws the cross only when all three of its rows are off (D3-ALM-194). */
function blockRowEnabled(id: BlockId, alarms: AlarmSettings, rowEnabled: boolean): boolean {
  return id === "nibpBlock"
    ? NIBP_ROWS.some((row) => entryOf(alarms.rows, row).enabled)
    : rowEnabled;
}

/** The alarm row and the limits of a block in the alarm settings in force for the patient category in force (D3-ALM-012, D3-SET-200 to D3-SET-208). */
export function limitRowOf(
  id: BlockId,
  alarms: AlarmSettings,
  patientCategory: PatientCategory,
): LimitRow {
  const row = entryOf(alarms.rows, entryOf(BLOCK_ROWS, id));
  const { high, low } = row[categoryKeyOf(patientCategory)];
  return { enabled: blockRowEnabled(id, alarms, row.enabled), high, low: low ?? high };
}

/** A limit as text: an integer, or one decimal in kPa for the CO2 block (D3-CO2-004, OQ-2411). */
function limitText(value: number, kpa: boolean): string {
  return kpa ? (value * KPA_PER_MMHG).toFixed(1) : String(value);
}

/** The limits a block draws: none while the alarm is off or `alarms.showLimits` is `No` (D3-ALM-012, D3-SCR-043). */
export function limitsViewOf(
  row: LimitRow,
  showLimits: boolean,
  kpa: boolean,
): LimitsView | undefined {
  return row.enabled && showLimits
    ? { high: limitText(row.high, kpa), low: limitText(row.low, kpa) }
    : undefined;
}
