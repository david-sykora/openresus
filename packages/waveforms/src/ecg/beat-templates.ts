import {
  BUNDLE_BRANCH_BLOCK_TEMPLATE,
  RIGHT_BUNDLE_BRANCH_BLOCK_TEMPLATE,
} from "./template-data-bundle.js";
import {
  FLUTTER_CONDUCTED_TEMPLATE,
  JUNCTIONAL_TEMPLATE,
  NORMAL_TEMPLATE,
} from "./template-data-narrow.js";
import {
  ESCAPE_TEMPLATE,
  PACED_TEMPLATE,
  VENTRICULAR_TACHYCARDIA_TEMPLATE,
  VENTRICULAR_TEMPLATE,
} from "./template-data-wide.js";

import type { BeatTemplate, BeatTemplateId } from "./beat-template.js";

/** All beat templates, in a stable order. */
export const BEAT_TEMPLATES: readonly BeatTemplate[] = [
  NORMAL_TEMPLATE,
  JUNCTIONAL_TEMPLATE,
  BUNDLE_BRANCH_BLOCK_TEMPLATE,
  RIGHT_BUNDLE_BRANCH_BLOCK_TEMPLATE,
  FLUTTER_CONDUCTED_TEMPLATE,
  VENTRICULAR_TEMPLATE,
  VENTRICULAR_TACHYCARDIA_TEMPLATE,
  ESCAPE_TEMPLATE,
  PACED_TEMPLATE,
];

/**
 * The template of a morphology.
 *
 * @param id - Which morphology.
 * @returns The template.
 */
export function templateById(id: BeatTemplateId): BeatTemplate {
  switch (id) {
    case "normal":
      return NORMAL_TEMPLATE;
    case "junctional":
      return JUNCTIONAL_TEMPLATE;
    case "bundle-branch-block":
      return BUNDLE_BRANCH_BLOCK_TEMPLATE;
    case "right-bundle-branch-block":
      return RIGHT_BUNDLE_BRANCH_BLOCK_TEMPLATE;
    case "flutter-conducted":
      return FLUTTER_CONDUCTED_TEMPLATE;
    case "ventricular":
      return VENTRICULAR_TEMPLATE;
    case "ventricular-tachycardia":
      return VENTRICULAR_TACHYCARDIA_TEMPLATE;
    case "escape":
      return ESCAPE_TEMPLATE;
    case "paced":
      return PACED_TEMPLATE;
  }
}
