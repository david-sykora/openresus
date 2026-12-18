import { createSignal } from "solid-js";

import type {
  TwelveLeadOpenRequest,
  TwelveLeadPublication,
  TwelveLeadRecord,
} from "@openresus/device-sdk/twelve-lead";
import type { ReportId } from "@openresus/protocol";

/** What MonitorL15 publishes for the shared 12-lead view and how the device changes it (TL-02, TL-11, TL-12). */
export interface LiveTwelveLeadPublication {
  /** The signals the host reads. */
  readonly publication: TwelveLeadPublication;
  /** Keeps a record: the list is a new array, the record is last (TL-02). */
  readonly add: (record: TwelveLeadRecord) => void;
  /**
   * Asks the host to open the view for a record the device has kept (TL-12).
   *
   * @returns Whether the record exists and the request was made.
   */
  readonly requestOpen: (recordId: ReportId) => boolean;
}

/**
 * Creates the publication of a MonitorL15 instance (L15-L12-007): no record and no request at the
 * start, the records for the life of the instance, power off included (TL-02), and a request
 * counter that starts at 1 and changes only with a new request, so the host handles each once.
 *
 * @returns The signals for the host and the two ways to change them.
 */
export function createLiveTwelveLeadPublication(): LiveTwelveLeadPublication {
  const [records, setRecords] = createSignal<readonly TwelveLeadRecord[]>([]);
  const [request, setRequest] = createSignal<TwelveLeadOpenRequest | undefined>(undefined);
  let seq = 0;
  return {
    publication: { records, openRequest: request },
    add: (record): void => {
      setRecords((kept) => [...kept, record]);
    },
    requestOpen: (recordId): boolean => {
      if (!records().some((record) => record.id === recordId)) {
        return false;
      }
      seq += 1;
      setRequest({ recordId, seq });
      return true;
    },
  };
}
