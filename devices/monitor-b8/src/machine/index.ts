/**
 * The MonitorB8 machine and what is derived from its state.
 *
 * @packageDocumentation
 */
export { eventOfCommand } from "./command-events.js";
export type { MachineContext, MachineInput, PendingProfile } from "./context.js";
export type { MachineEffect, SendActionEffect } from "./effects.js";
export type {
  AlarmsSetupOpenEvent,
  AlarmWakeEvent,
  HomeKeyEvent,
  KnobPressEvent,
  KnobRotateEvent,
  MainsSource,
  MonitorB8Event,
  NibpArmFailureEvent,
  NibpFailNowEvent,
  NibpWakeEvent,
  NoticeShowEvent,
  PressPowerEvent,
  SelectionEvent,
  ServerSetMainsEvent,
  SetupChangedEvent,
  TimerL12AnalysisEvent,
  TimerL12ReadyEvent,
  TimerMsgEvent,
  TouchPressEvent,
  TouchReleaseEvent,
  TraineeSettingsEvent,
  TwelveLeadInputEvent,
  WindowId,
  WindowOpenEvent,
} from "./events.js";
export type { AudioEvent, LaterTaskEvent, NibpKeyEvent } from "./key-events.js";
export {
  alarmDisplayEdgeOf,
  alarmSignalsFor,
  alarmToneSignalsFor,
  audioPauseKeyYellowOf,
  iconSlotFor,
  windowAlarmsFor,
  displayedValuesFor,
} from "./alarm-selectors.js";
export { KEY_EVENTS, menuKeysOf } from "./menu-bar.js";
export type { MenuKeyView } from "./menu-bar.js";
export { monitorB8Machine } from "./monitor-b8-machine.js";
export type { TargetView } from "./target-view.js";
export {
  HOME_KEY_ID,
  ICON_SLOT_ID,
  PATIENT_BOX_ID,
  TIME_BOX_ID,
  mainScreenTargets,
  screenTargets,
  windowTargetId,
} from "./screen-targets.js";
export {
  alarmAreaOf,
  alarmListOf,
  indicatorsOf,
  isPowered,
  monitorViewOf,
  nibpViewOf,
  panelViewOf,
  poweringDownShown,
  powerStateOf,
  screenViewOf,
  statusOf,
  twelveLeadViewOf,
  waveformAreaOf,
} from "./selectors.js";
export type {
  Indicators,
  MachineSnapshot,
  PanelView,
  PowerState,
  ScreenView,
  WaveformOrigin,
} from "./selectors.js";
