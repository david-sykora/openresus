import type { MonitorB8Status } from "@openresus/protocol";

import { areaEntriesOf, rankedAlarmsOf } from "../alarm/alarm-list.js";
import { NO_VALUES } from "../menus/menu-definition.js";
import { liveMenus, sceneOf } from "../menus/menu-scene.js";
import { selectAlarmArea } from "../messages/message-model.js";
import { monitorViewOf as monitorViewFrom } from "../monitoring/monitor-view.js";
import { nibpStatusOf } from "../nibp/nibp-signals.js";
import { nibpViewOf as nibpViewFrom, windowViewOf } from "../nibp/nibp-view.js";
import { areaWithPanel } from "../screen/field-layout.js";

export { twelveLeadViewOf } from "./twelve-lead-store.js";

import type { RankedAlarm } from "../alarm/alarm-list.js";
import type { AlarmLightColour, AlarmSignals } from "../alarm/alarm-signals.js";
import type { MenuDefinition, PanelValues } from "../menus/menu-definition.js";
import type { PanelState } from "../menus/panel-state.js";
import type { AreaBox } from "../messages/message-model.js";
import type { MonitorView } from "../monitoring/monitor-view.js";
import type { NibpWindowView } from "../nibp/nibp-view.js";
import type { WaveformArea } from "../screen/field-layout.js";
import type { MachineContext } from "./context.js";
import type { monitorB8Machine } from "./monitor-b8-machine.js";
import type { SnapshotFrom } from "xstate";

/** The state of the MonitorB8 machine. */
export type MachineSnapshot = SnapshotFrom<typeof monitorB8Machine>;

/** The power states of 03-power-and-setup. */
export type PowerState = "noPower" | "standby" | "starting" | "on" | "poweringDown" | "powerFail";

/**
 * The power state of the machine.
 *
 * @param snapshot - The state of the machine.
 * @returns The power state.
 */
export function powerStateOf(snapshot: MachineSnapshot): PowerState {
  if (snapshot.matches({ on: "poweringDown" })) {
    return "poweringDown";
  }
  const states = ["on", "starting", "powerFail", "noPower"] as const;
  return states.find((state) => snapshot.matches(state)) ?? "standby";
}

/**
 * Whether the device is switched on: `starting`, `on` or `poweringDown` (B8-PWR-047).
 *
 * @param snapshot - The state of the machine.
 * @returns `true` while switched on.
 */
export function isPowered(snapshot: MachineSnapshot): boolean {
  return snapshot.matches("on") || snapshot.matches("starting");
}

/**
 * What the screen shows (B8-CTL-003, B8-PWR-010, B8-PWR-017): black in `noPower`, `standby`,
 * `powerFail` and the first second of the start-up, the welcome screen, or the normal screen.
 */
export type ScreenView = "dark" | "welcome" | "main";

/**
 * The screen the machine is showing.
 *
 * @param snapshot - The state of the machine.
 * @returns The screen.
 */
export function screenViewOf(snapshot: MachineSnapshot): ScreenView {
  if (snapshot.matches({ starting: "welcome" })) {
    return "welcome";
  }
  return snapshot.matches("on") ? "main" : "dark";
}

/**
 * Whether the `Powering Down` window covers the screen (B8-PWR-021).
 *
 * @param snapshot - The state of the machine.
 * @returns `true` in `poweringDown`.
 */
export function poweringDownShown(snapshot: MachineSnapshot): boolean {
  return snapshot.matches({ on: "poweringDown" });
}

/** The four indicators of the front (B8-CTL-050 to B8-CTL-056). */
export interface Indicators {
  /** `power_led` is lit (B8-PWR-030). */
  readonly power: boolean;
  /** `mains_led` is lit (B8-PWR-031). */
  readonly mains: boolean;
  /** The colour of the right part of the alarm light at this instant, `undefined` when unlit. */
  readonly rightLight: AlarmLightColour | undefined;
  /** The left part of the alarm light is lit blue. */
  readonly leftLight: boolean;
  /** `Alarm Light %` of the settings in force: the brightness of both parts (B8-ALM-103, B8-SET-226, OQ-1472). */
  readonly lightPercent: number;
}

/** The power-fail flash of the alarm light is not a setting of the alarms: it shines at full brightness (B8-CTL-054). */
const FULL_LIGHT_PERCENT = 100;

/**
 * The indicators derived from the machine (B8-PWR-030, B8-PWR-031, B8-CTL-050 to B8-CTL-055): the
 * power indicator in `starting`, `on` and `poweringDown`, the mains indicator whenever mains is
 * present, the alarm light by the alarm state while `on` and flashing yellow in the lit phase of
 * the power-fail alarm.
 *
 * @param snapshot - The state of the machine.
 * @param signals - The alarm signals.
 * @returns The indicators.
 */
