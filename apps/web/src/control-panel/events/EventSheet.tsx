import { Show, createSignal, untrack } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Dialog } from "../../ui/Dialog.js";
import { CallSection } from "./CallSection.js";
import { DrugSection } from "./DrugSection.js";
import styles from "./event-sheet.module.css";
import { MoreDrugsDialog } from "./MoreDrugsDialog.js";
import { NoteSection } from "./NoteSection.js";
import { ProcedureSection } from "./ProcedureSection.js";
import { sheetLayout } from "./sheet-layout.js";
import { TimeSelector } from "./TimeSelector.js";
import { createEventSheetState } from "./use-event-sheet.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { SheetLayout } from "./sheet-layout.js";
import type { EventSheetState } from "./use-event-sheet.js";
import type { Component } from "solid-js";

/** Props of {@link EventSheet}. */
export interface EventSheetProps {
  readonly client: InstructorSessionClient;
  /** The panel is joined to the session; entries are disabled otherwise. */
  readonly enabled: boolean;
  readonly open: boolean;
  readonly onClose: () => void;
  /** Offers the offsets −10 s, −30 s and −1 min; `false` for a late entry after the run. Defaults to `true`. */
  readonly offsets?: boolean;
  /** Id of the heading; unique when the debriefing has a sheet next to the one of the bar. */
  readonly titleId?: string;
}

/** Props of the parts of the open sheet. */
interface PartProps {
  readonly state: EventSheetState;
  readonly enabled: boolean;
  readonly offsets: boolean;
}

/** The time of the entry and "Close after recording". */
const TopRow: Component<PartProps> = (props) => {
  const { t } = useTranslator();
  return (
    <div class={styles["topRow"]}>
      <TimeSelector
        label={t("controlPanel.events.time.label")}
        groupLabel={t("controlPanel.events.time.group")}
        choice={props.state.choice()}
        nowMs={props.state.nowMs()}
        startedAtMs={props.state.startedAtMs()}
        pauses={props.state.pauses()}
        allowCustom
        allowOffsets={props.offsets}
        disabled={!props.enabled}
        idPrefix="event-time"
        onChange={props.state.setChoice}
      />
      <label class={styles["closeAfter"]}>
        <input
          type="checkbox"
          class={styles["checkbox"]}
          checked={props.state.closeAfter()}
          onChange={(event) => {
            props.state.setCloseAfter(event.currentTarget.checked);
          }}
        />
        <span>{t("controlPanel.events.closeAfter")}</span>
      </label>
    </div>
  );
};

/** Props of {@link Columns}. */
interface ColumnsProps {
  readonly state: EventSheetState;
  readonly layout: SheetLayout;
  readonly onSearch: () => void;
}

/** The drugs and the note on the left; the calls and the procedures on the right (MX-82). */
const Columns: Component<ColumnsProps> = (props) => {
  return (
    <div class={styles["columns"]}>
      <div class={styles["column"]}>
        <DrugSection
          state={props.state}
          quickDrugs={props.layout.quickDrugs}
          onSearch={props.onSearch}
        />
        <NoteSection state={props.state} />
      </div>
      <div class={styles["column"]}>
        <CallSection
          state={props.state}
          callGrid={props.layout.callGrid}
          wideCalls={props.layout.wideCalls}
        />
        <ProcedureSection
          state={props.state}
          procedures={props.layout.procedures}
          furtherProcedures={props.layout.furtherProcedures}
        />
      </div>
    </div>
  );
};

/** The content of the open sheet. It is created when the sheet opens, so the time and the route start fresh. */
const EventSheetBody: Component<EventSheetProps> = (props) => {
  const state = untrack(() =>
    createEventSheetState({
      client: props.client,
      enabled: () => props.enabled,
      onClose: props.onClose,
    }),
  );
  const layout = sheetLayout();
  const [searching, setSearching] = createSignal(false);
  return (
    <div class={styles["body"]}>
      <TopRow state={state} enabled={props.enabled} offsets={props.offsets !== false} />
      <Show when={state.refusal()}>
        {(text) => (
          <p class={styles["refusal"]} role="alert">
            {text()}
          </p>
        )}
      </Show>
      <Columns
        state={state}
        layout={layout}
        onSearch={() => {
          setSearching(true);
        }}
      />
      <MoreDrugsDialog
        open={searching()}
        state={state}
        furtherDrugs={layout.furtherDrugs}
        customDrug={layout.customDrug}
        onClose={() => {
          setSearching(false);
        }}
      />
    </div>
  );
};

/**
 * The event dialog "Record an event" (CR-24, MX-82): the adaptive `Dialog`, a bottom sheet in one
 * column below 700 px and a centred dialog of 900 px in two columns from it, over the scrim that
 * covers the dock (CR-05). It records drugs with a dose and route, calls, procedures and notes at
 * the chosen time. Escape, × and a click outside close it.
 */
export const EventSheet: Component<EventSheetProps> = (props) => {
  const { t } = useTranslator();
  return (
    <Dialog
      open={props.open}
      presentation="adaptive"
      sizeClass={styles["eventDialog"]}
      title={t("controlPanel.shell.eventTitle")}
      titleId={props.titleId ?? "control-event-title"}
      closeLabel={t("controlPanel.shell.close")}
      onClose={props.onClose}
    >
      <Show when={props.open}>
        <EventSheetBody {...props} />
      </Show>
    </Dialog>
  );
};
