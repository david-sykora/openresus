/** The durations of the pacer region in milliseconds (09-pacing "Timings", 13-statechart "Timers"). */

/** A field or mode selection ends after 10 s without a detent or a press (C3-PAC-023, C3-PAC-029, OQ-721, OQ-722). */
export const PACER_SELECT_MS = 10_000;

/** `Pause pacing?`, `Continue pacing?`, `Switch off pacer?` and the FIX info close as `No` or `Cancel` after 10 s (C3-PAC-054, OQ-731). */
export const PACER_PROMPT_MS = 10_000;

/** `Switch pacer to FIX mode?` after a loss of the ECG closes as `No` after 10 s (C3-PAC-058, C3-PAC-055). */
export const FIX_PROMPT_MS = 10_000;

/** `Pacer off` stands in the instruction line for 3 s (C3-PAC-086, OQ-776). */
export const PACER_NOTE_MS = 3000;

/** In DEMAND and OVERDRIVE the first pulse after a start is due after this many escape intervals (C3-PAC-037, OQ-725). */
export const DEMAND_FIRST_PULSE_INTERVALS = 2;

/** The delivered pulses are kept this long for the drawing and the sensing (TS-70). */
export const PACER_PULSE_HISTORY_MS = 20_000;

/** `STIM` flashes from this long after a pulse (C3-PAC-042). */
export const STIM_FLASH_DELAY_MS = 100;

/** One `STIM` flash lasts 0.4 s (C3-PAC-042, C3-PAC-043, OQ-728). */
export const STIM_FLASH_MS = 400;

/** Shortest duration of the large lozenge, half the RR interval of the displayed HR within these bounds (C3-PAC-044, OQ-748). */
export const LOZENGE_MIN_MS = 200;

/** Longest duration of the large lozenge (C3-PAC-044, OQ-748). */
export const LOZENGE_MAX_MS = 1000;

/** The large lozenge without a numeric HR (C3-PAC-044, OQ-748). */
export const LOZENGE_WITHOUT_HR_MS = 400;
