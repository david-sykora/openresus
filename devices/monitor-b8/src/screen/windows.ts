import type { Translator } from "@openresus/i18n";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { NO_WINDOW_ALARMS } from "../alarm/alarm-window-signals.js";
import { messageText } from "../messages/message-text.js";
import { noMonitorViewOf } from "../monitoring/monitor-view.js";
import { NO_NIBP_WINDOW_VIEW } from "../nibp/nibp-view.js";
import { HR_WINDOW, NIBP_WINDOW, SPO2_WINDOW, CO2_WINDOW, TEMPERATURE_WINDOW } from "./layout.js";
import { nibpBodyOf } from "./nibp-window.js";
import { limitDisplay, valueText } from "./value-format.js";
import { OPEN_FORMAT, RATE_FORMAT, SPO2_FORMAT, TEMPERATURE_FORMAT } from "./value-formats.js";
import { LINE_VALUE_MARKER, windowLineOf } from "./window-lines.js";

import type { WindowAlarms } from "../alarm/alarm-window-signals.js";
import type { WindowId } from "../machine/index.js";
import type { MessageKey } from "../messages/message-catalogue.js";
import type { MonitorView } from "../monitoring/monitor-view.js";
import type { NibpWindowView } from "../nibp/nibp-view.js";
import type { ScreenBox } from "./layout.js";
import type { NibpBody } from "./nibp-window.js";
import type { ScreenPalette } from "./theme.js";
import type { LimitDisplay } from "./value-format.js";
import type { WindowLine } from "./window-lines.js";

/** The priority fill of a window in alarm (B8-SCR-045). */
export type WindowAlarm = "high" | "medium" | "low";

/** The limits of a window: an optional sub-value prefix, the low and the high limit (B8-SCR-039). */
export interface WindowLimits {
  /** `SYS` for a limited sub-value; `undefined` for none. */
  readonly prefix: string | undefined;
  readonly low: LimitDisplay;
  readonly high: LimitDisplay;
}

/** The body of the HR window: the value, the source label and the beat symbol (B8-ECG-020, B8-ECG-027). */
export interface HrBody {
  readonly kind: "hr";
  readonly value: string;
  /** The source label `ECG` or `Pleth` left of the value (B8-SCR-119). */
  readonly source: string;
  /** The heart of the beat source in use (B8-ECG-027). */
  readonly heart: boolean;
}

/** The body of the SpO2 window: the value and the PR line while `Show Pulse Rate` is on (B8-SPO-001). */
export interface Spo2Body {
  readonly kind: "spo2";
  readonly value: string;
  /** `PR <n> /min` in three parts; `undefined` while the pulse rate is not shown. */
  readonly pulseRate: WindowLine | undefined;
  /** The signal indicator: the number of asterisks, 0 to 3 (B8-SPO-004). */
  readonly stars: 0 | 1 | 2 | 3;
  /** The heart of the beat source in use (B8-ECG-027). */
  readonly heart: boolean;
}

/** The body of the CO2 window: EtCO2 with its label, and the Fi and RR lines (B8-CO2-002). */
export interface Co2Body {
  readonly kind: "co2";
  readonly value: string;
  /** The small label `Et` left of the value. */
  readonly label: string;
  /** `Fi <n>` in two parts. */
  readonly fi: WindowLine;
  /** `RR <n> /min` in three parts. */
  readonly rr: WindowLine;
}

/** The body of the temperature window: the value. */
export interface TempBody {
  readonly kind: "temp";
  readonly value: string;
}

/** What the window shows below its header (B8-SCR-119); no value reads `---` in every field (B8-SCR-095). */
export type WindowBody = HrBody | Spo2Body | Co2Body | TempBody | NibpBody;

/** A parameter window as the screen draws it. */
export interface WindowView {
  readonly id: WindowId;
  readonly box: ScreenBox;
  /** The parameter colour: a token of the palette (B8-SCR-038). */
  readonly colour: keyof ScreenPalette;
  readonly label: string;
  readonly unit: string;
  readonly limits: WindowLimits;
  /** The alarms of the parameter are off in the settings: the crossed bell shows (B8-SCR-041). */
  readonly alarmOff: boolean;
  /** The priority fill of the main value while it is in the on phase of its alarm; `undefined` for the normal look (B8-SCR-045, B8-ALM-090). */
  readonly alarm: WindowAlarm | undefined;
  /** The priority fill of the PR line of the SpO2 window or the RR line of the CO2 window (B8-ALM-093, OQ-1471). */
  readonly lineAlarm: WindowAlarm | undefined;
  /** A status text of 04 that replaces the limits in the header (B8-SCR-043); `undefined` for none. */
  readonly message: string | undefined;
  readonly body: WindowBody;
}

