import type { Translator } from "@openresus/i18n";
import { monitorStatusViewOf } from "@openresus/protocol";
import type {
  BatteryLevelView,
  DeviceStatusEnvelope,
  MonitorBatterySlotView,
} from "@openresus/protocol";

/** Translates one key. */
type Translate = Translator["t"];

/**
 * What a device reports about its power in its latest status (DV-04): the battery slots (status
 * field `batteries`, the models with batteries) and, for a model that reports it, mains power
 * (status view field `mains`: MonitorC3, MonitorB8 and MonitorD3). The levels are the device's own,
 * so a simulated drain shows here while the instructor's select keeps the level that was set
 * (L15-PWR-024).
 */
export interface ReportedPower {
  /** The battery slots in the model's slot order; empty while the status reports none. */
  readonly batteries: readonly MonitorBatterySlotView[];
  /** Whether mains power is connected; absent for a model whose status does not report it. */
  readonly mains?: boolean;
}

/** Nothing reported: no status yet, a MonitorL15 that is off, or no instance. */
const NOTHING_REPORTED: ReportedPower = { batteries: [] };

/**
 * The power the latest status of an instance reports (DV-04). Fields the status does not carry are
 * left out, never invented.
 *
 * @param statuses - Status envelopes from the client.
 * @param deviceInstanceId - The shown instance; `undefined` for the placeholder.
 */
export function reportedPowerOf(
  statuses: readonly DeviceStatusEnvelope[],
  deviceInstanceId: string | undefined,
): ReportedPower {
  const envelope = statuses.find((item) => item.deviceInstanceId === deviceInstanceId);
  if (deviceInstanceId === undefined || envelope === undefined) {
    return NOTHING_REPORTED;
  }
  const view = monitorStatusViewOf(envelope);
  const batteries = view.batteries ?? [];
  const { mains } = view;
  return mains === undefined ? { batteries } : { batteries, mains };
}

/**
 * The level a device reports for one slot, or `undefined` when it reports nothing for it.
 *
 * @param reported - What the device reports.
 * @param slot - The slot key of the model, for example `well1`.
 */
export function reportedLevelOf(
  reported: ReportedPower,
  slot: string,
): BatteryLevelView | undefined {
  return reported.batteries.find((entry) => entry.slot === slot)?.level;
}

/**
 * The word of a reported level (DV-04). A charge is shown in whole percent, rounded down, so a
 * draining battery never reads as the level above the one the device has.
 *
 * @param t - Translator.
 * @param level - The level the device reports.
 */
export function reportedLevelWord(t: Translate, level: BatteryLevelView): string {
  switch (level.kind) {
    case "charged":
      return t("controlPanel.device.batteryPercent", {
        percent: Math.floor(level.chargePercent),
      });
    case "unrecognised":
      return t("controlPanel.device.reported.unrecognised");
    case "faulty":
      return t("controlPanel.device.reported.faulty");
    case "absent":
      return t("controlPanel.device.reported.absent");
    default: {
      const unexpected: never = level;
      return unexpected;
    }
  }
}

/**
 * The line under a battery select: what the device reports for the slot (DV-04).
 *
 * @param t - Translator.
 * @param level - The level the device reports.
 */
export function reportedBatteryText(t: Translate, level: BatteryLevelView): string {
  return t("controlPanel.device.reported.battery", { level: reportedLevelWord(t, level) });
}

/**
 * The line under the mains switch: whether the device reports mains power (DV-04).
 *
 * @param t - Translator.
 * @param mains - Whether the device reports mains power as connected.
 */
export function reportedMainsText(t: Translate, mains: boolean): string {
  return mains
    ? t("controlPanel.device.reported.mainsOn")
    : t("controlPanel.device.reported.mainsOff");
}
