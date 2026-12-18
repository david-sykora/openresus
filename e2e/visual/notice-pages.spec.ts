import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";
import { NoticeScreen } from "../pages/run.page.js";
import { ThemePage } from "../pages/theme.page.js";
import { expectAppScreenshot, requireVisualContainer } from "./visual-support.js";

import type { NoticeKind } from "../pages/run.page.js";
import type { ThemeName } from "../pages/theme.page.js";
import type { AppScreenshotSize } from "./visual-support.js";

test.beforeEach(() => {
  requireVisualContainer();
});

/** The two widths of the notice baselines: a laptop window and a phone (RS-03). */
const SIZES: readonly AppScreenshotSize[] = [
  { width: 1180, height: 820 },
  { width: 390, height: 844 },
];
const THEMES: readonly ThemeName[] = ["light", "dark"];
const KINDS: readonly NoticeKind[] = ["connecting", "refused", "missing", "ended"];

for (const kind of KINDS) {
  for (const theme of THEMES) {
    test(`RS-03 the ${kind} notice page matches its baselines in the ${theme} theme at 1180 and 390 px`, async ({
      page,
      session,
    }) => {
      await new ControlPanelPage(page).useCzech();
      await new ThemePage(page).useStored(theme);
      const notice = new NoticeScreen(page);
      await notice.open(
        kind,
        { sessionId: session.sessionId, token: session.instructorToken },
        () => session.instructor.command({ type: "endSession" }).then(() => undefined),
      );
      await expect(notice.title()).toBeVisible();
      for (const size of SIZES) {
        await expectAppScreenshot(page, `notice-${kind}-${theme}`, size);
      }
    });
  }
}
