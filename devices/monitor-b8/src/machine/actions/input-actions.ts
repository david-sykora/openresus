import { assertEvent } from "xstate";

import { enabledTarget, focusAfterDetent, targetAt } from "../../input/focus.js";
import { liveMenus, sceneOf } from "../../menus/menu-scene.js";
import { leaveEdit, panelDetent, panelPress } from "../../menus/panel-values.js";
import { gainOfVolume } from "../../sound/gain.js";
import { base } from "../base-setup.js";
import { applyOutcome, panelEnvironment, panelOutcome } from "../panel-outcome.js";
import { runTwelveLead, twelveLeadViewOf } from "../twelve-lead-store.js";

import type { FocusTarget } from "../../input/focus-target.js";
import type { PanelState } from "../../menus/panel-state.js";
import type { PlayToneEffect } from "../../sound/tone-engine.js";
import type { MachineContext } from "../context.js";
import type { SelectionEvent } from "../events.js";

/** The open panel while a list is open or a spinner is in the edit state: the knob works on its value (B8-CTL-036). */
function valuePanel(context: MachineContext): PanelState | undefined {
  return context.panel?.mode === "panel" ? undefined : context.panel;
}

/**
 * The mode of the settings panel of the 12-lead view while its list is open or its age is edited:
 * the knob works on the value then (B8-CTL-036); `undefined` in every other state.
 */
function settingsValueMode(context: MachineContext): "list" | "edit" | undefined {
  const { view } = context.twelveLead;
  const mode = view?.phase === "settings" ? view.settings?.mode : undefined;
  return mode === "list" || mode === "edit" ? mode : undefined;
}

/** The focus targets of the screen that the input pipeline sees; it runs only in `on` and `poweringDown`. */
function targetsOf(context: MachineContext): readonly FocusTarget[] {
  return context.targets({
    settings: context.settings,
    messages: context.messages,
    panel: context.panel,
    menus: liveMenus(context.menus, sceneOf(context)),
    twelveLead: twelveLeadViewOf(context),
  });
}

/** `tone-touch` at `sounds.touchVolume`: a touch or knob press with an effect (B8-CTL-026, B8-SND-015). */
function touchTone(context: MachineContext): PlayToneEffect {
  return {
    type: "playTone",
    id: "tone-touch",
    gain: gainOfVolume(context.settings.sounds.touchVolume),
  };
}

/** The function of a selected target (B8-CTL-022, B8-CTL-034). */
function selectionOf(target: FocusTarget): SelectionEvent {
  return target.select;
}

/** The actions of the input pipeline (01-controls, "Touch screen" and "Rotary knob"). */
export const inputActions = {
  /**
   * B8-CTL-021, B8-CTL-026: a press on an enabled target moves the focus to it at once and plays the
   * touch tone; nothing else happens. A press anywhere else has no effect (B8-CTL-024, B8-CTL-060).
   * Any press ends the edit state of a spinner, and the touch then acts normally (UI10, B8-SCR-085).
   */
  touchPress: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "touch.press");
    if (context.panel?.mode === "edit") {
      enqueue.assign({ panel: leaveEdit(context.panel) });
    }
    if (settingsValueMode(context) === "edit") {
      runTwelveLead(enqueue, context, { kind: "leaveEdit" });
    }
    const target = targetAt(targetsOf(context), event.x, event.y);
    if (target?.enabled !== true) {
      return;
    }
    enqueue.assign({ focus: target.focusAs ?? target.id, pressed: target.id });
    enqueue.emit(touchTone(context));
  }),

  /**
   * B8-CTL-022, B8-CTL-023: the function of the target runs at the release on the target that took
   * the press; a release elsewhere runs nothing and the focus stays.
   */
  touchRelease: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "touch.release");
    if (context.pressed === undefined) {
      return;
    }
    const targets = targetsOf(context);
    const pressed = enabledTarget(targets, context.pressed);
    const released = targetAt(targets, event.x, event.y);
    enqueue.assign({ pressed: undefined });
    if (pressed !== undefined && released?.id === pressed.id) {
      enqueue.raise(selectionOf(pressed));
    }
  }),

  /**
   * B8-CTL-033, B8-CTL-037, B8-CTL-038: one detent moves the focus to the next or previous enabled
   * target; in an open list it moves the highlight and in the edit state it steps the value
   * (B8-CTL-036).
   */
  knobRotate: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "knob.rotate");
    if (settingsValueMode(context) !== undefined) {
      runTwelveLead(enqueue, context, { kind: "detent", delta: event.delta });
      return;
    }
    const panel = valuePanel(context);
    if (panel !== undefined) {
      const outcome = panelOutcome(
        context,
        panelDetent(panel, event.delta, panelEnvironment(context)),
      );
      applyOutcome(outcome, enqueue);
      return;
    }
    const focus = focusAfterDetent(targetsOf(context), context.focus, event.delta);
    if (focus !== undefined) {
      enqueue.assign({ focus });
    }
  }),

  /**
   * B8-CTL-034: a knob press runs the function of the focused target like a release on it and plays
   * the touch tone; in an open list it applies the highlighted row and in the edit state it leaves
   * it (UI06, UI10).
   */
  knobPress: base.enqueueActions(({ context, enqueue }) => {
    if (settingsValueMode(context) !== undefined) {
      runTwelveLead(enqueue, context, { kind: "press" });
      enqueue.emit(touchTone(context));
      return;
    }
    const panel = valuePanel(context);
    if (panel !== undefined) {
      const outcome = panelOutcome(context, panelPress(panel, panelEnvironment(context)));
      applyOutcome(outcome, enqueue);
      enqueue.emit(touchTone(context));
      return;
    }
    const target = enabledTarget(targetsOf(context), context.focus);
    if (target === undefined) {
      return;
    }
    enqueue.emit(touchTone(context));
    enqueue.raise(selectionOf(target));
  }),
};
