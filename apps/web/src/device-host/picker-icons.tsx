import { StrokeIcon } from "../ui/paper-icons.js";

import type { PaperIconProps } from "../ui/paper-icons.js";
import type { Component } from "solid-js";

// The two icons of the picker rows live here, not in `ui/paper-icons.tsx`: that module is shared with the
// landing entry, and nothing the landing page does not draw may ride in its chunks (LB-01).

/** A chevron that points right: a row that opens a device. */
export const ChevronRightIcon: Component<PaperIconProps> = (props) => {
  return (
    <StrokeIcon name="chevron-right" {...props}>
      <path d="M9 6l6 6-6 6" />
    </StrokeIcon>
  );
};

/** A closed padlock: a row the chosen scenario locks. */
export const LockIcon: Component<PaperIconProps> = (props) => {
  return (
    <StrokeIcon name="lock" {...props}>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </StrokeIcon>
  );
};
