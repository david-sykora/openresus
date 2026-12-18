/** Hold time of ON to turn the device off, in milliseconds (L15-PWR-002, L15-PWR-012). */
export const ON_HOLD_MS = 2000;

/** Time off below which a power on resumes the previous record, in milliseconds (L15-PWR-004). */
export const RESUME_WINDOW_MS = 30_000;

/** The white frame at the start of the boot sequence, in milliseconds (L15-PWR-001). */
export const BOOT_WHITE_MS = 100;

/** The splash screen: the 8 s self-test minus the fixed steps, in milliseconds (L15-PWR-011). */
export const BOOT_SPLASH_MS = 6900;

/** The frame with only the vital area headers, in milliseconds (L15-PWR-001). */
export const BOOT_HEADERS_MS = 1000;

/** The time all other front-panel LEDs stay lit at power on, in milliseconds (L15-PWR-001). */
export const LAMP_TEST_MS = 1100;

/** Period of the battery drain tick, in milliseconds (OQ-176). */
export const BATTERY_TICK_MS = 10_000;

/** Default lifetime of a timed message, in milliseconds (L15-MSG-002). */
export const DEFAULT_MESSAGE_MS = 3000;

/** Delay until SpO2 values show after power on, in milliseconds (L15-PWR-008). */
export const SPO2_READY_MS = 20_000;

/** Delay until NIBP is ready after power on, in milliseconds (L15-PWR-008). */
export const NIBP_READY_MS = 3000;

/** Highest charge in percent that counts as low, inclusive (L15-PWR-021). */
export const BATTERY_LOW_MAX_PERCENT = 15;

/** Charge in percent below which the battery must be replaced (L15-PWR-021). */
export const BATTERY_REPLACE_BELOW_PERCENT = 5;

/** The charge of a full battery in percent. */
export const BATTERY_FULL_PERCENT = 100;

/** Period of the flashing charging LED: on time and off time in milliseconds (L15-CTL-090). */
export const CHARGING_FLASH_MS = 500;

/** Milliseconds in a minute, for the drain rate that is given per minute. */
export const MILLISECONDS_PER_MINUTE = 60_000;

/** An ECG electrode must be off this long before the lead-off messages show, in milliseconds (L15-ECG-005). */
export const LEAD_LOST_MS = 600;

/** The `Lead` menu opens this long after the first press of LEAD, in milliseconds (L15-ECG-002). */
export const MENU_OPEN_DELAY_MS = 100;

/** CO2 initialisation after a sampling line is attached, in milliseconds (L15-CO2-001, OQ-224). */
export const CO2_INIT_MS = 18_000;

/** Duration of the periodic CO2 autozero, in milliseconds (L15-CO2-007). */
export const CO2_AUTOZERO_MS = 2000;

/** Period of the CO2 autozero, in milliseconds (L15-CO2-007). */
export const CO2_AUTOZERO_PERIOD_MS = 3_600_000;

/** Period at which the no-breath counter advances, in milliseconds (L15-CO2-004). */
export const APNEA_TICK_MS = 1000;

/** The charge is removed this long after the charge was complete without a shock, in milliseconds (L15-MAN-020). */
export const AUTO_DISARM_MS = 60_000;

/** The disarm sequence in Manual mode: from the disarm to the end, in milliseconds (L15-MAN-020). */
export const DISARM_MS = 2800;

/** `Disarming...` appears this long after the disarm, in milliseconds (L15-MAN-020). */
export const DISARM_MESSAGE_DELAY_MS = 400;

/** `Disarming...` stays this long, in milliseconds (L15-MAN-020). */
export const DISARM_MESSAGE_MS = 2400;

/** The discharge display dims the whole screen this long before `Energy delivered`, in milliseconds (L15-MAN-021). */
export const DISCHARGE_DIM_MS = 300;

/** `Energy delivered` stays this long, in milliseconds (L15-MAN-021). */
export const ENERGY_DELIVERED_MS = 2500;

/** The battery tiles are grey and the energy tile empty this long after the discharge display, in milliseconds (L15-MAN-027). */
export const GREY_TILES_MS = 1000;

/** The flashing parts of the therapy panels (the triangle, the pads, the arrow): on and off time in milliseconds (L15-MAN-014, OQ-133). */
export const PICTURE_FLASH_MS = 470;

/** The metronome tocks this often: 100 per minute (L15-CPR-001). */
export const TOCK_MS = 600;

/** The compressions of a setting without airway pause this long for each ventilation (L15-CPR-003, OQ-060). */
export const VENTILATION_PAUSE_MS = 2000;

/** The shock advisory analysis gives its decision this long after ANALYZE, in milliseconds (L15-AED-013, OQ-127). */
export const ANALYSIS_MS = 5400;

/** The analysis pauses at most this long for motion, in milliseconds (L15-AED-014, OQ-128). */
export const MOTION_MAX_MS = 10_000;

/** `<E>J Available` stays this long before `Stand clear!`, in milliseconds (L15-AED-024). */
export const CHARGE_READY_MS = 1000;

/** The AED disarm sequence: `Disarming...` in the panel and in message row 2, in milliseconds (L15-AED-019). */
export const AED_DISARM_MS = 3000;

/** `No shock advised` stays this long before `Start CPR`, in milliseconds (L15-AED-021). */
export const NO_SHOCK_MS = 2300;

/** `Start CPR` shows without the countdown this long, in milliseconds (L15-AED-020). */
export const CPR_START_MS = 400;

/** `Start CPR` shows without the countdown this long with initial CPR = CPR first, in milliseconds (L15-AED-050). */
export const INITIAL_CPR_START_MS = 3000;