/** The limits of one alarm in the settings: whether it is on, the upper and the lower limit. */
type AlarmLimits = MonitorB8SetupProfile["alarms"]["hr"];

function limitsOf(alarm: AlarmLimits, decimals: 0 | 1, prefix?: string): WindowLimits {
  return {
    prefix,
    low: limitDisplay(alarm.low, decimals),
    high: limitDisplay(alarm.high, decimals),
  };
}

/** The text shared by the windows: the translator, the settings in force and what the channels, the NIBP and the alarms show. */
interface WindowSource {
  readonly settings: MonitorB8SetupProfile;
  readonly i18n: Translator;
  readonly view: MonitorView;
  readonly nibp: NibpWindowView;
  readonly alarms: WindowAlarms;
  /** `Apnea (CO2)` is on (B8-ALM-096, OQ-1477). */
  readonly apneaAlarmOn: boolean;
}

function messageOf(key: MessageKey | undefined, i18n: Translator): string | undefined {
  return key === undefined ? undefined : messageText(key, i18n);
}

/** A window before the parts that depend on the parameter. */
interface WindowHead {
  readonly id: WindowId;
  readonly box: ScreenBox;
  readonly colour: keyof ScreenPalette;
  readonly label: string;
  readonly unit: string;
  readonly limits: WindowLimits;
  readonly alarmOff: boolean;
  readonly message: string | undefined;
  readonly body: WindowBody;
}

/** The alarm boxes of a window: the main value and, for the SpO2 and CO2 windows, a secondary line. */
interface WindowBoxes {
  readonly alarm: WindowAlarm | undefined;
  readonly lineAlarm: WindowAlarm | undefined;
}

/** Completes a window with the alarm boxes of its numerics (B8-ALM-090). */
function windowOf(head: WindowHead, boxes: WindowBoxes): WindowView {
  return { ...head, ...boxes };
}

function hrWindow({ settings, i18n, view, alarms }: WindowSource): WindowView {
  const { hr } = settings.alarms;
  return windowOf(
    {
      message: undefined,
      id: "hr",
      box: HR_WINDOW,
      colour: "ecg",
      label: i18n.t("device.monitorB8.screen.windowHr"),
      unit: i18n.t("device.monitorB8.screen.unitPerMin"),
      limits: limitsOf(hr, 0),
      alarmOff: !hr.enabled,
      body: {
        kind: "hr",
        value: valueText(view.hr.value, RATE_FORMAT),
        source: i18n.t(
          view.hr.source === "ecg"
            ? "device.monitorB8.screen.sourceEcg"
            : "device.monitorB8.screen.sourcePleth",
        ),
        heart: view.hr.heart,
      },
    },
    { alarm: alarms.hr, lineAlarm: undefined },
  );
}

function spo2Window({ settings, i18n, view, alarms }: WindowSource): WindowView {
  const { spo2 } = settings.alarms;
  return windowOf(
    {
      message: messageOf(view.spo2.message, i18n),
      id: "spo2",
      box: SPO2_WINDOW,
      colour: "spo2",
      label: i18n.t("device.monitorB8.screen.windowSpo2"),
      unit: i18n.t("device.monitorB8.screen.unitPercent"),
      limits: limitsOf(spo2, 0),
      alarmOff: !spo2.enabled,
      body: {
        kind: "spo2",
        value: valueText(view.spo2.value, SPO2_FORMAT),
        pulseRate: settings.spo2.showPulseRate
          ? windowLineOf(
              i18n.t("device.monitorB8.screen.linePr", { value: LINE_VALUE_MARKER }),
              valueText(view.spo2.pr, RATE_FORMAT),
            )
          : undefined,
        stars: view.spo2.stars,
        heart: view.spo2.heart,
      },
    },
    { alarm: alarms.spo2, lineAlarm: alarms.pr },
  );
}

