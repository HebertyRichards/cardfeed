"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DECK_LIMITS, type DeckOut } from "@/schema/decks";

export type DeckFormValues = {
  language: string;
  title: string;
  description: string | null;
};

const TARGET_LANGUAGES = ["en-US"] as const;

export function DeckFormDialog({
  open,
  mode,
  deck = null,
  defaultLanguage = "en-US",
  submitting = false,
  disabled = false,
  error = null,
  showVerifyEmailLink = false,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  mode: "create" | "edit";
  deck?: DeckOut | null;
  defaultLanguage?: string;
  submitting?: boolean;
  disabled?: boolean;
  error?: string | null;
  showVerifyEmailLink?: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: DeckFormValues) => void;
}) {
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
        data-testid="deck-form-dialog"
        closeLabel={tUi("close")}
        showCloseButton={!submitting}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg"
      >
        <DeckFormBody
          key={deck?.deck_id ?? `${mode}-${defaultLanguage}`}
          mode={mode}
          deck={deck}
          defaultLanguage={defaultLanguage}
          submitting={submitting}
          disabled={disabled}
          error={error}
          showVerifyEmailLink={showVerifyEmailLink}
          onCancel={() => onOpenChange(false)}
          onSubmit={onSubmit}
        />
      </DialogContent>
    </Dialog>
  );
}

function DeckFormBody({
  mode,
  deck,
  defaultLanguage,
  submitting,
  disabled,
  error,
  showVerifyEmailLink,
  onCancel,
  onSubmit,
}: {
  mode: "create" | "edit";
  deck: DeckOut | null;
  defaultLanguage: string;
  submitting: boolean;
  disabled: boolean;
  error: string | null;
  showVerifyEmailLink: boolean;
  onCancel: () => void;
  onSubmit: (values: DeckFormValues) => void;
}) {
  const t = useTranslations("decks.form");
  const tLangs = useTranslations("decks.languages");

  const languageId = useId();
  const titleId = useId();
  const descriptionId = useId();

  const [language, setLanguage] = useState(deck?.language ?? defaultLanguage);
  const [title, setTitle] = useState(deck?.title ?? "");
  const [description, setDescription] = useState(deck?.description ?? "");
  const [localError, setLocalError] = useState<string | null>(null);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();

    if (!trimmedTitle) {
      setLocalError(t("titleRequired"));
      return;
    }
    if (trimmedTitle.length > DECK_LIMITS.title) {
      setLocalError(t("titleTooLong", { max: DECK_LIMITS.title }));
      return;
    }
    if (trimmedDescription.length > DECK_LIMITS.description) {
      setLocalError(t("descriptionTooLong", { max: DECK_LIMITS.description }));
      return;
    }

    setLocalError(null);
    onSubmit({
      language,
      title: trimmedTitle,
      description: trimmedDescription.length > 0 ? trimmedDescription : null,
    });
  }

  const displayError = localError ?? error;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>
          {mode === "create" ? t("createTitle") : t("editTitle")}
        </DialogTitle>
        <DialogDescription>
          {mode === "create" ? t("createDescription") : t("editDescription")}
        </DialogDescription>
      </DialogHeader>

      {mode === "create" ? (
        <div className="space-y-1.5">
          <Label htmlFor={languageId}>{t("languageLabel")}</Label>
          <select
            id={languageId}
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
            disabled={disabled || submitting}
            data-testid="deck-form-language"
            className="h-12 w-full rounded-md border border-input bg-card px-3 text-base text-foreground shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {TARGET_LANGUAGES.map((code) => (
              <option key={code} value={code}>
                {tLangs(code)}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={titleId}>
            {t("titleLabel", { max: DECK_LIMITS.title })}
          </Label>
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {title.length}/{DECK_LIMITS.title}
          </span>
        </div>
        <Input
          id={titleId}
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
            if (localError) setLocalError(null);
          }}
          placeholder={t("titlePlaceholder")}
          maxLength={DECK_LIMITS.title}
          disabled={disabled || submitting}
          data-testid="deck-form-title"
          className="h-12 text-base md:text-base"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={descriptionId}>
            {t("descriptionLabel", { max: DECK_LIMITS.description })}
          </Label>
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {description.length}/{DECK_LIMITS.description}
          </span>
        </div>
        <textarea
          id={descriptionId}
          value={description}
          onChange={(event) => {
            setDescription(event.target.value);
            if (localError) setLocalError(null);
          }}
          placeholder={t("descriptionPlaceholder")}
          maxLength={DECK_LIMITS.description}
          rows={3}
          disabled={disabled || submitting}
          data-testid="deck-form-description"
          className="w-full rounded-md border border-input bg-card px-3 py-2.5 text-base text-foreground shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
        />
      </div>

      {displayError ? (
        <div
          role="alert"
          data-testid="deck-form-error"
          className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <p>{displayError}</p>
            {showVerifyEmailLink ? (
              <Link
                href="/account"
                className="inline-block font-semibold underline underline-offset-4"
              >
                {t("verifyEmailLink")}
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}

      <DialogFooter>
        <Button
          type="button"
          variant="secondary"
          disabled={submitting}
          onClick={onCancel}
          className="min-h-12"
        >
          {t("cancel")}
        </Button>
        <Button
          type="submit"
          loading={submitting}
          disabled={disabled || submitting}
          data-testid="deck-form-submit"
          className="min-h-12"
        >
          {submitting
            ? t("saving")
            : mode === "create"
              ? t("createSubmit")
              : t("saveSubmit")}
        </Button>
      </DialogFooter>
    </form>
  );
}
