"use client";

import { useEffect, useState } from "react";
import {
  AudioPlayer,
  Avatar,
  Button,
  type CefrLevel,
  LevelBadge,
  Modal,
  ProgressBar,
  QuotaBadge,
  TextReveal,
} from "@/components/ui";
import { MoonIcon, SunIcon } from "@/components/ui/Icons";
import { messages } from "@/lib/i18n";
import styles from "./DesignPage.module.css";

const CEFR_LEVELS: readonly CefrLevel[] = ["A1", "A2", "B1", "B2", "C1", "C2"];

const COLOR_SWATCHES = [
  { name: "Canvas", token: "--color-bg" },
  { name: "Surface", token: "--color-surface" },
  { name: "Subtle", token: "--color-surface-subtle" },
  { name: "Accent", token: "--color-accent" },
  { name: "Success", token: "--color-success" },
  { name: "Warning", token: "--color-warning" },
  { name: "Danger", token: "--color-danger" },
  { name: "Story ring", token: "--color-story-ring" },
] as const;

type ModalMode = "closed" | "default" | "loading" | "error";

function createSilentWavBlobUrl(durationSeconds = 2): string {
  const sampleRate = 8000;
  const numSamples = sampleRate * durationSeconds;
  const buffer = new ArrayBuffer(44 + numSamples);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + numSamples, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true); // 8-bit unsigned
  writeStr(36, "data");
  view.setUint32(40, numSamples, true);

  for (let i = 0; i < numSamples; i += 1) {
    view.setUint8(44 + i, 128);
  }

  return URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
}

