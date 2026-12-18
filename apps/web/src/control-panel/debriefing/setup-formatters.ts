import { formatter } from "./formatter-support.js";

import type { EntryFormatter, RowEntryType } from "./formatter-support.js";

/** The instructor commands that change a device of the session. */
type SetupRowType = Extract<
  RowEntryType,
  | "setDeviceSetupProfile"
  | "setDefaultSetupProfile"
  | "setBattery"
  | "setAuxPower"
  | "setTherapyCable"
  | "setDeviceLabel"
  | "removeDevice"
>;

/** Formatters of the instructor commands about the devices (DB-04). */
export const SETUP_FORMATTERS: Readonly<Record<SetupRowType, EntryFormatter>> = {
  setDeviceSetupProfile: formatter("setDeviceSetupProfile", ({ t }, entry) =>
    t("controlPanel.debriefing.entry.setDeviceSetupProfile", { profile: entry.payload.profileId }),
  ),
  setDefaultSetupProfile: formatter("setDefaultSetupProfile", ({ t }, entry) =>
    t("controlPanel.debriefing.entry.setDefaultSetupProfile", { profile: entry.payload.profileId }),
  ),
  setBattery: formatter("setBattery", ({ t }, entry) =>
    entry.payload.levelPercent === "absent"
      ? t("controlPanel.debriefing.entry.batteryAbsent", { well: entry.payload.well })
      : t("controlPanel.debriefing.entry.batteryLevel", {
          well: entry.payload.well,
          level: entry.payload.levelPercent,
        }),
  ),
  setAuxPower: formatter("setAuxPower", ({ t }, entry) =>
    entry.payload.on
      ? t("controlPanel.debriefing.entry.auxPowerOn")
      : t("controlPanel.debriefing.entry.auxPowerOff"),
  ),
  setTherapyCable: formatter("setTherapyCable", ({ t }, entry) =>
    entry.payload.connected
      ? t("controlPanel.debriefing.entry.therapyCableOk")
      : t("controlPanel.debriefing.entry.therapyCableFault"),
  ),
  setDeviceLabel: formatter("setDeviceLabel", ({ t }, entry) =>
    t("controlPanel.debriefing.entry.setDeviceLabel", { label: entry.payload.label }),
  ),
  removeDevice: formatter("removeDevice", ({ t }) =>
    t("controlPanel.debriefing.entry.removeDevice"),
  ),
};
