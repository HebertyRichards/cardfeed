"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Moon, Sun } from "lucide-react";
import { AudioPlayer } from "@/components/ui/AudioPlayer";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { type CefrLevel, LevelBadge } from "@/components/ui/LevelBadge";
import { Progress } from "@/components/ui/progress";
import { QuotaBadge } from "@/components/ui/QuotaBadge";
import { Skeleton } from "@/components/ui/skeleton";
import { TextReveal } from "@/components/ui/TextReveal";
import type { Messages } from "@/lib/i18n";

const CEFR_LEVELS: readonly CefrLevel[] = ["A1", "A2", "B1", "B2", "C1", "C2"];

const COLOR_SWATCHES = [
  { name: "Background", token: "--background", bgClass: "bg-background" },
  { name: "Card", token: "--card", bgClass: "bg-card" },
  { name: "Secondary", token: "--secondary", bgClass: "bg-secondary" },
  { name: "Primary", token: "--primary", bgClass: "bg-primary" },
  { name: "Success", token: "--success", bgClass: "bg-success" },
  { name: "Warning", token: "--warning", bgClass: "bg-warning" },
  { name: "Destructive", token: "--destructive", bgClass: "bg-destructive" },
  { name: "Story ring", token: "--story-ring", bgClass: "bg-story-ring" },
] as const;

type DialogMode = "closed" | "default" | "loading" | "error";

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
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  writeStr(36, "data");
  view.setUint32(40, numSamples, true);

  for (let i = 0; i < numSamples; i += 1) {
    view.setUint8(44 + i, 128);
  }

  return URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
}

