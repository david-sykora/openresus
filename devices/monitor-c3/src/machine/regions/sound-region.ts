import { not } from "xstate";

import { machineSetup } from "../machine-setup.js";

/**
 * The region `sound` (SN01 to SN12): the voice queue and the tones. The part `voice` is `playing`
 * while a prompt plays and `idle` otherwise; the part `tones` has one state. No key tone and no
 * alarm tone exist (SN11, SN12, C3-SND-004, C3-SND-014), so no input event is handled here.
 */
export const soundRegion = machineSetup.createStateConfig({
  type: "parallel",
  states: {
    voice: {
      initial: "idle",
      on: {
        "sound.voice": { actions: "requestVoice" },
        "sound.voiceDrop": { actions: "dropQueuedVoices" },
        "timer.voiceDue": { actions: "playDueVoices" },
        "mode.leftAed": { actions: "dropAedVoices" },
      },
      states: {
        idle: { always: { guard: "voicePlaying", target: "playing" } },
        playing: {
          on: { "timer.voiceLength": { actions: "finishVoice" } },
          always: { guard: not("voicePlaying"), target: "idle" },
        },
      },
    },
    tones: {
      on: {
        "sound.tone": { actions: "playTone" },
        "sound.toneStop": { actions: "stopTone" },
        "sound.volume": { actions: "setVolume" },
        "timer.startupTone": { actions: "playStartupTone" },
      },
    },
  },
});
