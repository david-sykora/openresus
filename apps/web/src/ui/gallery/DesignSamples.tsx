import { createSignal } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { AppHeader } from "../AppHeader.js";
import { Button } from "../Button.js";
import { Card } from "../Card.js";
import { ListRow } from "../ListRow.js";
import { SegmentedControl, segmentPanelId, segmentTabId } from "../SegmentedControl.js";
import { StatusBadge } from "../StatusBadge.js";
import { Switch } from "../Switch.js";
import styles from "./Gallery.module.css";

import type { SegmentOption } from "../SegmentedControl.js";
import type { Component } from "solid-js";

/** The tab-list look of the segmented control with its panel. */
const TabsSample: Component = () => {
  const { t } = useTranslator();
  const [section, setSection] = createSignal("summary");
  return (
    <div class={styles["tabsRow"]}>
      <SegmentedControl
        label={t("controlPanel.ui.gallery.tabs")}
        value={section()}
        onChange={setSection}
        tabsId="gallery-segmented-tabs"
        options={[
          { value: "summary", label: t("controlPanel.ui.gallery.tabSummary") },
          { value: "events", label: t("controlPanel.ui.gallery.tabEvents") },
        ]}
      />
      <p
        id={segmentPanelId("gallery-segmented-tabs")}
        role="tabpanel"
        aria-labelledby={segmentTabId("gallery-segmented-tabs", section())}
      >
        {section() === "summary"
          ? t("controlPanel.ui.gallery.panelSummary")
          : t("controlPanel.ui.gallery.panelEvents")}
      </p>
    </div>
  );
};

/** Every button variant, the segmented control in its looks and the status pills. */
const Controls: Component = () => {
  const { t } = useTranslator();
  const [mode, setMode] = createSignal("adult");
  const [compact, setCompact] = createSignal("child");
  const options = (): readonly SegmentOption[] => [
    { value: "adult", label: t("controlPanel.ui.gallery.modeAdult") },
    { value: "child", label: t("controlPanel.ui.gallery.modeChild") },
  ];
  return (
    <>
      <div class={styles["row"]}>
        <Button variant="accent" label={t("controlPanel.ui.gallery.accent")} />
        <Button variant="accent" large label={t("controlPanel.ui.gallery.accent")} />
        <Button variant="secondary" pressed label={t("controlPanel.ui.gallery.pressed")} />
      </div>
      <h3 class={styles["subheading"]}>{t("controlPanel.ui.gallery.segmented")}</h3>
      <div class={styles["row"]}>
        <SegmentedControl
          label={t("controlPanel.ui.gallery.selection")}
          value={mode()}
          onChange={setMode}
          options={options()}
        />
        <SegmentedControl
          label={t("controlPanel.ui.gallery.compact")}
          value={compact()}
          onChange={setCompact}
          options={options()}
          compact
        />
        <SegmentedControl
          label={t("controlPanel.ui.gallery.actionsLabel")}
          value=""
          onChange={setMode}
          options={[]}
          actions={[
            { label: t("controlPanel.ui.gallery.actionLower"), onClick: () => undefined },
            { label: t("controlPanel.ui.gallery.actionRaise"), onClick: () => undefined },
          ]}
        />
      </div>
      <TabsSample />
    </>
  );
};

/** The switches of the card: on, warn, with an icon and a coloured hint, off and disabled. */
const SwitchSamples: Component = () => {
  const { t } = useTranslator();
  const [mains, setMains] = createSignal(true);
  const [pacing, setPacing] = createSignal(true);
  const [sound, setSound] = createSignal(false);
  return (
    <>
      <Switch
        label={t("controlPanel.ui.gallery.switchOn")}
        hint={t("controlPanel.ui.gallery.switchOnHint")}
        checked={mains()}
        onChange={setMains}
      />
      <Switch
        label={t("controlPanel.ui.gallery.switchWarn")}
        hint={t("controlPanel.ui.gallery.switchWarnHint")}
        tone="warn"
        checked={pacing()}
        onChange={setPacing}
      />
      <ListRow
        title={t("controlPanel.ui.gallery.rowTap")}
        subtitle={t("controlPanel.ui.gallery.rowTapSub")}
        value={t("controlPanel.ui.gallery.rowTapValue")}
        valueLabel={t("controlPanel.ui.gallery.rowTapName")}
        valueNote={t("controlPanel.ui.gallery.rowTapNote")}
        valueNoteTone="warn"
        onValueClick={() => undefined}
        actions={<Button variant="secondary" label={t("controlPanel.ui.gallery.rowTapMinus")} />}
        footer={<Button variant="quiet" label={t("controlPanel.ui.gallery.rowTapFooter")} />}
      />
      <Switch
        label={t("controlPanel.ui.gallery.switchIcon")}
        hint={t("controlPanel.ui.gallery.switchIconHint")}
        hintTone="ok"
        icon={<span aria-hidden="true">{"●"}</span>}
        checked={sound()}
        onChange={setSound}
      />
      <Switch
        label={t("controlPanel.ui.gallery.switchOff")}
        checked={sound()}
        onChange={setSound}
      />
      <Switch
        label={t("controlPanel.ui.gallery.switchDisabled")}
        checked={false}
        onChange={setSound}
        disabled
      />
    </>
  );
};