/** Each prompt of the pulse check shows this long, in milliseconds (L15-AED-053; working default, OQ-309). */
export const PULSE_PROMPT_MS = 3000;

/** The ID of the delayed `timer.chargedSounds`, so that it can be cancelled. */
export const CHARGED_SOUNDS_ID = "chargedSounds";

/** The passcode dialog gives this many attempts (L15-AED-063). */
export const MAX_PASSCODE_ATTEMPTS = 3;

/** The voice "Push analyze." repeats this often, in milliseconds (L15-AED-012). */
export const PUSH_ANALYZE_VOICE_REPEAT_MS = 20_000;

/** The voice "Connect electrodes." repeats this often, in milliseconds (L15-AED-010, OQ-041). */
export const CONNECT_ELECTRODES_VOICE_REPEAT_MS = 15_000;

/** The CPR countdown of the AED mode counts once per second, in milliseconds (L15-AED-020). */
export const CPR_SECOND_MS = 1000;

/** `Switching Primary to Paddles` stays this long, in milliseconds (L15-AED-013). */
export const SWITCHING_MESSAGE_MS = 3000;

/** The screen is blank this long at a synchronised discharge, in milliseconds (L15-SYN-008). */
export const SYNC_BLANK_MS = 350;

/** The SYNC LED goes off this long at each sensed QRS, in milliseconds (L15-SYN-003, OQ-001). */
export const SYNC_BLINK_MS = 100;

/** A held SHOCK delivers at most this long after the onset of the QRS it is timed to, in milliseconds (L15-SYN-006). */
export const SYNC_DELIVERY_WINDOW_MS = 60;

/** The sense markers of the last QRS complexes are kept this long, in milliseconds: more than two sweeps of channel 1, which a full redraw reads. */
export const SENSE_MARKER_KEEP_MS = 20_000;

/** The PACER LED is dark this long at each delivered pulse, in milliseconds (L15-PAC-013, L15-CTL-085). */
export const PACER_LED_DARK_MS = 80;

/** The pacing dialog closes to the pacer line after this long without input, in milliseconds (L15-PAC-027, OQ-150, PC10). */
export const PACING_DIALOG_TIMEOUT_MS = 30_000;

/** `Pacing Set` is logged when rate and current stayed unchanged this long, in milliseconds (L15-PAC-025, PC29). */
export const PACING_SET_MS = 10_000;

/** `tone-priority3` repeats this often from the moment the pads came off while the current is 0, in milliseconds (L15-PAC-020, PC28). */
export const PACER_ALARM_REPEAT_MS = 30_000;

/** `Pacing Stopped` stays this long after CHARGE or ANALYZE stopped the pacing, in milliseconds (OQ-339). */
export const PACING_STOPPED_MS = 6000;

/** A pulse stays in the history that the drawing and the sensing read this long, in milliseconds: more than two sweeps of channel 1. */
export const PACER_PULSE_HISTORY_MS = 20_000;

/** A pacer slot that is more than this late is skipped instead of delivered, in milliseconds (a stalled device does not burst). */
export const PACER_MAX_LATE_MS = 1000;

/** RATE changes the rate by this many pulses per minute per press (L15-PAC-002). */
export const PACER_RATE_STEP_PPM = 10;

/** CURRENT changes the current by this many milliamperes per press (L15-PAC-002). */
export const PACER_CURRENT_STEP_MA = 10;

/** The speed dial changes the value of the pacing dialog by this much per detent (L15-PAC-002). */
export const PACER_DIAL_STEP = 5;

/** PAUSE divides the set rate by this number (L15-PAC-018, OQ-169). */
export const PACER_PAUSE_DIVISOR = 4;

/** The highest pacing current in milliamperes (L15-PAC-001); the lowest is 0. */
export const PACER_MAX_CURRENT_MA = 200;

/** The shortest NIBP measurement, in milliseconds (L15-NBP-002: seeded 35 to 45 s). */
export const NIBP_MEASURE_MIN_MS = 35_000;

/** The longest NIBP measurement, in milliseconds (L15-NBP-002). */
export const NIBP_MEASURE_MAX_MS = 45_000;

/** The cuff number rises linearly from 0 to the target in this long, in milliseconds (OQ-331). */
export const NIBP_INFLATE_MS = 8000;

/** The cuff number is updated this often from the start of the measurement, in milliseconds (OQ-331: 4 times per second). */
export const NIBP_CUFF_STEP_MS = 250;

/** The later inflations target the last systolic pressure plus this many mmHg (L15-NBP-003). */
export const NIBP_TARGET_ABOVE_SYSTOLIC_MMHG = 30;

/** The cuff deflates to this many mmHg below the diastolic pressure of the start (OQ-331). */
export const NIBP_DEFLATE_BELOW_DIASTOLIC_MMHG = 20;

/** Seconds in a minute, for the NIBP interval. */
export const SECONDS_PER_MINUTE = 60;

/** `Attempting to Transmit` lasts this long, in milliseconds (L15-REP-021, TX05, OQ-095). */
export const TRANSMIT_ATTEMPT_MS = 2000;

/** `Connecting to <site>` lasts this long, in milliseconds (L15-REP-021, TX06, OQ-095). */
export const TRANSMIT_CONNECT_MS = 3000;

/** `Transmitting to <site>` lasts this long, in milliseconds (L15-REP-021, TX07, OQ-095). */
export const TRANSMIT_SEND_MS = 5000;

/** The progress `<n>% Transmitted` is redrawn this often, in milliseconds (L15-REP-021, TX10, OQ-194). */
export const TRANSMIT_PERCENT_MS = 1000;

/** Percent that the progress grows by at every redraw: linear over the sending time (OQ-194). */
export const TRANSMIT_PERCENT_STEP = 20;
