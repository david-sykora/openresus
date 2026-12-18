import { AUDIO_OFF_GROUPS } from "../alarm/audio-off-groups.js";
import { NO_VALUES } from "../menus/menu-definition.js";
import { liveMenus, sceneOf } from "../menus/menu-scene.js";
import { ALARMS_SETUP_ID } from "../menus/panel-ids.js";
import { PATIENT_BOX_ID } from "./screen-targets.js";

import type { PanelEffect, PanelEnvironment, PanelResult } from "../menus/panel-result.js";
import type { MachineContext } from "./context.js";
import type { MonitorB8Event } from "./events.js";

/** The result of closing whatever is open (UI03, UI11). */
export const CLOSED_PANEL: PanelResult = { state: undefined, focus: undefined, effects: [] };

/** What the machine does with the result of the panel reducer. */
export interface PanelOutcome {
  /** The context fields to replace. */
  readonly assign: Partial<MachineContext>;
  /** The events to raise, in order. */
  readonly raise: readonly MonitorB8Event[];
}

/**
 * What the reducer reads of the machine: its menus and the values the open menu shows from the
 * settings in force.
 *
 * @param context - The context of the machine.
 * @returns The environment of the reducer.
 */
export function panelEnvironment(context: MachineContext): PanelEnvironment {
  const scene = sceneOf(context);
  const menus = liveMenus(context.menus, scene);
  const menu = context.panel === undefined ? undefined : menus(context.panel.menu);
  return { menus, values: menu?.valuesOf?.(context.settings, scene) ?? NO_VALUES };
}

/** The id of the radio group of `Set audible alarms permanently Off` (B8-ALM-150). */
export const AUDIO_GROUP_CONTROL = "audioOffGroup";

/** A value that was set: the radio group of the audio-off group is the event of the alarm system (B8-ALM-150, OQ-1475), any other value applies to the settings (B8-SCR-078). */
function valueSetEvent(control: string, value: number): MonitorB8Event {
  const group = control === AUDIO_GROUP_CONTROL ? AUDIO_OFF_GROUPS.at(value) : undefined;
  return group === undefined
    ? { type: "panel.valueSet", control, value }
    : { type: "audio.groupSelect", group };
}

function eventOfEffect(effect: PanelEffect): MonitorB8Event {
  switch (effect.type) {
    case "notice":
      return { type: "notice.show" };
    case "raise":
      return effect.event;
    case "valueSet":
      return valueSetEvent(effect.control, effect.value);
  }
}

/** The limits kept for `Undo Settings` end with the opening of the `Alarms Setup` panel: they stay only while that menu is open (B8-ALM-194). */
function undoAfter(context: MachineContext, result: PanelResult): Partial<MachineContext> {
  return context.limitUndo !== undefined && result.state?.menu !== ALARMS_SETUP_ID
    ? { limitUndo: undefined }
    : {};
}

/**
 * Turns the result of the panel reducer into context changes and events: the panel and its flag,
 * the waveform sweeps that start again when the panel opens or closes (B8-SCR-033), the focus (the
 * patient box after a panel closed by any route, B8-SCR-089) and the effects as events.
 *
 * @param context - The context before.
 * @param result - The result of the reducer.
 * @returns What to assign and raise.
 */
export function panelOutcome(context: MachineContext, result: PanelResult): PanelOutcome {
  const open = result.state !== undefined;
  const closed = !open && context.panel !== undefined;
  const focus = closed ? PATIENT_BOX_ID : result.focus;
  return {
    assign: {
      panel: result.state,
      panelOpen: open,
      ...(open === context.panelOpen ? {} : { wavesStartedAt: context.clock.now() }),
      ...(focus === undefined ? {} : { focus }),
      ...undoAfter(context, result),
    },
    raise: result.effects.map(eventOfEffect),
  };
}

/** The part of the XState `enqueue` object that a panel outcome needs. */
export interface OutcomeQueue {
  readonly assign: (changes: Partial<MachineContext>) => void;
  readonly raise: (event: MonitorB8Event) => void;
}

/**
 * Applies an outcome: the context changes first, then the raised events in order.
 *
 * @param outcome - What to assign and raise.
 * @param queue - The `enqueue` object of an `enqueueActions` action.
 */
export function applyOutcome(outcome: PanelOutcome, queue: OutcomeQueue): void {
  queue.assign(outcome.assign);
  outcome.raise.forEach((raised) => {
    queue.raise(raised);
  });
}
