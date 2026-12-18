import type { Component, JSX } from "solid-js";

/** Props of every paper icon. */
export interface PaperIconProps {
  /** Width and height in CSS pixels. Defaults to 20. */
  readonly size?: number;
  /** A class of the owner, for example one that turns or rotates the icon. */
  readonly class?: string | undefined;
}

/** The size an icon takes when its owner does not say. */
const DEFAULT_ICON_SIZE = 20;

/** Props of {@link StrokeIcon}. */
export interface StrokeIconProps extends PaperIconProps {
  /** Value of `data-icon`, so a test can tell the icons apart. */
  readonly name: string;
  /** Stroke width of the paths; 2, and 2.2 for the close icon. */
  readonly strokeWidth?: number;
  readonly children: JSX.Element;
}

/**
 * The frame of every icon: a 24 unit box, `currentColor` strokes, hidden from assistive technology.
 * A page that draws an icon of its own, which the landing entry must not carry (LB-01), builds it on this frame.
 */
export const StrokeIcon: Component<StrokeIconProps> = (props) => {
  const size = (): number => props.size ?? DEFAULT_ICON_SIZE;
  return (
    <svg
      class={props.class}
      width={size()}
      height={size()}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width={props.strokeWidth ?? 2}
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      data-icon={props.name}
    >
      {props.children}
    </svg>
  );
};

/** A globe: the language icon of the plain header. */
export const GlobeIcon: Component<PaperIconProps> = (props) => {
  return (
    <StrokeIcon name="globe" {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18z" />
    </StrokeIcon>
  );
};

/** A magnifier: the search field. */
export const SearchIcon: Component<PaperIconProps> = (props) => {
  return (
    <StrokeIcon name="search" {...props}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l5 5" />
    </StrokeIcon>
  );
};

/** A chevron that points down; an owner turns it with a class. */
export const ChevronDownIcon: Component<PaperIconProps> = (props) => {
  return (
    <StrokeIcon name="chevron-down" {...props}>
      <path d="M6 9l6 6 6-6" />
    </StrokeIcon>
  );
};

/** A check mark: the chosen option of a choice group. */
export const CheckIcon: Component<PaperIconProps> = (props) => {
  return (
    <StrokeIcon name="check" strokeWidth={2.4} {...props}>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </StrokeIcon>
  );
};

/** A cross: the close action of a dialog. */
export const CloseIcon: Component<PaperIconProps> = (props) => {
  return (
    <StrokeIcon name="close" strokeWidth={2.2} {...props}>
      <path d="M6 6l12 12" />
      <path d="M18 6L6 18" />
    </StrokeIcon>
  );
};

/** An open ring: the spinner of a busy button. An owner rotates it with a class. */
export const SpinnerIcon: Component<PaperIconProps> = (props) => {
  return (
    <StrokeIcon name="spinner" {...props}>
      <path d="M12 3a9 9 0 1 0 9 9" />
    </StrokeIcon>
  );
};

/** A circle with an exclamation mark: an error line. */
export const AlertCircleIcon: Component<PaperIconProps> = (props) => {
  return (
    <StrokeIcon name="alert-circle" {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v6" />
      <path d="M12 16.5v.5" />
    </StrokeIcon>
  );
};

/** A circle with an "i": a neutral status line. */
export const InfoCircleIcon: Component<PaperIconProps> = (props) => {
  return (
    <StrokeIcon name="info-circle" {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5.5" />
      <path d="M12 7.5v.5" />
    </StrokeIcon>
  );
};

/** An outlined moon: the theme button while the theme is light. */
export const MoonLineIcon: Component<PaperIconProps> = (props) => {
  return (
    <StrokeIcon name="moon" {...props}>
      <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
    </StrokeIcon>
  );
};

/** An outlined sun: the theme button while the theme is dark. */
export const SunLineIcon: Component<PaperIconProps> = (props) => {
  return (
    <StrokeIcon name="sun" {...props}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" />
    </StrokeIcon>
  );
};