export function indicatorsOf(snapshot: MachineSnapshot, signals: AlarmSignals): Indicators {
  const on = snapshot.matches("on");
  const powerFailLit = snapshot.matches({ powerFail: { alarm: "lit" } });
  return {
    power: isPowered(snapshot),
    mains: snapshot.context.mains,
    rightLight: on ? signals.rightLight : powerFailLit ? "yellow" : undefined,
    leftLight: on && signals.leftLight,
    lightPercent: on ? snapshot.context.settings.alarms.lightPercent : FULL_LIGHT_PERCENT,
  };
}

/**
 * The status the device reports (B8-PWR-047, B8-SET-001): `powered`, `mains` and the profile in
 * force always, the pending profile while one waits, and `nibp { measuring, intervalMin }` while
 * switched on.
 *
 * @param snapshot - The state of the machine.
 * @returns The status for the server.
 */
export function statusOf(snapshot: MachineSnapshot): MonitorB8Status {
  const { context } = snapshot;
  return {
    powered: isPowered(snapshot),
    setupProfileId: context.profileId,
    ...(context.pending === undefined ? {} : { pendingSetupProfileId: context.pending.profileId }),
    mains: context.mains,
    ...(isPowered(snapshot)
      ? { nibp: nibpStatusOf(context.nibp, context.settings.nibp.cycleTimeMin) }
      : {}),
  };
}

/**
 * The boxes of the alarm area (B8-MSG-002); empty outside `on` (B8-MSG-011).
 *
 * @param snapshot - The state of the machine.
 * @param nowMs - The time of the clock.
 * @returns The boxes from left to right.
 */
export function alarmAreaOf(snapshot: MachineSnapshot, nowMs: number): readonly AreaBox[] {
  return snapshot.matches("on")
    ? selectAlarmArea(
        snapshot.context.messages,
        areaEntriesOf(rankedAlarmsOf(snapshot.context.alarms)),
        nowMs,
      )
    : [];
}

/**
 * The alarms in the order of the alarm area with their priority, kind, box target and state
 * (B8-ALM-001, B8-ALM-009, B8-ALM-081); empty outside `on` (B8-ALM-010, B8-ALM-200). The alarm area,
 * the windows, the light and the sound read this list.
 *
 * @param snapshot - The state of the machine.
 * @returns The ranked alarms that are not pending.
 */
export function alarmListOf(snapshot: MachineSnapshot): readonly RankedAlarm[] {
  return snapshot.matches("on") ? rankedAlarmsOf(snapshot.context.alarms) : [];
}

/** The waveform area and the time its sweeps start at the left edge (B8-SCR-033). */
export interface WaveformOrigin {
  readonly area: WaveformArea;
  /** The clock time at which every sweep is at the left edge of the area. */
  readonly originMs: number;
}

/**
 * Where the sweeps of the waveform fields run: the area from the panel (x 0..958, or x 642..958
 * while a menu panel is open) and the time they started. A change of either redraws every field
 * from the left edge of the new area (B8-SCR-033).
 *
 * @param context - The context of the machine.
 * @returns The area and the origin of the sweeps.
 */
export function waveformAreaOf(
  context: Pick<MachineContext, "panelOpen" | "wavesStartedAt">,
): WaveformOrigin {
  return { area: areaWithPanel(context.panelOpen), originMs: context.wavesStartedAt };
}

/** The open menu panel as the screen draws it (B8-SCR-052). */
export interface PanelView {
  readonly menu: MenuDefinition;
  readonly state: PanelState;
  /** What the owner shows in the controls. */
  readonly values: PanelValues;
}

/**
 * The open panel: its menu, its state and the values its controls show.
 *
 * @param context - The context of the machine.
 * @returns The panel, or `undefined` on the main screen or for a menu the device does not have.
 */
export function panelViewOf(
  context: Pick<
    MachineContext,
    "panel" | "menus" | "settings" | "patient" | "nibp" | "apneaAlarmOn" | "limitUndo"
  >,
): PanelView | undefined {
  const { panel } = context;
  const scene = sceneOf(context);
  const menu = panel === undefined ? undefined : liveMenus(context.menus, scene)(panel.menu);
  return panel === undefined || menu === undefined
    ? undefined
    : { menu, state: panel, values: menu.valuesOf?.(context.settings, scene) ?? NO_VALUES };
}

/**
 * What the monitoring channels put on the screen: the values and texts of the windows and the rows
 * of the waveform fields, a pure function of the context (B8-MSG-010).
 *
 * @param context - The context of the machine.
 * @returns The view.
 */
export function monitorViewOf(
  context: Pick<MachineContext, "monitoring" | "settings" | "patient">,
): MonitorView {
  return monitorViewFrom({
    state: context.monitoring,
    settings: context.settings,
    patient: context.patient,
  });
}

/**
 * What the NIBP window shows at a time: the values or dashes, the mode text, the live cuff
 * pressure, the bar and the message (B8-NBP-002 to B8-NBP-009).
 *
 * @param context - The context of the machine.
 * @param nowMs - The clock time as the screen reads it.
 * @returns The view.
 */
export function nibpViewOf(
  context: Pick<MachineContext, "localTime" | "nibp">,
  nowMs: number,
): NibpWindowView {
  return windowViewOf(nibpViewFrom(context.nibp, nowMs), context.localTime);
}
