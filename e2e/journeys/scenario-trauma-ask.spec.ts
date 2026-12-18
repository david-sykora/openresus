import { InstructorCommandSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { DebriefingPage } from "../pages/debriefing.page.js";
import { RunPage } from "../pages/run.page.js";
import { ScenarioViewPage } from "../pages/scenario-view.page.js";
import { openFrozenPanel } from "../support/scenario-steps.js";

const COMPACT = { width: 1180, height: 820 } as const;

/** The four tasks of the first phase of `traumatic-arrest`, as the view names them while they are open. */
const TASKS: readonly string[] = [
  "Stop external bleeding (pressure, tourniquet)",
  "Secure the airway and ventilate with oxygen",
  "Decompress the chest on both sides",
  "Start volume replacement (blood products or fluids)",
];

test.describe("scenario journey: trauma in the ask mode", () => {
  test("MX-25 the tasks, ticked 30 s back, make a proposal without a countdown; Reject rejects it and a jump changes the patient", async ({
    context,
    session,
    serverControl,
  }) => {
    test.setTimeout(180_000);
    const { instructor } = session;
    await instructor.command(
      InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "traumatic-arrest" }),
    );
    await instructor.command({ type: "startRun" });
    await serverControl.advanceClock(60_000);
    const panelPage = await openFrozenPanel(context, session, COMPACT);
    const view = new ScenarioViewPage(panelPage);
    await view.openPanel();
    await expect(view.mode("Ask")).toBeChecked();
    const run = new RunPage(panelPage);
    await expect(run.transitionBar()).toHaveCount(0);

    // Four ticks with "Recording time −30 s": the marks are older than the moment they are written.
    for (const [index, task] of TASKS.entries()) {
      await view.time("−30 s").click();
      await view.row(`${task}, not done`).click();
      await expect.poll(() => instructor.eventsOfType("markCriterion")).toHaveLength(index + 1);
    }
    for (const mark of instructor.eventsOfType("markCriterion")) {
      expect(mark.payload.mark).toBe("met");
      expect(mark.payload.atMs).toBeLessThan(mark.sessionTimeMs);
    }

    // The bar and the strip stand under the panel: close it first.
    await run.closeTasks();

    // A proposal, not a pending transition: no countdown, never fires by itself.
    const box = run.transitionBar();
    await expect(box).toHaveAttribute("data-kind", "proposal");
    await expect(box).toContainText(/Why: .*\(4\/4\)/u);
    await expect(box).toContainText("ROSC, hypotension");
    await expect(box).not.toContainText(/\d:\d\d/u);
    await serverControl.advanceClock(30_000);
    await expect(box).toHaveAttribute("data-kind", "proposal");
    expect(instructor.eventsOfType("scenarioPhaseEntered")).toHaveLength(1);

    // "Reject": the row of the transition stays marked.
    await box.getByRole("button", { name: "Reject" }).click();
    await expect(box).toHaveCount(0);
    await view.openPanel();
    await expect(view.suppressedRows()).toHaveCount(1);
    await expect(view.suppressedRows()).toContainText("rejected");
    await run.closeTasks();

    // A jump from the phase row asks first; the patient changes to the one of the target phase.
    await expect.poll(() => instructor.snapshot()?.rhythm.id).toBe("pea");
    await view.phase(/^2\. ROSC, hypotension/u).click();
    await expect(view.jumpDialog()).toBeVisible();
    expect(instructor.eventsOfType("scenarioPhaseEntered")).toHaveLength(1);
    await view.jumpDialog().getByRole("button", { name: "Go" }).click();
    await expect.poll(() => instructor.eventsOfType("scenarioPhaseEntered")).toHaveLength(2);
    await expect(view.phase(/^2\. ROSC, hypotension/u)).toHaveAttribute("aria-current", "step");
    await expect.poll(() => instructor.snapshot()?.rhythm.id).toBe("sinus-tachycardia");

    // The chronology of the debriefing lists the rows of the scenario (the run log is gone, MX-25).
    const debriefing = new DebriefingPage(panelPage);
    await debriefing.openFrame();
    await debriefing.showChronology();
    await expect(debriefing.entry("Scenario selected: Traumatic arrest")).toBeVisible();
    await expect(debriefing.entry(/Scenario proposes a transition: .*\(4\/4\)/u)).toBeVisible();
    await expect(debriefing.entry("Transition rejected")).toBeVisible();
    await expect(
      debriefing.entry("Scenario: phase ROSC, hypotension (forced by the instructor)"),
    ).toBeVisible();
  });
});
