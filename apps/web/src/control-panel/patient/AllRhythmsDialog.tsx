import { For } from "solid-js";

import type { RhythmSummary } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { Dialog } from "../../ui/Dialog.js";
import styles from "./all-rhythms.module.css";
import { groupLabel } from "./group-label.js";
import { groupRhythms } from "./rhythm-groups.js";
import { RhythmTile } from "./RhythmTile.js";

import type { GroupedRhythm, RhythmGroupId } from "./rhythm-groups.js";
import type { Component } from "solid-js";

/** Props of {@link AllRhythmsDialog}. */
export interface AllRhythmsDialogProps {
  readonly open: boolean;
  readonly rhythms: readonly RhythmSummary[];
  readonly currentId: string | undefined;
  readonly disabled: boolean;
  readonly busy: boolean;
  readonly onClose: () => void;
  readonly onApply: (rhythm: RhythmSummary, rateBpm: number | undefined) => void;
}

/** A group title with the tiles of the group. */
interface GroupBlock {
  readonly group: RhythmGroupId;
  readonly items: readonly GroupedRhythm[];
}

function blocksOf(rhythms: readonly RhythmSummary[]): readonly GroupBlock[] {
  const blocks: GroupBlock[] = [];
  for (const item of groupRhythms(rhythms)) {
    const last = blocks.at(-1);
    if (last?.group === item.group) {
      blocks[blocks.length - 1] = { group: last.group, items: [...last.items, item] };
    } else {
      blocks.push({ group: item.group, items: [item] });
    }
  }
  return blocks;
}

/**
 * "All rhythms": the adaptive dialog of the same tiles grouped under the group titles of the
 * catalogue (MX-31). A tap applies the rhythm with its default rate and closes the dialog.
 */
export const AllRhythmsDialog: Component<AllRhythmsDialogProps> = (props) => {
  const { t } = useTranslator();
  return (
    <Dialog
      open={props.open}
      presentation="adaptive"
      sizeClass={styles["dialog"]}
      title={t("controlPanel.patient.allRhythmsTitle")}
      titleId="patient-all-rhythms"
      closeLabel={t("controlPanel.shell.close")}
      onClose={props.onClose}
    >
      <div class={styles["groups"]}>
        <For each={blocksOf(props.rhythms)}>
          {(block) => (
            <section class={styles["group"]} aria-label={groupLabel(t, block.group)}>
              <h3 class={styles["groupTitle"]}>{groupLabel(t, block.group)}</h3>
              <div class={styles["tiles"]}>
                <For each={block.items}>
                  {(item) => (
                    <RhythmTile
                      rhythm={item.rhythm}
                      current={item.rhythm.id === props.currentId}
                      disabled={props.disabled}
                      busy={props.busy}
                      onSelect={(chosen) => {
                        props.onApply(chosen, undefined);
                        props.onClose();
                      }}
                    />
                  )}
                </For>
              </div>
            </section>
          )}
        </For>
      </div>
    </Dialog>
  );
};
