import { For, Show, createMemo } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { entryOf } from "../lookup.js";
import { plainText } from "../plain-text.js";
import { fieldTextLines } from "./area-texts.js";
import { ContextMenu } from "./ContextMenu.js";
import { sweepConfigOf } from "./curve-sweep.js";
import { CurveFieldLabels } from "./CurveField.js";
import { SCREEN_HEIGHT, SCREEN_WIDTH, fieldRect } from "./geometry.js";
import { InstructionLine } from "./InstructionLine.js";
import { MainMenu } from "./MainMenu.js";
import { MessageLine } from "./MessageLine.js";
import { NibpInterface } from "./NibpInterface.js";
import { PacerCurveMarkers } from "./PacerMarkers.js";
import { PacerPlacement } from "./PacerPlacement.js";
import { QrsMarkers } from "./QrsMarkers.js";
import { stageReached } from "./screen-model.js";
import { SoftkeyMenu } from "./SoftkeyMenu.js";
import { messageLineText } from "./text-format.js";
import { SCREEN_THEME } from "./theme.js";

import type { InstructionText } from "../menus/area-hooks.js";
import type { CurveView } from "./curve-view.js";
import type { CurveExtras } from "./CurveField.js";
import type { ScreenModel } from "./screen-model.js";
import type { Component } from "solid-js";

/** Props of {@link FrontLayer}. */
export interface FrontLayerProps {
  readonly model: ScreenModel;
  readonly i18n: Translator;
  readonly curves: readonly CurveView[];
}

/** The heart symbol and the `20Hz` box belong to curve field 1 (C3-SCR-029). */
function extrasOf(model: ScreenModel, view: CurveView): CurveExtras | undefined {
  return view.field === "curve1"
    ? { heart: model.channels().ecg.heart, filterBox: model.channels().ecg.filter20Hz }
    : undefined;
}

/** Nothing is sampled for the sweep that only places the markers. */
const NO_PATIENT = (): undefined => undefined;

/** The QRS markers of curve field 1, while it shows an ECG trace (C3-ECG-008). */
const UpperCurveMarkers: Component<FrontLayerProps> = (props) => {
  const upper = (): CurveView | undefined =>
    props.curves.find((view) => view.field === "curve1" && view.signal === "ecg");
  return (
    <Show when={upper()}>
      {(view) => {
        const sweep = createMemo(() =>
          sweepConfigOf(view(), fieldRect(view().field), props.model.palette(), NO_PATIENT),
        );
        return (
          <QrsMarkers
            rect={fieldRect(view().field)}
            colour={entryOf(SCREEN_THEME, props.model.palette()).ecg}
            marks={view().trace === "trace" ? props.model.channels().ecg.marks : []}
            sweep={sweep()}
            nowMs={props.model.nowMs()}
          />
        );
      }}
    </Show>
  );
};

/** The instruction of the state in AED, manual and pacer mode; none in monitoring mode (C3-MSG-019). */
function instructionOf(model: ScreenModel): InstructionText | undefined {
  const view = model.view();
  return view.mode === "monitoring" || !model.panelDrawn()
    ? undefined
    : model.hooks().instructionText(view);
}

/**
 * The instruction of the state where the message line has no content (C3-MSG-018, C3-MSG-019). It
 * belongs to the base view of the mode, so an open menu covers it (layer 2 and layer 6 of the
 * screen resolution): the sync menu stands over the start of the instruction text (C3-SYN-001).
 */
const InstructionBelowMenu: Component<FrontLayerProps> = (props) => (
  <Show when={props.model.messageLine() === undefined ? instructionOf(props.model) : undefined}>
    {(text) => (
      <InstructionLine
        text={plainText(props.i18n, text().textKey)}
        jogSymbol={text().jogSymbol}
        pacer={props.model.view().mode === "pacer"}
        palette={props.model.palette()}
      />
    )}
  </Show>
);

/** The message line over the curve area, or over the instruction rows of the panel, above a menu (layer 7, C3-MSG-018). */
const MessageLineOnTop: Component<FrontLayerProps> = (props) => (
  <Show when={props.model.messageLine()}>
    {(line) => (
      <MessageLine
        text={messageLineText(props.i18n, line())}
        style={line().item.style}
        palette={props.model.palette()}
      />
    )}
  </Show>
);

/** The open menu: a context menu over its field, the main menu with its submenu, or a softkey context menu (C3-SCR-073: only one). */
const OpenMenu: Component<FrontLayerProps> = (props) => {
  const context = createMemo(() => {
    const menu = props.model.menu();
    return menu?.kind === "context" ? menu : undefined;
  });
  const softkey = createMemo(() => {
    const menu = props.model.menu();
    return menu?.kind === "softkey" ? menu : undefined;
  });
  const list = createMemo(() => {
    const menu = props.model.menu();
    return menu?.kind === "main" || menu?.kind === "sub" ? menu : undefined;
  });
  return (
    <>
      <Show when={context()}>
        {(menu) => <ContextMenu model={menu()} palette={props.model.palette()} i18n={props.i18n} />}
      </Show>
      <Show when={list()}>
        {(menu) => <MainMenu model={menu()} palette={props.model.palette()} i18n={props.i18n} />}
      </Show>
      <Show when={softkey()}>
        {(menu) => <SoftkeyMenu model={menu()} palette={props.model.palette()} i18n={props.i18n} />}
      </Show>
    </>
  );
};

/**
 * The layer over the curve canvases: the labels of the curve fields, the NIBP user interface, one
 * menu, and the message line (layers 3 to 7 of the screen resolution; the technical text of the
 * status line is part of the layer under the canvases because it does not reach them).
 */
export const FrontLayer: Component<FrontLayerProps> = (props) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox={`0 0 ${String(SCREEN_WIDTH)} ${String(SCREEN_HEIGHT)}`}
    width={SCREEN_WIDTH}
    height={SCREEN_HEIGHT}
    data-testid="screen-front"
  >
    <Show when={stageReached(props.model.screen(), "curveLabels")}>
      <For each={props.curves}>
        {(view) => (
          <CurveFieldLabels
            view={view}
            rect={fieldRect(view.field)}
            palette={props.model.palette()}
            i18n={props.i18n}
            afterLabel={fieldTextLines(
              props.model.hooks(),
              props.model.view(),
              view.field,
              "afterLabel",
              props.i18n,
            )}
            extras={extrasOf(props.model, view)}
          />
        )}
      </For>
      <UpperCurveMarkers {...props} />
      <PacerCurveMarkers model={props.model} i18n={props.i18n} curves={props.curves} />
      <Show when={props.model.nibp().ui !== "closed"}>
        <NibpInterface
          display={props.model.nibp()}
          cuffMmHg={props.model.cuffMmHg()}
          palette={props.model.palette()}
          i18n={props.i18n}
        />
      </Show>
      <Show when={props.model.pacer()?.placement === true}>
        <PacerPlacement palette={props.model.palette()} />
      </Show>
    </Show>
    <Show when={stageReached(props.model.screen(), "softkeyLine")}>
      <InstructionBelowMenu {...props} />
      <OpenMenu {...props} />
      <MessageLineOnTop {...props} />
    </Show>
  </svg>
);
