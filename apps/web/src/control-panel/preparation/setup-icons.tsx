import { StrokeIcon } from "../../ui/paper-icons.js";

import type { PaperIconProps } from "../../ui/paper-icons.js";
import type { Component } from "solid-js";

/** Three dots: the "More" control of the title row. */
export const DotsIcon: Component<PaperIconProps> = (props) => {
  return (
    <StrokeIcon name="dots" strokeWidth={3} {...props}>
      <path d="M5 12h.01" />
      <path d="M12 12h.01" />
      <path d="M19 12h.01" />
    </StrokeIcon>
  );
};

/** A circle with a check mark: a connected monitor. */
export const CheckCircleIcon: Component<PaperIconProps> = (props) => {
  return (
    <StrokeIcon name="check-circle" {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12.5l3 3 5-6" />
    </StrokeIcon>
  );
};

/** A triangle with an exclamation mark: a monitor that was lost, and the warning of a loopback address. */
export const WarningTriangleIcon: Component<PaperIconProps> = (props) => {
  return (
    <StrokeIcon name="warning-triangle" {...props}>
      <path d="M12 3.5l9.5 16.5h-19z" />
      <path d="M12 10v4.5" />
      <path d="M12 17.5v.5" />
    </StrokeIcon>
  );
};

/** A closed padlock: a scenario that the connected monitor cannot run. */
export const LockIcon: Component<PaperIconProps> = (props) => {
  return (
    <StrokeIcon name="lock" {...props}>
      <rect x="5" y="11" width="14" height="9.5" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </StrokeIcon>
  );
};

/** Two overlapping sheets: "Copy" beside the participant link (SX-58). */
export const CopyIcon: Component<PaperIconProps> = (props) => {
  return (
    <StrokeIcon name="copy" {...props}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V6a2 2 0 0 1 2-2h8" />
    </StrokeIcon>
  );
};

/** An arrow out of a box: the participant link opens in a new tab (SX-58). */
export const ExternalLinkIcon: Component<PaperIconProps> = (props) => {
  return (
    <StrokeIcon name="external-link" {...props}>
      <path d="M14 4h6v6" />
      <path d="M10 14L20 4" />
      <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    </StrokeIcon>
  );
};

/**
 * A quarter-circle arc over a faint ring: the waiting status of the device section (SX-57). The owner
 * rotates it with a class and stops it under `prefers-reduced-motion: reduce`.
 */
export const SpinnerArcIcon: Component<PaperIconProps> = (props) => {
  return (
    <StrokeIcon name="spinner-arc" strokeWidth={2.5} {...props}>
      <circle cx="12" cy="12" r="9" stroke-opacity="0.25" />
      <path d="M12 3a9 9 0 0 1 9 9" />
    </StrokeIcon>
  );
};

/** An arrow up out of a tray: the upload of a scenario file (SI-60, SI-61). */
export const UploadIcon: Component<PaperIconProps> = (props) => {
  return (
    <StrokeIcon name="upload" {...props}>
      <path d="M12 16V4" />
      <path d="M7 9l5-5 5 5" />
      <path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" />
    </StrokeIcon>
  );
};

/** A sheet with a folded corner: the imported file of the card (SI-63). */
export const FileIcon: Component<PaperIconProps> = (props) => {
  return (
    <StrokeIcon name="file" {...props}>
      <path d="M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7z" />
      <path d="M14 3v4h4" />
      <path d="M9 13h6" />
      <path d="M9 17h6" />
    </StrokeIcon>
  );
};
