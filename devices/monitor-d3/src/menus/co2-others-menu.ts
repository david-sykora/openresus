import { CO2_WAVE_TYPES } from "../monitoring/co2-settings.js";
import { noticeLeaf } from "./menu-items.js";
import { co2SettingsEvent } from "./settings-events.js";

import type { Co2WaveType } from "../monitoring/co2-settings.js";
import type { DropDownItem, MenuDefinition } from "./menu-types.js";

/** The id of the CO2 `Others` panel (D3-CO2-017). */
export const CO2_OTHERS_MENU = "co2Others";

/** Whether a word is one of the wave types. */
function isWaveType(value: string | number): value is Co2WaveType {
  return CO2_WAVE_TYPES.some((type) => type === value);
}

/** `Wave Type` (D3-CO2-009): `Draw`, `Fill`; applies at once. */
const WAVE_TYPE_ITEM: DropDownItem = {
  kind: "dropdown",
  id: "waveType",
  column: 0,
  row: 0,
  label: "device.monitorD3.menu.co2Others.waveType",
  choices: [
    { value: "draw", label: "device.monitorD3.setup.choices.waveType.draw" },
    { value: "fill", label: "device.monitorD3.setup.choices.waveType.fill" },
  ],
  current: (view) => view.settings.co2.waveType,
  apply: (view, value) =>
    co2SettingsEvent(
      view,
      isWaveType(value) ? { ...view.settings.co2, waveType: value } : view.settings.co2,
    ),
};

/**
 * `Others` of the CO2 menu (D3-CO2-017): `Wave Type`, then `Auto Standby`, `O2 Compen`, `N2O Compen`,
 * `AA Compen` and `BTPS Compensation`, which show the Not Implemented notice when selected, then
 * `Previous Menu` and `Exit`.
 */
export const CO2_OTHERS_DEFINITION: MenuDefinition = {
  id: CO2_OTHERS_MENU,
  titleKey: "device.monitorD3.menu.co2Others.title",
  footer: "previousExit",
  order: "columns",
  items: [
    WAVE_TYPE_ITEM,
    noticeLeaf("autoStandby", 0, 1, "device.monitorD3.menu.co2Others.autoStandby"),
    noticeLeaf("o2Compen", 0, 2, "device.monitorD3.menu.co2Others.o2Compen"),
    noticeLeaf("n2oCompen", 0, 3, "device.monitorD3.menu.co2Others.n2oCompen"),
    noticeLeaf("aaCompen", 0, 4, "device.monitorD3.menu.co2Others.aaCompen"),
    noticeLeaf("btpsCompensation", 0, 5, "device.monitorD3.menu.co2Others.btpsCompensation"),
  ],
};
