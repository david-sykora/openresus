import type { Attachments, InstructorCommand, SwitchAttachment } from "@openresus/protocol";

/** Something an instructor attaches to the patient or removes: the ECG leads or a switch attachment. */
export type SensorId = "ecgLeads" | SwitchAttachment;

/** The sensors of the developer instructor page, in the order it lists them. */
export const SENSOR_IDS: readonly SensorId[] = [
  "ecgLeads",
  "pads",
  "spo2Probe",
  "nibpCuff",
  "co2Line",
  "tempProbe",
];

/** Whether the sensor is attached; the ECG leads are attached when a cable is connected. */
export function isAttached(attachments: Attachments, sensor: SensorId): boolean {
  switch (sensor) {
    case "ecgLeads":
      return attachments.ecgLeads.set !== "none";
    case "pads":
      return attachments.pads;
    case "spo2Probe":
      return attachments.spo2Probe;
    case "nibpCuff":
      return attachments.nibpCuff;
    case "co2Line":
      return attachments.co2Line;
    case "tempProbe":
      return attachments.tempProbe;
  }
}

/**
 * The command that attaches or detaches a sensor. The ECG leads are a 5-wire
 * cable with no electrode off when attached, and no cable when detached.
 */
export function attachmentCommand(sensor: SensorId, attached: boolean): InstructorCommand {
  if (sensor === "ecgLeads") {
    return {
      type: "setAttachment",
      attachment: "ecgLeads",
      value: { set: attached ? "limb5" : "none", off: [] },
    };
  }
  return { type: "setAttachment", attachment: sensor, value: attached };
}
