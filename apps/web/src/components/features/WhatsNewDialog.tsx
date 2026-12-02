"use client";

import { AlertCircle, Megaphone, RefreshCw } from "lucide-react";
import { useFormatter, useTimeZone, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { formatApiDateTime } from "@/i18n/format";
import { cn } from "@/lib/utils";
import type { PublicChangelogEntry } from "@/schema/changelog";

export function WhatsNewDialog({
  open,
  entries,
  hasUnread = false,
  loading = false,
  error = null,
  disabled = false,
  onOpenChange,
  onRetry,
  className,
}: {
  open: boolean;
  entries: readonly PublicChangelogEntry[];
  hasUnread?: boolean;
  loading?: boolean;
  error?: string | null;
  disabled?: boolean;
  onOpenChange: (open: boolean) => void;
  onRetry?: () => void;
  className?: string;
}) {
  const t = useTranslations("whatsNew");
  const tUi = useTranslations("ui");
  const format = useFormatter();
  const timeZone = useTimeZone();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          data-testid="whats-new-button"
          aria-label={hasUnread ? t("unreadAria") : t("buttonLabel")}
          className={cn(
            "relative inline-flex min-h-12 min-w-12 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 sm:px-3",
            className,
          )}
        >
          <Megaphone className="size-4 shrink-0" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">{t("buttonLabel")}</span>
          {hasUnread ? (
            <span
              data-testid="whats-new-dot"
              aria-hidden="true"
              className="absolute top-2.5 right-2.5 size-2 rounded-full bg-primary ring-2 ring-background sm:static sm:ring-0"
            />
          ) : null}
        </button>
      </DialogTrigger>

      <DialogContent
        data-testid="whats-new-dialog"
        closeLabel={tUi("close")}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>

        {loading ? (
          <div
            aria-label={t("loading")}
            aria-busy="true"
            className="space-y-3 py-2"
          >
            <Skeleton className="h-24 w-full rounded-lg" />
            <Skeleton className="h-24 w-full rounded-lg" />
          </div>
        ) : error ? (
          <div
            role="alert"
            className="rounded-lg border border-destructive/40 bg-danger-soft p-4 text-sm text-danger-text"
          >
            <div className="flex items-start gap-2">
              <AlertCircle
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <div>
                <p className="font-medium">{t("errorTitle")}</p>
                <p className="mt-0.5">{error}</p>
              </div>
            </div>
            {onRetry ? (
              <Button
                type="button"
                variant="outline"
                onClick={onRetry}
                className="mt-3 min-h-12"
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                <span>{t("retry")}</span>
              </Button>
            ) : null}
          </div>
        ) : entries.length === 0 ? (
          <div className="rounded-lg border border-border bg-secondary/40 p-5 text-center">
            <p className="text-sm font-semibold text-foreground">
              {t("emptyTitle")}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("emptyDescription")}
            </p>
          </div>
        ) : (
          <ul className="space-y-3" data-testid="whats-new-list">
            {entries.map((entry) => {
              const formattedDate = formatApiDateTime(
                format,
                entry.published_at,
                timeZone,
              );
              return (
                <li
                  key={entry.id}
                  data-testid={`whats-new-entry-${entry.id}`}
                  className="rounded-xl border border-border bg-background/60 p-4"
                >
                  {formattedDate ? (
                    <time
                      dateTime={entry.published_at}
                      className="font-mono text-xs text-muted-foreground"
                    >
                      {formattedDate}
                    </time>
                  ) : null}
                  <h3 className="mt-1 text-base font-semibold text-foreground break-words">
                    {entry.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground whitespace-pre-wrap break-words">
                    {entry.body}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
