import { voiceSpecOf } from "./voice-table.js";

import type { VoiceId } from "./voice-table.js";

/**
 * A prompt that an owner triggered. `trigger` names the state that justifies it (for example the
 * AED analysis): a waiting prompt is dropped when its trigger no longer applies at the moment its
 * turn comes (D3-SND-026).
 */
export interface VoiceRequest {
  readonly id: VoiceId;
  readonly trigger: string;
}

/** The prompt that occupies the slot. */
export interface PlayingVoice {
  readonly id: VoiceId;
  /** The clock time at which the slot ends. */
  readonly endsAt: number;
}

/** The voice queue: one prompt in its slot and the prompts that wait, in the order of their triggers. */
export interface VoiceQueueState {
  readonly playing: PlayingVoice | undefined;
  readonly waiting: readonly VoiceRequest[];
}

/** A queue without a prompt: a device that was just switched on, and the state after a clear (D3-SND-026). */
export const EMPTY_VOICE_QUEUE: VoiceQueueState = { playing: undefined, waiting: [] };

/** A prompt that starts: which, and the clock time at which its slot began. */
export interface StartedVoice {
  readonly id: VoiceId;
  readonly at: number;
}

/** The queue after a step and the prompts that started in it. */
export interface VoiceStep {
  readonly state: VoiceQueueState;
  readonly started: readonly StartedVoice[];
}

/** A step that changes nothing. */
function unchanged(state: VoiceQueueState): VoiceStep {
  return { state, started: [] };
}

/**
 * Adds a triggered prompt: it starts at once when no slot is occupied, otherwise it waits behind
 * the others and starts when the slot before it ends (D3-SND-026).
 *
 * @param state - The queue.
 * @param request - The triggered prompt.
 * @param now - The clock time of the trigger.
 * @returns The new queue and the prompt that started, if any.
 */
export function enqueueVoice(
  state: VoiceQueueState,
  request: VoiceRequest,
  now: number,
): VoiceStep {
  if (state.playing !== undefined) {
    return unchanged({ ...state, waiting: [...state.waiting, request] });
  }
  return {
    state: {
      playing: { id: request.id, endsAt: now + voiceSpecOf(request.id).lengthMs },
      waiting: [],
    },
    started: [{ id: request.id, at: now }],
  };
}

/**
 * Lets time pass: every slot that ended by `now` is freed and the next waiting prompt whose trigger
 * still applies starts at the moment the slot before it ended; a waiting prompt whose trigger has
 * ended is dropped (D3-SND-026, D3-SND-027).
 *
 * @param state - The queue.
 * @param now - The clock time.
 * @param applies - Whether the state that triggered a prompt still holds.
 * @returns The new queue and the prompts that started, in order.
 */
export function advanceVoices(
  state: VoiceQueueState,
  now: number,
  applies: (trigger: string) => boolean,
): VoiceStep {
  let { playing, waiting } = state;
  const started: StartedVoice[] = [];
  while (playing !== undefined && playing.endsAt <= now) {
    const from: number = playing.endsAt;
    playing = undefined;
    const next = waiting.find((request) => applies(request.trigger));
    waiting = next === undefined ? [] : waiting.slice(waiting.indexOf(next) + 1);
    if (next !== undefined) {
      playing = { id: next.id, endsAt: from + voiceSpecOf(next.id).lengthMs };
      started.push({ id: next.id, at: from });
    }
  }
  return { state: { playing, waiting }, started };
}

/**
 * The time at which the slot in use ends.
 *
 * @param state - The queue.
 * @returns The clock time, or `undefined` when no slot is occupied.
 */
export function voiceEdgeOf(state: VoiceQueueState): number | undefined {
  return state.playing?.endsAt;
}
