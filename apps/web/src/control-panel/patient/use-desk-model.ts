import { createMemo } from "solid-js";

import type { RhythmSummary } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { useUnits } from "../shell/units-store.js";
import { buildChannels } from "./channel-model.js";
import { forceMeasurableMode } from "./force-measurable.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { ChangeTimeMs } from "./change-time.js";
import type { ChannelModel } from "./channel-model.js";
import type { PatchInputs } from "./channel-patch.js";
import type { VitalDrafts } from "./draft-model.js";
import type { VitalDesk } from "./use-vital-desk.js";
import type { Accessor } from "solid-js";

/** What the model of the desk reads from its owner; the fields are read when they are used. */
export interface DeskModelSource {
  readonly client: InstructorSessionClient;
  readonly rhythms: readonly RhythmSummary[];
  /** The session time, for the time left of a trend. */
  readonly nowMs: number;
  /** The panel is joined. */
  readonly enabled: boolean;
  /** The change time in force; the marker of a held value follows it (MX-119). */
  readonly changeTime: ChangeTimeMs;
}

/** The inputs of the patches of the desk and the model of its channels (the drafts included). */
export interface DeskModel {
  /** What a patch is made from now: the snapshot, the held and dragged values, the trends, the units. */
  readonly patchInputs: () => PatchInputs | undefined;
  readonly channels: Accessor<readonly ChannelModel[]>;
}

/**
 * The model of the six channels for the desk: the snapshot with the values held locally, the value of
 * a drag in progress and the unsent drafts laid over it (MX-40..MX-42, MX-55). Empty before the first
 * snapshot.
 *
 * @param source - The client, the rhythms, the session time and whether the panel is joined.
 * @param desk - The held and dragged values.
 * @param drafts - The unsent drafts.
 */
export function createDeskModel(
  source: DeskModelSource,
  desk: VitalDesk,
  drafts: Accessor<VitalDrafts>,
): DeskModel {
  const { t } = useTranslator();
  const { units } = useUnits();
  const patchInputs = (): PatchInputs | undefined => {
    const snapshot = source.client.snapshot();
    return snapshot === undefined
      ? undefined
      : {
          vitals: snapshot.vitals,
          targets: { ...desk.targets(), ...desk.dragging(), ...drafts() },
          trends: source.client.trends(),
          nowMs: source.nowMs,
          units: units(),
        };
  };
  const channels = createMemo((): readonly ChannelModel[] => {
    const inputs = patchInputs();
    const snapshot = source.client.snapshot();
    if (inputs === undefined || snapshot === undefined) {
      return [];
    }
    return buildChannels({
      ...inputs,
      drafts: drafts(),
      changeTimeMs: source.changeTime,
      t,
      rhythms: source.rhythms,
      rhythmId: snapshot.rhythm.id,
      force: forceMeasurableMode(snapshot),
      enabled: source.enabled,
      attachments: snapshot.attachments,
    });
  });
  return { patchInputs, channels };
}