export function PageClient() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [modalMode, setModalMode] = useState<ModalMode>("closed");
  const [sampleAudioUrl, setSampleAudioUrl] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    const url = createSilentWavBlobUrl(2);
    // Blob URL is generated client-only for local preview without external audio files.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSampleAudioUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, []);

  const t = messages.design;

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>{t.eyebrow}</p>
          <h1 className={styles.title}>{t.title}</h1>
          <p className={styles.subtitle}>{t.subtitle}</p>
        </div>

        <div className={styles.themeControls}>
          <Button
            variant={theme === "light" ? "primary" : "secondary"}
            size="sm"
            onClick={() => setTheme("light")}
          >
            <SunIcon className={styles.themeIcon} /> {t.themeLight}
          </Button>
          <Button
            variant={theme === "dark" ? "primary" : "secondary"}
            size="sm"
            onClick={() => setTheme("dark")}
          >
            <MoonIcon className={styles.themeIcon} /> {t.themeDark}
          </Button>
        </div>
      </header>

      <div className={styles.grid}>
        {/* Tokens */}
        <section className={`${styles.section} ${styles.sectionWide}`}>
          <h2 className={styles.sectionTitle}>{t.sections.tokens}</h2>
          <div className={styles.swatches}>
            {COLOR_SWATCHES.map((swatch) => (
              <div key={swatch.token} className={styles.swatch}>
                <div
                  className={styles.swatchChip}
                  style={{ background: `var(${swatch.token})` }}
                />
                <span className={styles.swatchName}>{swatch.name}</span>
                <span className={styles.swatchToken}>{swatch.token}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Button */}
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>{t.sections.buttons}</h2>
          <p className={styles.stateLabel}>{t.states.default}</p>
          <div className={styles.row}>
            <Button variant="primary">{t.samples.primaryAction}</Button>
            <Button variant="secondary">{t.samples.secondaryAction}</Button>
            <Button variant="ghost">{t.samples.ghostAction}</Button>
            <Button variant="danger">{t.samples.dangerAction}</Button>
          </div>

          <p className={styles.stateLabel}>
            {t.states.loading} / {t.states.disabled}
          </p>
          <div className={styles.row}>
            <Button variant="primary" loading>
              {t.samples.loadingAction}
            </Button>
            <Button variant="secondary" disabled>
              {t.samples.disabledAction}
            </Button>
            <Button variant="primary" size="sm">
              SM
            </Button>
            <Button variant="primary" size="lg">
              LG
            </Button>
          </div>
        </section>

        {/* Avatar */}
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>{t.sections.avatars}</h2>
          <div className={styles.storyStrip}>
            <div className={styles.storyItem}>
              <Avatar name="Ana Silva" size="lg" storyState="unseen" />
              <span className={styles.storyCaption}>{t.samples.storyUnseen}</span>
            </div>
            <div className={styles.storyItem}>
              <Avatar name="Tutor IA" size="lg" storyState="active" />
              <span className={styles.storyCaption}>{t.samples.storyActive}</span>
            </div>
            <div className={styles.storyItem}>
              <Avatar name="Card A1" size="lg" storyState="seen" />
              <span className={styles.storyCaption}>{t.samples.storySeen}</span>
            </div>
            <div className={styles.storyItem}>
              <Avatar name="Heber" size="lg" loading />
              <span className={styles.storyCaption}>{t.states.loading}</span>
            </div>
            <div className={styles.storyItem}>
              <Avatar name="Conta Pausada" size="lg" storyState="seen" disabled />
              <span className={styles.storyCaption}>{t.states.disabled}</span>
            </div>
          </div>

          <div className={styles.row}>
            <Avatar name="A1" size="sm" />
            <Avatar name="A2" size="md" />
            <Avatar name="B1" size="lg" />
            <Avatar name="C2" size="xl" />
          </div>
        </section>

        {/* LevelBadge & QuotaBadge */}
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>{t.sections.badges}</h2>
          <div className={styles.row}>
            {CEFR_LEVELS.map((level) => (
              <LevelBadge key={level} level={level} language="en-US" size="sm" />
            ))}
          </div>
          <div className={styles.row}>
            <LevelBadge level="A1" language="en-US" />
            <LevelBadge level="A2" loading />
            <LevelBadge level="B1" disabled />
          </div>

          <div className={styles.stack}>
            <div className={styles.row}>
              <QuotaBadge
                remaining={8}
                limit={10}
                resetLabel={t.samples.quotaResetDaily}
                promoCredits={2}
              />
              <QuotaBadge
                remaining={2}
                limit={10}
                tone="low"
                resetLabel={t.samples.quotaResetWeekly}
              />
            </div>
            <div className={styles.row}>
              <QuotaBadge remaining={0} limit={10} tone="exhausted" />
              <QuotaBadge remaining={0} limit={10} tone="paused" />
            </div>
            <div className={styles.row}>
              <QuotaBadge remaining={0} limit={10} loading />
              <QuotaBadge
                remaining={0}
                limit={10}
                error={messages.ui.quota.error}
              />
              <QuotaBadge remaining={5} limit={10} disabled />
            </div>
          </div>
        </section>

        {/* ProgressBar */}
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>{t.sections.progress}</h2>
          <div className={styles.stack}>
            <ProgressBar
              label={t.samples.progressDailyLabel}
              value={3}
              max={5}
              valueText="3/5"
              tone="accent"
            />
            <ProgressBar
              label={t.samples.progressLevelLabel}
              value={18}
              max={20}
              valueText="18/20"
              tone="success"
            />
            <ProgressBar
              label={t.states.loading}
              value={0}
              max={5}
              loading
            />
            <ProgressBar
              label={t.states.error}
              value={1}
              max={5}
              valueText="1/5"
              error={t.samples.progressError}
            />
            <ProgressBar
              label={t.states.disabled}
              value={2}
              max={5}
              valueText="2/5"
              disabled
            />
          </div>
        </section>

        {/* TextReveal */}
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>{t.sections.textReveal}</h2>
          <p className={styles.cardPrompt}>{t.samples.cardFront}</p>
          <div className={styles.stack}>
            <TextReveal
              text={t.samples.cardTranslation}
              exampleText={t.samples.cardExample}
            />
            <TextReveal
              text={t.samples.cardTranslation}
              exampleText={t.samples.cardExample}
              defaultRevealed
            />
            <TextReveal text="" loading />
            <TextReveal text="" error={t.samples.revealError} />
            <TextReveal text={t.samples.cardTranslation} disabled />
          </div>
        </section>

        {/* AudioPlayer */}
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>{t.sections.audioPlayer}</h2>
          <div className={styles.stack}>
            <AudioPlayer
              src={sampleAudioUrl}
              label={t.samples.cardFront}
              caption={t.samples.audioCaption}
              durationLabel="0:02"
            />
            <AudioPlayer
              src={null}
              label={t.states.loading}
              caption={t.states.loading}
              loading
            />
            <AudioPlayer
              src={sampleAudioUrl}
              label={t.states.error}
              caption={t.states.error}
              error={t.samples.audioError}
            />
            <AudioPlayer
              src={null}
              label={t.states.disabled}
              caption={t.samples.audioDisabled}
              disabled
            />
          </div>
        </section>

        {/* Modal */}
        <section className={`${styles.section} ${styles.sectionWide}`}>
          <h2 className={styles.sectionTitle}>{t.sections.modal}</h2>
          <div className={styles.row}>
            <Button variant="primary" onClick={() => setModalMode("default")}>
              {t.samples.openModal}
            </Button>
            <Button variant="secondary" onClick={() => setModalMode("loading")}>
              {t.samples.openLoadingModal}
            </Button>
            <Button variant="danger" onClick={() => setModalMode("error")}>
              {t.samples.openErrorModal}
            </Button>
          </div>
        </section>
      </div>

      <Modal
        open={modalMode !== "closed"}
        onClose={() => setModalMode("closed")}
        title={t.samples.modalTitle}
        description={t.samples.modalDescription}
        loading={modalMode === "loading"}
        error={modalMode === "error" ? t.samples.modalError : null}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setModalMode("closed")}
              disabled={modalMode === "loading"}
            >
              {t.samples.modalCancel}
            </Button>
            <Button
              variant="danger"
              loading={modalMode === "loading"}
              onClick={() => setModalMode("closed")}
            >
              {t.samples.modalConfirm}
            </Button>
          </>
        }
      />
    </main>
  );
}
