import { entryOf } from "../lookup.js";

/**
 * The eleven voice prompts of MonitorD3 (12-messages-and-sounds, "Voice prompts"). Every prompt is
 * `unsure` and silent: no audio file exists (OQ-2384 to OQ-2394, MD-20).
 */
export const VOICE_IDS = [
  "voice-connect-cable",
  "voice-apply-pads",
  "voice-analyzing",
  "voice-shock-advised",
  "voice-press-shock",
  "voice-shock-delivered",
  "voice-no-shock",
  "voice-paused-cpr",
  "voice-nsa-monitor",
  "voice-impedance-high",
  "voice-ventilate",
] as const;

/** A voice prompt. */
export type VoiceId = (typeof VOICE_IDS)[number];

/** The chapter that owns the trigger of a prompt. */
export type VoiceOwner = "06" | "07";

/** One row of the voice table. */
export interface VoiceSpec {
  readonly id: VoiceId;
  /** The English wording (D3-SND-025); the screen shows the text of the owning state. */
  readonly wording: string;
  /** The chapter that owns the trigger. */
  readonly owner: VoiceOwner;
  /** The nominal length in ms, the length of the slot in the voice queue (D3-SND-027). */
  readonly lengthMs: number;
}

/** The voice table: wording, trigger owner and nominal length of each prompt (D3-SND-025, D3-SND-027). */
export const VOICE_TABLE: Readonly<Record<VoiceId, VoiceSpec>> = {
  "voice-connect-cable": {
    id: "voice-connect-cable",
    wording: "Connect pads cable.",
    owner: "06",
    lengthMs: 1300,
  },
  "voice-apply-pads": {
    id: "voice-apply-pads",
    wording: "Apply pads.",
    owner: "06",
    lengthMs: 1000,
  },
  "voice-analyzing": {
    id: "voice-analyzing",
    wording: "Analyzing now. Do not touch patient.",
    owner: "06",
    lengthMs: 2700,
  },
  "voice-shock-advised": {
    id: "voice-shock-advised",
    wording: "Shock advised. Charging.",
    owner: "06",
    lengthMs: 1700,
  },
  "voice-press-shock": {
    id: "voice-press-shock",
    wording: "Do not touch patient. Press the shock button.",
    owner: "06",
    lengthMs: 2600,
  },
  "voice-shock-delivered": {
    id: "voice-shock-delivered",
    wording: "Shock delivered.",
    owner: "06",
    lengthMs: 900,
  },
  "voice-no-shock": {
    id: "voice-no-shock",
    wording: "No shock advised.",
    owner: "06",
    lengthMs: 1200,
  },
  "voice-paused-cpr": {
    id: "voice-paused-cpr",
    wording: "Paused. If needed, begin CPR.",
    owner: "06",
    lengthMs: 2500,
  },
  "voice-nsa-monitor": {
    id: "voice-nsa-monitor",
    wording: "No shock advised. If needed, press Pause for CPR.",
    owner: "06",
    lengthMs: 3400,
  },
  "voice-impedance-high": {
    id: "voice-impedance-high",
    wording: "Impedance too high. Shock not delivered.",
    owner: "06",
    lengthMs: 2600,
  },
  "voice-ventilate": {
    id: "voice-ventilate",
    wording: "ventilation prompt of the metronome (wording unknown)",
    owner: "07",
    lengthMs: 1500,
  },
};

/**
 * The row of a voice prompt.
 *
 * @param id - The prompt.
 * @returns Its row.
 */
export function voiceSpecOf(id: VoiceId): VoiceSpec {
  return entryOf(VOICE_TABLE, id);
}
