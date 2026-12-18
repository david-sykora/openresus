import { StrokeIcon } from "./paper-icons.js";

import type { PaperIconProps } from "./paper-icons.js";
import type { Component } from "solid-js";

/**
 * Two sliders: the advanced settings of a channel of the run screen (MX-07). It is in a module of its
 * own so that the landing entry, which imports `paper-icons.tsx` for its spinner and chevron, does not
 * carry an icon that only the run screen draws (LB-06).
 */
export const SlidersIcon: Component<PaperIconProps> = (props) => {
  return (
    <StrokeIcon name="sliders" {...props}>
      <path d="M4 7h9" />
      <path d="M17 7h3" />
      <circle cx="15" cy="7" r="2" />
      <path d="M4 17h3" />
      <path d="M11 17h9" />
      <circle cx="9" cy="17" r="2" />
    </StrokeIcon>
  );
};
