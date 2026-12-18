import type { Ecg12SendTimerName, Ecg12TimerName } from "../ecg12/index.js";
import type { FieldId } from "../menus/field-order.js";
import type { LineKey, TechnicalKey } from "../messages/message-keys.js";
import type { MessageParams } from "../messages/message-model.js";
import type { MetronomeTimerName } from "../metronome/metronome-effects.js";
import type { NibpTimerName } from "../nibp/nibp-effects.js";
import type { PacerTimerName } from "../pacer/pacer-effects.js";
import type { DefibTarget } from "../pacer/pacer-model.js";
import type { Volume } from "../sound/gain.js";
import type { ToneId } from "../sound/tone-table.js";
import type { VoiceId } from "../sound/voice-files.js";
import type { SyncMode } from "../sync/sync-model.js";
import type { TherapyTimerName } from "../therapy/therapy-effects.js";
import type { Ecg12SendStartEvent } from "./ecg12-send-events.js";
import type { HoldKey } from "./keys.js";

/** The timers of the machine (13-statechart, "Timers"); each fires `timer.<name>` on the injected clock. */
export type TimerName =
  | "onHold"
  | "powerOffPrompt"
  | "shutdown"
  | "mainsDisplay"
  | "runTime"
  | "powerDown"
  | "codeRetry"
  | "highlight"
  | "menu"
  | "softkeyMenu"
  | "statusPhase"
  | "voiceDue"
  | "voiceLength"
  | "startupTone"
  | "leadOff"
  | "hrFirst"
  | "hrNoBeat"
  | "heartFlash"
  | "spo2Ready"
  | "spo2Second"
  | "co2Ready"
  | "co2Update"
  | NibpTimerName
  | TherapyTimerName
  | MetronomeTimerName
  | PacerTimerName
  | Ecg12TimerName
  | Ecg12SendTimerName
  | `hold.${HoldKey}`;

/** A timer fired. */
export interface TimerEvent {
  readonly type: `timer.${TimerName}`;
}

/** The timer of a timed message-line item ended (MS05). */
export interface TimerMsgEvent {
  readonly type: "timer.msg";
  readonly key: LineKey;
}

/** The battery slots or mains changed: the region `prompt` looks at the count again (PW24, PW27). */
export interface PowerEvaluateEvent {
  readonly type: "power.evaluate";
}

/**
 * The battery slots or mains changed: the root states look at the supply (PW28) and the technical
 * texts of the batteries follow (PW30). It is a separate event because XState runs a transition of
 * a parallel state only when no region takes the event, and the supply must not depend on which
 * region takes `power.evaluate`.
 */
export interface PowerSupplyEvent {
  readonly type: "power.supply";
}

/** The region `mode` entered a mode (OM01 to OM13); the other regions follow. */
export interface ModeEnterEvent {
  readonly type: "mode.enterMonitoring" | "mode.enterAed" | "mode.enterManual" | "mode.enterPacer";
}

/** The region `mode` left AED mode (SN06). */
export interface ModeLeftAedEvent {
  readonly type: "mode.leftAed";
}

/** The region `mode` left pacer mode; the pacer panel goes before the next mode is entered (PA28, PA29, PA39). */
export interface ModeLeftPacerEvent {
  readonly type: "mode.leftPacer";
}

/** Manual mode needs the access code (PW34). */
export interface CodeRequestEvent {
  readonly type: "code.request";
}

/** The correct access code was entered (PW35, OM11). */
export interface CodeAcceptedEvent {
  readonly type: "code.accepted";
}

/** The access-code prompt was cancelled (PW38, OM12). */
export interface CodeCancelledEvent {
  readonly type: "code.cancelled";
}

/** A text is added to the region `messages` (MS01, MS02, MS04). */
export interface MsgAddEvent {
  readonly type: "msg.add";
  readonly key: TechnicalKey | LineKey;
  /** The module or electrode a technical text is about; 0 when it exists once. */
  readonly instance?: number;
  readonly params?: MessageParams;
  /** The lifetime of a timed message-line item in milliseconds. */
  readonly durationMs?: number;
}

/** A text is removed from the region `messages` (MS03, MS05). */
export interface MsgRemoveEvent {
  readonly type: "msg.remove";
  readonly key: TechnicalKey | LineKey;
  /** The module or electrode; every instance of a technical text when omitted. */
  readonly instance?: number;
}

/** The Not Implemented notice is asked for (NI33); the part `notice` of the region `messages` handles it. */
export interface NoticeShowEvent {
  readonly type: "notice.show";
}

/**
 * The pacer part of `noticeAllowed` became false: a pacer prompt opened or the placement picture
 * appeared (C3-PAC-094). A notice already shown ends and is not shown again (OQ-823); the open
 * menus of monitoring mode close (OQ-824). Raised by the region `pacer`.
 */
export interface NoticeBlockedEvent {
  readonly type: "notice.blocked";
}

