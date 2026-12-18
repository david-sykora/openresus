import { For, Show, createSignal } from "solid-js";

import type { EventCatalogueItem } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { Dialog } from "../../ui/Dialog.js";
import styles from "./event-sheet.module.css";
import { ItemTile } from "./ItemTile.js";

import type { EventSheetState } from "./use-event-sheet.js";
import type { Component } from "solid-js";

/** Props of {@link ProcedureSection}. */
export interface ProcedureSectionProps {
  readonly state: EventSheetState;
  readonly procedures: readonly EventCatalogueItem[];
  readonly furtherProcedures: readonly EventCatalogueItem[];
}

/**
 * "Procedures": a tile for the common procedures and ROSC, and "More procedures…" for every other
 * procedure and state item of the catalogue.
 */
export const ProcedureSection: Component<ProcedureSectionProps> = (props) => {
  const { t } = useTranslator();
  const [more, setMore] = createSignal(false);
  return (
    <section class={styles["section"]} aria-labelledby="event-procedures-heading">
      <h3 id="event-procedures-heading" class={styles["sectionTitle"]}>
        {t("controlPanel.events.procedures")}
      </h3>
      <p class={styles["sectionHint"]}>{t("controlPanel.events.proceduresHint")}</p>
      <div class={styles["tileGrid"]}>
        <For each={props.procedures}>{(item) => <ItemTile item={item} state={props.state} />}</For>
        <Show when={props.furtherProcedures.length > 0}>
          <Button
            variant="secondary"
            block
            label={t("controlPanel.events.furtherProcedure")}
            disabled={!props.state.canRecord()}
            onClick={() => {
              setMore(true);
            }}
          />
        </Show>
      </div>
      <Show when={props.furtherProcedures.length > 0}>
        <Dialog
          open={more()}
          title={t("controlPanel.events.furtherProcedureTitle")}
          titleId="event-more-procedures-title"
          closeLabel={t("controlPanel.shell.close")}
          onClose={() => {
            setMore(false);
          }}
        >
          <Show when={more()}>
            <div class={styles["tileGrid"]}>
              <For each={props.furtherProcedures}>
                {(item) => (
                  <ItemTile
                    item={item}
                    state={props.state}
                    onRecorded={() => {
                      setMore(false);
                    }}
                  />
                )}
              </For>
            </div>
          </Show>
        </Dialog>
      </Show>
    </section>
  );
};
