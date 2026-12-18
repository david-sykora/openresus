import type { PacedVitals, PacingResponse, SetPacingResponsePayload } from "@openresus/protocol";

/** A stepper of the paced vitals. */
export type PacedVitalKey = keyof PacedVitals;

/** The grid of the capture threshold stepper in mA. */
export const THRESHOLD_STEP_MA = 5;

/** Bounds of the capture threshold in mA (`PacingResponseSchema`). */
export const THRESHOLD_BOUNDS = { min: 0, max: 200 } as const;

function samePacedVitals(left: PacedVitals, right: PacedVitals): boolean {
  return (
    left.systolic === right.systolic &&
    left.diastolic === right.diastolic &&
    left.spo2 === right.spo2
  );
}

/**
 * The form the controls show: the snapshot's response with the touched fields on top (PS-02).
 * The touched fields are a `setPacingResponse` payload, so `pacedVitals` is the whole object.
 *
 * @param response - The pacing response of the snapshot.
 * @param edits - The touched fields; an absent field follows the snapshot.
 */
export function formOf(response: PacingResponse, edits: SetPacingResponsePayload): PacingResponse {
  return {
    captureThresholdMa: edits.captureThresholdMa ?? response.captureThresholdMa,
    mechanicalCapture: edits.mechanicalCapture ?? response.mechanicalCapture,
    pacedVitals: edits.pacedVitals ?? response.pacedVitals,
  };
}

/**
 * The fields of the form that differ from the snapshot, as a `setPacingResponse` payload with
 * `pacedVitals` always whole (PS-02). A field set back to the snapshot's value is dropped, so the
 * form follows the snapshot again.
 *
 * @param response - The pacing response of the snapshot.
 * @param form - The form the controls show.
 * @returns The payload; `undefined` when nothing differs.
 */
export function changesOf(
  response: PacingResponse,
  form: PacingResponse,
): SetPacingResponsePayload | undefined {
  const payload: SetPacingResponsePayload = {
    ...(form.captureThresholdMa === response.captureThresholdMa
      ? {}
      : { captureThresholdMa: form.captureThresholdMa }),
    ...(form.mechanicalCapture === response.mechanicalCapture
      ? {}
      : { mechanicalCapture: form.mechanicalCapture }),
    ...(samePacedVitals(form.pacedVitals, response.pacedVitals)
      ? {}
      : { pacedVitals: form.pacedVitals }),
  };
  return Object.keys(payload).length === 0 ? undefined : payload;
}