/** A menu asks to close and leave its field highlighted (UI42). */
export interface UiMenuCloseEvent {
  readonly type: "ui.menu.close";
}

/** A value of a context menu row was confirmed; the owning area applies it (MO12). */
export interface MenuSelectEvent {
  readonly type: "menu.select";
  readonly field: FieldId;
  readonly rowId: string;
  readonly valueIndex: number;
}

/** An action row of a context menu was pressed; the owning area acts (UI10). */
export interface MenuActionEvent {
  readonly type: "menu.action";
  readonly field: FieldId;
  readonly rowId: string;
}

/** A softkey menu applies its highlighted entry; the owning area acts (UI27, MO02). */
export interface SoftkeyMenuApplyEvent {
  readonly type: "softkeyMenu.apply";
  readonly menuId: string;
  readonly entryId: string;
}

/** The number of a softkey menu row was confirmed (CP09). */
export interface SoftkeyMenuNumberEvent {
  readonly type: "softkeyMenu.number";
  readonly menuId: string;
  readonly entryId: string;
  readonly value: number;
}

/** A region asks for a voice prompt, now or after a delay (SN01, SN02). */
export interface SoundVoiceEvent {
  readonly type: "sound.voice";
  readonly id: VoiceId;
  readonly delayMs: number;
}

/** A region drops the prompts that wait for their time: the state they described has changed (C3-SND-011, C3-AED-086, OQ-802). */
export interface SoundVoiceDropEvent {
  readonly type: "sound.voiceDrop";
}

/** A region asks for a tone (SN08). */
export interface SoundToneEvent {
  readonly type: "sound.tone";
  readonly id: ToneId;
  /** The pitch in Hz when it differs from the tone table: the `Dynamic` QRS/pulse tone (C3-ECG-022, OQ-588). */
  readonly pitchHz?: number;
}

/** A region asks to stop a tone (SN09). */
export interface SoundToneStopEvent {
  readonly type: "sound.toneStop";
  readonly id: ToneId;
}

/** The volume source a mission can change (C3-SND-015). */
export type VolumeSource = "compression" | "ventilation" | "qrs";

/** An area changes the volume of a source for the mission (CP24, MO02). */
export interface SoundVolumeEvent {
  readonly type: "sound.volume";
  readonly source: VolumeSource;
  readonly volume: Volume;
}

/** The auto lead of the region `ecg` has no valid source any more or has one again (EC05, EC06). */
export interface EcgSourceEvent {
  readonly type: "ecg.sourceLost" | "ecg.sourceSensed";
}

/** Manual mode was entered and its panel is drawn; the metronome autostarts (MA05, CP21). */
export interface ManualEnteredEvent {
  readonly type: "manual.entered";
}

/** The metronome pauses at ready (CP18), resumes (CP19) or stops (CP20); the region `metronome` takes them. */
export interface MetronomeControlEvent {
  readonly type: "metronome.pause" | "metronome.resume" | "metronome.stop";
}

/** The CPR timer reached the whole multiple `k` of the CPR interval (CT04); the reminder of manual mode follows (MA25). */
export interface CprIntervalReachedEvent {
  readonly type: "cpr.intervalReached";
  readonly k: number;
}

/** The sync menu applied a mode that differs from the stored one; a running sync hold follows it (SY09, OQ-801). */
export interface SyncChangedEvent {
  readonly type: "sync.changed";
  readonly mode: SyncMode;
}

/** The pacer became active or inactive; the ECG region prefers lead II while it is active (PA06, PA15, EC26). */
export interface PacerSignalEvent {
  readonly type: "pacer.start" | "pacer.stop";
}

/** `Switch off pacer?` was confirmed with `OK`: the pacer is reset and the region `mode` enters the mode of the key (PA37, OM13). */
export interface PacerDefibConfirmedEvent {
  readonly type: "pacer.defibConfirmed";
  readonly target: DefibTarget;
}

/** The events the regions raise between themselves, and the timers. */
export type InternalEvent =
  | Ecg12SendStartEvent
  | TimerEvent
  | TimerMsgEvent
  | PowerEvaluateEvent
  | PowerSupplyEvent
  | ModeEnterEvent
  | ModeLeftAedEvent
  | ModeLeftPacerEvent
  | CodeRequestEvent
  | CodeAcceptedEvent
  | CodeCancelledEvent
  | MsgAddEvent
  | MsgRemoveEvent
  | NoticeShowEvent
  | NoticeBlockedEvent
  | UiMenuCloseEvent
  | MenuSelectEvent
  | MenuActionEvent
  | SoftkeyMenuApplyEvent
  | SoftkeyMenuNumberEvent
  | SoundVoiceEvent
  | SoundVoiceDropEvent
  | SoundToneEvent
  | SoundToneStopEvent
  | SoundVolumeEvent
  | EcgSourceEvent
  | ManualEnteredEvent
  | MetronomeControlEvent
  | CprIntervalReachedEvent
  | SyncChangedEvent
  | PacerSignalEvent
  | PacerDefibConfirmedEvent;
