import type { DeviceContext } from "@openresus/device-sdk";
import type { MonitorL15DeviceCommand } from "@openresus/protocol";

import { pacingOverlayOf } from "./machine/index.js";
import { createBreathDetector } from "./monitoring/breath-detector.js";
import { createPulseRelay } from "./monitoring/pulse-relay.js";
import { createQrsDetector } from "./monitoring/qrs-detector.js";
import { createSoundPlayer } from "./sound/sound-player.js";

import type { monitorL15Machine, MachineSnapshot } from "./machine/index.js";
import type { SetupProfile } from "./setup-profile.js";
import type { SoundId, SoundStatus } from "./sound/sound-status.js";
import type { ToneVolumes } from "./sound/tones.js";
import type { Actor } from "xstate";

/** The machine of MonitorL15 as it runs. */
type MonitorActor = Actor<typeof monitorL15Machine>;

/** The services around the machine. */
export interface DeviceServices {
  /** Stops the detectors and the sounds. */
  dispose(): void;
}

/** The volumes in force: the alarm volume of the setup and the volumes of the HR and SpO2 area menus. */
export function volumesOf(snapshot: MachineSnapshot): ToneVolumes {
  const { context } = snapshot;
  return {
    alarm: context.alarmVolume,
    qrs: context.monitoring.ecg.qrsVolume,
    spo2: context.monitoring.spo2.volume,
  };
}

/**
 * Connects the machine to the sound and the patient (L15-SND-001..011,
 * L15-ECG-007, L15-SPO-008, L15-CO2-002): the tones and voice prompts of the
 * machine go to the audio service, and the QRS complexes, the pulse beats and
 * the breaths of the patient come back as events. Call it before the machine
 * starts.
 *
 * @param actor - The machine.
 * @param context - What the host gives the device.
 * @param soundStatus - The status of a sound; the manifest `SOUND_STATUS` when omitted.
 * @returns The services, to be disposed with the device.
 */
export function startDeviceServices(
  actor: MonitorActor,
  context: DeviceContext<SetupProfile, MonitorL15DeviceCommand>,
  soundStatus?: (id: SoundId) => SoundStatus,
): DeviceServices {
  const player = createSoundPlayer({
    ...(soundStatus === undefined ? {} : { status: soundStatus }),
    audio: context.audio,
    clock: context.clock,
    locale: () => actor.getSnapshot().context.language,
    volumes: () => volumesOf(actor.getSnapshot()),
  });
  actor.on("playTone", (effect) => {
    player.handle(effect);
  });
  actor.on("stopTone", (effect) => {
    player.handle(effect);
  });
  actor.on("playVoice", (effect) => {
    player.handle(effect);
  });
  actor.on("stopVoice", (effect) => {
    player.handle(effect);
  });
  const pulses = createPulseRelay({
    clock: context.clock,
    patient: context.patient,
    onPulse: () => {
      actor.send({ type: "pulse.beat" });
    },
  });
  const qrsDetector = createQrsDetector({
    clock: context.clock,
    patient: context.patient,
    pacing: () => pacingOverlayOf(actor.getSnapshot().context),
    onQrs: (qrs) => {
      actor.send({ type: "qrs.detected", at: qrs.at, qrsMs: qrs.qrsMs });
      pulses.qrs(qrs.at);
    },
  });
  const breathDetector = createBreathDetector({
    clock: context.clock,
    patient: context.patient,
    onBreath: (breath) => {
      actor.send({ type: "co2.breath", ...breath });
    },
  });
  return {
    dispose(): void {
      qrsDetector.dispose();
      breathDetector.dispose();
      pulses.dispose();
      player.dispose();
    },
  };
}
