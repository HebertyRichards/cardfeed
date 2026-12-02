"use client";

import { useId, useState } from "react";
import { AlertCircle, Flag } from "lucide-react";
import { useTranslations } from "next-intl";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AdminCardOut } from "@/schema/curriculum";

export type AdminCardEditorValues = {
  front: string;
  back: string;
  example: string;
  example_back: string;
  usage_note: string | null;
  part_of_speech: string | null;
};

export function AdminCardEditorDialog({
  open,
  mode,
  card = null,
  submitting = false,
  disabled = false,
  error = null,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  mode: "create" | "edit";
  card?: AdminCardOut | null;
  submitting?: boolean;
  disabled?: boolean;
  error?: string | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: AdminCardEditorValues) => void;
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
        data-testid="admin-card-editor-dialog"
        closeLabel={tUi("close")}
        showCloseButton={!submitting}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl"
      >
        <AdminCardEditorBody
          key={card?.id ?? mode}
          mode={mode}
          card={card}
          submitting={submitting}
          disabled={disabled}
          error={error}
          onCancel={() => onOpenChange(false)}
          onSubmit={onSubmit}
        />
      </DialogContent>
    </Dialog>
  );
}

function AdminCardEditorBody({
  mode,
  card,
  submitting,
  disabled,
  error,
  onCancel,
  onSubmit,
}: {
  mode: "create" | "edit";
  card: AdminCardOut | null;
  submitting: boolean;
  disabled: boolean;
  error: string | null;
  onCancel: () => void;
  onSubmit: (values: AdminCardEditorValues) => void;
}) {
  const t = useTranslations("admin.content.cardEditor");
  const tFlags = useTranslations("admin.content.flags");

  const frontId = useId();
  const backId = useId();
  const exampleId = useId();
  const exampleBackId = useId();
  const usageNoteId = useId();
  const posId = useId();

  const [front, setFront] = useState(card?.front ?? "");
  const [back, setBack] = useState(card?.back ?? "");
  const [example, setExample] = useState(card?.example ?? "");
  const [exampleBack, setExampleBack] = useState(card?.example_back ?? "");
  const [usageNote, setUsageNote] = useState(card?.usage_note ?? "");
  const [partOfSpeech, setPartOfSpeech] = useState(card?.part_of_speech ?? "");
  const [localError, setLocalError] = useState<string | null>(null);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedFront = front.trim();
    const trimmedBack = back.trim();
    const trimmedExample = example.trim();
    const trimmedExampleBack = exampleBack.trim();
    const trimmedUsageNote = usageNote.trim();
    const trimmedPos = partOfSpeech.trim();

    if (
      !trimmedFront ||
      !trimmedBack ||
      !trimmedExample ||
      !trimmedExampleBack
    ) {
      setLocalError(t("requiredFieldsError"));
      return;
    }

    setLocalError(null);
    onSubmit({
      front: trimmedFront,
      back: trimmedBack,
      example: trimmedExample,
      example_back: trimmedExampleBack,
      usage_note: trimmedUsageNote ? trimmedUsageNote : null,
      part_of_speech: trimmedPos ? trimmedPos : null,
    });
  }

  const displayError = localError ?? error;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <DialogHeader>
        <DialogTitle>
          {mode === "create" ? t("createTitle") : t("editTitle")}
        </DialogTitle>
        <DialogDescription>
          {mode === "create" ? t("createDescription") : t("editDescription")}
        </DialogDescription>
      </DialogHeader>

      {card?.flag ? (
        <div className="flex flex-wrap items-start gap-2 rounded-lg border border-warning/40 bg-warning-soft px-3.5 py-2.5 text-sm text-warning-text">
          <Flag className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div className="min-w-0 space-y-0.5">
            <Badge variant="warning">{tFlags(card.flag)}</Badge>
            {card.flag_note ? <p className="text-xs">{card.flag_note}</p> : null}
          </div>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={frontId}>{t("frontLabel")}</Label>
          <Input
            id={frontId}
            value={front}
            onChange={(event) => setFront(event.target.value)}
            maxLength={200}
            required
            disabled={disabled || submitting}
            className="h-12 text-base md:text-base"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={backId}>{t("backLabel")}</Label>
          <Input
            id={backId}
            value={back}
            onChange={(event) => setBack(event.target.value)}
            maxLength={200}
            required
            disabled={disabled || submitting}
            className="h-12 text-base md:text-base"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={exampleId}>{t("exampleLabel")}</Label>
        <textarea
          id={exampleId}
          value={example}
          onChange={(event) => setExample(event.target.value)}
          maxLength={500}
          rows={2}
          required
          disabled={disabled || submitting}
          className="w-full rounded-md border border-input bg-card px-3 py-2.5 text-base text-foreground shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={exampleBackId}>{t("exampleBackLabel")}</Label>
        <textarea
          id={exampleBackId}
          value={exampleBack}
          onChange={(event) => setExampleBack(event.target.value)}
          maxLength={500}
          rows={2}
          required
          disabled={disabled || submitting}
          className="w-full rounded-md border border-input bg-card px-3 py-2.5 text-base text-foreground shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={posId}>{t("partOfSpeechLabel")}</Label>
          <Input
            id={posId}
            value={partOfSpeech}
            onChange={(event) => setPartOfSpeech(event.target.value)}
            maxLength={32}
            disabled={disabled || submitting}
            className="h-12 text-base md:text-base"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={usageNoteId}>{t("usageNoteLabel")}</Label>
          <Input
            id={usageNoteId}
            value={usageNote}
            onChange={(event) => setUsageNote(event.target.value)}
            maxLength={300}
            disabled={disabled || submitting}
            className="h-12 text-base md:text-base"
          />
        </div>
      </div>

      {displayError ? (
        <div
          role="alert"
          data-testid="admin-card-editor-error"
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
          loading={submitting}
          disabled={disabled || submitting}
          className="min-h-12"
        >
          {submitting ? t("saving") : t("save")}
        </Button>
      </DialogFooter>
    </form>
  );
}
