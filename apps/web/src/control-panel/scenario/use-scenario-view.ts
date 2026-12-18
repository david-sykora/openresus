import { createMemo } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { useSessionNow } from "../shell/use-session-now.js";
import { cardModelOf } from "./card-model.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { CardModel } from "./card-model.js";
import type { Accessor } from "solid-js";

/**
 * The model of the card, kept up to date with `scenario:progress`, the run state and the ticking
 * session clock. It is `undefined` in the manual mode.
 *
 * @param client - The instructor client.
 */
export function createScenarioView(
  client: InstructorSessionClient,
): Accessor<CardModel | undefined> {
  const { t } = useTranslator();
  const nowMs = useSessionNow(client.clock);
  return createMemo((): CardModel | undefined => {
    const view = client.scenarioProgress();
    return view === undefined
      ? undefined
      : cardModelOf(t, view, client.sessionState()?.run, nowMs());
  });
}
