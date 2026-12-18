import { describe, expect, it } from "vitest";

import { catalogueText } from "../catalogue.test-support.js";

/** The English labels of a menu with the device line breaks: the key and the lines. */
type LabelBreaks = readonly (readonly [string, readonly string[]])[];

const FIELD = "device.monitorB8.menu.field";
const BUTTON = "device.monitorB8.menu.button";

/** B8-ECG-051: the ECG `Setup` tab. */
const ECG_LABELS: LabelBreaks = [
  [`${FIELD}.ecg1Lead`, ["ECG 1", "Lead"]],
  [`${FIELD}.ecg2Lead`, ["ECG 2", "Lead"]],
  [`${FIELD}.ecg3Lead`, ["ECG 3", "Lead"]],
  [`${FIELD}.vaLeadPosition`, ["Va Lead", "Position"]],
  [`${FIELD}.beatVolume`, ["Beat", "Volume"]],
  [`${FIELD}.beatSource`, ["Beat", "Source"]],
  [`${FIELD}.hemoSweepSpeed`, ["Hemo Sweep", "Speed"]],
  [`${BUTTON}.updateLeadSet`, ["Update", "Lead Set"]],
  [`${BUTTON}.ecgTwelveLeadAnalysis`, ["12 Lead", "Analysis"]],
  [`${BUTTON}.allEcgWaveforms`, ["All ECG", "Waveforms"]],
];

/** B8-SPO-021: the SpO2 `Setup` tab. */
const SPO2_LABELS: LabelBreaks = [
  [`${FIELD}.primaryHrSource`, ["Primary HR", "Source"]],
  [`${FIELD}.showPulseRate`, ["Show", "Pulse Rate"]],
  [`${FIELD}.hemoSweepSpeed`, ["Hemo Sweep", "Speed"]],
  [`${FIELD}.beatVolume`, ["Beat", "Volume"]],
  [`${FIELD}.beatSource`, ["Beat", "Source"]],
];

/** B8-NBP-070: the NIBP `Setup` tab (`NIBP`/`Auto` follows with the NIBP Auto key). */
const NIBP_LABELS: LabelBreaks = [
  [`${FIELD}.cycleTime`, ["Cycle", "Time"]],
  [`${FIELD}.completedNibpVolume`, ["Completed", "NIBP Volume"]],
  [`${FIELD}.displayFormat`, ["Display", "Format"]],
  [`${FIELD}.cuffSize`, ["Cuff", "Size"]],
  [`${BUTTON}.startManualNibp`, ["Start", "Manual NIBP"]],
  [`${FIELD}.autoInitialInflate`, ["Auto Initial", "Inflate"]],
];

/** The words of the labels before the line breaks were set: no word changed (B8-SCR-072). */
const WORDS: ReadonlyMap<string, string> = new Map([
  [`${FIELD}.ecg1Lead`, "ECG 1 Lead"],
  [`${FIELD}.ecg2Lead`, "ECG 2 Lead"],
  [`${FIELD}.ecg3Lead`, "ECG 3 Lead"],
  [`${FIELD}.beatVolume`, "Beat Volume"],
  [`${FIELD}.beatSource`, "Beat Source"],
  [`${FIELD}.showPulseRate`, "Show Pulse Rate"],
  [`${FIELD}.completedNibpVolume`, "Completed NIBP Volume"],
  [`${FIELD}.cuffSize`, "Cuff Size"],
  [`${BUTTON}.startManualNibp`, "Start Manual NIBP"],
  [`${BUTTON}.updateLeadSet`, "Update Lead Set"],
  [`${BUTTON}.ecgTwelveLeadAnalysis`, "12 Lead Analysis"],
]);

function linesOf(locale: string, key: string): readonly string[] {
  return (catalogueText(locale, key) ?? "").split("\n");
}

describe("MonitorB8 label line breaks", () => {
  it.each([
    ["B8-ECG-051", ECG_LABELS],
    ["B8-SPO-021", SPO2_LABELS],
    ["B8-NBP-070", NIBP_LABELS],
  ] as const)(
    "%s the English labels of the Setup tab have exactly the device line breaks",
    (_id, labels) => {
      for (const [key, lines] of labels) {
        expect(linesOf("en", key), key).toEqual(lines);
      }
    },
  );

  it("B8-SCR-072 B8-ECG-051 B8-SPO-021 B8-NBP-070 no word of a label changed: the lines joined by a space are the words of before", () => {
    for (const [key, words] of WORDS) {
      expect(linesOf("en", key).join(" "), key).toBe(words);
    }
  });

  it("B8-SCR-072 the Ukrainian labels have as many lines as the English ones and the Czech and Ukrainian labels keep their words: only breaks were set", () => {
    const WORDS_UK: readonly (readonly [string, string])[] = [
      [`${BUTTON}.updateLeadSet`, "Оновити набір відведень"],
      [`${BUTTON}.ecgTwelveLeadAnalysis`, "Аналіз 12 відведень"],
      [`${BUTTON}.startManualNibp`, "Старт ручного NIBP"],
      [`${FIELD}.ecg1Lead`, "Відведення ECG 1"],
      [`${FIELD}.ecg2Lead`, "Відведення ECG 2"],
      [`${FIELD}.ecg3Lead`, "Відведення ECG 3"],
      [`${FIELD}.beatVolume`, "Гучність ударів"],
      [`${FIELD}.beatSource`, "Джерело ударів"],
      [`${FIELD}.cuffSize`, "Розмір манжети"],
      [`${FIELD}.showPulseRate`, "Показати частоту пульсу"],
      [`${FIELD}.primaryHrSource`, "Основне джерело HR"],
      [`${FIELD}.variableBeatToneSource`, "Джерело змінного тону"],
    ];
    for (const [key, words] of WORDS_UK) {
      expect(linesOf("uk", key).join(" "), key).toBe(words);
      expect(linesOf("uk", key), key).toHaveLength(linesOf("en", key).length);
    }
    expect(linesOf("cs", `${FIELD}.variableBeatToneSource`).join(" ")).toBe(
      "Zdroj proměnného tónu",
    );
    expect(linesOf("cs", `${FIELD}.showPulseRate`).join(" ")).toBe("Zobrazit frekvenci pulzu");
    for (const locale of ["cs", "uk"]) {
      for (const [key] of [...ECG_LABELS, ...SPO2_LABELS, ...NIBP_LABELS]) {
        expect(linesOf(locale, key).length, `${locale} ${key}`).toBeLessThanOrEqual(2);
      }
    }
  });
});
