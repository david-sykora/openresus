import type { Attachments, ElectrodeId, PatientSnapshot } from "@openresus/protocol";

/** The patient snapshot changed; every region reads what it needs from the snapshot (13-statechart, `patient.updated`). */
export interface PatientUpdatedEvent {
  readonly type: "patient.updated";
  readonly snapshot: PatientSnapshot;
}

/**
 * A sensor, cable or pads came on or went off the patient, or the pads were plugged into or
 * unplugged from the device (13-statechart, `patient.*`; the cable events come from the instructor
 * command `setTherapyCable`, not from the snapshot).
 */
export interface PatientAttachmentEvent {
  readonly type:
    | "patient.padsOn"
    | "patient.padsOff"
    | "patient.cableOn"
    | "patient.cableOff"
    | "patient.leadOn"
    | "patient.ecgCableOn"
    | "patient.ecgCableOff"
    | "patient.spo2ProbeOn"
    | "patient.spo2ProbeOff"
    | "patient.cuffOn"
    | "patient.cuffOff"
    | "patient.co2LineOn"
    | "patient.co2LineOff";
}

/** ECG electrodes came off the patient; `electrodes` are the ones that came off now (EC07). */
export interface PatientLeadOffEvent {
  readonly type: "patient.leadOff";
  readonly electrodes: readonly ElectrodeId[];
}

/** A QRS of the server rhythm (`patient.qrs`) or a pleth pulse (`patient.pulseBeat`) at a session time. */
export interface PatientBeatEvent {
  readonly type: "patient.qrs" | "patient.pulseBeat";
  readonly at: number;
  /** The duration of the QRS complex in ms; the marker stands at its centre (C3-ECG-008). Absent: 0. */
  readonly qrsMs?: number;
}

/** An exhalation of the capnogram ended (`patient.breathEnd`, CO06). */
export interface PatientBreathEvent {
  readonly type: "patient.breathEnd";
}

/** The events the patient raises towards the machine. */
export type PatientEvent =
  | PatientUpdatedEvent
  | PatientAttachmentEvent
  | PatientLeadOffEvent
  | PatientBeatEvent
  | PatientBreathEvent;

/** The attachments of a patient who has nothing attached: what the first snapshot is compared with. */
const NOTHING_ATTACHED: Attachments = {
  pads: false,
  spo2Probe: false,
  nibpCuff: false,
  co2Line: false,
  tempProbe: false,
  ecgLeads: { set: "none", off: [] },
};

function switched(
  was: boolean,
  now: boolean,
  on: PatientAttachmentEvent["type"],
  off: PatientAttachmentEvent["type"],
): readonly PatientAttachmentEvent[] {
  if (was === now) {
    return [];
  }
  return [{ type: now ? on : off }];
}

function electrodeEvents(was: Attachments, now: Attachments): readonly PatientEvent[] {
  const before = was.ecgLeads.off;
  const after = now.ecgLeads.off;
  const cameOff = after.filter((electrode) => !before.includes(electrode));
  const cameOn = before.filter((electrode) => !after.includes(electrode));
  return [
    ...(cameOff.length > 0 ? [{ type: "patient.leadOff" as const, electrodes: cameOff }] : []),
    ...(cameOn.length > 0 ? [{ type: "patient.leadOn" as const }] : []),
  ];
}

/**
 * The events a change of the snapshot stands for (the input adapter of 04 "Server interface"):
 * `patient.updated` first, so that every region sees the new snapshot, then one event for each
 * pad, cable, electrode, probe, cuff and line that came on or went off. Motion, noise and cable
 * artefact flags give no event on purpose: they change no state of a region (EC25), the curve
 * samplers read them from the snapshot (C3-ECG-021). The cuff events are emitted for the region
 * `nibp`.
 *
 * @param previous - The snapshot before, or `undefined` for the first one (nothing attached).
 * @param next - The new snapshot.
 * @returns The events in the order the machine takes them.
 */
export function eventsOfSnapshot(
  previous: PatientSnapshot | undefined,
  next: PatientSnapshot,
): readonly PatientEvent[] {
  const was = previous?.attachments ?? NOTHING_ATTACHED;
  const now = next.attachments;
  return [
    { type: "patient.updated", snapshot: next },
    ...switched(was.pads, now.pads, "patient.padsOn", "patient.padsOff"),
    ...switched(
      was.ecgLeads.set !== "none",
      now.ecgLeads.set !== "none",
      "patient.ecgCableOn",
      "patient.ecgCableOff",
    ),
    ...electrodeEvents(was, now),
    ...switched(was.spo2Probe, now.spo2Probe, "patient.spo2ProbeOn", "patient.spo2ProbeOff"),
    ...switched(was.nibpCuff, now.nibpCuff, "patient.cuffOn", "patient.cuffOff"),
    ...switched(was.co2Line, now.co2Line, "patient.co2LineOn", "patient.co2LineOff"),
  ];
}
