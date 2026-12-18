import {
  ECG_PATHOLOGY_PRESETS,
  EcgPathologyPresetSchema,
  EcgPathologyStageSchema,
  EcgPathologyValueSchema,
  STEMI_PRESETS,
} from "@openresus/protocol";
import type { EcgPathologyValue } from "@openresus/protocol";

import { CHANNEL_ASSET_DIRECTORY, planChannelFigures } from "./channel-figures.js";
import { ASSET_DIRECTORY, planStripFigures } from "./figures.js";
import { rhythmById } from "./rhythms.js";
import { buildTwelveLeadPage, pathologyName, pathologyOfValue } from "./twelve-lead-page.js";

import type { PlannedFigure } from "./figures.js";
import type { GrayImage } from "./png-encoder.js";

/** A folder of figures that the tool writes completely: nothing else belongs in it. */
export interface FigureSet {
  /** The folder, relative to the repository root. */
  readonly directory: string;
  readonly figures: readonly PlannedFigure[];
}

/** A row of the table of the 12-lead review pages: one page per rhythm and pathology. */
interface TwelveLeadSet {
  readonly directory: string;
  readonly rhythms: readonly string[];
  /** The ECG pathologies of the pages; one page per rhythm without a pathology when absent. */
  readonly pathologies?: readonly EcgPathologyValue[];
}

/**
 * The 12-lead review page of a catalogue rhythm, with an ECG pathology printed in the header when
 * one is given. It is named `<rhythm>.png`, or `<rhythm>-<preset>[-<st>][-<stage>].png` with a
 * pathology.
 *
 * @param rhythmId - The catalogue rhythm.
 * @param pathology - The preset, ST value and stage; none when omitted.
 * @returns The planned page.
 */
export function twelveLeadFigure(rhythmId: string, pathology?: EcgPathologyValue): PlannedFigure {
  return {
    fileName: `${pathology === undefined ? rhythmId : `${rhythmId}-${pathologyName(pathology)}`}.png`,
    draw: (): GrayImage =>
      buildTwelveLeadPage(
        rhythmById(rhythmId, 0),
        pathology === undefined ? undefined : pathologyOfValue(pathology),
      ),
  };
}

/**
 * The pathologies of the 47 review pages of `twelve-lead-acs`: the seven presets without stages,
 * and each STEMI preset in each of the five stages, all at the default ST value of the preset.
 *
 * @returns The values in the order of the presets, then of the stages.
 */
export function acsPageCases(): readonly EcgPathologyValue[] {
  return EcgPathologyPresetSchema.exclude(["none"]).options.flatMap((id) => {
    const { [id]: info } = ECG_PATHOLOGY_PRESETS;
    const stMm = info.st === null ? null : info.st.defaultMm;
    const stages: readonly (string | null)[] = STEMI_PRESETS.some((stemi) => stemi === id)
      ? EcgPathologyStageSchema.options
      : [null];
    return stages.map((stage) => EcgPathologyValueSchema.parse({ preset: id, stMm, stage }));
  });
}

/**
 * The 12-lead review pages, one folder per group of rhythms. The pages of atrial fibrillation and
 * atrial flutter are in `twelve-lead-continuous` only, because their fibrillatory and flutter waves
 * are continuous signals, not also in `twelve-lead-supraventricular`.
 */
function twelveLeadSets(): readonly TwelveLeadSet[] {
  return [
    {
      directory: "docs/figures/twelve-lead-supraventricular",
      rhythms: [
        "sinus",
        "sinus-bradycardia",
        "sinus-tachycardia",
        "svt",
        "junctional",
        "av-block-1",
        "av-block-2-mobitz-1",
        "av-block-2-mobitz-2",
        "pea",
        "bundle-branch-block",
        "right-bundle-branch-block",
      ],
    },
    {
      directory: "docs/figures/twelve-lead-ventricular",
      rhythms: [
        "vt-pulse",
        "vt-pulseless",
        "polymorphic-vt",
        "idioventricular",
        "av-block-3",
        "paced",
      ],
    },
    {
      directory: "docs/figures/twelve-lead-continuous",
      rhythms: ["vf", "vf-coarse", "vf-fine", "atrial-fibrillation", "atrial-flutter", "asystole"],
    },
    { directory: "docs/figures/twelve-lead-acs", rhythms: ["sinus"], pathologies: acsPageCases() },
  ];
}

function pagesOf(set: TwelveLeadSet): readonly PlannedFigure[] {
  const { pathologies } = set;
  return set.rhythms.flatMap((id) =>
    pathologies === undefined
      ? [twelveLeadFigure(id)]
      : pathologies.map((pathology) => twelveLeadFigure(id, pathology)),
  );
}

/**
 * The table of every figure set the tool makes (`pnpm waveforms:figures` writes them all and a
 * test compares them by pixels): the lead II strips, the strips of the other channels and the
 * 12-lead review pages. Nothing is drawn until a figure's `draw` is called.
 *
 * @returns The sets in the order they are written.
 */
export function figureSets(): readonly FigureSet[] {
  return [
    { directory: ASSET_DIRECTORY, figures: planStripFigures() },
    { directory: CHANNEL_ASSET_DIRECTORY, figures: planChannelFigures() },
    ...twelveLeadSets().map((set) => ({ directory: set.directory, figures: pagesOf(set) })),
  ];
}

/**
 * The name of a set as the command line gives it: the last part of its folder.
 *
 * @param set - The set.
 * @returns For example `twelve-lead-acs`.
 */
export function figureSetName(set: FigureSet): string {
  return set.directory.split("/").at(-1) ?? set.directory;
}
