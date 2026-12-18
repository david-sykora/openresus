import { createContext, useContext } from "solid-js";

import { ScreenError } from "./screen-error.js";

import type { ScreenModel } from "./screen-model.js";

/** The model the screen components read their inputs from. */
export const ScreenContext = createContext<ScreenModel>();

/**
 * The model of the screen the component is part of.
 *
 * @returns The model.
 * @throws ScreenError when there is no screen around the component.
 */
export function useScreen(): ScreenModel {
  const model = useContext(ScreenContext);
  if (model === undefined) {
    throw new ScreenError("A screen component is used outside the Screen");
  }
  return model;
}