export function DesignPageClient({
  messages: t,
  ui,
}: {
  messages: Messages["design"];
  ui: Messages["ui"];
}) {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [dialogMode, setDialogMode] = useState<DialogMode>("closed");
  const [sampleAudioUrl, setSampleAudioUrl] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(theme);
  }, [theme]);

  useEffect(() => {
    const url = createSilentWavBlobUrl(2);
    // Client-only blob URL for local preview without external audio files.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSampleAudioUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, []);

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-xs sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-primary">
            {t.eyebrow}
          </p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-card-foreground sm:text-3xl">
            {t.title}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {t.subtitle}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          <Button
            type="button"
            variant={theme === "light" ? "default" : "secondary"}
            size="sm"
            onClick={() => setTheme("light")}
          >
            <Sun className="size-4" aria-hidden="true" />
            <span>{t.themeLight}</span>
          </Button>
          <Button
            type="button"
            variant={theme === "dark" ? "default" : "secondary"}
            size="sm"
            onClick={() => setTheme("dark")}
          >
            <Moon className="size-4" aria-hidden="true" />
            <span>{t.themeDark}</span>
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {/* Tokens */}
        <section className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs md:col-span-2">
          <h2 className="text-base font-semibold text-card-foreground">
            {t.sections.tokens}
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {COLOR_SWATCHES.map((swatch) => (
              <div
                key={swatch.token}
                className="flex min-w-0 flex-col gap-1.5 rounded-lg border border-border bg-background/60 p-2.5"
              >
                <div
                  className={`h-10 w-full rounded-md border border-border ${swatch.bgClass}`}
                />
                <span className="text-xs font-semibold text-foreground">
                  {swatch.name}
                </span>
                <span className="truncate font-mono text-[0.7rem] text-muted-foreground">
                  {swatch.token}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Buttons */}
        <section className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs">
          <h2 className="text-base font-semibold text-card-foreground">
            {t.sections.buttons}
          </h2>
          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t.states.default}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button>{t.samples.primaryAction}</Button>
              <Button variant="secondary">{t.samples.secondaryAction}</Button>
              <Button variant="outline">{t.samples.outlineAction}</Button>
              <Button variant="ghost">{t.samples.ghostAction}</Button>
              <Button variant="destructive">{t.samples.dangerAction}</Button>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t.states.loading} · {t.states.disabled}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button loading>{t.samples.loadingAction}</Button>
              <Button variant="secondary" disabled>
                {t.samples.disabledAction}
              </Button>
            </div>
          </div>
        </section>

        {/* Avatars */}
        <section className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs">
          <h2 className="text-base font-semibold text-card-foreground">
            {t.sections.avatars}
          </h2>
          <div className="flex flex-wrap items-center gap-5">
            <div className="flex flex-col items-center gap-1.5">
              <Avatar size="lg" ring="unseen">
                <AvatarFallback>EN</AvatarFallback>
              </Avatar>
              <span className="text-xs text-muted-foreground">
                {t.samples.storyUnseen}
              </span>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <Avatar size="lg" ring="active">
                <AvatarFallback>A1</AvatarFallback>
              </Avatar>
              <span className="text-xs text-muted-foreground">
                {t.samples.storyActive}
              </span>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <Avatar size="lg" ring="seen">
                <AvatarFallback>CF</AvatarFallback>
              </Avatar>
              <span className="text-xs text-muted-foreground">
                {t.samples.storySeen}
              </span>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <Skeleton className="size-14 rounded-full" />
              <span className="text-xs text-muted-foreground">
                {t.states.loading}
              </span>
            </div>
          </div>
        </section>

        {/* Badges, LevelBadge & QuotaBadge */}
        <section className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs md:col-span-2">
          <h2 className="text-base font-semibold text-card-foreground">
            {t.sections.badges}
          </h2>

          <div className="flex flex-wrap gap-2">
            <Badge>{t.samples.badgeNew}</Badge>
            <Badge variant="secondary">{t.samples.badgeReview}</Badge>
            <Badge variant="success">{t.samples.badgeVip}</Badge>
            <Badge variant="warning">{t.samples.badgePaused}</Badge>
            <Badge variant="destructive">{t.states.error}</Badge>
            <Badge variant="outline">en-US</Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {CEFR_LEVELS.map((level) => (
              <LevelBadge
                key={level}
                level={level}
                language="en-US"
                levelPrefix={ui.levelPrefix}
                loadingLabel={ui.loading}
              />
            ))}
            <LevelBadge
              level="A1"
              loading
              levelPrefix={ui.levelPrefix}
              loadingLabel={ui.loading}
            />
            <LevelBadge
              level="A1"
              error={t.samples.levelError}
              levelPrefix={ui.levelPrefix}
              loadingLabel={ui.loading}
            />
            <LevelBadge
              level="B2"
              disabled
              levelPrefix={ui.levelPrefix}
              loadingLabel={ui.loading}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <QuotaBadge
              remaining={8}
              limit={10}
              resetLabel={t.samples.quotaResetDaily}
              labels={ui.quota}
            />
            <QuotaBadge
              remaining={2}
              limit={10}
              tone="low"
              promoCredits={3}
              resetLabel={t.samples.quotaResetWeekly}
              labels={ui.quota}
            />
            <QuotaBadge
              remaining={0}
              limit={10}
              tone="exhausted"
              labels={ui.quota}
            />
            <QuotaBadge
              remaining={0}
              limit={10}
              tone="paused"
              labels={ui.quota}
            />
            <QuotaBadge
              remaining={0}
              limit={10}
              loading
              labels={ui.quota}
            />
            <QuotaBadge
              remaining={0}
              limit={10}
              error={ui.quota.error}
              labels={ui.quota}
            />
            <QuotaBadge
              remaining={5}
              limit={10}
              disabled
              labels={ui.quota}
            />
          </div>
        </section>

        {/* Progress */}
        <section className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs">
          <h2 className="text-base font-semibold text-card-foreground">
            {t.sections.progress}
          </h2>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-foreground">
                  {t.samples.progressDailyLabel}
                </span>
                <span className="font-mono text-muted-foreground">3/5</span>
              </div>
              <Progress value={60} aria-label={t.samples.progressDailyLabel} />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-foreground">
                  {t.samples.progressLevelLabel}
                </span>
                <span className="font-mono text-muted-foreground">18/20</span>
              </div>
              <Progress
                value={90}
                indicatorClassName="bg-success"
                aria-label={t.samples.progressLevelLabel}
              />
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">
                {t.states.loading}
              </span>
              <Skeleton className="h-2.5 w-full rounded-full" />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-danger-text">
                  {t.states.error}
                </span>
                <span className="font-mono text-danger-text">1/5</span>
              </div>
              <Progress
                value={20}
                indicatorClassName="bg-destructive"
                aria-label={t.states.error}
              />
              <p className="text-xs text-danger-text">
                {t.samples.progressError}
              </p>
            </div>

            <div className="space-y-1.5 opacity-50">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-foreground">
                  {t.states.disabled}
                </span>
                <span className="font-mono text-muted-foreground">2/5</span>
              </div>
              <Progress value={40} aria-label={t.states.disabled} />
            </div>
          </div>
        </section>

        {/* TextReveal */}
        <section className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs">
          <h2 className="text-base font-semibold text-card-foreground">
            {t.sections.textReveal}
          </h2>
          <p className="font-display text-lg font-medium text-card-foreground">
            {t.samples.cardFront}
          </p>
          <div className="space-y-3">
            <TextReveal
              text={t.samples.cardTranslation}
              exampleText={t.samples.cardExample}
              showLabel={ui.textReveal.show}
              hideLabel={ui.textReveal.hide}
              loadingLabel={ui.textReveal.loading}
              exampleLabel={ui.textReveal.exampleLabel}
            />
            <TextReveal
              text={t.samples.cardTranslation}
              exampleText={t.samples.cardExample}
              showLabel={ui.textReveal.show}
              hideLabel={ui.textReveal.hide}
              loadingLabel={ui.textReveal.loading}
              exampleLabel={ui.textReveal.exampleLabel}
              defaultRevealed
            />
            <TextReveal
              text=""
              loading
              loadingLabel={ui.textReveal.loading}
            />
            <TextReveal
              text=""
              error={t.samples.revealError}
              showLabel={ui.textReveal.show}
            />
            <TextReveal
              text={t.samples.cardTranslation}
              disabled
              showLabel={ui.textReveal.show}
            />
          </div>
        </section>

        {/* AudioPlayer */}
        <section className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs">
          <h2 className="text-base font-semibold text-card-foreground">
            {t.sections.audioPlayer}
          </h2>
          <div className="space-y-3">
            <AudioPlayer
              src={sampleAudioUrl}
              label={t.samples.cardFront}
              caption={t.samples.audioCaption}
              durationLabel="0:02"
              labels={ui.audio}
            />
            <AudioPlayer
              src={null}
              label={t.states.loading}
              caption={t.states.loading}
              loading
              labels={ui.audio}
            />
            <AudioPlayer
              src={sampleAudioUrl}
              label={t.states.error}
              caption={t.states.error}
              error={t.samples.audioError}
              labels={ui.audio}
            />
            <AudioPlayer
              src={null}
              label={t.states.disabled}
              caption={t.samples.audioDisabled}
              disabled
              labels={ui.audio}
            />
          </div>
        </section>

        {/* Skeletons */}
        <section className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs">
          <h2 className="text-base font-semibold text-card-foreground">
            {t.sections.skeletons}
          </h2>
          <div className="space-y-4 rounded-lg border border-border bg-background/60 p-4">
            <div className="flex items-center gap-3">
              <Skeleton className="size-10 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="h-3 w-20" />
              </div>
            </div>
            <Skeleton className="h-5 w-4/5" />
            <Skeleton className="h-12 w-full rounded-xl" />
          </div>
        </section>

        {/* Dialog */}
        <section className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs md:col-span-2">
          <h2 className="text-base font-semibold text-card-foreground">
            {t.sections.dialog}
          </h2>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => setDialogMode("default")}>
              {t.samples.openDialog}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setDialogMode("loading")}
            >
              {t.samples.openLoadingDialog}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => setDialogMode("error")}
            >
              {t.samples.openErrorDialog}
            </Button>
          </div>
        </section>
      </div>

      <Dialog
        open={dialogMode !== "closed"}
        onOpenChange={(open) => {
          if (!open) setDialogMode("closed");
        }}
      >
        <DialogContent closeLabel={ui.close}>
          <DialogHeader>
            <DialogTitle>{t.samples.dialogTitle}</DialogTitle>
            <DialogDescription>{t.samples.dialogDescription}</DialogDescription>
          </DialogHeader>

          {dialogMode === "error" ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
            >
              <AlertCircle
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <span>{t.samples.dialogError}</span>
            </div>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              disabled={dialogMode === "loading"}
              onClick={() => setDialogMode("closed")}
            >
              {t.samples.dialogCancel}
            </Button>
            <Button
              type="button"
              variant="destructive"
              loading={dialogMode === "loading"}
              onClick={() => setDialogMode("closed")}
            >
              {t.samples.dialogConfirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
