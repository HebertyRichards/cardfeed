"use client";

import { useId, useState } from "react";
import { AlertCircle, CalendarClock } from "lucide-react";
import { useFormatter, useTimeZone, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { formatApiDateTime } from "@/i18n/format";

// BR-011: the pause terms copy is a draft until legal review clears it for selling, hence `termsDraft`.
const TERM_KEYS = [
  "noAccess",
  "accountPanelOnly",
  "minDuration",
  "autoResume",
  "reviewShift",
] as const;

type PauseDialogProps = {
  open: boolean;
  minResumeAt: string | null;
  maxResumeAt: string | null;
  submitting?: boolean;
  error?: string | null;
  disabled?: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
};

export function PauseDialog({
  open,
  submitting = false,
  onOpenChange,
  ...bodyProps
}: PauseDialogProps) {
  const tUi = useTranslations("ui");

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (submitting) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent
        data-testid="pause-dialog"
        closeLabel={tUi("close")}
        showCloseButton={!submitting}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
      >
        <PauseDialogBody
          {...bodyProps}
          submitting={submitting}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

// Lives inside DialogContent so the acceptance resets whenever the dialog unmounts on close.
function PauseDialogBody({
  minResumeAt,
  maxResumeAt,
  submitting,
  error = null,
  disabled = false,
  onCancel,
  onConfirm,
}: Omit<PauseDialogProps, "open" | "onOpenChange"> & {
  onCancel: () => void;
}) {
  const t = useTranslations("account.pauseDialog");
  const format = useFormatter();
  const timeZone = useTimeZone();
  const checkboxId = useId();
  const termsTitleId = useId();
  const [accepted, setAccepted] = useState(false);

  const dates = [
    { key: "min", label: t("minResumeLabel"), iso: minResumeAt },
    { key: "max", label: t("maxResumeLabel"), iso: maxResumeAt },
  ].flatMap((entry) => {
    if (!entry.iso) return [];
    const formatted = formatApiDateTime(format, entry.iso, timeZone);
    return formatted ? [{ ...entry, iso: entry.iso, formatted }] : [];
  });

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("title")}</DialogTitle>
        <DialogDescription>{t("description")}</DialogDescription>
      </DialogHeader>

      <section
        aria-labelledby={termsTitleId}
        className="space-y-2 rounded-xl border border-border bg-background/60 p-4"
      >
        <h3
          id={termsTitleId}
          className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
        >
          {t("termsTitle")}
        </h3>
        <ul className="list-disc space-y-1.5 pl-4 text-sm leading-relaxed text-foreground">
          {TERM_KEYS.map((key) => (
            <li key={key}>{t(`termsDraft.${key}`)}</li>
          ))}
        </ul>
      </section>

      {dates.length > 0 ? (
        <dl className="grid gap-2 sm:grid-cols-2">
          {dates.map((entry) => (
            <div
              key={entry.key}
              className="flex items-start gap-2.5 rounded-lg border border-border bg-card p-3"
            >
              <CalendarClock
                className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <dt className="text-xs text-muted-foreground">{entry.label}</dt>
                <dd>
                  <time
                    dateTime={entry.iso}
                    data-testid={`pause-dialog-${entry.key}-resume-at`}
                    className="font-mono text-sm font-semibold text-foreground tabular-nums"
                  >
                    {entry.formatted}
                  </time>
                </dd>
              </div>
            </div>
          ))}
        </dl>
      ) : null}

      <div className="flex items-start gap-3">
        <Checkbox
          id={checkboxId}
          checked={accepted}
          disabled={disabled || submitting}
          aria-required="true"
          data-testid="pause-accept-terms"
          onCheckedChange={(value) => setAccepted(value === true)}
        />
        <Label htmlFor={checkboxId} className="leading-snug">
          {t("acceptTerms")}
        </Label>
      </div>

      {error ? (
        <div
          role="alert"
          data-testid="pause-dialog-error"
          className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      <DialogFooter>
        <Button
          type="button"
          variant="secondary"
          disabled={submitting}
          onClick={onCancel}
        >
          {t("cancel")}
        </Button>
        <Button
          type="button"
          data-testid="pause-confirm-button"
          loading={submitting}
          disabled={!accepted || disabled || submitting}
          onClick={onConfirm}
        >
          {submitting ? t("submitting") : t("confirm")}
        </Button>
      </DialogFooter>
    </>
  );
}
