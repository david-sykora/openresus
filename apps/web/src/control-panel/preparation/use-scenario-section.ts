import { createEffect, createMemo, createSignal, on } from "solid-js";

import type { ScenarioId } from "@openresus/protocol";

import type { ImportFile } from "./import-request.js";
import type { ScenarioSectionContext } from "./scenario-context.js";
import type { Accessor } from "solid-js";

/** The two options of the mode choice (SX-61). */
export type ScenarioMode = "manual" | "scenario";

/** What the section shows under the mode choice (SX-61, SX-62, SX-65). */
export type ScenarioView = "manual" | "list" | "card";

/** What {@link createScenarioSection} gives the section: what to show and what the controls do. */
export interface ScenarioSectionState {
  /** The checked option of the mode choice. */
  readonly mode: Accessor<ScenarioMode>;
  /** What stands under the mode choice. */
  readonly view: Accessor<ScenarioView>;
  /** The list was opened by "Change", so its search field takes the focus. */
  readonly focusSearch: Accessor<boolean>;
  /** This panel chose the scenario, or returned to it: the card takes the focus once. */
  readonly takeFocus: Accessor<boolean>;
  /** The card has taken the focus, so the next card does not. */
  readonly consumeFocus: () => void;
  /** The scenario whose tap is in flight, `undefined` while none is. */
  readonly pickingId: Accessor<ScenarioId | undefined>;
  /** A mode option was chosen. */
  readonly chooseMode: (mode: ScenarioMode) => void;
  /** "Change": shows the list and sends nothing. */
  readonly change: () => void;
  /** A tap on a row of the list. */
  readonly pickRow: (id: ScenarioId) => void;
  /** A file was chosen or dropped: it is uploaded and, when imported, its card takes the focus (SI-62, SI-63). */
  readonly upload: (file: ImportFile) => void;
}

/** What decides the view: the scenario of the server, the client-only mode and the list that "Change" opened. */
interface ViewInput {
  readonly chosen: boolean;
  readonly scenarioMode: boolean;
  readonly changing: boolean;
  readonly readOnly: boolean;
}

/** What stands under the mode choice (SX-61, SX-62, SX-65). */
function viewOf(input: ViewInput): ScenarioView {
  if (!input.scenarioMode) {
    return "manual";
  }
  return input.chosen && !(input.changing && !input.readOnly) ? "card" : "list";
}

/** The taps on the rows of the list and the focus of the card they lead to (SX-63). */
interface Picker {
  readonly pickingId: Accessor<ScenarioId | undefined>;
  readonly takeFocus: Accessor<boolean>;
  /** Sends `selectScenario` for a row; nothing while another command is in flight. */
  readonly pick: (id: ScenarioId) => void;
  /** The card is shown because the instructor asked for it on this panel: it takes the focus. */
  readonly focusCard: () => void;
  /** The card has taken the focus: a card that appears later, for a choice from another panel, does not. */
  readonly consumeFocus: () => void;
}

function createPicker(ctx: ScenarioSectionContext): Picker {
  const [takeFocus, setTakeFocus] = createSignal(false);
  const [pickingId, setPickingId] = createSignal<ScenarioId | undefined>(undefined);
  return {
    pickingId,
    takeFocus,
    focusCard: (): void => {
      setTakeFocus(true);
    },
    consumeFocus: (): void => {
      setTakeFocus(false);
    },
    pick: (id): void => {
      if (ctx.busy()) {
        return;
      }
      setPickingId(id);
      void ctx.pick.send({ type: "selectScenario", scenarioId: id }, "select").then((done) => {
        setPickingId(undefined);
        setTakeFocus(done);
      });
    },
  };
}

/** "Manual mode": drops the client-only mode at once, or sends `selectScenario null` and drops it once accepted. */
function leaveScenarioMode(ctx: ScenarioSectionContext, drop: () => void): void {
  if (ctx.chosenId() === undefined) {
    drop();
    return;
  }
  void ctx.manual.send({ type: "selectScenario", scenarioId: null }, "select").then((done) => {
    if (done) {
      drop();
    }
  });
}

/**
 * Calls `onChange` whenever `session:state.scenario` changes to another scenario or to none, not at
 * the start. The memo compares the ids: `session:state` also arrives for a joined monitor or a
 * changed profile, and the same choice must not close the list.
 */
function followTheChoice(ctx: ScenarioSectionContext, onChange: () => void): void {
  createEffect(on(createMemo(ctx.chosenId), onChange, { defer: true }));
}

/**
 * The state of the section "Scenario" (SX-61..SX-66). "Scenario" with nothing chosen is client-only
 * state of this panel: a reload or a second panel shows "Manual mode", and so does
 * `session:state.scenario` becoming `null`. A change of the chosen scenario from any panel ends the
 * list that "Change" opened and shows the card of the new scenario. After the run started the mode
 * shows what the server has and the list never opens (SX-72).
 *
 * @param ctx - The client, the senders and the state of the training.
 */
export function createScenarioSection(ctx: ScenarioSectionContext): ScenarioSectionState {
  const [pending, setPending] = createSignal(false);
  const [changing, setChanging] = createSignal(false);
  const picker = createPicker(ctx);
  followTheChoice(ctx, () => {
    setChanging(false);
    if (ctx.chosenId() === undefined) {
      setPending(false);
    }
  });
  const scenarioMode = (): boolean =>
    ctx.chosenId() !== undefined || (pending() && !ctx.readOnly());
  const dropScenario = (): void => {
    setPending(false);
    setChanging(false);
  };
  return {
    mode: () => (scenarioMode() ? "scenario" : "manual"),
    view: (): ScenarioView =>
      viewOf({
        chosen: ctx.chosenId() !== undefined,
        scenarioMode: scenarioMode(),
        changing: changing(),
        readOnly: ctx.readOnly(),
      }),
    focusSearch: changing,
    takeFocus: picker.takeFocus,
    consumeFocus: picker.consumeFocus,
    pickingId: picker.pickingId,
    chooseMode: (mode): void => {
      if (mode === "scenario") {
        setPending(true);
      } else {
        leaveScenarioMode(ctx, dropScenario);
      }
    },
    change: (): void => {
      setChanging(true);
    },
    upload: (file): void => {
      void ctx.importer.upload(file).then((imported) => {
        if (imported) {
          picker.focusCard();
          setChanging(false);
        }
      });
    },
    pickRow: (id): void => {
      if (id === ctx.chosenId()) {
        picker.focusCard();
        setChanging(false);
      } else {
        picker.pick(id);
      }
    },
  };
}
