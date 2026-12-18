import type { Clock } from "@openresus/kernel";

import { AudioError } from "./audio-error.js";
import { assertValidSampleOptions, assertValidTone, assertValidVolume } from "./tone-validation.js";
import { SamplePlayer } from "./web-audio-sample-player.js";
import { TonePlayer } from "./web-audio-tone-player.js";

import type { AudioService, SampleOptions, ToneDefinition } from "./audio-types.js";
import type {
  AudioContextFactory,
  AudioContextLike,
  GainNodeLike,
  SampleLoader,
} from "./web-audio-types.js";

/** Optional parts of {@link createWebAudioService}. */
export interface WebAudioServiceOptions {
  /** Fetches sample files; defaults to `fetch` of the URL. */
  readonly loadSample?: SampleLoader;
}

/** Output of an unlocked service: the context and the node everything is routed through. */
interface AudioOutput {
  readonly context: AudioContextLike;
  readonly master: GainNodeLike;
}

/** Text of a caught value for an error message. */
function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Loads a sample file with `fetch`. */
async function fetchSample(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new AudioError(
      "SAMPLE_LOAD_FAILED",
      `Request for ${url} failed with ${String(response.status)}`,
    );
  }
  return response.arrayBuffer();
}

class WebAudioService implements AudioService {
  private output: AudioOutput | undefined;
  private volume = 1;
  private readonly tones: TonePlayer;
  private readonly samples: SamplePlayer;
  /**
   * Continuous tones asked for while the service was locked, by id: an alarm that started before
   * the first gesture, or while the page was opened without sound, sounds once the service is
   * unlocked instead of staying silent until its priority changes.
   */
  private readonly waiting = new Map<string, ToneDefinition>();

  constructor(
    private readonly audioContextFactory: AudioContextFactory,
    clock: Clock,
    loadSample: SampleLoader,
  ) {
    this.tones = new TonePlayer(clock);
    this.samples = new SamplePlayer(clock, loadSample);
  }

  get isUnlocked(): boolean {
    return this.output?.context.state === "running";
  }

  async unlock(): Promise<void> {
    try {
      this.output ??= this.createOutput();
      await this.output.context.resume();
      this.startWaitingTones();
    } catch (error: unknown) {
      // Browsers refuse without a user gesture; report it as a typed error and stay locked.
      throw new AudioError(
        "CONTEXT_UNAVAILABLE",
        `The audio context could not be started: ${describeError(error)}`,
      );
    }
  }

  playTone(definition: ToneDefinition): void {
    assertValidTone(definition);
    const output = this.unlockedOutput();
    if (output !== undefined) {
      this.tones.play(output.context, output.master, definition);
      return;
    }
    if (definition.repeat === "continuous") {
      this.waiting.set(definition.id, definition);
    } else {
      this.waiting.delete(definition.id);
    }
  }

  stopTone(id: string): void {
    this.waiting.delete(id);
    if (this.output !== undefined) {
      this.tones.stop(this.output.context, id);
    }
  }

  async playSample(url: string, options: SampleOptions): Promise<void> {
    assertValidSampleOptions(options);
    const output = this.unlockedOutput();
    if (output !== undefined) {
      await this.samples.play(output.context, output.master, url, options);
    }
  }

  stopSample(id: string): void {
    this.samples.stop(id);
  }

  setVolume(volume: number): void {
    assertValidVolume(volume);
    this.volume = volume;
    if (this.output !== undefined) {
      this.output.master.gain.value = volume;
    }
  }

  private createOutput(): AudioOutput {
    const context = this.audioContextFactory();
    const master = context.createGain();
    master.gain.value = this.volume;
    master.connect(context.destination);
    return { context, master };
  }

  /** Starts the continuous tones that were asked for while the service was locked, once each. */
  private startWaitingTones(): void {
    const output = this.unlockedOutput();
    if (output === undefined) {
      return;
    }
    const tones = [...this.waiting.values()];
    this.waiting.clear();
    for (const definition of tones) {
      this.tones.play(output.context, output.master, definition);
    }
  }

  private unlockedOutput(): AudioOutput | undefined {
    return this.isUnlocked ? this.output : undefined;
  }
}

/**
 * Creates the audio service on top of the Web Audio API.
 *
 * The audio context is created by `audioContextFactory` on the first
 * {@link AudioService.unlock}, which must happen in a user gesture. A continuous tone asked for
 * before that starts with the unlock; finite tones and samples of the past are dropped. Tones are
 * created as oscillators on the audio timeline; passes of repeating tones and
 * the end of samples are scheduled with `clock`, never with global timers.
 *
 * @param audioContextFactory - Creates the audio context, for example `() => new AudioContext()`.
 * @param clock - Injected time source for all scheduling.
 * @param options - Optional sample loader.
 * @returns The audio service, locked until `unlock()` succeeds.
 */
export function createWebAudioService(
  audioContextFactory: AudioContextFactory,
  clock: Clock,
  options: WebAudioServiceOptions = {},
): AudioService {
  return new WebAudioService(audioContextFactory, clock, options.loadSample ?? fetchSample);
}
