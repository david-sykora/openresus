import { StrokeIcon } from "../ui/paper-icons.js";

import type { PaperIconProps } from "../ui/paper-icons.js";
import type { Component } from "solid-js";

// The icons of the device page menu live here, not in `ui/paper-icons.tsx`: that module is shared with the
// landing entry, and nothing the landing page does not draw may ride in its chunks (LB-01).

/** Three strokes: the button that opens the menu (DM-01). */
export const MenuIcon: Component<PaperIconProps> = (props) => {
  return (
    <StrokeIcon name="menu" {...props}>
      <path d="M4 7h16" />
      <path d="M4 12h16" />
      <path d="M4 17h16" />
    </StrokeIcon>
  );
};

/** A loudspeaker with two waves: the sound row. */
export const SoundIcon: Component<PaperIconProps> = (props) => {
  return (
    <StrokeIcon name="sound" {...props}>
      <path d="M4 9v6h4l5 4V5L8 9H4z" />
      <path d="M16 9a4 4 0 0 1 0 6" />
      <path d="M18.5 6.5a8 8 0 0 1 0 11" />
    </StrokeIcon>
  );
};

/** A screen on a stand: the row that changes the device. */
export const DeviceIcon: Component<PaperIconProps> = (props) => {
  return (
    <StrokeIcon name="device" {...props}>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8" />
      <path d="M12 16v4" />
    </StrokeIcon>
  );
};

/** A house: the row that goes to the home page. */
export const HomeIcon: Component<PaperIconProps> = (props) => {
  return (
    <StrokeIcon name="home" {...props}>
      <path d="M4 11l8-7 8 7" />
      <path d="M6 10v10h12V10" />
    </StrokeIcon>
  );
};

/** A door with an arrow out: the row that leaves the training. */
export const LeaveIcon: Component<PaperIconProps> = (props) => {
  return (
    <StrokeIcon name="leave" {...props}>
      <path d="M9 4H5v16h4" />
      <path d="M16 8l4 4-4 4" />
      <path d="M20 12H9" />
    </StrokeIcon>
  );
};
