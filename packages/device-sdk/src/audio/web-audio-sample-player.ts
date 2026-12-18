import type { Clock, TimerHandle } from "@openresus/kernel";

import { AudioError } from "./audio-error.js";

import type { SampleOptions } from "./audio-types.js";
import type {
  AudioBufferLike,
  AudioContextLike,
  BufferSourceLike,
  GainNodeLike,
  SampleLoader,
} from "./web-audio-types.js";

interface PlayingSample {
  readonly source: BufferSourceLike;
  readonly gain: GainNodeLike;
  timer: TimerHandle | undefined;
}

interface SampleEntry {
  playing: PlayingSample | undefined;
}

/** Loads, plays and stops sample files; the end of a sample is timed with the injected clock. */
export class SamplePlayer {
  private readonly entries = new Map<string, SampleEntry>();

  constructor(
    private readonly clock: Clock,
    private readonly loadSample: SampleLoader,
  ) {}

  /**
   * Loads and starts a sample; a sample with the same ID is stopped first.
   *
   * @param context - The unlocked audio context.
   * @param master - Node every sample is routed through.
   * @param url - Location of the file.
   * @param options - Validated options.
   * @throws {AudioError} `SAMPLE_LOAD_FAILED` when the file cannot be loaded or decoded.
   */
  async play(
    context: AudioContextLike,
    master: GainNodeLike,
    url: string,
    options: SampleOptions,
  ): Promise<void> {
    this.stop(options.id);
    // The entry identifies this request: a load that was stopped or replaced meanwhile is dropped.
    const entry: SampleEntry = { playing: undefined };
    this.entries.set(options.id, entry);
    const buffer = await this.load(context, url, options.id, entry);
    if (this.entries.get(options.id) !== entry) {
      return;
    }
    entry.playing = this.start(context, master, buffer, options, entry);
  }

  /**
   * Stops a sample, also while it is loading.
   *
   * @param id - ID of the sample.
   */
  stop(id: string): void {
    const entry = this.entries.get(id);
    if (entry === undefined) {
      return;
    }
    this.entries.delete(id);
    if (entry.playing !== undefined) {
      this.release(entry.playing);
    }
  }

  /** Stops every sample. */
  stopAll(): void {
    for (const id of [...this.entries.keys()]) {
      this.stop(id);
    }
  }

  private async load(
    context: AudioContextLike,
    url: string,
    id: string,
    entry: SampleEntry,
  ): Promise<AudioBufferLike> {
    try {
      return await context.decodeAudioData(await this.loadSample(url));
    } catch (error: unknown) {
      // Forget the request and report a typed error; the caller decides what to play instead.
      if (this.entries.get(id) === entry) {
        this.entries.delete(id);
      }
      const reason = error instanceof Error ? error.message : String(error);
      throw new AudioError(
        "SAMPLE_LOAD_FAILED",
        `Sample ${id} could not be loaded from ${url}: ${reason}`,
      );
    }
  }

  private start(
    context: AudioContextLike,
    master: GainNodeLike,
    buffer: AudioBufferLike,
    options: SampleOptions,
    entry: SampleEntry,
  ): PlayingSample {
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.loop = options.loop ?? false;
    gain.gain.value = options.volume ?? 1;
    source.connect(gain);
    gain.connect(master);
    source.start(context.currentTime);
    const playing: PlayingSample = { source, gain, timer: undefined };
    if (!source.loop) {
      playing.timer = this.clock.setTimeout(() => {
        if (this.entries.get(options.id) === entry) {
          this.entries.delete(options.id);
          this.release(playing);
        }
      }, buffer.duration * 1000);
    }
    return playing;
  }

  private release(playing: PlayingSample): void {
    if (playing.timer !== undefined) {
      this.clock.clearTimeout(playing.timer);
    }
    playing.source.stop(0);
    playing.source.disconnect();
    playing.gain.disconnect();
  }
}