/** A raised card with list rows and switches, and a flat card. */
const Cards: Component = () => {
  const { t } = useTranslator();
  return (
    <div class={styles["cards"]}>
      <Card
        variant="raised"
        title={t("controlPanel.ui.gallery.cardTitle")}
        actions={<Button variant="quiet" label={t("controlPanel.ui.gallery.cardEdit")} />}
      >
        <ListRow
          tone="ok"
          title={t("controlPanel.ui.gallery.rowOk")}
          subtitle={t("controlPanel.ui.gallery.rowOkSub")}
          value={t("controlPanel.ui.gallery.rowValue")}
        />
        <ListRow
          tone="warn"
          title={t("controlPanel.ui.gallery.rowWarn")}
          subtitle={t("controlPanel.ui.gallery.rowWarnSub")}
          actions={<Button variant="secondary" label={t("controlPanel.ui.gallery.cardEdit")} />}
        />
        <SwitchSamples />
      </Card>
      <Card variant="flat" title={t("controlPanel.ui.gallery.cardHidden")} titleHidden>
        <p>{t("controlPanel.ui.gallery.cardHiddenText")}</p>
      </Card>
      <Card variant="flat" title={t("controlPanel.ui.gallery.cardFlat")}>
        <div class={styles["row"]}>
          <StatusBadge tone="neutral" label={t("controlPanel.ui.gallery.pending")} />
          <StatusBadge tone="ok" label={t("controlPanel.ui.gallery.met")} />
          <StatusBadge tone="warn" label={t("controlPanel.ui.gallery.caution")} />
          <StatusBadge tone="danger" label={t("controlPanel.ui.gallery.unmet")} />
        </div>
      </Card>
    </div>
  );
};

/** The app header with every slot filled: leading, free context, status, code and both control groups (LS-01). */
const HeaderSample: Component = () => {
  const { t } = useTranslator();
  return (
    <div class={styles["headerSample"]}>
      <AppHeader
        width="full"
        leading={<Button variant="secondary" label={t("controlPanel.ui.gallery.headerBack")} />}
        context={<span>{t("controlPanel.ui.gallery.headerContext")}</span>}
        status={<StatusBadge tone="ok" label={t("controlPanel.ui.gallery.headerStatus")} />}
        code={t("controlPanel.ui.gallery.headerCode")}
        codeLabel={t("controlPanel.ui.gallery.headerCodeName")}
        trailing={<Button variant="secondary" label={t("controlPanel.ui.gallery.headerMore")} />}
      />
    </div>
  );
};

/** The `run` variant of the header (MX-71): the scenario and the patient, the monitor chip, the code chip and the menu. */
const RunHeaderSample: Component = () => {
  const { t } = useTranslator();
  return (
    <div class={styles["headerSample"]}>
      <AppHeader
        width="full"
        variant="run"
        context={
          <span class={styles["runSampleTitle"]}>
            <strong>{t("controlPanel.ui.gallery.headerRunTitle")}</strong>
            <span>{t("controlPanel.ui.gallery.headerRunLine")}</span>
          </span>
        }
        status={
          <Button
            variant="chip"
            tone="ok"
            chevron
            label={t("controlPanel.ui.gallery.headerRunMonitor")}
          />
        }
        trailingWide={
          <Button variant="chip" mono label={t("controlPanel.ui.gallery.headerCode")} />
        }
        trailing={<Button variant="secondary" label={t("controlPanel.ui.gallery.headerMore")} />}
      />
    </div>
  );
};

/** The new components of the design system in both looks. */
export const DesignSamples: Component = () => {
  const { t } = useTranslator();
  return (
    <section class={styles["section"]}>
      <h2 class={styles["heading"]}>{t("controlPanel.ui.gallery.cards")}</h2>
      <Controls />
      <Cards />
      <h3 class={styles["subheading"]}>{t("controlPanel.ui.gallery.appHeader")}</h3>
      <HeaderSample />
      <h3 class={styles["subheading"]}>{t("controlPanel.ui.gallery.headerRun")}</h3>
      <RunHeaderSample />
    </section>
  );
};
