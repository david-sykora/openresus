import type { AlarmStateTrigger } from "../alarm/alarm-state.js";
import type { VolumeLevel } from "../sound/gain.js";
import type { VoiceId } from "../sound/voice-table.js";

/** The two tones of a charge (D3-MAN-030, D3-MAN-033). */
export type ChargeToneId = "tone-charging" | "tone-charge-done";

/** `tone-key` plays once (an energy step of a held key, D3-MAN-019). */
export interface KeyToneEffect {
  readonly kind: "keyTone";
}

/** `tone-charging` starts with the charge time as the length of its sweep (D3-MAN-030). */
export interface ChargingToneEffect {
  readonly kind: "chargingTone";
  readonly chargeTimeS: number;
  readonly volume: VolumeLevel;
}

/** `tone-charge-done` starts and repeats until the charge ends (D3-MAN-033). */
export interface ChargeDoneToneEffect {
  readonly kind: "chargeDoneTone";
  readonly volume: VolumeLevel;
}

/** A charge tone stops at once. */
export interface StopToneEffect {
  readonly kind: "stopTone";
  readonly tone: ChargeToneId;
}

/** A delivered shock: the device action `defibrillate` (D3-MAN-043, D3-SYN-016). */
export interface DefibrillateEffect {
  readonly kind: "defibrillate";
  readonly energyJ: number;
  readonly synchronized: boolean;
  readonly shockNumber: number;
  readonly atMs: number;
}

/** The sync flag changed: the device action `syncChanged` (D3-SYN-020). */
export interface SyncChangedEffect {
  readonly kind: "syncChanged";
  readonly on: boolean;
  readonly atMs: number;
}

/** A trigger of the alarm state of 05 (D3-SYN-006, D3-MAN-006): the machine applies it through the seam. */
export interface AlarmEffect {
  readonly kind: "alarm";
  readonly trigger: AlarmStateTrigger;
}

/** A shock was delivered: the ECG channel starts a relearn (D3-ECG-050, EC07). */
export interface ShockDeliveredEffect {
  readonly kind: "shockDelivered";
}

/**
 * A voice prompt of the AED mode is queued; `trigger` names the AED state that justifies it, so the
 * queue drops it when that state has ended before its turn (D3-SND-026, D3-AED-105).
 */
export interface VoiceEffect {
  readonly kind: "voice";
  readonly id: VoiceId;
  readonly trigger: string;
}

/** The voice queue is cleared: the AED mode ends (D3-SND-026). */
export interface ClearVoicesEffect {
  readonly kind: "clearVoices";
}

/** A new shock advisory analysis began: the device action `analysisStarted` (D3-AED-032). */
export interface AnalysisStartedEffect {
  readonly kind: "analysisStarted";
  readonly atMs: number;
}

/** The analysis decided: the device action `analysisDecided` (D3-AED-035). */
export interface AnalysisDecidedEffect {
  readonly kind: "analysisDecided";
  readonly decision: "shock" | "noShock";
  readonly atMs: number;
}

/** The CPR status asks the metronome of 07 to start or to stop (D3-AED-081, D3-AED-083). */
export interface MetronomeRequestEffect {
  readonly kind: "metronome";
  readonly action: "start" | "stop";
}

/**
 * What a step of the therapy asks of the outside, in order. The pure steps return them, the machine
 * carries them out (sounds, device actions, the alarm seam, the relearn of the ECG).
 */
export type TherapyEffect =
  | KeyToneEffect
  | ChargingToneEffect
  | ChargeDoneToneEffect
  | StopToneEffect
  | DefibrillateEffect
  | SyncChangedEffect
  | AlarmEffect
  | ShockDeliveredEffect
  | VoiceEffect
  | ClearVoicesEffect
  | AnalysisStartedEffect
  | AnalysisDecidedEffect
  | MetronomeRequestEffect;

/** The effects that start or stop a sound: the key tone and the two charge tones. */
export type ToneEffect = KeyToneEffect | ChargingToneEffect | ChargeDoneToneEffect | StopToneEffect;

/** The effects that send a device action. */
export type ActionEffect =
  DefibrillateEffect | SyncChangedEffect | AnalysisStartedEffect | AnalysisDecidedEffect;

/** The effects that plan or clear voice prompts. */
export type VoiceQueueEffect = VoiceEffect | ClearVoicesEffect;

/**
 * Whether an effect starts or stops a sound.
 *
 * @param effect - The effect.
 * @returns `true` for the key tone and the charge tones.
 */
export function isToneEffect(effect: TherapyEffect): effect is ToneEffect {
  return (
    effect.kind === "keyTone" ||
    effect.kind === "chargingTone" ||
    effect.kind === "chargeDoneTone" ||
    effect.kind === "stopTone"
  );
}

/**
 * Whether an effect sends a device action.
 *
 * @param effect - The effect.
 * @returns `true` for the shock, the sync flag and the analysis actions.
 */
export function isActionEffect(effect: TherapyEffect): effect is ActionEffect {
  return (
    effect.kind === "defibrillate" ||
    effect.kind === "syncChanged" ||
    effect.kind === "analysisStarted" ||
    effect.kind === "analysisDecided"
  );
}

/**
 * Whether an effect plans or clears voice prompts.
 *
 * @param effect - The effect.
 * @returns `true` for a voice prompt and for the clearing of the queue.
 */
export function isVoiceQueueEffect(effect: TherapyEffect): effect is VoiceQueueEffect {
  return effect.kind === "voice" || effect.kind === "clearVoices";
}
