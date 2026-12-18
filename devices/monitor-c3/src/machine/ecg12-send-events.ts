import type { Ecg12Destination } from "../ecg12/index.js";

/** A destination was confirmed in the dialog of the 12-lead ECG: the region `ecg12Send` starts a transmission (`ecg12.send`, DG31, DG33). */
export interface Ecg12SendStartEvent {
  readonly type: "ecg12.send";
  readonly destination: Ecg12Destination;
}
