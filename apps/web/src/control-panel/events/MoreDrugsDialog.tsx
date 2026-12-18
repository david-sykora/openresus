import { For, Show, createMemo, createSignal } from "solid-js";

import type { EventCatalogueItem } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { classNames } from "../../ui/class-names.js";
import { Dialog } from "../../ui/Dialog.js";
import { CustomDrugForm } from "./CustomDrugForm.js";
import { drugTileModels, matchingTiles } from "./drug-tiles.js";
import { RouteControl } from "./DrugSection.js";
import { DrugTile } from "./DrugTile.js";
import styles from "./event-sheet.module.css";

import type { EventSheetState } from "./use-event-sheet.js";
import type { Component } from "solid-js";

/** Props of {@link MoreDrugsDialog}. */
export interface MoreDrugsDialogProps {
  readonly open: boolean;
  readonly state: EventSheetState;
  readonly furtherDrugs: readonly EventCatalogueItem[];
  readonly customDrug: EventCatalogueItem | undefined;
  readonly onClose: () => void;
}

/** Props of the tile grid and of the form that replaces it. */
interface ViewProps {
  readonly state: EventSheetState;
  readonly furtherDrugs: readonly EventCatalogueItem[];
  readonly customDrug: EventCatalogueItem | undefined;
  readonly onRecorded: () => void;
}

/** Props of the grid view. */
interface TileViewProps extends ViewProps {
  /** Opens the form for a drug of its own. */
  readonly onOther: () => void;
}

/** The search field and the route, the tiles and the tile "+ Other drug…" (MD-04). */
const TileView: Component<TileViewProps> = (props) => {
  const { t } = useTranslator();
  const [query, setQuery] = createSignal("");
  const tiles = createMemo(() => drugTileModels(t, props.furtherDrugs));
  const shown = createMemo(() => matchingTiles(tiles(), query()));
  return (
    <>
      <div class={styles["drugToolbar"]}>
        <input
          type="search"
          data-analytics-mask=""
          class={classNames([styles["textInput"], styles["drugSearch"]])}
          aria-label={t("controlPanel.events.drugSearch")}
          placeholder={t("controlPanel.events.drugSearch")}
          autocomplete="off"
          value={query()}
          onInput={(event) => {
            setQuery(event.currentTarget.value);
          }}
        />
        <RouteControl state={props.state} />
      </div>
      <div class={styles["drugGrid"]}>
        <For each={shown()}>
          {(tile) => <DrugTile tile={tile} state={props.state} onRecorded={props.onRecorded} />}
        </For>
        <Show when={props.customDrug !== undefined}>
          <button
            type="button"
            class={classNames([styles["tile"], styles["otherTile"]])}
            disabled={!props.state.canRecord()}
            onClick={() => {
              props.onOther();
            }}
          >
            <span class={styles["tileName"]}>{t("controlPanel.events.otherDrugTile")}</span>
          </button>
        </Show>
      </div>
      <Show when={shown().length === 0}>
        <p class={styles["emptyHint"]} role="status">
          {t("controlPanel.events.drugSearchEmpty")}
        </p>
      </Show>
    </>
  );
};

/** The grid, or the form for another drug; created when the dialog opens, so it starts on the grid. */
const MoreDrugsBody: Component<ViewProps> = (props) => {
  const { t } = useTranslator();
  const [custom, setCustom] = createSignal(false);
  return (
    <Show
      when={custom() ? props.customDrug : undefined}
      fallback={
        <TileView
          state={props.state}
          furtherDrugs={props.furtherDrugs}
          customDrug={props.customDrug}
          onRecorded={props.onRecorded}
          onOther={() => {
            setCustom(true);
          }}
        />
      }
    >
      {(item) => (
        <>
          <Button
            variant="quiet"
            label={t("controlPanel.events.drugBack")}
            onClick={() => {
              setCustom(false);
            }}
          />
          <CustomDrugForm item={item()} state={props.state} onRecorded={props.onRecorded} />
        </>
      )}
    </Show>
  );
};

/**
 * "More drugs": a search field, the route and a grid with a tile for each further drug and dose,
 * then "+ Other drug…", which replaces the grid with the form for a drug of its own and a "Back"
 * link back (MD-04). It records with the route and the time chosen in the sheet.
 */
export const MoreDrugsDialog: Component<MoreDrugsDialogProps> = (props) => {
  const { t } = useTranslator();
  return (
    <Dialog
      open={props.open}
      title={t("controlPanel.events.searchTitle")}
      titleId="event-more-drugs-title"
      closeLabel={t("controlPanel.shell.close")}
      onClose={props.onClose}
      sizeClass={styles["moreDrugsDialog"]}
    >
      <Show when={props.open}>
        <MoreDrugsBody
          state={props.state}
          furtherDrugs={props.furtherDrugs}
          customDrug={props.customDrug}
          onRecorded={props.onClose}
        />
      </Show>
    </Dialog>
  );
};
