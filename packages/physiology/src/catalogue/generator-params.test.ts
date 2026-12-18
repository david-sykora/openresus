import { describe, expect, it } from "vitest";

import { GENERATOR_IDS, GENERATOR_PARAM_SPECS, findGeneratorProblems } from "./generator-params.js";

describe("GENERATOR_PARAM_SPECS", () => {
  it("has a parameter table for each of the 14 generator ids and no other", () => {
    expect(GENERATOR_IDS).toHaveLength(14);
    expect(Object.keys(GENERATOR_PARAM_SPECS).sort()).toEqual([...GENERATOR_IDS].sort());
  });
});

describe("findGeneratorProblems", () => {
  it("accepts exactly the parameters of the generator", () => {
    expect(
      findGeneratorProblems("sinus", {
        prMs: 160,
        qrsMs: 90,
        rateVariability: 0.02,
        morphology: "normal",
      }),
    ).toEqual([]);
  });

  it("accepts the three morphologies of the sinus generator and rejects any other", () => {
    for (const morphology of ["normal", "bundle-branch-block", "right-bundle-branch-block"]) {
      expect(
        findGeneratorProblems("sinus", {
          prMs: 160,
          qrsMs: 130,
          rateVariability: 0.02,
          morphology,
        }),
      ).toEqual([]);
    }
    expect(
      findGeneratorProblems("sinus", {
        prMs: 160,
        qrsMs: 130,
        rateVariability: 0.02,
        morphology: "left-bundle-branch-block",
      }),
    ).toHaveLength(1);
  });

  it("accepts a generator without parameters", () => {
    expect(findGeneratorProblems("asystole", {})).toEqual([]);
  });

  it("rejects an unknown generator", () => {
    expect(findGeneratorProblems("beat-template", {})).toEqual([
      "unknown generator 'beat-template'",
    ]);
  });

  it("rejects a missing parameter", () => {
    expect(findGeneratorProblems("paced", {})).toEqual([
      "generator 'paced' needs the parameter 'qrsMs'",
    ]);
  });

  it("rejects a parameter the generator does not have", () => {
    expect(findGeneratorProblems("asystole", { qrsMs: 90 })).toEqual([
      "generator 'asystole' has no parameter 'qrsMs'",
    ]);
  });

  it("rejects a number parameter that is a string or a boolean", () => {
    expect(findGeneratorProblems("paced", { qrsMs: "wide" })).toEqual([
      "parameter 'qrsMs' must be a number",
    ]);
    expect(findGeneratorProblems("paced", { qrsMs: true })).toEqual([
      "parameter 'qrsMs' must be a number",
    ]);
  });

  it("rejects a string parameter outside its list and one that is a number", () => {
    const params = { qrsMs: 90, rateVariability: 0, pWave: "retrograde" };

    expect(findGeneratorProblems("junctional", params)).toEqual([
      "parameter 'pWave' must be one of inverted, absent",
    ]);
    expect(findGeneratorProblems("junctional", { ...params, pWave: 1 })).toEqual([
      "parameter 'pWave' must be one of inverted, absent",
    ]);
  });

  it("reports every problem at once", () => {
    expect(findGeneratorProblems("paced", { speed: 1 })).toEqual([
      "generator 'paced' has no parameter 'speed'",
      "generator 'paced' needs the parameter 'qrsMs'",
    ]);
  });
});
