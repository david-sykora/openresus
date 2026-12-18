/**
 * The MonitorD3 machine and what is derived from its state.
 *
 * @packageDocumentation
 */
export { eventOfCommand } from "./command-events.js";
export type {
  KeyId,
  ModeKnobRotateEvent,
  ModeKnobTurnEvent,
  ModePosition,
  MonitorD3Event,
  NavKnobPressEvent,
  PressEvent,
  ReleaseEvent,
} from "./events.js";
export { KEY_IDS, MODE_POSITIONS } from "./events.js";
export { ecgBlockContentOf, ecgFactsOf, ecgPromptsOf, ecgSettingsOf } from "./ecg-selectors.js";
export type { EcgBlockContent, EcgFacts } from "./ecg-selectors.js";
export { focusOf, focusTargetsOf, softKeySlotsOf } from "./input-selectors.js";
export {
  armedNibpFailureOf,
  nibpBlockViewOf,
  nibpFactsOf,
  nibpSettingsOf,
  nibpStatusPartOf,
} from "./nibp-selectors.js";
export type { NibpFacts } from "../nibp/nibp-signals.js";
export { KNOB_ANGLES, neighbourOf } from "./mode-knob.js";
export { monitorD3Machine } from "./monitor-d3-machine.js";
export { alarmDriveOf, NO_ALARM } from "./alarm-drive.js";
export type { AlarmDrivePoints, AudiblePriority, LampColour, LampDrive } from "./alarm-drive.js";
export { indicatorsOf, lampOf } from "./indicators.js";
export type { BatteryLedColour, Indicators } from "./indicators.js";
export {
  batteryConditionsOf,
  batteryDepletedDialog,
  batterySymbolOf,
  brightnessOf,
  categoryOf,
  countdownOf,
  dateTimeTextOf,
  isPowered,
  isSwitchedOn,
  languageOf,
  missionRuntimeMs,
  modeOf,
  noticeShown,
  paletteOf,
  powerStateOf,
  rowOriginOf,
  screenViewOf,
  statusOf,
  therapyCableConnected,
} from "./selectors.js";
export type {
  BatteryConditions,
  MachineSnapshot,
  PaletteId,
  PowerState,
  ScreenView,
} from "./selectors.js";
export { SHOCK_LIGHT_OFF, shockLightOf, shockLitAt } from "./shock-light.js";
export type { ShockLight } from "./shock-light.js";
export type { MachineInput } from "./context.js";
export type { PatientCategory, TraineeSettings } from "./trainee-settings.js";
export { alarmResetOfferedIn, alarmStateNameOf } from "./alarm-selectors.js";
export { alarmPresentationOf } from "./alarm-view.js";
export type { AlarmPresentation, PauseView, PresentedAlarm } from "../alarm/alarm-presentation.js";
