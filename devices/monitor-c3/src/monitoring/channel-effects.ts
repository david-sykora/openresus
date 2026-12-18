import type { TechnicalKey } from "../messages/message-keys.js";
import type { MessageParams } from "../messages/message-model.js";
import type { HeartSymbol } from "./channel-state.js";

/** A timer of the channels, by name (13-statechart, "Timers"). */
export type ChannelTimer =
  | "leadOff"
  | "hrFirst"
  | "hrNoBeat"
  | "heartFlash"
  | "spo2Ready"
  | "spo2Second"
  | "co2Ready"
  | "co2Update";

/** A technical text is added or removed (`msg+`, `msg-`). */
export interface MessageEffect {
  readonly kind: "message";
  readonly add: boolean;
  readonly key: TechnicalKey;
  readonly params?: MessageParams;
}

/** A timer starts, or restarts when it runs (`delayMs`), or stops (`undefined`). */
export interface TimerEffect {
  readonly kind: "timer";
  readonly name: ChannelTimer;
  readonly delayMs: number | undefined;
}

/** The channel tells another region what happened (`raise:`). */
export interface RaiseEffect {
  readonly kind: "raise";
  readonly event: "ecg.sourceLost" | "ecg.sourceSensed";
}

/** The QRS/pulse tone sounds (`tone:tone-qrs`), at a pitch other than the table's when given. */
export interface ToneEffect {
  readonly kind: "tone";
  readonly pitchHz?: number;
}

/** The heart symbol of curve field 1 lights in a colour (SP11). */
export interface HeartEffect {
  readonly kind: "heart";
  readonly symbol: Exclude<HeartSymbol, "off">;
}

/** What a channel asks of the machine besides its new state. */
export type ChannelEffect = MessageEffect | TimerEffect | RaiseEffect | ToneEffect | HeartEffect;

/** The result of a step of a channel: the new state and the effects, in order. */
export interface ChannelStep<TState> {
  readonly state: TState;
  readonly effects: readonly ChannelEffect[];
}

/**
 * Starts a timer.
 *
 * @param name - The timer.
 * @param delayMs - The delay in milliseconds.
 * @returns The effect.
 */
export function startTimerEffect(name: ChannelTimer, delayMs: number): TimerEffect {
  return { kind: "timer", name, delayMs };
}

/**
 * Stops a timer.
 *
 * @param name - The timer.
 * @returns The effect.
 */
export function stopTimerEffect(name: ChannelTimer): TimerEffect {
  return { kind: "timer", name, delayMs: undefined };
}

/**
 * Adds a technical text.
 *
 * @param key - The text.
 * @param params - Its values.
 * @returns The effect.
 */
export function addMessageEffect(key: TechnicalKey, params?: MessageParams): MessageEffect {
  return { kind: "message", add: true, key, ...(params === undefined ? {} : { params }) };
}

/**
 * Removes a technical text.
 *
 * @param key - The text.
 * @returns The effect.
 */
export function removeMessageEffect(key: TechnicalKey): MessageEffect {
  return { kind: "message", add: false, key };
}
