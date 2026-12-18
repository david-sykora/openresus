import { untrack } from "solid-js";

import type { Clock } from "@openresus/kernel";
import type { PartialNumericVitals, RhythmSummary } from "@openresus/protocol";

import { createDeskActions } from "./desk-actions.js";
import { useDeskDrafts } from "./desk-drafts.js";
import { createDeskModel } from "./use-desk-model.js";
import { createDraftControls } from "./use-draft-controls.js";
import { createVitalDesk } from "./use-vital-desk.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { ChangeTimeMs } from "./change-time.js";
import type { ChannelModel } from "./channel-model.js";
import type { DeskDrafts } from "./desk-drafts.js";
import type { ChannelActions } from "./DeskChannel.js";
import type { DraftControls } from "./use-draft-controls.js";
import type { VitalEntryRequest } from "./vital-entry-model.js";
import type { Accessor } from "solid-js";

/** What the controller of the desk reads from its owner; the fields are read when they are used. */
export interface DeskControllerSource {
  readonly client: InstructorSessionClient;
  readonly rhythms: readonly RhythmSummary[];
  /** The panel is joined. */
  readonly enabled: boolean;
  readonly changeTime: ChangeTimeMs;
  /** The session time, for the time left of a trend. */
  readonly nowMs: number;
  readonly clock: Clock;
  /** Sends `setVitals`; resolves to whether the session accepted it. */
  readonly onSendVitals: (vitals: PartialNumericVitals) => Promise<boolean>;
  /** "Force value" was pressed (VO-03). */
  readonly onForceMeasurable: (forced: boolean) => void;
  readonly onVitalRefusal: () => void;
}

/** What the screen of the desk draws and reports to. */
export interface DeskController {
  /** The mode and the unsent drafts of the run screen (MX-53..MX-56). */
  readonly drafts: DeskDrafts;
  /** The bar of the drafts and the dialog of the mode switch (MX-56, MX-58). */
  readonly draftControls: DraftControls;
  readonly channels: Accessor<readonly ChannelModel[]>;
  readonly actions: ChannelActions;
  /** The open request of the exact entry (MX-44). */
  readonly entry: Accessor<VitalEntryRequest | undefined>;
  readonly closeEntry: () => void;
}

/**
 * The state of the desk and what its parts report back: the held and dragged values with the
 * coalescer (CF-11, MX-43), the unsent drafts (MX-54), the model of the six channels and the actions
 * of a channel.
 *
 * @param source - What the controller reads from its owner.
 */
export function createDeskController(source: DeskControllerSource): DeskController {
  const desk = createVitalDesk({
    clock: untrack(() => source.clock),
    onSend: (vitals) => source.onSendVitals(vitals),
    onRefusal: () => {
      source.onVitalRefusal();
    },
    get snapshotSeq(): number {
      return source.client.snapshot()?.seq ?? 0;
    },
    get enabled(): boolean {
      return source.enabled;
    },
  });
  const deskDrafts = useDeskDrafts();
  const model = createDeskModel(source, desk, deskDrafts.drafts);
  const draftControls = createDraftControls({
    drafts: deskDrafts,
    vitals: () => source.client.snapshot()?.vitals,
    enabled: () => source.enabled,
    onSendVitals: (vitals) => source.onSendVitals(vitals),
    onAccepted: (sent) => {
      desk.hold(sent);
    },
  });
  const actions = createDeskActions({
    desk,
    inputs: model.patchInputs,
    channels: model.channels,
    changeTime: () => source.changeTime,
    mode: deskDrafts.mode,
    onDraft: (patch) => {
      const vitals = source.client.snapshot()?.vitals;
      if (vitals !== undefined) {
        deskDrafts.change(patch, vitals);
      }
    },
    onForce: () => {
      source.onForceMeasurable(true);
    },
  });
  return {
    drafts: deskDrafts,
    draftControls,
    channels: model.channels,
    actions,
    entry: desk.entry,
    closeEntry: (): void => {
      desk.setEntry(undefined);
    },
  };
}
