import { isAedPrompt } from "./voice-table.js";

import type { Volume } from "./gain.js";
import type { VoiceId } from "./voice-files.js";

/** A prompt that is due later (SN01). */
export interface QueuedVoice {
  readonly id: VoiceId;
  /** The clock time at which the prompt is due. */
  readonly dueAt: number;
}

/** The voice part of the region `sound`: the prompts due later and the prompt that plays. */
export interface VoiceState {
  readonly queue: readonly QueuedVoice[];
  readonly playing: VoiceId | undefined;
}

/** The voice of a device that was just switched on (C3-SND-020). */
export const SILENT_VOICE: VoiceState = { queue: [], playing: undefined };

/** The setup that decides whether a prompt may sound (C3-SND-011). */
export interface VoiceSettings {
  /** `voice.aedPrompts`: whether the spoken messages play in AED mode. */
  readonly aedPrompts: boolean;
  /** `voice.volume`: `off` or 3 to 10. */
  readonly volume: Volume;
}

/**
 * Puts a prompt on the queue, due at a later time (SN01).
 *
 * @param state - The voice state.
 * @param id - The prompt.
 * @param dueAt - The clock time at which it is due.
 * @returns The new state; the queue is ordered by due time, equal times by arrival.
 */
export function scheduleVoice(state: VoiceState, id: VoiceId, dueAt: number): VoiceState {
  const later = state.queue.findIndex((entry) => entry.dueAt > dueAt);
  const at = later < 0 ? state.queue.length : later;
  const queue = [...state.queue.slice(0, at), { id, dueAt }, ...state.queue.slice(at)];
  return { ...state, queue };
}

/**
 * The time of the earliest queued prompt.
 *
 * @param state - The voice state.
 * @returns The clock time, or `undefined` when nothing is queued.
 */
export function nextDueAt(state: VoiceState): number | undefined {
  return state.queue[0]?.dueAt;
}

/** The prompts that are due, and the state without them. */
export interface DueVoices {
  readonly state: VoiceState;
  readonly due: readonly VoiceId[];
}

/**
 * Takes the prompts that are due at `now` off the queue, in due order (SN02).
 *
 * @param state - The voice state.
 * @param now - The clock time.
 * @returns The prompts to play now and the state without them.
 */
export function takeDueVoices(state: VoiceState, now: number): DueVoices {
  const due = state.queue.filter((entry) => entry.dueAt <= now);
  return {
    state: { ...state, queue: state.queue.filter((entry) => entry.dueAt > now) },
    due: due.map((entry) => entry.id),
  };
}

/**
 * Whether a prompt may sound: an AED prompt only while `voice.aedPrompts` is on, the manual-mode
 * reminder regardless of it, and nothing while `voice.volume` is `off` (SN02, SN03, C3-SND-011).
 *
 * @param id - The prompt.
 * @param settings - The voice settings of the setup.
 * @returns `true` when the prompt plays.
 */
export function mayPlayVoice(id: VoiceId, settings: VoiceSettings): boolean {
  if (settings.volume === "off") {
    return false;
  }
  return !isAedPrompt(id) || settings.aedPrompts;
}

/** What starting a prompt does to the one that plays. */
export interface VoiceStart {
  readonly state: VoiceState;
  /** `true` when the prompt starts; `false` when the same prompt already plays and is not restarted (SN04). */
  readonly starts: boolean;
  /** The prompt that a new prompt stops at once (SN02, C3-SND-012). */
  readonly stopped: VoiceId | undefined;
}

/**
 * Starts a prompt: a playing prompt stops at once, the same prompt is not restarted (SN02, SN04,
 * C3-SND-012, OQ-778).
 *
 * @param state - The voice state.
 * @param id - The prompt.
 * @returns The new state and what to stop.
 */
export function startVoice(state: VoiceState, id: VoiceId): VoiceStart {
  if (state.playing === id) {
    return { state, starts: false, stopped: undefined };
  }
  return { state: { ...state, playing: id }, starts: true, stopped: state.playing };
}

/** The prompt has played to its end (SN05). */
export function finishVoice(state: VoiceState): VoiceState {
  return { ...state, playing: undefined };
}

/** What leaving AED mode does to the voice. */
export interface VoiceDrop {
  readonly state: VoiceState;
  /** The AED prompt that stops; `undefined` when none plays. */
  readonly stopped: VoiceId | undefined;
}

/**
 * Leaving AED mode: a playing AED prompt stops and the queued AED prompts are dropped; the
 * manual-mode reminder is not an AED prompt (SN06, C3-SND-011, C3-SND-012).
 *
 * @param state - The voice state.
 * @returns The new state and the prompt to stop.
 */
export function dropAedVoices(state: VoiceState): VoiceDrop {
  const stopsPlaying = state.playing !== undefined && isAedPrompt(state.playing);
  return {
    state: {
      queue: state.queue.filter((entry) => !isAedPrompt(entry.id)),
      playing: stopsPlaying ? undefined : state.playing,
    },
    stopped: stopsPlaying ? state.playing : undefined,
  };
}

/**
 * The prompts that still wait for their time are dropped because the state they described has
 * changed; the prompt that plays goes on (C3-SND-011, C3-AED-086, OQ-802).
 *
 * @param state - The voice state.
 * @returns The state without the queued AED prompts.
 */
export function dropQueuedVoices(state: VoiceState): VoiceState {
  return { ...state, queue: state.queue.filter((entry) => !isAedPrompt(entry.id)) };
}
