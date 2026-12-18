import { BRIGHTNESS_BASE_OPACITY, BRIGHTNESS_STEP_OPACITY, SCREEN_SURFACE } from "./layout.js";
import styles from "./Screen.module.css";
import { SCREEN_THEME } from "./theme.js";

import type { Component } from "solid-js";

/** The opacity is rounded to two decimals, so the step of 0.05 stays exact (0.4 - 0.05 x 7 is 0.04999 in floating point). */
const OPACITY_DECIMALS = 100;

/**
 * The opacity of the black overlay at a brightness level (D3-SCR-079): max(0, 0.05 x (8 - n)). The
 * factory level 8 and the levels 9 and 10 show the palette unchanged (opacity 0), level 7 darkens by
 * 0.05 and level 1 by 0.35.
 *
 * @param level - The brightness, 1 to 10.
 * @returns The opacity of the overlay, 0 to 0.35.
 */
export function overlayOpacityOf(level: number): number {
  const opacity = BRIGHTNESS_BASE_OPACITY - BRIGHTNESS_STEP_OPACITY * level;
  return Math.max(0, Math.round(opacity * OPACITY_DECIMALS) / OPACITY_DECIMALS);
}

/** Props of {@link BrightnessOverlay}. */
export interface BrightnessOverlayProps {
  /** The brightness level in force, 1 to 10 (D3-SET-021). */
  readonly level: number;
}

/**
 * The brightness overlay (D3-SCR-079, D3-SCR-088): a uniform black layer of opacity max(0, 0.05 x (8 - n))
 * over the whole surface of every screen, the splash and the switch-off screens included, in both
 * palettes. It takes no pointer input.
 */
export const BrightnessOverlay: Component<BrightnessOverlayProps> = (props) => (
  <div
    class={styles["overlay"]}
    style={{
      width: `${String(SCREEN_SURFACE.width)}px`,
      height: `${String(SCREEN_SURFACE.height)}px`,
      "background-color": SCREEN_THEME.dark,
      opacity: String(overlayOpacityOf(props.level)),
    }}
    data-testid="brightness-overlay"
    data-level={props.level}
  />
);
