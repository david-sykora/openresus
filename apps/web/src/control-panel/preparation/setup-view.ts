import { z } from "zod";

/** The setup page itself: the devices, the scenario and "Open control panel". */
export interface MainView {
  readonly kind: "main";
}

/** The page "More". */
export interface MoreView {
  readonly kind: "more";
}

/**
 * The part of the setup route that is open (SX-56): the page itself, or "More", which the query of
 * the setup route selects.
 */
export type SetupView = MainView | MoreView;

/** The name of the query parameter that selects the page More. */
const VIEW_PARAM = "view";

/** The query as the router gives it: a value is a text, a repeated parameter a list, an absent one `undefined`. */
export type SetupQuery = Readonly<Record<string, string | readonly string[] | undefined>>;

const ViewNameSchema = z.literal("more");

const MAIN_VIEW: MainView = { kind: "main" };

/** The single value of a query parameter; a repeated parameter has no single value. */
function singleValue(query: SetupQuery, name: string): string | undefined {
  const value = Object.entries(query).find(([key]) => key === name)?.[1];
  return typeof value === "string" ? value : undefined;
}

/**
 * Reads the view of the setup route from its query (SX-56). The query is external input: only
 * `view=more` opens More. Everything else gives the page itself and never an error: an unknown or
 * repeated `view`, and `view=scenario` and `view=preview`, which only show the page and are never
 * rewritten.
 *
 * @param query - The query parameters of the address.
 */
export function parseSetupView(query: SetupQuery): SetupView {
  const name = ViewNameSchema.safeParse(singleValue(query, VIEW_PARAM));
  return name.success ? { kind: "more" } : MAIN_VIEW;
}

/**
 * The query string (with its `?`, or empty for the page itself) that selects a view; the inverse of
 * {@link parseSetupView}.
 *
 * @param view - The view to address.
 */
export function setupViewQuery(view: SetupView): string {
  switch (view.kind) {
    case "main":
      return "";
    case "more":
      return `?${VIEW_PARAM}=more`;
    default: {
      const unexpected: never = view;
      return unexpected;
    }
  }
}
