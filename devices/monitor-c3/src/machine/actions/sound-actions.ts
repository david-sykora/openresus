import { assertEvent } from "xstate";

import { toneGainOf } from "../../sound/tone-gain.js";
import { planVoices } from "../../sound/voice-plan.js";
import {
  dropAedVoices,
  dropQueuedVoices,
  finishVoice,
  nextDueAt,
  scheduleVoice,
  takeDueVoices,
} from "../../sound/voice-queue.js";
import { base } from "../base-setup.js";
import { startTimer, stopTimer } from "../timers.js";

import type { VoiceStep } from "../../sound/voice-plan.js";
import type { VoiceSettings } from "../../sound/voice-queue.js";
import type { MachineContext } from "../context.js";
import type { SoundEffect } from "../effects.js";

/** What the actions may emit. */
interface EffectQueue {
  emit(effect: SoundEffect): void;
}

/** The voice settings of the active setup (C3-SND-011, C3-SET-106, C3-SET-107). */
function voiceSettingsOf(context: MachineContext): VoiceSettings {
  return { aedPrompts: context.setup.voice.aedPrompts, volume: context.setup.voice.volume };
}

function emitVoiceSteps(queue: EffectQueue, steps: readonly VoiceStep[]): void {
  for (const step of steps) {
    queue.emit(
      step.kind === "stop"
        ? { type: "stopVoice", id: step.id }
        : { type: "playVoice", id: step.id, gain: step.gain },
    );
  }
}

/** The length of the prompt that starts last among the steps, or `undefined` when none starts. */
function lastLengthOf(steps: readonly VoiceStep[]): number | undefined {
  return steps.reduce<number | undefined>(
    (length, step) => (step.kind === "play" ? step.lengthMs : length),
    undefined,
  );
}

/** The actions of the region `sound` (SN01 to SN12). */
export const soundActions = {
  /** SN01, SN02, SN03: a prompt now, or queued for later. */
  requestVoice: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "sound.voice");
    if (event.delayMs > 0) {
      const voice = scheduleVoice(
        context.sound.voice,
        event.id,
        context.clock.now() + event.delayMs,
      );
      enqueue.assign({ sound: { ...context.sound, voice } });
      const dueAt = nextDueAt(voice);
      if (dueAt !== undefined) {
        enqueue(startTimer("voiceDue", Math.max(0, dueAt - context.clock.now())));
      }
      return;
    }
    const played = planVoices(context.sound.voice, [event.id], voiceSettingsOf(context));
    enqueue.assign({ sound: { ...context.sound, voice: played.state } });
    emitVoiceSteps(enqueue, played.steps);
    const length = lastLengthOf(played.steps);
    if (length !== undefined) {
      enqueue(startTimer("voiceLength", length));
    }
  }),

  /** SN02: the queued prompts that are due play one after the other. */
  playDueVoices: base.enqueueActions(({ context, enqueue }) => {
    const taken = takeDueVoices(context.sound.voice, context.clock.now());
    const played = planVoices(taken.state, taken.due, voiceSettingsOf(context));
    enqueue.assign({ sound: { ...context.sound, voice: played.state } });
    emitVoiceSteps(enqueue, played.steps);
    const length = lastLengthOf(played.steps);
    if (length !== undefined) {
      enqueue(startTimer("voiceLength", length));
    }
    const dueAt = nextDueAt(played.state);
    if (dueAt !== undefined) {
      enqueue(startTimer("voiceDue", Math.max(0, dueAt - context.clock.now())));
    }
  }),

  /** OQ-802: the state a queued prompt described has changed; the queue is dropped, the playing prompt goes on. */
  dropQueuedVoices: base.enqueueActions(({ context, enqueue }) => {
    const voice = dropQueuedVoices(context.sound.voice);
    enqueue.assign({ sound: { ...context.sound, voice } });
    if (nextDueAt(voice) === undefined) {
      enqueue(stopTimer("voiceDue"));
    }
  }),

  /** SN05: the prompt has played to its end. */
  finishVoice: base.assign(({ context }) => ({
    sound: { ...context.sound, voice: finishVoice(context.sound.voice) },
  })),

  /** SN06: leaving AED mode stops a playing AED prompt and drops the queued ones. */
  dropAedVoices: base.enqueueActions(({ context, enqueue }) => {
    const dropped = dropAedVoices(context.sound.voice);
    enqueue.assign({ sound: { ...context.sound, voice: dropped.state } });
    if (dropped.stopped !== undefined) {
      enqueue.emit({ type: "stopVoice", id: dropped.stopped });
      enqueue(stopTimer("voiceLength"));
    }
    if (nextDueAt(dropped.state) === undefined) {
      enqueue(stopTimer("voiceDue"));
    }
  }),

  /** SN08: a tone at the gain of its volume source; a source that is off is silent. */
  playTone: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "sound.tone");
    const gain = toneGainOf(event.id, context.sound.volumes);
    if (gain > 0) {
      enqueue.emit({
        type: "playTone",
        id: event.id,
        gain,
        ...(event.pitchHz === undefined ? {} : { pitchHz: event.pitchHz }),
      });
    }
  }),

  /** SN09: a tone stops; no tone follows. */
  stopTone: base.emit(({ event }) => {
    assertEvent(event, "sound.toneStop");
    return { type: "stopTone", id: event.id };
  }),

  /** SN07: the start-up tone 1.4 s after the home screen is complete (C3-PWR-017). */
  playStartupTone: base.emit({ type: "playTone", id: "tone-startup", gain: 1 }),

  /** The mission changes a volume source (CP24, MO02). */
  setVolume: base.assign(({ context, event }) => {
    assertEvent(event, "sound.volume");
    return {
      sound: {
        ...context.sound,
        volumes: { ...context.sound.volumes, [event.source]: event.volume },
      },
    };
  }),
};
