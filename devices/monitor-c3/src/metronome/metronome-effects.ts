import type { MonitorC3SetupProfile } from "@openresus/protocol";

import type { MetronomeMode, MetronomeState } from "./metronome-model.js";

/** A timer of the region `metronome`, by name (13-statechart, "Timers"). */
export type MetronomeTimerName = "tock" | "ventilation" | "ventCue";

/** The timers of the region `metronome`: the machine cancels them with the mission (C3-PWR-027). */
export const METRONOME_TIMER_NAMES: readonly MetronomeTimerName[] = [
  "tock",
  "ventilation",
  "ventCue",
];

/** A timer starts, or restarts when it runs (`delayMs`), or stops (`undefined`). */
export interface MetronomeTimerEffect {
  readonly kind: "timer";
  readonly name: MetronomeTimerName;
  readonly delayMs: number | undefined;
}

/** The tones of the metronome (C3-CPR-008, C3-CPR-009, C3-CPR-010). */
export type MetronomeTone = "tone-metronome" | "tone-metronome-high" | "tone-ventilation";

/** A tone starts (`tone:`) or stops (`tone-stop:`). */
export interface MetronomeToneEffect {
  readonly kind: "tone";
  readonly id: MetronomeTone;
  readonly on: boolean;
}

/** The metronome reports its pattern to the server: `send:cprMetronome` (CP13, CP14, CP20 to CP22); `undefined` means it stopped. */
export interface MetronomeSendEffect {
  readonly kind: "send";
  readonly mode: MetronomeMode | undefined;
}

/** The device writes a line into the event log: `log:<text>` (C3-CPR-019). */
export interface MetronomeLogEffect {
  readonly kind: "log";
  readonly text: string;
}

/** The menu changes the volume of a tone source for the mission: `sound.volume` (CP24). */
export interface MetronomeVolumeEffect {
  readonly kind: "volume";
  readonly source: "compression" | "ventilation";
  readonly volume: number;
}

/** What a step of the region asks of the machine besides the new state. */
export type MetronomeEffect =
  | MetronomeTimerEffect
  | MetronomeToneEffect
  | MetronomeSendEffect
  | MetronomeLogEffect
  | MetronomeVolumeEffect;

/** What a step looks at besides the state of the region and the event. */
export interface MetronomeInput {
  /** The setup profile in force: rates, ventilation times, volumes and the autostart. */
  readonly setup: MonitorC3SetupProfile;
}

/** The result of a step: the new state and the effects, in order. */
export interface MetronomeStep {
  readonly state: MetronomeState;
  readonly effects: readonly MetronomeEffect[];
}

/**
 * Starts a timer.
 *
 * @param name - The timer.
 * @param delayMs - The delay in milliseconds.
 * @returns The effect.
 */
export function startMetronomeTimer(
  name: MetronomeTimerName,
  delayMs: number,
): MetronomeTimerEffect {
  return { kind: "timer", name, delayMs };
}

/**
 * Stops a timer.
 *
 * @param name - The timer.
 * @returns The effect.
 */
export function stopMetronomeTimer(name: MetronomeTimerName): MetronomeTimerEffect {
  return { kind: "timer", name, delayMs: undefined };
}
