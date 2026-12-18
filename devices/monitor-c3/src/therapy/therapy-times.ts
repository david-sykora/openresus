/** The durations of manual mode in milliseconds (07 "Timings", 13-statechart "Timers"). */

/** The switch to the manual panel takes 1.5 s; the previous screen stays meanwhile (C3-MAN-004, OQ-681). */
export const MANUAL_ENTRY_MS = 1500;
/** The Shock key must be held 0.2 s in Async mode (C3-MAN-041, OQ-695). */
export const SHOCK_HOLD_MS = 200;
/** A shock with the impedance not `OK` is aborted 0.5 s after the press (C3-MAN-040, OQ-694). */
export const SHOCK_ABORT_MS = 500;
/** The charge is removed 30 s after ready without a shock (C3-MAN-038). */
export const READY_TIMEOUT_MS = 30_000;
/** The paused metronome resumes 10 s after ready without a shock (C3-CPR-015, OQ-702). */
export const METRONOME_RESUME_MS = 10_000;
/** `Shock performed - Perform CPR` stays 2.4 s (C3-MAN-041). */
export const SHOCK_NOTE_MS = 2400;
/** `Shock aborted` stays 3 s (C3-MAN-040, OQ-694). */
export const ABORT_NOTE_MS = 3000;
/** The CPR timer and the mode clock count once per second (C3-MAN-046, C3-MAN-049). */
export const SECOND_MS = 1000;
/** In Auto Sync mode the shock is released asynchronously 1 s after the Shock press without a QRS (C3-SYN-011, OQ-714). */
export const SYNC_WINDOW_MS = 1000;
/** A synchronised shock is delivered 15 ms after the R wave (C3-SYN-009). */
export const SYNC_DELAY_MS = 15;

/** The durations of AED mode in milliseconds (06-aed "Timings", 13-statechart "Timers"). */

/** The warning before an automatic analysis (Autostart) lasts 3 s (C3-AED-059). */
export const AUTO_WARNING_MS = 3000;
/** The first block of the analysis ends 4.6 s after `t0` (C3-AED-035). */
export const FIRST_BLOCK_MS = 4600;
/** Every further block takes 4 s: the blocks end at t0 + 8.6 s and t0 + 12.6 s (C3-AED-035). */
export const NEXT_BLOCK_MS = 4000;
/** Charging starts 0.6 s after the end of the first shockable block (C3-AED-043, OQ-671). */
export const CHARGE_DELAY_MS = 600;
/** `Deliver shock` follows the end of the preShock CPR after 0.3 s (C3-AED-047, OQ-651). */
export const DELIVER_PROMPT_MS = 300;
/** `Shock performed - Perform CPR`, `Shock not recommended` and `Shock aborted - Perform CPR` stay 4.6 s before `Perform CPR` (C3-AED-050, C3-AED-052, C3-AED-055, OQ-655). */
export const AED_NOTE_MS = 4600;
/** 30 s after `Deliver shock` appeared without a shock the energy is discharged internally (C3-AED-052). */
export const INTERNAL_DISCHARGE_MS = 30_000;
/** "Press Analyse." starts 0.5 s after the state is entered (C3-AED-006, OQ-792). */
export const VOICE_PRESS_ANALYSE_DELAY_MS = 500;
/** "Do not touch patient. Analysing heart rhythm." starts 0.9 s after the Analyse press (C3-AED-033, OQ-792). */
export const VOICE_ANALYSIS_DELAY_MS = 900;
/** "Deliver shock.", "Shock not recommended." and "Shock performed." start 0.5 s after their event (C3-AED-046, C3-AED-050, C3-AED-055, OQ-792). */
export const VOICE_RESULT_DELAY_MS = 500;
/** A minute in milliseconds, for the duration of the preShock CPR (C3-AED-047). */
export const MINUTE_MS = 60_000;

/** From monitoring mode the curve area of AED mode is drawn 0.7 s after the key (C3-AED-004, OQ-674). */
export const AED_CURVES_MS = 700;
/** From monitoring mode the AED panel is complete 1.8 s after the key (C3-AED-004, OQ-674). */
export const AED_PANEL_MS = 1800;
