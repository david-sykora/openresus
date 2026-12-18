/**
 * The colours of the screen and of the indicators (UI-05, B8-SCR-093, B8-CTL-056): the one place
 * for every colour, one dark palette without a colour selection. The values come from the palette
 * table of 02-screen, from 01-controls and from the working defaults of OQ-1013 and OQ-1105.
 */

/** The colours of the device. */
export interface ScreenPalette {
  /** The screen while it shows nothing, and the background of every region (B8-SCR-010, B8-CTL-003). */
  readonly background: string;
  /** The body of a menu panel and of the `Powering Down` window (B8-SCR-052, B8-PWR-021). */
  readonly panelFill: string;
  /** The title bar of a menu panel and of the `Powering Down` window (B8-SCR-068). */
  readonly panelTitleFill: string;
  /** The line under the title bar (B8-SCR-068). */
  readonly panelLine: string;
  /** Titles, tabs, labels and button texts (B8-SCR-068). */
  readonly menuText: string;
  /** The welcome screen: its white background (B8-PWR-011). */
  readonly welcomeBackground: string;
  /** The wordmark of the welcome screen, light grey (B8-PWR-011, OQ-1105). */
  readonly welcomeWordmark: string;
  /** The line under the wordmark, grey (B8-PWR-011, OQ-1105). */
  readonly welcomeSubtitle: string;
  /** The outline of the progress bar, mid grey (B8-PWR-012, OQ-1105). */
  readonly welcomeBarOutline: string;
  /** The filled part of the progress bar, blue (B8-PWR-012, OQ-1105). */
  readonly welcomeBarFill: string;
  /** A lit power or mains indicator: the stroke and the glow of its glyph (B8-CTL-050, B8-CTL-051, B8-CTL-056). */
  readonly indicatorLit: string;
  /** The glow of the left part of the alarm light while the alarm audio is paused or off (B8-CTL-053, B8-CTL-056). */
  readonly alarmLightLeft: string;
  /** Red, the high-priority fill and the right part of the alarm light (B8-SCR-017, B8-ALM-100). */
  readonly alarmHighFill: string;
  /** Yellow, the medium-priority fill, the right part of the alarm light and the power-fail light (B8-CTL-054). */
  readonly alarmMediumFill: string;
  /** Blue, the low-priority fill and the right part of the alarm light (B8-ALM-100). */
  readonly alarmLowFill: string;
  /** The separator grid of the windows and lower slots, outlines of the information boxes (B8-SCR-009). */
  readonly windowFrame: string;
  /** Information-area texts, the person icon, the time and the countdown (B8-SCR-022, B8-SCR-023). */
  readonly infoText: string;
  /** HR window texts and values, ECG traces (B8-SCR-038). */
  readonly ecg: string;
  /** SpO2 window texts and values, the pleth trace, the quality stars (B8-SCR-094). */
  readonly spo2: string;
  /** NIBP window texts and values. */
  readonly nibp: string;
  /** CO2 window texts and values, the capnogram (B8-SCR-094). */
  readonly co2: string;
  /** Temperature window texts and values. */
  readonly temp: string;
  /** The beat-source heart of the HR and SpO2 windows (B8-SCR-119, B8-ECG-027). */
  readonly beatHeart: string;
  /** Waveform labels, second lines, scale markers and waveform field messages (B8-SCR-028). */
  readonly waveLabel: string;
  /** The ECG 1 mV bar and its text (B8-SCR-029). */
  readonly calBar: string;
  /** Text on a high-priority message box (B8-SCR-017). */
  readonly alarmHighText: string;
  /** Text on a medium-priority message box (B8-SCR-017). */
  readonly alarmMediumText: string;
  /** Text on a low-priority message box (B8-SCR-017). */
  readonly alarmLowText: string;
  /** Fill of an informational message box and of the Not Implemented notice (B8-SCR-017, B8-OPT-001). */
  readonly alarmInfoFill: string;
  /** Text on an informational message box (B8-SCR-017). */
  readonly alarmInfoText: string;
  /** The values of a window in alarm (B8-SCR-045). */
  readonly alarmWindowText: string;
  /** Home key. */
  readonly homeKey: string;
  /** Alarms Setup and Monitor Setup keys. */
  readonly setupKey: string;
  /** Procedures, Data & Pages and Trends keys. */
  readonly navKey: string;
  /** Print Waveforms, Freeze/ Snapshot, NIBP and Zero All Pressures keys. */
  readonly quickKey: string;
  /** The NIBP key while its function runs. */
  readonly quickKeyActive: string;
  /** The audio pause key without an active alarm. */
  readonly audioKeyIdle: string;
  /** The audio pause key with an active alarm. */
  readonly audioKeyAlarm: string;
  /** Key labels. */
  readonly keyText: string;
  /** The Home and audio pause icons. */
  readonly keyIconDark: string;
  /** The selected tab and the arrow box of an open drop-down list. */
  readonly tabSelected: string;
  /** Buttons, drop-down lists, spinner frames and disabled outlines. */
  readonly buttonFill: string;
  /** A button whose function runs. */
  readonly buttonActive: string;
  /** Texts of disabled controls. */
  readonly textDisabled: string;
  /** The pale asterisk after the label of `Cuff Size` (B8-NBP-070). */
  readonly menuAsterisk: string;
  /** Open drop-down list rows and the open field. */
  readonly listFill: string;
  /** Text on `listFill`, grey-blue. */
  readonly listText: string;
  /** The track of the scroll bar of an open list. */
  readonly listTrack: string;
  /** The current row of an open list. */
  readonly listSelected: string;
  /** The focus outline (B8-SCR-079). */
  readonly focus: string;
  /** The light grey frame of the waveform area of the 12-lead view (B8-L12-007, OQ-1488). */
  readonly waveFrame: string;
  /** The label of an unset field of `12 Lead Settings` while the patient data is required (B8-L12-024, OQ-1496). */
  readonly requiredLabel: string;
  /** A spinner or field in the edit state. */
  readonly editFill: string;
  /** The value on `editFill`. */
  readonly editText: string;
}

