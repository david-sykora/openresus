/**
 * The audio service, its types, the Web Audio implementation and the recording test double.
 *
 * @packageDocumentation
 */
export { AudioError } from "./audio-error.js";
export type { AudioErrorCode } from "./audio-error.js";
export type {
  AudioService,
  SampleOptions,
  ToneBurst,
  TonePartial,
  ToneRepeat,
  ToneSegment,
  ToneSilence,
  ToneDefinition,
  ToneWaveform,
} from "./audio-types.js";
export { isAudible } from "./sound-status.js";
export type { SoundStatus } from "./sound-status.js";
export { createRecordingAudioService } from "./recording-audio-service.js";
export type {
  AudioCall,
  PlaySampleCall,
  PlayToneCall,
  RecordingAudioService,
  SetVolumeCall,
  StopSampleCall,
  StopToneCall,
  UnlockCall,
} from "./recording-audio-service.js";
export { tonePassDurationMs, toneTotalDurationMs } from "./tone-validation.js";
export { TONE_LOOKAHEAD_MS } from "./web-audio-tone-player.js";
export { createWebAudioService } from "./web-audio-service.js";
export type { WebAudioServiceOptions } from "./web-audio-service.js";
export type {
  AudioBufferLike,
  AudioContextFactory,
  AudioContextLike,
  AudioNodeLike,
  AudioParamLike,
  BufferSourceLike,
  GainNodeLike,
  OscillatorNodeLike,
  SampleLoader,
} from "./web-audio-types.js";
