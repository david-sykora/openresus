/**
 * The events that the menu bar and the menus raise for functions that are not the panel's own: the
 * NIBP keys and buttons, the audio pause key and the audio controls of the `Audible & Visual` tab,
 * the limit buttons of the `Alarm Limits` tab and the 12-lead view (B8-SCR-058, B8-SCR-059,
 * B8-SCR-061, B8-OPT-052, B8-ALM-132, B8-ALM-133, B8-ALM-150).
 */

import type { AudioOffGroup } from "../alarm/audio-off-groups.js";

/** A release on the `NIBP Start` key or the menu button `Start Manual NIBP` (B8-NBP-010, B8-NBP-012); starts or cancels a measurement. */
export interface NibpStartKeyEvent {
  readonly type: "nibp.startKey";
}

/** A release on the `NIBP Auto Start` key or the menu button `Start Cycling` (B8-NBP-011, B8-NBP-012); starts or stops cycling. */
export interface NibpAutoKeyEvent {
  readonly type: "nibp.autoKey";
}

/** A release on the menu button `Start STAT` / `Stop STAT` (B8-NBP-012, B8-NBP-050 to B8-NBP-053). */
export interface NibpStatKeyEvent {
  readonly type: "nibp.statKey";
}

/** A release on the audio pause key (B8-SCR-061, B8-ALM-120 to B8-ALM-127). */
export interface AudioPauseKeyEvent {
  readonly type: "audio.pauseKey";
}

/** `Pause All Audio for 5 min` of the `Audible & Visual` tab (B8-ALM-132). */
export interface AudioPauseAllEvent {
  readonly type: "audio.pauseAll5";
}

/** `Activate All Audible Alarms` of the `Audible & Visual` tab (B8-ALM-133). */
export interface AudioActivateAllEvent {
  readonly type: "audio.activateAll";
}

/** A radio button of `Set audible alarms permanently Off` was chosen (B8-ALM-150). */
export interface AudioGroupSelectEvent {
  readonly type: "audio.groupSelect";
  readonly group: AudioOffGroup;
}

/** `Auto Limits` of the `Alarm Limits` tab (B8-ALM-190 to B8-ALM-192, B8-ALM-195). */
export interface AutoLimitsEvent {
  readonly type: "alarmLimits.auto";
}

/** `Default Limits` of the `Alarm Limits` tab (B8-ALM-193, B8-ALM-195). */
export interface DefaultLimitsEvent {
  readonly type: "alarmLimits.default";
}

/** `Undo Settings` of the `Alarm Limits` tab (B8-ALM-194, B8-ALM-195). */
export interface UndoLimitsEvent {
  readonly type: "alarmLimits.undo";
}

/** A release on `12 Lead, Analysis` of the Procedures menu (B8-OPT-052); opens the 12-lead view. */
export interface TwelveLeadOpenEvent {
  readonly type: "twelveLead.open";
}

/** The NIBP events of a key or a menu button. */
export type NibpKeyEvent = NibpStartKeyEvent | NibpAutoKeyEvent | NibpStatKeyEvent;

/** The audio events of the key and of the `Audible & Visual` tab. */
export type AudioEvent =
  AudioPauseKeyEvent | AudioPauseAllEvent | AudioActivateAllEvent | AudioGroupSelectEvent;

/** The events of the three limit buttons of the `Alarm Limits` tab. */
export type AlarmLimitsEvent = AutoLimitsEvent | DefaultLimitsEvent | UndoLimitsEvent;

/** The events of the keys and menus whose functions are not the panel's own. */
export type LaterTaskEvent = NibpKeyEvent | AudioEvent | AlarmLimitsEvent | TwelveLeadOpenEvent;
