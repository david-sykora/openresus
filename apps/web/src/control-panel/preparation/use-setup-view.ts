import { useLocation, useNavigate } from "@solidjs/router";
import { createMemo } from "solid-js";
import { z } from "zod";

import { parseSetupView, setupViewQuery } from "./setup-view.js";

import type { SetupView } from "./setup-view.js";
import type { Accessor } from "solid-js";

/** What the setup route does with its views: reads the open one, opens More or goes back to the page. */
export interface SetupViewControl {
  /** The open view, read from the query of the address (SX-56). */
  readonly view: Accessor<SetupView>;
  /** Opens a view and pushes a history entry, so the browser back returns to the one before; the open view stays as it is. */
  readonly open: (view: SetupView) => void;
  /**
   * One step back: the history entry this route pushed, or, when the address was typed and there is
   * none, the page itself, replacing the entry.
   */
  readonly back: () => void;
}

/** The page itself, the view every way back ends in. */
const MAIN_VIEW: SetupView = { kind: "main" };

/** The state that every entry pushed by the setup route carries: how many views deep it is. */
const DepthStateSchema = z.object({ setupDepth: z.number().int().positive() });

/** The depth of the view a history state belongs to; 0 when the entry was not pushed by this route. */
function depthOf(state: unknown): number {
  const parsed = DepthStateSchema.safeParse(state);
  return parsed.success ? parsed.data.setupDepth : 0;
}

/**
 * More as a history entry (SX-56). The view is the query of the address, so a reload shows More
 * again and the browser back and forward move between the page and More. An address that was typed
 * (no state of this route) has nothing to go back to inside the route, so closing More replaces the
 * entry with the page.
 */
export function createSetupViewControl(): SetupViewControl {
  const location = useLocation();
  const navigate = useNavigate();
  const view = createMemo(() => parseSetupView(location.query));
  const depth = (): number => depthOf(location.state);
  const href = (target: SetupView): string => `${location.pathname}${setupViewQuery(target)}`;
  return {
    view,
    open: (next): void => {
      if (setupViewQuery(next) === setupViewQuery(view())) {
        return;
      }
      navigate(href(next), { resolve: false, state: { setupDepth: depth() + 1 } });
    },
    back: (): void => {
      if (depth() > 0) {
        navigate(-1);
      } else {
        navigate(href(MAIN_VIEW), { resolve: false, replace: true });
      }
    },
  };
}
