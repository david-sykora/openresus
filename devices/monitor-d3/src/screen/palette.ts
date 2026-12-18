/**
 * The colour tokens of the main screen in the two palettes (D3-SCR-085 to D3-SCR-087): one row of
 * the table "Palettes" of 02-screen for each token, in the order of that table. The values are in
 * `theme.ts`: the "Full colour" column and the "High contrast" column; the tokens of the menu
 * panels, the dialogs and the lists are the same in both.
 */

/** One palette: every colour token of 02 as a CSS colour. */
export interface PaletteColours {
  /** Screen, waveform area, blocks, top and bottom rows. */
  readonly background: string;
  /** Separators of the regions and blocks. */
  readonly separator: string;
  /** Category, date and time, status texts, prompt messages, runtime, prompt area. */
  readonly text: string;
  /** Cursor outline. */
  readonly focus: string;
  /** 1 px line inside the cursor outline. */
  readonly focusInner: string;
  /** Main-screen field in edit. */
  readonly focusEditFill: string;
  /** Text of a field in edit. */
  readonly focusEditText: string;
  /** ECG traces, labels, HR, dashed line. */
  readonly ecg: string;
  /** HR limits, calibration bar and its label. */
  readonly ecgDim: string;
  /** Pleth, SpO2 and PR. */
  readonly spo2: string;
  /** SpO2 and PR limits. */
  readonly spo2Dim: string;
  /** Capnogram, CO2 block. */
  readonly co2: string;
  /** CO2 limits, scale lines and numbers. */
  readonly co2Dim: string;
  /** NIBP block. */
  readonly nibp: string;
  /** NIBP limits. */
  readonly nibpDim: string;
  /** Heart symbol. */
  readonly heart: string;
  /** Pace markers, R-wave markers. */
  readonly marker: string;
  /** Alarm-off cross of a block. */
  readonly alarmOffCross: string;
  /** High alarm boxes. */
  readonly alarmHighFill: string;
  /** Medium alarm boxes, low physiological boxes. */
  readonly alarmMediumFill: string;
  /** Low technical alarm boxes. */
  readonly alarmTechLowFill: string;
  /** Text on alarm boxes. */
  readonly alarmText: string;
  /** Alarm status symbol. */
  readonly alarmSymbolFill: string;
  /** Glyph of the alarm status symbol. */
  readonly alarmSymbolGlyph: string;
  /** Battery outline. */
  readonly batteryOutline: string;
  /** Battery segments. */
  readonly batteryFill: string;
  /** Therapy and pacer windows. */
  readonly therapyBg: string;
  /** Bottom edge of the windows. */
  readonly therapyEdge: string;
  /** Prompts, pacer status. */
  readonly therapyText: string;
  /** Mode label, `Energy:`, `Shocks:`, pacer labels and units. */
  readonly therapyLabel: string;
  /** Energy number, CPR countdown, pacer digits. */
  readonly energy: string;
  /** The energy of `energyLine` while charged (07 D3-MAN-014, 06 D3-AED-016). */
  readonly energyCharged: string;
  /** Fill of the charge bar (07 D3-MAN-027). */
  readonly chargeBar: string;
  /** Track of the charge bar. */
  readonly chargeTrack: string;
  /** Focused or edited pacer field. */
  readonly pacerFocusFill: string;
  /** The 1 px outline on the inner edge of that field (09 D3-PAC-019). */
  readonly pacerFocusEdge: string;
  /** Text and digits of that field. */
  readonly pacerFocusText: string;
  /** `default` soft-key label. */
  readonly softKeyFill: string;
  /** Its text. */
  readonly softKeyText: string;
  /** `sync` soft-key label. */
  readonly softKeySyncFill: string;
  /** Its text. */
  readonly softKeySyncText: string;
  /** `selected` soft-key label. */
  readonly softKeySelectedFill: string;
  /** Its text. */
  readonly softKeySelectedText: string;
  /** Its outline. */
  readonly softKeySelectedEdge: string;
  /** Panel frame. */
  readonly menuFrame: string;
  /** Title bar. */
  readonly menuTitleFill: string;
  /** Title. */
  readonly menuTitleText: string;
  /** Panel and dialog body. */
  readonly menuBody: string;
  /** Item outlines. */
  readonly menuItemEdge: string;
  /** Item labels, values, dialog text. */
  readonly menuText: string;
  /** Disabled items. */
  readonly menuDisabledText: string;
  /** Focused item, highlighted list row. */
  readonly menuFocusFill: string;
  /** Its texts. */
  readonly menuFocusText: string;
  /** Outline of the focused item. */
  readonly menuFocusEdge: string;
  /** Numeric field in edit. */
  readonly menuEditFill: string;
  /** Its value. */
  readonly menuEditText: string;
  /** Rule above the footer. */
  readonly menuRule: string;
  /** Open drop-down list. */
  readonly listFill: string;
  /** Its rows. */
  readonly listText: string;
}
