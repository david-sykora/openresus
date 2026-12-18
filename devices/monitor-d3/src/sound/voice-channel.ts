import type { Clock } from "@openresus/device-sdk";

import { EMPTY_VOICE_QUEUE, advanceVoices, enqueueVoice, voiceEdgeOf } from "./voice-queue.js";

import type { VoiceQueueState, VoiceRequest } from "./voice-queue.js";
import type { VoiceSettings } from "./voice-settings.js";
import type { VoiceId } from "./voice-table.js";

/** What the voice channel needs from the sound engine. */
export interface VoiceChannelOptions {
  /** The injected clock; it times the end of each slot (TS-40). */
  readonly clock: Clock;
  /** The voice settings in force when a prompt is planned. */
  readonly voice: () => VoiceSettings;
  /** Whether the state that triggered a waiting prompt still holds (D3-SND-026). */
  readonly applies: (trigger: string) => boolean;
}

/** The voice slots of the sound engine: the queue of 12 on the injected clock (D3-SND-025 to D3-SND-028). */
export interface VoiceChannel {
  /** Plans a prompt: it takes its slot at once or waits; nothing while the voice prompts are off (D3-SND-028). */
  readonly speak: (request: VoiceRequest) => void;
  /** Ends the slot of a prompt that plays and removes the prompts of that id that wait. */
  readonly stop: (id: VoiceId) => void;
  /** Clears the queue and ends the slot at once (D3-SND-026). */
  readonly clear: () => void;
  /** The queue now. */
  readonly queue: () => VoiceQueueState;
}

/**
 * Creates the voice channel. A prompt is silent while its status is not `verified`, and no audio
 * file exists (OQ-2384 to OQ-2394), so the channel keeps only the slots: the timing of the queue is the same as
 * if the prompts sounded (D3-SND-002, D3-SND-025).
 *
 * @param options - The clock, the voice settings and the trigger check.
 * @returns The channel.
 */
export function createVoiceChannel(options: VoiceChannelOptions): VoiceChannel {
  let queue = EMPTY_VOICE_QUEUE;
  let timer: ReturnType<Clock["setTimeout"]> | undefined;
  const clearTimer = (): void => {
    if (timer !== undefined) {
      options.clock.clearTimeout(timer);
      timer = undefined;
    }
  };
  const armTimer = (): void => {
    clearTimer();
    const edge = voiceEdgeOf(queue);
    if (edge !== undefined) {
      timer = options.clock.setTimeout(advance, Math.max(0, edge - options.clock.now()));
    }
  };
  const advance = (): void => {
    timer = undefined;
    queue = advanceVoices(queue, options.clock.now(), options.applies).state;
    armTimer();
  };
  return {
    speak(request: VoiceRequest): void {
      if (!options.voice().prompts) {
        return;
      }
      queue = enqueueVoice(queue, request, options.clock.now()).state;
      armTimer();
    },
    stop(id: VoiceId): void {
      const now = options.clock.now();
      const waiting = queue.waiting.filter((request) => request.id !== id);
      const playing = queue.playing?.id === id ? { id, endsAt: now } : queue.playing;
      queue = advanceVoices({ playing, waiting }, now, options.applies).state;
      armTimer();
    },
    clear(): void {
      clearTimer();
      queue = EMPTY_VOICE_QUEUE;
    },
    queue: (): VoiceQueueState => queue,
  };
}
