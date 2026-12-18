/**
 * Numbers of the waveform channels: sweep speeds and scales (L15-SCR-004,
 * L15-SCR-005, L15-SCR-061), where the rest line of each waveform stands and
 * the gains. The rest line positions and the pleth auto-size are not given by
 * the specification (OQ-262, OQ-263).
 */

/** Logical px per millimetre: 93.6 px/s at 25 mm/s (L15-SCR-004). */
export const PX_PER_MM = 93.6 / 25;

/** Sweep speed of the ECG and the pleth in mm/s (L15-SCR-004). */
export const ECG_SPEED_MM_PER_S = 25;

/** Sweep speed of the CO2 waveform in mm/s (L15-SCR-004). */
export const CO2_SPEED_MM_PER_S = 12.5;

/** Width of the erase gap ahead of the write point in px (L15-SCR-005 gives 8 to 10; OQ-210). */
export const ERASE_GAP_PX = 9;

/** Trace stroke in px (L15-SCR-061). */
export const TRACE_LINE_PX = 2;

/** Stroke of the dashed baseline in px (L15-SCR-090). */
export const BASELINE_LINE_PX = 1;

/** Dash and gap of the CO2 line while the module initialises, in px (L15-CO2-001). */
export const INIT_DASH = { dashPx: 18, gapPx: 18 } as const;

/**
 * Dash of the CO2 zero line: one dash longer than any channel, so that the line is solid (L15-SCR-092, OQ-274).
 * The sweep needs a positive gap, so the gap is the smallest there is.
 */
export const ZERO_LINE_DASH = { dashPx: 10_000, gapPx: 1 } as const;

/** Px per mV of the ECG at size x1.0: 10 mm/mV (L15-ECG-003). */
export const ECG_PX_PER_MV = 10 * PX_PER_MM;

/** Sample rate of the ECG in Hz (the engine's default). */
export const ECG_RATE_HZ = 250;

/** Sample rate of the pleth in Hz (the engine's default). */
export const PLETH_RATE_HZ = 100;

/** Sample rate of the capnogram in Hz (the engine's default). */
export const CAPNO_RATE_HZ = 20;

/** The ECG rest line stands at this share of the channel height from the top (OQ-262). */
export const ECG_REST_SHARE = 0.62;

/** The pleth rest line stands at this share of the channel height from the top (OQ-262). */
export const PLETH_REST_SHARE = 0.85;

/** The pleth peak fills this share of the channel height at the auto-size reference (OQ-262). */
export const PLETH_FILL_SHARE = 0.7;

/** The pleth is auto-sized for at least this perfusion index in percent, so that a low perfusion stays small (OQ-262). */
export const PLETH_AUTOSIZE_MIN_INDEX = 1;

/** The margin between the CO2 zero line and the bottom of the channel and between the scale top and the top, in px (OQ-263). */
export const CO2_MARGIN_PX = 2;

/** The CO2 scale spans in mmHg that the autoscale chooses from, smallest first (L15-CO2-003). */
export const CO2_SCALES_MMHG: readonly number[] = [20, 50, 100];

/** The scale numbers and ticks stand right of the trace: ticks x 628..639, numbers right aligned at x 639 (L15-SCR-092). */
export const CO2_TICKS = { left: 628, right: 639, everyMmHg: 10 } as const;

/** Labels of the channels: right aligned at x 631, baseline this far below the top of channel 2 and 3 (L15-SCR-089, OQ-262). */
export const CHANNEL_LABEL = { x: 631, baselineBelowTop: 14 } as const;

/**
 * The sense triangle of Sync mode (L15-SYN-003, OQ-163 and OQ-336): a filled triangle pointing
 * down, 7 px wide (the specification gives 6 to 8 px), 5 px high, its tip 3 px above the highest
 * point of the trace near the QRS. The size is the same at every ECG size.
 */
export const SENSE_TRIANGLE = { widthPx: 7, heightPx: 5, gapAboveTracePx: 3 } as const;

/**
 * The pace marker of the pacer (L15-PAC-013, OQ-163, OQ-344): a line one px wide that rises 40 px
 * from the baseline of channel 1 at each delivered pulse, the same at every ECG size.
 */
export const PACE_MARKER = { heightPx: 40 } as const;

/**
 * The sense bar of the pacer (L15-PAC-029, OQ-163, OQ-344): a bar 8 px wide and 2 px high centred on
 * the trace at the R peak of each sensed QRS, the same at every ECG size.
 */
export const SENSE_BAR = { widthPx: 8, heightPx: 2 } as const;
