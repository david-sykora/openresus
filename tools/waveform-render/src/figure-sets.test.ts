import { describe, expect, it } from "vitest";

import { figureSetName, figureSets, acsPageCases, twelveLeadFigure } from "./figure-sets.js";
import { catalogueRhythmIds } from "./rhythms.js";

describe("table of the figure sets", () => {
  it("lists every folder the tool writes, in order, and no screenshot folder", () => {
    expect(figureSets().map((set) => set.directory)).toEqual([
      "docs/figures/lead-ii",
      "docs/figures/channels",
      "docs/figures/twelve-lead-supraventricular",
      "docs/figures/twelve-lead-ventricular",
      "docs/figures/twelve-lead-continuous",
      "docs/figures/twelve-lead-acs",
    ]);
    expect(figureSets().map(figureSetName)).toEqual([
      "lead-ii",
      "channels",
      "twelve-lead-supraventricular",
      "twelve-lead-ventricular",
      "twelve-lead-continuous",
      "twelve-lead-acs",
    ]);
  });

  it("names the figures of a set uniquely, as lower-case PNG files of catalogue rhythms", () => {
    const known = new Set(catalogueRhythmIds());
    for (const set of figureSets()) {
      const names = set.figures.map((figure) => figure.fileName);

      expect(new Set(names).size, set.directory).toBe(names.length);
      expect(
        names.every((name) => /^[A-Za-z0-9.-]+\.png$/u.test(name)),
        set.directory,
      ).toBe(true);
    }
    const twelveLead = figureSets().slice(2, 5);
    for (const set of twelveLead) {
      for (const figure of set.figures) {
        expect(known.has(figure.fileName.replace(/\.png$/u, "")), figure.fileName).toBe(true);
      }
    }
  });

  it("has the 11 pages of twelve-lead-supraventricular, the 6 of twelve-lead-ventricular, the 6 of twelve-lead-continuous and the 47 of twelve-lead-acs", () => {
    expect(
      figureSets()
        .map((set) => set.figures.length)
        .slice(2),
    ).toEqual([11, 6, 6, 47]);
    expect(acsPageCases()).toHaveLength(47);
  });

  it("keeps the pages of atrial fibrillation and atrial flutter in twelve-lead-continuous only", () => {
    const pages = figureSets()
      .slice(2)
      .flatMap((set) => set.figures.map((figure) => `${figureSetName(set)}/${figure.fileName}`));

    expect(pages.filter((page) => page.endsWith("/atrial-fibrillation.png"))).toEqual([
      "twelve-lead-continuous/atrial-fibrillation.png",
    ]);
    expect(pages.filter((page) => page.endsWith("/atrial-flutter.png"))).toEqual([
      "twelve-lead-continuous/atrial-flutter.png",
    ]);
  });

  it("has no 12-lead picture among the lead II strips", () => {
    const strips =
      figureSets()
        .at(0)
        ?.figures.map((figure) => figure.fileName) ?? [];

    expect(strips.some((name) => name.startsWith("twelve-lead"))).toBe(false);
  });

  it("has a lead II strip of every catalogue rhythm plus five overlay and change strips in lead-ii, and five channel strips in channels", () => {
    expect(
      figureSets()
        .map((set) => set.figures.length)
        .slice(0, 2),
    ).toEqual([catalogueRhythmIds().length + 5, 5]);
  });
});

describe("12-lead review page", () => {
  it("names a page after the rhythm, and after the pathology when one is given", () => {
    expect(twelveLeadFigure("pea").fileName).toBe("pea.png");
    expect(
      twelveLeadFigure("sinus", { preset: "stemiProximalLad", stMm: 4.5, stage: "acute" }).fileName,
    ).toBe("sinus-stemiProximalLad-4.5-acute.png");
    expect(
      twelveLeadFigure("sinus", { preset: "wellensA", stMm: null, stage: null }).fileName,
    ).toBe("sinus-wellensA.png");
  });

  it("draws a page of the same size with the pathology changing the pixels", () => {
    const plain = twelveLeadFigure("sinus").draw();
    const infarct = twelveLeadFigure("sinus", {
      preset: "stemiProximalLad",
      stMm: 4.5,
      stage: "acute",
    }).draw();

    expect(infarct.width).toBe(plain.width);
    expect(infarct.height).toBe(plain.height);
    expect(Array.from(infarct.pixels)).not.toEqual(Array.from(plain.pixels));
  });
});
