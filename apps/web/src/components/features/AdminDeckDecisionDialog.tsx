"use client";

import { useId, useState } from "react";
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
import type { AdminCardEditIn, AdminQueueItemOut } from "@/schema/admin";
import {
  DECK_LIMITS,
  MODERATION_CATEGORIES,
  ModerationCategorySchema,
  type ModerationCategory,
} from "@/schema/decks";

export type AdminDeckDecisionMode = "approve" | "editApprove" | "block";

export type AdminDeckDecisionSubmit = {
  approve: boolean;
  reason: string;
  category?: ModerationCategory;
  edit?: AdminCardEditIn;
};

export function AdminDeckDecisionDialog({
  open,
  item = null,
  mode = "approve",
  submitting = false,
  disabled = false,
  error = null,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  item?: AdminQueueItemOut | null;
  mode?: AdminDeckDecisionMode;
  submitting?: boolean;
  disabled?: boolean;
  error?: string | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (payload: AdminDeckDecisionSubmit) => void;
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
        data-testid="admin-deck-decision-dialog"
        closeLabel={tUi("close")}
        showCloseButton={!submitting}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl"
      >
        {item ? (
          <AdminDeckDecisionBody
            key={`${item.id}-${item.version}-${mode}`}
            item={item}
            mode={mode}
            submitting={submitting}
            disabled={disabled}
            error={error}
            onCancel={() => onOpenChange(false)}
            onSubmit={onSubmit}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function AdminDeckDecisionBody({
  item,
  mode,
  submitting,
  disabled,
  error,
  onCancel,
  onSubmit,
}: {
  item: AdminQueueItemOut;
  mode: AdminDeckDecisionMode;
  submitting: boolean;
  disabled: boolean;
  error: string | null;
  onCancel: () => void;
  onSubmit: (payload: AdminDeckDecisionSubmit) => void;
}) {
  const t = useTranslations("admin.queue.dialog");
  const tCategories = useTranslations("decks.categories");

  const frontId = useId();
  const backId = useId();
  const exampleId = useId();
  const exampleBackId = useId();
  const usageNoteId = useId();
  const categoryId = useId();
  const reasonId = useId();

  const initialCategory = (() => {
    const parsed = ModerationCategorySchema.safeParse(item.block_category);
    return parsed.success ? parsed.data : "other";
  })();

  const [front, setFront] = useState(item.front ?? "");
  const [back, setBack] = useState(item.back ?? "");
  const [example, setExample] = useState(item.example ?? "");
  const [exampleBack, setExampleBack] = useState(item.example_back ?? "");
  const [usageNote, setUsageNote] = useState(item.usage_note ?? "");
  const [category, setCategory] = useState<ModerationCategory>(initialCategory);
  const [reason, setReason] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const isCard = item.kind === "card";
  const isEditMode = isCard && mode === "editApprove";
  const isBlockMode = mode === "block";

  const title = isEditMode
    ? t("editApproveTitle")
    : isBlockMode
      ? isCard
        ? t("blockCardTitle")
        : t("blockDeckTitle")
      : isCard
        ? t("approveCardTitle")
        : t("approveDeckTitle");

  const description = isEditMode
    ? t("editApproveDescription")
    : isBlockMode
      ? isCard
        ? t("blockCardDescription")
        : t("blockDeckDescription")
      : isCard
        ? t("approveCardDescription")
        : t("approveDeckDescription");

  const submitLabel = isEditMode
    ? t("confirmEditApprove")
    : isBlockMode
      ? t("confirmBlock")
      : t("confirmApprove");

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedReason = reason.trim();
    if (trimmedReason.length < 1 || trimmedReason.length > 500) {
      setLocalError(t("reasonRequired"));
      return;
    }

    if (isEditMode) {
      const trimmedFront = front.trim();
      const trimmedBack = back.trim();
      const trimmedExample = example.trim();
      const trimmedExampleBack = exampleBack.trim();
      const trimmedUsageNote = usageNote.trim();

      if (
        !trimmedFront ||
        !trimmedBack ||
        !trimmedExample ||
        !trimmedExampleBack
      ) {
        setLocalError(t("cardFieldsRequired"));
        return;
      }

      setLocalError(null);
      onSubmit({
        approve: true,
        reason: trimmedReason,
        edit: {
          front: trimmedFront,
          back: trimmedBack,
          example: trimmedExample,
          example_back: trimmedExampleBack,
          usage_note: trimmedUsageNote.length > 0 ? trimmedUsageNote : null,
        },
      });
      return;
    }

    setLocalError(null);
    if (isBlockMode) {
      onSubmit({
        approve: false,
        category,
        reason: trimmedReason,
      });
      return;
    }

    onSubmit({
      approve: true,
      reason: trimmedReason,
    });
  }

  const displayError = localError ?? error;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>

      {isEditMode ? (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={frontId}>
                {t("frontLabel", { max: DECK_LIMITS.front })}
              </Label>
              <Input
                id={frontId}
                value={front}
                onChange={(event) => {
                  setFront(event.target.value);
                  if (localError) setLocalError(null);
                }}
                maxLength={DECK_LIMITS.front}
                disabled={disabled || submitting}
                data-testid="admin-decision-front"
                className="h-12 text-base md:text-base"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={backId}>
                {t("backLabel", { max: DECK_LIMITS.back })}
              </Label>
              <Input
                id={backId}
                value={back}
                onChange={(event) => {
                  setBack(event.target.value);
                  if (localError) setLocalError(null);
                }}
                maxLength={DECK_LIMITS.back}
                disabled={disabled || submitting}
                data-testid="admin-decision-back"
                className="h-12 text-base md:text-base"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={exampleId}>
              {t("exampleLabel", { max: DECK_LIMITS.example })}
            </Label>
            <textarea
              id={exampleId}
              value={example}
              onChange={(event) => {
                setExample(event.target.value);
                if (localError) setLocalError(null);
              }}
              maxLength={DECK_LIMITS.example}
              rows={2}
              disabled={disabled || submitting}
              data-testid="admin-decision-example"
              className="w-full rounded-md border border-input bg-card px-3 py-2.5 text-base text-foreground shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={exampleBackId}>
              {t("exampleBackLabel", { max: DECK_LIMITS.exampleBack })}
            </Label>
            <textarea
              id={exampleBackId}
              value={exampleBack}
              onChange={(event) => {
                setExampleBack(event.target.value);
                if (localError) setLocalError(null);
              }}
              maxLength={DECK_LIMITS.exampleBack}
              rows={2}
              disabled={disabled || submitting}
              data-testid="admin-decision-example-back"
              className="w-full rounded-md border border-input bg-card px-3 py-2.5 text-base text-foreground shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={usageNoteId}>
              {t("usageNoteLabel", { max: DECK_LIMITS.usageNote })}
            </Label>
            <Input
              id={usageNoteId}
              value={usageNote}
              onChange={(event) => setUsageNote(event.target.value)}
              maxLength={DECK_LIMITS.usageNote}
              disabled={disabled || submitting}
              data-testid="admin-decision-usage-note"
              className="h-12 text-base md:text-base"
            />
          </div>
        </div>
      ) : null}

      {isBlockMode ? (
        <div className="space-y-1.5">
          <Label htmlFor={categoryId}>{t("categoryLabel")}</Label>
          <select
            id={categoryId}
            value={category}
            onChange={(event) =>
              setCategory(event.target.value as ModerationCategory)
            }
            disabled={disabled || submitting}
            data-testid="admin-decision-category"
            className="h-12 w-full rounded-md border border-input bg-card px-3 text-base text-foreground shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {MODERATION_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {tCategories(cat)}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor={reasonId}>{t("reasonLabel")}</Label>
        <textarea
          id={reasonId}
          value={reason}
          onChange={(event) => {
            setReason(event.target.value);
            if (localError) setLocalError(null);
          }}
          placeholder={t("reasonPlaceholder")}
          rows={3}
          maxLength={500}
          disabled={disabled || submitting}
          data-testid="admin-decision-reason"
          className="w-full rounded-md border border-input bg-card px-3 py-2.5 text-base text-foreground shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
        />
      </div>

      {displayError ? (
        <div
          role="alert"
          data-testid="admin-decision-error"
          className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{displayError}</span>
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
          variant={isBlockMode ? "destructive" : "default"}
          loading={submitting}
          disabled={disabled || submitting}
          data-testid="admin-decision-submit"
          className="min-h-12"
        >
          {submitting ? t("submitting") : submitLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}
