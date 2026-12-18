import { PICTOGRAM_HEIGHT, PICTOGRAM_LEFT, PICTOGRAM_TOP, PICTOGRAM_WIDTH } from "./aed-layout.js";

import type { PaletteColours } from "./palette.js";
import type { TherapyColours } from "./theme.js";
import type { Component, JSX } from "solid-js";

/** Props of the pictograms: the top of the window (the offsets are from it) and the colours of the palette in force. */
export interface PictogramProps {
  readonly top: number;
  readonly colours: PaletteColours;
  readonly therapy: TherapyColours;
}

/** The stroke width of the lines of the drawings, in px (D3-AED-013). */
const LINE = 2;

/** Props of the drawing area. */
interface GridProps extends PictogramProps {
  readonly id: string;
  readonly children: JSX.Element;
}

/** The drawing area: 172 x 112 px at (4, window top + 45) below the `AED` label; the drawings are made in its own coordinates and moved there. */
const Grid: Component<GridProps> = (props) => (
  <g
    data-testid={`pictogram-${props.id}`}
    transform={`translate(${String(PICTOGRAM_LEFT)} ${String(props.top + PICTOGRAM_TOP)})`}
    data-width={String(PICTOGRAM_WIDTH)}
    data-height={String(PICTOGRAM_HEIGHT)}
    fill="none"
    stroke-width={LINE}
    stroke-linejoin="round"
    stroke-linecap="round"
  >
    {props.children}
  </g>
);

/** Props of the parts that take the colour of a line. */
interface InkProps {
  readonly ink: string;
}

/** Props of the two pads of the torso. */
interface PadsProps {
  readonly tile: string;
}

/** The torso of the pads drawings, from the shoulders to the waist, with the neck stub and the collarbones. */
const Torso: Component<InkProps> = (props) => (
  <g stroke={props.ink}>
    <path d="M44 4 V15 Q22 20 14 32 L10 106 H94 L90 32 Q82 20 60 15 V4" />
    <path d="M44 15 Q36 17 30 22 M60 15 Q68 17 74 22" />
  </g>
);

/** The pad place below the right collarbone (left in the picture): its box in the coordinates of the drawing. */
const PAD_FIRST = { x: 19, y: 30, width: 20, height: 28 } as const;
/** The pad place on the left lower ribs: its box in the coordinates of the drawing. */
const PAD_SECOND = { x: 62, y: 58, width: 22, height: 28 } as const;

/** The two pads as filled tiles (`cable`). */
const FilledPads: Component<PadsProps> = (props) => (
  <g fill={props.tile} stroke="none">
    <rect {...PAD_FIRST} rx="5" />
    <rect {...PAD_SECOND} rx="5" />
  </g>
);

/** The two pad places as dashed outlines (`pads`). */
const PadPlaces: Component<PadsProps> = (props) => (
  <g stroke={props.tile} stroke-dasharray="4 3">
    <rect {...PAD_FIRST} rx="5" />
    <rect {...PAD_SECOND} rx="5" />
  </g>
);

/** `cable`: the torso with the two pads and the pads cable that ends in its plug (D3-AED-013). */
export const CablePictogram: Component<PictogramProps> = (props) => (
  <Grid {...props} id="cable">
    <Torso ink={props.colours.therapyText} />
    <FilledPads tile={props.therapy.padsTile} />
    <g stroke={props.colours.therapyText}>
      <path d="M29 58 C29 98 70 98 112 92" />
      <path d="M84 72 Q100 72 112 92" />
      <path d="M112 92 H140" />
      <path d="M160 88 H168 M160 96 H168" />
    </g>
    <rect
      x="140"
      y="82"
      width="20"
      height="20"
      rx="3"
      fill={props.colours.therapyText}
      stroke="none"
    />
  </Grid>
);

/** `pads`: the torso with the two pad places in dashed outlines and a pads package beside it (D3-AED-013). */
export const PadsPictogram: Component<PictogramProps> = (props) => (
  <Grid {...props} id="pads">
    <Torso ink={props.colours.therapyText} />
    <PadPlaces tile={props.therapy.padsTile} />
    <g stroke={props.colours.therapyText}>
      <rect x="112" y="22" width="52" height="68" rx="4" fill={props.therapy.padsTile} />
      <path d="M112 34 H164" />
      <rect x="120" y="44" width="18" height="36" rx="4" />
      <rect x="140" y="44" width="18" height="36" rx="4" />
    </g>
  </Grid>
);

/** `cpr`: a patient lying on the back and a rescuer's interlocked hands (two overlapping rounded shapes) pressing the middle of the chest (D3-AED-013). */
export const CprPictogram: Component<PictogramProps> = (props) => (
  <Grid {...props} id="cpr">
    <g stroke={props.colours.therapyText}>
      <circle cx="14" cy="96" r="11" />
      <path d="M27 90 H152 Q168 90 168 100 Q168 110 152 110 H27" />
      <circle cx="106" cy="9" r="8" />
      <path d="M98 22 Q94 32 100 38 L134 62 Q148 66 152 54 Q154 44 142 38 L110 20 Q102 16 98 22 Z" />
      <path d="M102 36 L84 72 M110 40 L92 74" />
      <rect x="72" y="71" width="22" height="11" rx="5" fill={props.therapy.padsTile} />
      <rect x="78" y="75" width="22" height="11" rx="5" />
    </g>
    <path d="M58 48 V64 M52 58 L58 65 L64 58" stroke={props.therapy.padsTile} />
  </Grid>
);