/** The palette of the screen and of the indicators. */
export const SCREEN_THEME: ScreenPalette = {
  background: "#000000",
  panelFill: "#2F4B82",
  panelTitleFill: "#355188",
  panelLine: "#7A94CE",
  menuText: "#FFFFFF",
  welcomeBackground: "#FFFFFF",
  welcomeWordmark: "#9A9A9A",
  welcomeSubtitle: "#9A9A9A",
  welcomeBarOutline: "#808080",
  welcomeBarFill: "#2E6FD0",
  indicatorLit: "#A8D936",
  alarmLightLeft: "#4F8FE8",
  alarmHighFill: "#EE2634",
  alarmMediumFill: "#EFED0D",
  alarmLowFill: "#5B9EDB",
  windowFrame: "#4A62A8",
  infoText: "#FFFFFF",
  ecg: "#84F0B8",
  spo2: "#F2E8A6",
  nibp: "#F06450",
  co2: "#FFFFFF",
  temp: "#FFFFFF",
  beatHeart: "#E0605A",
  waveLabel: "#6A92EC",
  calBar: "#8AB0F8",
  alarmHighText: "#FFFFFF",
  alarmMediumText: "#000000",
  alarmLowText: "#000000",
  alarmInfoFill: "#DCE2F4",
  alarmInfoText: "#3C5F8C",
  alarmWindowText: "#000000",
  homeKey: "#A8DEE2",
  setupKey: "#4866A1",
  navKey: "#263B67",
  quickKey: "#7895D3",
  quickKeyActive: "#4D9BF8",
  audioKeyIdle: "#F0EEEB",
  audioKeyAlarm: "#FFE771",
  keyText: "#FFFFFF",
  keyIconDark: "#1A2A3A",
  tabSelected: "#4D9BF8",
  buttonFill: "#7B9AD8",
  buttonActive: "#4D9BF8",
  textDisabled: "#5C7BBC",
  menuAsterisk: "#F0E8B0",
  listFill: "#F4F6FA",
  listText: "#6E7FA6",
  listTrack: "#DCE8FC",
  listSelected: "#4D9BF8",
  focus: "#F5D34A",
  waveFrame: "#BDBDBD",
  requiredLabel: "#FF6B6B",
  editFill: "#F8E05A",
  editText: "#000000",
};

/** The peak opacity of the glow of a lit alarm light part: the lens stays translucent, the pictogram visible (B8-CTL-056, OQ-1013). */
export const ALARM_LIGHT_OPACITY = 0.7;
