import type { Attachments, SwitchAttachment } from "@openresus/protocol";

import type { ChannelKey } from "./channel-units.js";

/** The sensors of the desk that have a switch of their own: the cable of the ECG and the four probes. */
export type SensorKind = "ecgLeads" | Exclude<SwitchAttachment, "pads">;

/**
 * The sensor whose switch stands on top of a channel (MX-61): HR has the ECG leads, SpO2 its probe,
 * NIBP the cuff, EtCO2 the capnography line and the temperature its probe. RR has no sensor of its
 * own (the dashed "no sensor" slot), so it has none.
 *
 * @param key - The channel.
 * @returns The sensor with a switch on the channel, `undefined` for RR.
 */
export function sensorOfChannel(key: ChannelKey): SensorKind | undefined {
  return key === "rr" ? undefined : requiredSensor(key);
}

/** The own sensor of a channel that has one; RR is handled by the caller. */
function requiredSensor(key: Exclude<ChannelKey, "rr">): SensorKind {
  switch (key) {
    case "hr":
      return "ecgLeads";
    case "spo2":
      return "spo2Probe";
    case "bp":
      return "nibpCuff";
    case "etco2":
      return "co2Line";
    case "temperature":
      return "tempProbe";
    default: {
      const unexpected: never = key;
      return unexpected;
    }
  }
}

/**
 * The sensor that decides what the monitor shows of a channel (MX-62): the channel's own, and for
 * RR the capnography line, because the respiration rate comes from the EtCO2 waveform.
 *
 * @param key - The channel.
 */
export function sensorFollowedBy(key: ChannelKey): SensorKind {
  return key === "rr" ? "co2Line" : requiredSensor(key);
}

/**
 * Whether a sensor is attached. The ECG counts as attached with any cable.
 *
 * @param attachments - The attachments of the snapshot.
 * @param kind - The sensor.
 */
export function sensorAttached(attachments: Attachments, kind: SensorKind): boolean {
  switch (kind) {
    case "ecgLeads":
      return attachments.ecgLeads.set !== "none";
    case "spo2Probe":
      return attachments.spo2Probe;
    case "nibpCuff":
      return attachments.nibpCuff;
    case "co2Line":
      return attachments.co2Line;
    case "tempProbe":
      return attachments.tempProbe;
    default: {
      const unexpected: never = kind;
      return unexpected;
    }
  }
}

/**
 * Whether the monitor shows nothing of a channel because its sensor is off (MX-62). Without
 * attachments (before the first snapshot) nothing is off.
 *
 * @param attachments - The attachments of the snapshot, `undefined` when not known.
 * @param key - The channel.
 */
export function sensorIsOff(attachments: Attachments | undefined, key: ChannelKey): boolean {
  return attachments !== undefined && !sensorAttached(attachments, sensorFollowedBy(key));
}
