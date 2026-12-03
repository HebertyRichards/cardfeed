"use client";

import { useId } from "react";
import { AlertCircle, CheckCircle2, Loader2, Square, Volume2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  CEFR_LEVELS,
  type LanguageOut,
  type Level,
} from "@/schema/curriculum";

export function AdminCatalogAudioPanel({
  languages,
  language,
  batchLanguage = null,
  level,
  running = false,
  stopping = false,
  totalFilled = 0,
  remaining = null,
  completed = false,
  stoppedByUser = false,
  stalled = false,
  error = null,
  disabled = false,
  onLanguageChange,
  onLevelChange,
  onStart,
  onStop,
}: {
  languages: readonly LanguageOut[];
  language: string;
  batchLanguage?: string | null;
  level: Level;
  running?: boolean;
  stopping?: boolean;
  totalFilled?: number;
  remaining?: number | null;
  completed?: boolean;
  stoppedByUser?: boolean;
  stalled?: boolean;
  error?: string | null;
  disabled?: boolean;
  onLanguageChange: (language: string) => void;
  onLevelChange: (level: Level) => void;
  onStart: () => void;
  onStop: () => void;
}) {
  const t = useTranslations("admin.content.catalogAudio");
  const format = useFormatter();

  const languageId = useId();
  const levelId = useId();

  const selectLanguage =
    (running || completed) && batchLanguage ? batchLanguage : language;
  const statusLanguage = batchLanguage ?? language;
  const hasSelectedOption =
    selectLanguage !== "" &&
    languages.some((lang) => lang.code === selectLanguage);

  const showProgress =
    running || remaining !== null || completed || stoppedByUser || stalled;

  const progressText =
    completed && totalFilled === 0 && remaining === 0
      ? t("alreadyComplete", { language: statusLanguage })
      : completed
        ? t("doneSummary", {
            language: statusLanguage,
            filled: format.number(totalFilled),
          })
        : stalled && !running && remaining !== null
          ? t("stalledSummary", {
              language: statusLanguage,
              filled: format.number(totalFilled),
              remaining: format.number(remaining),
            })
          : stoppedByUser && !running && remaining !== null
            ? t("stoppedSummary", {
                language: statusLanguage,
                filled: format.number(totalFilled),
                remaining: format.number(remaining),
              })
            : remaining !== null
              ? t("progressSummary", {
                  language: statusLanguage,
                  filled: format.number(totalFilled),
                  remaining: format.number(remaining),
                })
              : t("running", { language: statusLanguage });

  return (
    <section
      data-testid="admin-catalog-audio-panel"
      className="rounded-xl border border-border bg-card p-5 shadow-xs"
    >
      <h2 className="text-lg font-semibold text-foreground">{t("title")}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{t("description")}</p>

      <div className="mt-4 space-y-3.5">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor={languageId}>{t("languageLabel")}</Label>
            <select
              id={languageId}
              value={selectLanguage}
              disabled={disabled || running || languages.length === 0}
              data-testid="catalog-audio-language-select"
              onChange={(event) => onLanguageChange(event.target.value)}
              className="h-12 w-full rounded-md border border-input bg-card px-3 text-base text-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {languages.length === 0 && !selectLanguage ? (
                <option value="">—</option>
              ) : (
                <>
                  {!hasSelectedOption && selectLanguage ? (
                    <option value={selectLanguage}>{selectLanguage}</option>
                  ) : null}
                  {languages.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.code} — {lang.name}
                    </option>
                  ))}
                </>
              )}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={levelId}>{t("levelLabel")}</Label>
            <select
              id={levelId}
              value={level}
              disabled={disabled || running}
              data-testid="catalog-audio-level-select"
              onChange={(event) => onLevelChange(event.target.value as Level)}
              className="h-12 w-full rounded-md border border-input bg-card px-3 text-base text-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {CEFR_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>
        </div>

        {showProgress ? (
          <div
            role="status"
            aria-live="polite"
            data-testid="catalog-audio-status"
            className="flex items-center gap-2 rounded-lg border border-border bg-secondary/40 px-3.5 py-2.5 text-sm text-foreground"
          >
            {running ? (
              <Loader2
                className="size-4 shrink-0 animate-spin text-primary"
                aria-hidden="true"
              />
            ) : completed ? (
              <CheckCircle2
                className="size-4 shrink-0 text-success-text"
                aria-hidden="true"
              />
            ) : stalled ? (
              <AlertCircle
                className="size-4 shrink-0 text-warning-text"
                aria-hidden="true"
              />
            ) : null}
            <span>{progressText}</span>
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            data-testid="catalog-audio-error"
            className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
          >
            <AlertCircle
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {!running ? (
            <Button
              type="button"
              disabled={disabled || languages.length === 0}
              data-testid="catalog-audio-start-button"
              onClick={onStart}
              className="min-h-12 w-full sm:w-auto"
            >
              <Volume2 className="size-4" aria-hidden="true" />
              <span>{stalled || stoppedByUser ? t("resume") : t("start")}</span>
            </Button>
          ) : (
            <Button
              type="button"
              variant="destructive"
              disabled={stopping}
              data-testid="catalog-audio-stop-button"
              onClick={onStop}
              className="min-h-12 w-full sm:w-auto"
            >
              <Square className="size-4" aria-hidden="true" />
              <span>{stopping ? t("stopping") : t("stop")}</span>
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
