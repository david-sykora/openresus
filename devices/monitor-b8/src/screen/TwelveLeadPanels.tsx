import { For, Show } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { savedRowFocusId, settingsFieldFocusId } from "../twelve-lead/twelve-lead-ids.js";
import { PanelControl } from "./PanelControls.js";
import { PanelList } from "./PanelList.js";
import { ScreenText } from "./ScreenText.js";
import { FocusOutline } from "./Symbols.js";
import { SCREEN_THEME } from "./theme.js";
import { GENDER_CONTROL, GENDER_LIST, ageFieldOf, genderFieldOf } from "./twelve-lead-controls.js";
import { AGE_BOX, GENDER_BOX, SAVED_ROW_TEXT_LEFT, savedRowBox } from "./twelve-lead-layout.js";
import { TYPE_CLASSES, baselineOf } from "./typography.js";

import type { PanelState } from "../menus/panel-state.js";
import type { SettingsDraft } from "../twelve-lead/twelve-lead-state.js";
import type { TwelveLeadScreenView } from "../twelve-lead/twelve-lead-view.js";
import type { ScreenBox } from "./layout.js";
import type { Component } from "solid-js";

/** The state the open list `Gender` is drawn with: the list of the settings panel is a panel list (B8-SCR-086). */
function listStateOf(draft: SettingsDraft): PanelState {
  return {
    menu: "twelveLeadSettings",
    submenu: undefined,
    tab: undefined,
    mode: "list",
    control: GENDER_CONTROL,
    highlight: draft.highlight,
    scroll: 0,
    parent: undefined,
    openedBy: undefined,
  };
}

/** Props of {@link SettingsPanel}. */
export interface SettingsPanelProps {
  readonly draft: SettingsDraft;
  /** `twelveLead.patientDataRequired`: an unset field has its label in red (B8-L12-024). */
  readonly required: boolean;
  /** The focus id; the element that has it gets the outline (B8-SCR-079). */
  readonly focus: string | undefined;
  readonly i18n: Translator;
}

/**
 * The content of `12 Lead Settings` (B8-L12-024): the list `Gender` and the spinner `Age`, each with
 * its field label, an unset value as `---`; with the patient data required an unset label is red.
 * The keys `Confirm` and `Cancel` are drawn with the keys of the view. A list that is open is drawn
 * below its field.
 */
export const SettingsPanel: Component<SettingsPanelProps> = (props) => {
  const gender = (): ReturnType<typeof genderFieldOf> => genderFieldOf(props.draft);
  const age = (): ReturnType<typeof ageFieldOf> => ageFieldOf(props.draft);
  const red = (unset: boolean): string | undefined =>
    props.required && unset ? SCREEN_THEME.requiredLabel : undefined;
  return (
    <g data-testid="twelve-lead-settings" data-mode={props.draft.mode}>
      <PanelControl
        control={gender().control}
        tabRows={0}
        box={GENDER_BOX}
        values={gender().values}
        listOpen={props.draft.mode === "list"}
        editing={false}
        focused={props.focus === settingsFieldFocusId("gender")}
        labelColour={red(props.draft.sex === undefined)}
        i18n={props.i18n}
      />
      <PanelControl
        control={age().control}
        tabRows={0}
        box={AGE_BOX}
        values={age().values}
        listOpen={false}
        editing={props.draft.mode === "edit"}
        focused={props.focus === settingsFieldFocusId("age")}
        labelColour={red(props.draft.ageYears === undefined)}
        i18n={props.i18n}
      />
      <Show when={props.focus === settingsFieldFocusId("gender") && props.draft.mode !== "list"}>
        <FocusOutline box={GENDER_BOX} colour={SCREEN_THEME.focus} />
      </Show>
      <Show when={props.focus === settingsFieldFocusId("age")}>
        <FocusOutline box={AGE_BOX} colour={SCREEN_THEME.focus} />
      </Show>
      <Show when={props.draft.mode === "list"}>
        <PanelList
          control={GENDER_LIST}
          tabRows={0}
          field={GENDER_BOX}
          state={listStateOf(props.draft)}
          i18n={props.i18n}
        />
      </Show>
    </g>
  );
};

/** Props of {@link SavedReportsPanel}. */
export interface SavedReportsPanelProps {
  readonly view: TwelveLeadScreenView;
  readonly focus: string | undefined;
}

/** The first row of the capitals of the text of a row of the list, centred in the row (OQ-1491). */
function rowCapTop(box: ScreenBox): number {
  return Math.round(box.top + (box.height - TYPE_CLASSES.list.capPx) / 2);
}

/**
 * The list of `Saved Reports` (B8-L12-023): one row per record, newest first, at most 15, each with
 * the acquisition time as the device clock shows it; the selected row is filled `listSelected`. With
 * no record the list is empty.
 */
export const SavedReportsPanel: Component<SavedReportsPanelProps> = (props) => (
  <g data-testid="twelve-lead-saved" data-count={props.view.rows.length}>
    <For each={props.view.rows}>
      {(row, index) => {
        const box = (): ScreenBox => savedRowBox(index());
        const selected = (): boolean => index() === props.view.selectedRow;
        return (
          <g data-testid="saved-row" data-selected={selected()} data-report={row.reportId}>
            <Show when={selected()}>
              <rect
                x={box().left}
                y={box().top}
                width={box().width}
                height={box().height}
                fill={SCREEN_THEME.listSelected}
              />
            </Show>
            <ScreenText
              typeClass="list"
              x={box().left + SAVED_ROW_TEXT_LEFT}
              y={baselineOf(rowCapTop(box()), "list")}
              fill={SCREEN_THEME.menuText}
              testId="saved-row-text"
            >
              {`${row.dateText} ${row.clockText}`}
            </ScreenText>
            <Show when={props.focus === savedRowFocusId(index())}>
              <FocusOutline box={box()} colour={SCREEN_THEME.focus} />
            </Show>
          </g>
        );
      }}
    </For>
  </g>
);
