/**
 * The menus of MonitorL15 and the engine that navigates them
 * (13-statechart, "Menu table").
 *
 * @packageDocumentation
 */
export { FIXED_MENU_TIMEOUT_MS, MENU_IDS, menuSpec, menuTimeoutMs } from "./menu-catalogue.js";
export type { MenuId, MenuScreenId, MenuSpec, MenuTimeoutKind } from "./menu-catalogue.js";
export { highlightedItem, moveHighlight } from "./list-menu.js";
export type { LeadItem, ListItem, ListMenu, SizeItem } from "./list-menu.js";
export { openMenu, stepMenu, stepMenuWithSelections } from "./menu-engine.js";
export type {
  AreaMenuContext,
  DefinedMenu,
  MenuOpenContext,
  MenuStep,
  OpenMenu,
  PlaceholderMenu,
} from "./menu-engine.js";
export { areaSelectionOf } from "./area-selection.js";
export type {
  AreaSelection,
  ChannelAreaSelection,
  Co2AreaSelection,
  HrAreaSelection,
  NibpAreaSelection,
  Spo2AreaSelection,
  TransmitAreaSelection,
} from "./area-selection.js";
export {
  CHANNEL3_ECG_LEAD,
  WAVEFORM_ROW,
  channelChoiceOf,
  channelDialog,
  channelDialogState,
  channelSelectionOf,
  sourceOfChannel,
} from "./channel-dialog.js";
export type {
  Channel2Selection,
  Channel3Selection,
  ChannelChoice,
  ChannelSelection,
  ChannelSettings,
  ChannelSource,
  LowerChannel,
} from "./channel-dialog.js";
export { CO2_SCALE_ORDER, CO2_SCALE_ROW } from "./co2-menu.js";
export { QRS_VOLUME_MAX, QRS_VOLUME_ROW } from "./hr-menu.js";
export { NIBP_INTERVAL_ORDER, NIBP_PRESSURE_ORDER, NIBP_ROWS } from "./nibp-menu.js";
export type {
  NibpIntervalSelection,
  NibpMenuValues,
  NibpPressureSelection,
  NibpSelection,
  NibpStartSelection,
} from "./nibp-menu.js";
export { SPO2_AVERAGING_ORDER, SPO2_ROWS } from "./spo2-menu.js";
export type {
  Spo2AveragingSelection,
  Spo2MenuValues,
  Spo2ParameterSelection,
  Spo2Selection,
  Spo2SensitivitySelection,
  Spo2VolumeSelection,
} from "./spo2-menu.js";
export {
  TRANSMIT_REPORT_ORDER,
  TRANSMIT_ROWS,
  transmitMenuState,
  transmitReportOf,
  transmitSelectionOf,
  transmitSendBlocked,
} from "./transmit-menu.js";
export type { TransmitMenuValues, TransmitReport, TransmitSelection } from "./transmit-menu.js";
export { OPTIONS_MENU, OPTIONS_ROW_TARGETS } from "./options-menu.js";
export { cprSelectionOf } from "./cpr-menu.js";
