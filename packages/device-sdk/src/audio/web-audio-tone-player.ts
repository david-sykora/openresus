import type { Clock, TimerHandle } from "@openresus/kernel";

import { tonePassDurationMs, toneTotalDurationMs } from "./tone-validation.js";

import type { ToneBurst, ToneDefinition } from "./audio-types.js";
import type { AudioContextLike, GainNodeLike } from "./web-audio-types.js";

/**
 * How far before a pass starts it is scheduled on the audio timeline, in
 * milliseconds. Passes of a continuous tone are created one at a time, this
 * early, so a stop never has to cancel more than one pending pass.
 */
export const TONE_LOOKAHEAD_MS = 100;

interface ActiveTone {
  readonly gain: GainNodeLike;
  /** Clock time at which pass 0 starts, in ms. */
  readonly startMs: number;
  /** Audio time at which pass 0 starts, in s. */
  readonly startSec: number;
  readonly passMs: number;
  timer: TimerHandle | undefined;
}

/** One oscillator of a burst: the fundamental or a partial. */
interface ToneComponent {
  readonly startHz: number;
  readonly endHz: number;
  readonly weight: number;
}

function componentsOf(segment: ToneBurst, definition: ToneDefinition): readonly ToneComponent[] {
  const partials = (definition.partials ?? []).map((partial): ToneComponent => ({
    startHz: partial.frequencyHz,
    endHz: partial.frequencyHz,
    weight: partial.gain,
  }));
  return [{ startHz: segment.startHz, endHz: segment.endHz, weight: 1 }, ...partials];
}

function scheduleBurst(
  context: AudioContextLike,
  destination: GainNodeLike,
  definition: ToneDefinition,
  components: readonly ToneComponent[],
  fromSec: number,
  toSec: number,
): void {
  const totalWeight = components.reduce((sum, component) => sum + component.weight, 0);
  for (const component of components) {
    const oscillator = context.createOscillator();
    const level = context.createGain();
    oscillator.type = definition.waveform ?? "sine";
    oscillator.frequency.setValueAtTime(component.startHz, fromSec);
    if (component.endHz !== component.startHz) {
      oscillator.frequency.linearRampToValueAtTime(component.endHz, toSec);
    }
    // Relative gains are normalised so that the sum of all components never exceeds the tone level.
    level.gain.value = component.weight / totalWeight;
    oscillator.connect(level);
    level.connect(destination);
    oscillator.start(fromSec);
    oscillator.stop(toSec);
  }
}

/** Creates the oscillators of one pass of `definition`, starting at audio time `passStartSec`. */
function schedulePass(
  context: AudioContextLike,
  destination: GainNodeLike,
  definition: ToneDefinition,
  passStartSec: number,
): void {
  let offsetSec = 0;
  for (const segment of definition.segments) {
    const fromSec = passStartSec + offsetSec;
    offsetSec += segment.durationMs / 1000;
    if (segment.type === "tone") {
      const components = componentsOf(segment, definition);
      scheduleBurst(
        context,
        destination,
        definition,
        components,
        fromSec,
        passStartSec + offsetSec,
      );
    }
  }
}

/** Plays and schedules tones on an audio context, driven by the injected clock. */
export class TonePlayer {
  private readonly active = new Map<string, ActiveTone>();

  constructor(private readonly clock: Clock) {}

  /**
   * Starts a tone; a tone with the same ID is stopped first.
   *
   * @param context - The unlocked audio context.
   * @param master - Node every tone is routed through.
   * @param definition - A valid tone.
   */
  play(context: AudioContextLike, master: GainNodeLike, definition: ToneDefinition): void {
    this.stop(context, definition.id);
    const gain = context.createGain();
    gain.gain.value = definition.gain ?? 1;
    gain.connect(master);
    const tone: ActiveTone = {
      gain,
      startMs: this.clock.now(),
      startSec: context.currentTime,
      passMs: tonePassDurationMs(definition),
      timer: undefined,
    };
    this.active.set(definition.id, tone);
    this.scheduleFrom(context, definition, tone, 0);
  }

  /**
   * Stops a tone at once.
   *
   * @param context - The audio context.
   * @param id - ID of the tone.
   */
  stop(context: AudioContextLike, id: string): void {
    const tone = this.active.get(id);
    if (tone === undefined) {
      return;
    }
    this.active.delete(id);
    if (tone.timer !== undefined) {
      this.clock.clearTimeout(tone.timer);
    }
    // Silencing the tone's own gain node cuts every oscillator, including the pending pass.
    tone.gain.gain.cancelScheduledValues(context.currentTime);
    tone.gain.gain.setValueAtTime(0, context.currentTime);
    tone.gain.disconnect();
  }

  /**
   * Stops every tone.
   *
   * @param context - The audio context.
   */
  stopAll(context: AudioContextLike): void {
    for (const id of [...this.active.keys()]) {
      this.stop(context, id);
    }
  }

  private scheduleFrom(
    context: AudioContextLike,
    definition: ToneDefinition,
    tone: ActiveTone,
    pass: number,
  ): void {
    schedulePass(context, tone.gain, definition, tone.startSec + (pass * tone.passMs) / 1000);
    const total = toneTotalDurationMs(definition);
    const endMs = tone.startMs + (pass + 1) * tone.passMs;
    const hasNext = total === undefined || (pass + 1) * tone.passMs < total;
    const dueMs = hasNext ? endMs - TONE_LOOKAHEAD_MS : endMs;
    tone.timer = this.clock.setTimeout(
      () => {
        if (hasNext) {
          this.scheduleFrom(context, definition, tone, pass + 1);
        } else {
          this.finish(definition.id, tone);
        }
      },
      Math.max(0, dueMs - this.clock.now()),
    );
  }

  private finish(id: string, tone: ActiveTone): void {
    if (this.active.get(id) === tone) {
      this.active.delete(id);
      tone.gain.disconnect();
    }
  }
}