function co2Window({ settings, i18n, view, alarms, apneaAlarmOn }: WindowSource): WindowView {
  const { etco2 } = settings.alarms;
  return windowOf(
    {
      message: messageOf(view.co2.message, i18n),
      id: "co2",
      box: CO2_WINDOW,
      colour: "co2",
      label: i18n.t("device.monitorB8.screen.windowCo2"),
      unit: i18n.t("device.monitorB8.screen.unitMmHg"),
      limits: limitsOf(etco2, 0),
      alarmOff: !etco2.enabled || !apneaAlarmOn,
      body: {
        kind: "co2",
        value: valueText(view.co2.etco2, OPEN_FORMAT),
        label: i18n.t("device.monitorB8.screen.labelEt"),
        fi: windowLineOf(
          i18n.t("device.monitorB8.screen.lineFi", { value: LINE_VALUE_MARKER }),
          valueText(view.co2.fi, OPEN_FORMAT),
        ),
        rr: windowLineOf(
          i18n.t("device.monitorB8.screen.lineRr", { value: LINE_VALUE_MARKER }),
          valueText(view.co2.rr, OPEN_FORMAT),
        ),
      },
    },
    { alarm: alarms.etco2, lineAlarm: alarms.rr },
  );
}

function temperatureWindow({ settings, i18n, view, alarms }: WindowSource): WindowView {
  const { t1 } = settings.alarms;
  return windowOf(
    {
      message: messageOf(view.temperature.message, i18n),
      id: "temp",
      box: TEMPERATURE_WINDOW,
      colour: "temp",
      label: settings.temperature.label,
      unit: i18n.t("device.monitorB8.screen.unitCelsius"),
      limits: limitsOf(t1, 1),
      alarmOff: !t1.enabled,
      body: {
        kind: "temp",
        value: view.temperature.off
          ? i18n.t("device.monitorB8.screen.tempOff")
          : valueText(view.temperature.value, TEMPERATURE_FORMAT),
      },
    },
    { alarm: alarms.t1, lineAlarm: undefined },
  );
}

/** The NIBP window: the values or dashes in the order of the display format, the cuff size and the bottom field (B8-NBP-001 to B8-NBP-009); the alarm boxes are on its two value lines (OQ-1471). */
function nibpWindow({ settings, i18n, nibp, alarms }: WindowSource): WindowView {
  const { nibpSys } = settings.alarms;
  return windowOf(
    {
      message: messageOf(nibp.message, i18n),
      id: "nibp",
      box: NIBP_WINDOW,
      colour: "nibp",
      label: i18n.t("device.monitorB8.screen.windowNibp"),
      unit: i18n.t("device.monitorB8.screen.unitMmHg"),
      limits: limitsOf(nibpSys, 0, i18n.t("device.monitorB8.screen.prefixSys")),
      alarmOff: !nibpSys.enabled,
      body: nibpBodyOf(settings, i18n, nibp, alarms),
    },
    { alarm: undefined, lineAlarm: undefined },
  );
}

/**
 * The five factory windows for the settings in force and the language (B8-SCR-012, B8-SCR-037,
 * B8-SCR-047): labels, units and limits stay while no value is valid, and every value field shows
 * `---` (B8-SCR-095). The values and window messages of HR, SpO2, CO2 and temperature come from
 * the channels, the NIBP window from the NIBP measurement.
 *
 * @param settings - The settings in force.
 * @param i18n - Translator of the session language.
 * @param view - What the channels show; a monitor that has measured nothing when omitted.
 * @param nibp - What the NIBP shows; a monitor that has not measured when omitted.
 * @param alarms - The alarm boxes of the numerics at the time of the screen (B8-ALM-090); none when omitted.
 * @param apneaAlarmOn - `Apnea (CO2)` is on; the CO2 window shows the alarm-off symbol also while only it is off (B8-ALM-096, OQ-1477).
 * @returns The windows in the order of the knob: upper windows top to bottom, then the lower ones left to right (B8-SCR-088).
 */
export function windowsOf(
  settings: MonitorB8SetupProfile,
  i18n: Translator,
  view: MonitorView = noMonitorViewOf(settings),
  nibp: NibpWindowView = NO_NIBP_WINDOW_VIEW,
  alarms: WindowAlarms = NO_WINDOW_ALARMS,
  apneaAlarmOn = true,
): readonly WindowView[] {
  const source: WindowSource = { settings, i18n, view, nibp, alarms, apneaAlarmOn };
  return [
    hrWindow(source),
    spo2Window(source),
    co2Window(source),
    temperatureWindow(source),
    nibpWindow(source),
  ];
}
