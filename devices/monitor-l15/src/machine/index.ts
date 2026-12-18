/**
 * The MonitorL15 machine and what is derived from its state: LEDs and screens.
 *
 * @packageDocumentation
 */
export { eventOfCommand } from "./command-events.js";
export { createInitialContext } from "./context.js";
export type {
  DecisionOverride,
  MachineContext,
  MachineInput,
  MessagesState,
  ModuleReadiness,
  OutlineArea,
  RestorableSettings,
  StartMode,
} from "./context.js";
export type {
  LogEventEffect,
  MachineEffect,
  OpenTwelveLeadEffect,
  PlayToneEffect,
  PlayVoiceEffect,
  RecordTwelveLeadEffect,
  SendActionEffect,
  StopToneEffect,
  StopVoiceEffect,
  ToneId,
  VoiceId,
} from "./effects.js";
export { selectDisplayMode } from "./display.js";
export type { DisplayMode } from "./display.js";
export { DISCHARGE_DIM_MS } from "./constants.js";
export { CONTROL_IDS } from "./events.js";
export type { ControlId, MachineEvent } from "./events.js";
export { LED_IDS, deriveLeds, deriveLedsFromInputs, ledOf, selectLedInputs } from "./leds.js";
export type { FlashPattern, LedId, LedInputs, LedState, LedStates } from "./leds.js";
export { monitorL15Machine } from "./monitor-l15-machine.js";
export { selectScreen, showsChannels } from "./screens.js";
export type { ScreenId } from "./screens.js";
export type { MachineSnapshot } from "./snapshot.js";
export { ENERGY_LEVELS, protocolEnergy, stepEnergy } from "./energy.js";
export { chargeFraction, chargeTimeMs, storedEnergyJ } from "./charge.js";
export {
  aedDischargeDim,
  aedEnergyJ,
  aedPictureFlashOn,
  aedScreenOf,
  cprCountdownText,
  initialCprPrompt,
  selectAedPanel,
} from "./aed-view.js";
export type { AedPanelId, AedScreenId } from "./aed-view.js";
export { chargeProgress, pictureFlashOn, selectTherapyPanel, tilesGrey } from "./therapy-view.js";
export type { ChargeProgress, TherapyPanelId, TherapyScreenId } from "./therapy-view.js";
export type { ManualDialogScreenId } from "./manual-dialog-view.js";
export { manualDialogScreenOf } from "./manual-dialog-view.js";
export type {
  ConfirmDialogState,
  ManualDialog,
  PasscodeDialogState,
  PulsePrompt,
  TherapyContext,
} from "./therapy-context.js";
export { PASSCODE_DIGITS } from "./aed-options.js";
export { selectMonitoring } from "./monitoring-view.js";
export type { Co2Phase, MonitoringView, Spo2Phase } from "./monitoring-view.js";
export type { HrSource } from "./monitoring-signals.js";
export type { PacerContext, PacerMode, PacerPulse, PacingReport } from "./pacer-context.js";
export { pacerRefractoryMs, pacingOverlayOf } from "./pacer-overlay.js";
export {
  pacerFieldsOf,
  pacerLineShows,
  pacingScreenOf,
  selectMessageState,
  selectPacingDialog,
} from "./pacer-view.js";
export type {
  PacerFields,
  PacerLineScreenId,
  PacingDialogScreenId,
  PacingDialogView,
} from "./pacer-view.js";
export { pacingReportOf } from "./pacer-state.js";
export { nibpStatusOf, selectNibp } from "./nibp-view.js";
export type { NibpView } from "./nibp-view.js";
