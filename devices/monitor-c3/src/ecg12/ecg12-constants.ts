/**
 * The constants of the diagnostic ECG (10, C3-L12-002, C3-L12-003, C3-L12-022, C3-L12-029). The
 * settings of the 12-lead ECG are constants here, not setup-profile fields (OQ-843).
 */

/** The preview sweep with `10s preview` on, in mm/s (C3-L12-002). */
export const ECG12_PREVIEW_SPEED_MM_PER_S = 6.25;

/** The high pass of the diagnostic band, in Hz (C3-L12-002). */
export const ECG12_HIGH_PASS_HZ = 0.05;

/** The low pass of the diagnostic band that every preview opens with, in Hz (C3-L12-002). */
export const ECG12_LOW_PASS_HZ = 150;

/** The alternative low pass the softkey `Filter` switches to, in Hz (C3-L12-002, C3-L12-023). */
export const ECG12_ALT_LOW_PASS_HZ = 40;

/** The preview is ready this long after it opened or restarted, in milliseconds (C3-L12-021, DG07). */
export const ECG12_READY_MS = 10_000;

/** The analysis after `OK` takes this long, in milliseconds (C3-L12-031, DG16, DG17). */
export const ECG12_ANALYSIS_MS = 2500;

/** The gains of the preview from the smallest to the largest (C3-L12-022). */
export const ECG12_GAINS = [0.25, 0.5, 1, 2] as const;

/** A gain of the preview. */
export type Ecg12Gain = (typeof ECG12_GAINS)[number];

/** The gain every preview opens with (C3-L12-022). */
export const ECG12_DEFAULT_GAIN: Ecg12Gain = 1;

/** The age an unset `Age` is taken as (C3-L12-029, OQ-836). */
export const ECG12_DEFAULT_AGE_YEARS = 50;

/** The sex an unset `Sex` is taken as (C3-L12-029, OQ-836). */
export const ECG12_DEFAULT_SEX = "male";

/** The smallest age of the dialog, in years (C3-L12-028). */
export const ECG12_MIN_AGE_YEARS = 0;

/** The largest age of the dialog, in years (C3-L12-028). */
export const ECG12_MAX_AGE_YEARS = 120;

/** `Pacer active - D-ECG not available` stays this long, restarted by a new press, in milliseconds (C3-L12-006, OQ-834). */
export const PACER_ACTIVE_ECG12_MS = 3000;

/** The label of the fork of the device `Rng` that draws the ids of the records (C3-L12-032). */
export const ECG12_RNG_LABEL = "ecg12";

/** The connection phase of a 12-lead ECG transmission, in milliseconds (C3-TX-007, OQ-852). */
export const ECG12_CONNECT_MS = 3000;

/** The sending phase of a 12-lead ECG transmission, in milliseconds (C3-TX-007, OQ-852). */
export const ECG12_SEND_MS = 5000;

/** The confirmation tick of the transmission symbol stays this long, in milliseconds (C3-TX-009, OQ-853). */
export const ECG12_RESULT_SYMBOL_MS = 10_000;

/** The messages `D-ECG transmission was successful` and `D-ECG transmission has failed` stay this long, in milliseconds (C3-TX-009, C3-TX-012, OQ-853, OQ-855). */
export const ECG12_TRANSMISSION_MESSAGE_MS = 3000;

/** Half the period of the flashing transmission symbol, in milliseconds (C3-TX-008, OQ-854). */
export const ECG12_FLASH_HALF_PERIOD_MS = 500;

/** The rows of the destination dialog that are visible at once (C3-TX-003, OQ-856). */
export const ECG12_DESTINATION_ROWS = 11;
