import type { Translator } from "@openresus/i18n";
import type { ScenarioProgress } from "@openresus/protocol";

import { countdownText, leftNowMs } from "./scenario-time.js";

/** Translates one key. */
type Translate = Translator["t"];

/** The accent box of a pending or proposed transition. */
export interface BoxModel {
  /** `pending` counts down and fires by itself (mode `auto`), `proposal` waits (mode `ask`). */
  readonly kind: "pending" | "proposal";
  /** The target is a deterioration: the box is red. */
  readonly deterioration: boolean;
  readonly caption: string;
  /** The countdown of a pending transition. */
  readonly countdown: string | undefined;
  /** "→ <phase>". */
  readonly target: string;
  /** "Why: <reason>". */
  readonly reason: string;
  /** The transition "Now" fires. */
  readonly transitionIndex: number;
}

function isDeterioration(view: ScenarioProgress, transitionIndex: number): boolean {
  return (
    view.current.transitions.find((transition) => transition.index === transitionIndex)
      ?.deterioration ?? false
  );
}

/**
 * The box of the pending transition or of the proposal; `undefined` when there is none.
 *
 * @param t - The page translator.
 * @param view - The view of the scenario.
 * @param liveMs - The scenario time now.
 */
export function boxOf(t: Translate, view: ScenarioProgress, liveMs: number): BoxModel | undefined {
  const { pending, proposal } = view;
  if (pending !== null) {
    return {
      kind: "pending",
      deterioration: isDeterioration(view, pending.transitionIndex),
      caption: t("controlPanel.scenario.card.pendingCaption"),
      countdown: countdownText(leftNowMs(view.scenarioMs, pending.remainingMs, liveMs)),
      target: t("controlPanel.scenario.card.target", { phase: pending.toTitle }),
      reason: t("controlPanel.scenario.card.reason", { reason: pending.reason }),
      transitionIndex: pending.transitionIndex,
    };
  }
  if (proposal !== null) {
    return {
      kind: "proposal",
      deterioration: isDeterioration(view, proposal.transitionIndex),
      caption: t("controlPanel.scenario.card.proposalCaption"),
      countdown: undefined,
      target: t("controlPanel.scenario.card.target", { phase: proposal.toTitle }),
      reason: t("controlPanel.scenario.card.reason", { reason: proposal.reason }),
      transitionIndex: proposal.transitionIndex,
    };
  }
  return undefined;
}
