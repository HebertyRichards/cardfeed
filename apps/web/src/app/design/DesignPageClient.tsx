"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Moon, Sun } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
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
import { LevelBadge } from "@/components/ui/LevelBadge";
import { Progress } from "@/components/ui/progress";
import { QuotaBadge } from "@/components/ui/QuotaBadge";
import { Skeleton } from "@/components/ui/skeleton";
import { TextReveal } from "@/components/ui/TextReveal";
import { LevelSchema } from "@/schema/curriculum";

const CEFR_LEVELS = LevelSchema.options;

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

export function DesignPageClient() {
  const format = useFormatter();
  const t = useTranslations("design");
  const tSections = useTranslations("design.sections");
  const tStates = useTranslations("design.states");
  const tSamples = useTranslations("design.samples");
  const tUi = useTranslations("ui");
  const tQuota = useTranslations("ui.quota");
  const tReveal = useTranslations("ui.textReveal");
  const tAudio = useTranslations("ui.audio");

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

  const quotaLabels = {
    label: tQuota("label"),
    loading: tQuota("loading"),
    paused: tQuota("paused"),
    exhausted: tQuota("exhausted"),
    promoPrefix: tQuota("promoPrefix"),
  };

  const audioLabels = {
    play: tAudio("play"),
    pause: tAudio("pause"),
    loading: tAudio("loading"),
    unavailable: tAudio("unavailable"),
    playbackError: tAudio("playbackError"),
    progress: tAudio("progress"),
  };

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-xs sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-primary">
            {t("eyebrow")}
          </p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-card-foreground sm:text-3xl">
            {t("title")}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {t("subtitle")}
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
            <span>{t("themeLight")}</span>
          </Button>
          <Button
            type="button"
            variant={theme === "dark" ? "default" : "secondary"}
            size="sm"
            onClick={() => setTheme("dark")}
          >
            <Moon className="size-4" aria-hidden="true" />
            <span>{t("themeDark")}</span>
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <section className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs md:col-span-2">
          <h2 className="text-base font-semibold text-card-foreground">
            {tSections("tokens")}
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

        <section className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs">
          <h2 className="text-base font-semibold text-card-foreground">
            {tSections("buttons")}
          </h2>
          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {tStates("default")}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button>{tSamples("primaryAction")}</Button>
              <Button variant="secondary">{tSamples("secondaryAction")}</Button>
              <Button variant="outline">{tSamples("outlineAction")}</Button>
              <Button variant="ghost">{tSamples("ghostAction")}</Button>
              <Button variant="destructive">{tSamples("dangerAction")}</Button>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {tStates("loading")} · {tStates("disabled")}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button loading>{tSamples("loadingAction")}</Button>
              <Button variant="secondary" disabled>
                {tSamples("disabledAction")}
              </Button>
            </div>
          </div>
        </section>

        <section className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs">
          <h2 className="text-base font-semibold text-card-foreground">
            {tSections("avatars")}
          </h2>
          <div className="flex flex-wrap items-center gap-5">
            <div className="flex flex-col items-center gap-1.5">
              <Avatar size="lg" ring="unseen">
                <AvatarFallback>EN</AvatarFallback>
              </Avatar>
              <span className="text-xs text-muted-foreground">
                {tSamples("storyUnseen")}
              </span>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <Avatar size="lg" ring="active">
                <AvatarFallback>A1</AvatarFallback>
              </Avatar>
              <span className="text-xs text-muted-foreground">
                {tSamples("storyActive")}
              </span>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <Avatar size="lg" ring="seen">
                <AvatarFallback>CF</AvatarFallback>
              </Avatar>
              <span className="text-xs text-muted-foreground">
                {tSamples("storySeen")}
              </span>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <Skeleton className="size-14 rounded-full" />
              <span className="text-xs text-muted-foreground">
                {tStates("loading")}
              </span>
            </div>
          </div>
        </section>

        <section className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs md:col-span-2">
          <h2 className="text-base font-semibold text-card-foreground">
            {tSections("badges")}
          </h2>

          <div className="flex flex-wrap gap-2">
            <Badge>{tSamples("badgeNew")}</Badge>
            <Badge variant="secondary">{tSamples("badgeReview")}</Badge>
            <Badge variant="success">{tSamples("badgeVip")}</Badge>
            <Badge variant="warning">{tSamples("badgePaused")}</Badge>
            <Badge variant="destructive">{tStates("error")}</Badge>
            <Badge variant="outline">en-US</Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {CEFR_LEVELS.map((level) => (
              <LevelBadge
                key={level}
                level={level}
                language="en-US"
                levelPrefix={tUi("levelPrefix")}
                loadingLabel={tUi("loading")}
              />
            ))}
            <LevelBadge
              level="A1"
              loading
              levelPrefix={tUi("levelPrefix")}
              loadingLabel={tUi("loading")}
            />
            <LevelBadge
              level="A1"
              error={tSamples("levelError")}
              levelPrefix={tUi("levelPrefix")}
              loadingLabel={tUi("loading")}
            />
            <LevelBadge
              level="B2"
              disabled
              levelPrefix={tUi("levelPrefix")}
              loadingLabel={tUi("loading")}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <QuotaBadge
              remaining={8}
              limit={10}
              resetLabel={tSamples("quotaResetDaily")}
              labels={quotaLabels}
            />
            <QuotaBadge
              remaining={2}
              limit={10}
              tone="low"
              promoCredits={3}
              resetLabel={tSamples("quotaResetWeekly")}
              labels={quotaLabels}
            />
            <QuotaBadge
              remaining={0}
              limit={10}
              tone="exhausted"
              labels={quotaLabels}
            />
            <QuotaBadge
              remaining={0}
              limit={10}
              tone="paused"
              labels={quotaLabels}
            />
            <QuotaBadge
              remaining={0}
              limit={10}
              loading
              labels={quotaLabels}
            />
            <QuotaBadge
              remaining={0}
              limit={10}
              error={tQuota("error")}
              labels={quotaLabels}
            />
            <QuotaBadge
              remaining={5}
              limit={10}
              disabled
              labels={quotaLabels}
            />
          </div>
        </section>

        <section className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs">
          <h2 className="text-base font-semibold text-card-foreground">
            {tSections("progress")}
          </h2>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-foreground">
                  {tSamples("progressDailyLabel")}
                </span>
                <span className="font-mono text-muted-foreground">
                  {format.number(3)}/{format.number(5)}
                </span>
              </div>
              <Progress
                value={60}
                aria-label={tSamples("progressDailyLabel")}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-foreground">
                  {tSamples("progressLevelLabel")}
                </span>
                <span className="font-mono text-muted-foreground">
                  {format.number(18)}/{format.number(20)}
                </span>
              </div>
              <Progress
                value={90}
                indicatorClassName="bg-success"
                aria-label={tSamples("progressLevelLabel")}
              />
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">
                {tStates("loading")}
              </span>
              <Skeleton className="h-2.5 w-full rounded-full" />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-danger-text">
                  {tStates("error")}
                </span>
                <span className="font-mono text-danger-text">
                  {format.number(1)}/{format.number(5)}
                </span>
              </div>
              <Progress
                value={20}
                indicatorClassName="bg-destructive"
                aria-label={tStates("error")}
              />
              <p className="text-xs text-danger-text">
                {tSamples("progressError")}
              </p>
            </div>

            <div className="space-y-1.5 opacity-50">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-foreground">
                  {tStates("disabled")}
                </span>
                <span className="font-mono text-muted-foreground">
                  {format.number(2)}/{format.number(5)}
                </span>
              </div>
              <Progress value={40} aria-label={tStates("disabled")} />
            </div>
          </div>
        </section>

        <section className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs">
          <h2 className="text-base font-semibold text-card-foreground">
            {tSections("textReveal")}
          </h2>
          <p className="font-display text-lg font-medium text-card-foreground">
            {tSamples("cardFront")}
          </p>
          <div className="space-y-3">
            <TextReveal
              text={tSamples("cardTranslation")}
              exampleText={tSamples("cardExample")}
              showLabel={tReveal("show")}
              hideLabel={tReveal("hide")}
              loadingLabel={tReveal("loading")}
              exampleLabel={tReveal("exampleLabel")}
            />
            <TextReveal
              text={tSamples("cardTranslation")}
              exampleText={tSamples("cardExample")}
              showLabel={tReveal("show")}
              hideLabel={tReveal("hide")}
              loadingLabel={tReveal("loading")}
              exampleLabel={tReveal("exampleLabel")}
              defaultRevealed
            />
            <TextReveal text="" loading loadingLabel={tReveal("loading")} />
            <TextReveal
              text=""
              error={tSamples("revealError")}
              showLabel={tReveal("show")}
            />
            <TextReveal
              text={tSamples("cardTranslation")}
              disabled
              showLabel={tReveal("show")}
            />
          </div>
        </section>

        <section className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs">
          <h2 className="text-base font-semibold text-card-foreground">
            {tSections("audioPlayer")}
          </h2>
          <div className="space-y-3">
            <AudioPlayer
              src={sampleAudioUrl}
              label={tSamples("cardFront")}
              caption={tSamples("audioCaption")}
              durationLabel="0:02"
              labels={audioLabels}
            />
            <AudioPlayer
              src={null}
              label={tStates("loading")}
              caption={tStates("loading")}
              loading
              labels={audioLabels}
            />
            <AudioPlayer
              src={sampleAudioUrl}
              label={tStates("error")}
              caption={tStates("error")}
              error={tSamples("audioError")}
              labels={audioLabels}
            />
            <AudioPlayer
              src={null}
              label={tStates("disabled")}
              caption={tSamples("audioDisabled")}
              disabled
              labels={audioLabels}
            />
          </div>
        </section>

        <section className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs">
          <h2 className="text-base font-semibold text-card-foreground">
            {tSections("skeletons")}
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

        <section className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs md:col-span-2">
          <h2 className="text-base font-semibold text-card-foreground">
            {tSections("dialog")}
          </h2>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => setDialogMode("default")}>
              {tSamples("openDialog")}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setDialogMode("loading")}
            >
              {tSamples("openLoadingDialog")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => setDialogMode("error")}
            >
              {tSamples("openErrorDialog")}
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
        <DialogContent closeLabel={tUi("close")}>
          <DialogHeader>
            <DialogTitle>{tSamples("dialogTitle")}</DialogTitle>
            <DialogDescription>
              {tSamples("dialogDescription")}
            </DialogDescription>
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
              <span>{tSamples("dialogError")}</span>
            </div>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              disabled={dialogMode === "loading"}
              onClick={() => setDialogMode("closed")}
            >
              {tSamples("dialogCancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              loading={dialogMode === "loading"}
              onClick={() => setDialogMode("closed")}
            >
              {tSamples("dialogConfirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
