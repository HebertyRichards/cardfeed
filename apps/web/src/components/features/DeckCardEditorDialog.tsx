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
import { cn } from "@/lib/utils";
import {
  DECK_LIMITS,
  DECK_REGISTERS,
  VarietySchema,
  type DeckCardOut,
  type DeckRegister,
} from "@/schema/decks";

export type DeckCardFormValues = {
  front: string;
  back: string;
  example: string;
  example_back: string;
  usage_note: string | null;
  register: DeckRegister;
  variety: string;
};

const VARIETY_PRESETS: Record<string, readonly string[]> = {
  "en-US": ["en-US", "en-GB", "en-AU", "en-CA"],
};

export function DeckCardEditorDialog({
  open,
  mode,
  card = null,
  deckLanguage = "en-US",
  submitting = false,
  disabled = false,
  error = null,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  mode: "create" | "edit";
  card?: DeckCardOut | null;
  deckLanguage?: string;
  submitting?: boolean;
  disabled?: boolean;
  error?: string | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: DeckCardFormValues) => void;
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
        data-testid="deck-card-editor-dialog"
        closeLabel={tUi("close")}
        showCloseButton={!submitting}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl"
      >
        <DeckCardEditorBody
          key={card?.card_id ?? mode}
          mode={mode}
          card={card}
          deckLanguage={deckLanguage}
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

function DeckCardEditorBody({
  mode,
  card,
  deckLanguage,
  submitting,
  disabled,
  error,
  onCancel,
  onSubmit,
}: {
  mode: "create" | "edit";
  card: DeckCardOut | null;
  deckLanguage: string;
  submitting: boolean;
  disabled: boolean;
  error: string | null;
  onCancel: () => void;
  onSubmit: (values: DeckCardFormValues) => void;
}) {
  const t = useTranslations("decks.cardForm");
  const tRegisters = useTranslations("decks.registers");

  const frontId = useId();
  const backId = useId();
  const exampleId = useId();
  const exampleBackId = useId();
  const usageNoteId = useId();
  const registerId = useId();
  const varietyId = useId();

  const [front, setFront] = useState(card?.front ?? "");
  const [back, setBack] = useState(card?.back ?? "");
  const [example, setExample] = useState(card?.example ?? "");
  const [exampleBack, setExampleBack] = useState(card?.example_back ?? "");
  const [usageNote, setUsageNote] = useState(card?.usage_note ?? "");
  // Start blank on create so the author explicitly declares register and variety (BR-017).
  const [register, setRegister] = useState<DeckRegister | "">(
    card?.register ?? "",
  );
  const [variety, setVariety] = useState(card?.variety ?? "");
  const [localError, setLocalError] = useState<string | null>(null);

  const presets = VARIETY_PRESETS[deckLanguage] ?? [deckLanguage];

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedFront = front.trim();
    const trimmedBack = back.trim();
    const trimmedExample = example.trim();
    const trimmedExampleBack = exampleBack.trim();
    const trimmedUsageNote = usageNote.trim();
    const trimmedVariety = variety.trim();

    if (
      !trimmedFront ||
      !trimmedBack ||
      !trimmedExample ||
      !trimmedExampleBack
    ) {
      setLocalError(t("requiredFieldsError"));
      return;
    }

    if (!register) {
      setLocalError(t("registerRequiredError"));
      return;
    }

    const parsedVariety = VarietySchema.safeParse(trimmedVariety);
    if (!parsedVariety.success) {
      setLocalError(t("varietyRequiredError"));
      return;
    }

    setLocalError(null);
    onSubmit({
      front: trimmedFront,
      back: trimmedBack,
      example: trimmedExample,
      example_back: trimmedExampleBack,
      usage_note: trimmedUsageNote.length > 0 ? trimmedUsageNote : null,
      register,
      variety: parsedVariety.data,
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

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor={frontId}>
              {t("frontLabel", { max: DECK_LIMITS.front })}
            </Label>
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              {front.length}/{DECK_LIMITS.front}
            </span>
          </div>
          <Input
            id={frontId}
            value={front}
            onChange={(event) => {
              setFront(event.target.value);
              if (localError) setLocalError(null);
            }}
            placeholder={t("frontPlaceholder")}
            maxLength={DECK_LIMITS.front}
            disabled={disabled || submitting}
            data-testid="card-form-front"
            className="h-12 text-base md:text-base"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor={backId}>
              {t("backLabel", { max: DECK_LIMITS.back })}
            </Label>
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              {back.length}/{DECK_LIMITS.back}
            </span>
          </div>
          <Input
            id={backId}
            value={back}
            onChange={(event) => {
              setBack(event.target.value);
              if (localError) setLocalError(null);
            }}
            placeholder={t("backPlaceholder")}
            maxLength={DECK_LIMITS.back}
            disabled={disabled || submitting}
            data-testid="card-form-back"
            className="h-12 text-base md:text-base"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={exampleId}>
            {t("exampleLabel", { max: DECK_LIMITS.example })}
          </Label>
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {example.length}/{DECK_LIMITS.example}
          </span>
        </div>
        <textarea
          id={exampleId}
          value={example}
          onChange={(event) => {
            setExample(event.target.value);
            if (localError) setLocalError(null);
          }}
          placeholder={t("examplePlaceholder")}
          maxLength={DECK_LIMITS.example}
          rows={2}
          disabled={disabled || submitting}
          data-testid="card-form-example"
          className="w-full rounded-md border border-input bg-card px-3 py-2.5 text-base text-foreground shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={exampleBackId}>
            {t("exampleBackLabel", { max: DECK_LIMITS.exampleBack })}
          </Label>
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {exampleBack.length}/{DECK_LIMITS.exampleBack}
          </span>
        </div>
        <textarea
          id={exampleBackId}
          value={exampleBack}
          onChange={(event) => {
            setExampleBack(event.target.value);
            if (localError) setLocalError(null);
          }}
          placeholder={t("exampleBackPlaceholder")}
          maxLength={DECK_LIMITS.exampleBack}
          rows={2}
          disabled={disabled || submitting}
          data-testid="card-form-example-back"
          className="w-full rounded-md border border-input bg-card px-3 py-2.5 text-base text-foreground shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={registerId}>{t("registerLabel")}</Label>
          <select
            id={registerId}
            value={register}
            onChange={(event) => {
              setRegister(event.target.value as DeckRegister | "");
              if (localError) setLocalError(null);
            }}
            disabled={disabled || submitting}
            data-testid="card-form-register"
            className="h-12 w-full rounded-md border border-input bg-card px-3 text-base text-foreground shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <option value="">{t("registerPlaceholder")}</option>
            {DECK_REGISTERS.map((value) => (
              <option key={value} value={value}>
                {tRegisters(value)}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={varietyId}>{t("varietyLabel")}</Label>
          <Input
            id={varietyId}
            value={variety}
            onChange={(event) => {
              setVariety(event.target.value);
              if (localError) setLocalError(null);
            }}
            placeholder={t("varietyPlaceholder")}
            maxLength={16}
            disabled={disabled || submitting}
            data-testid="card-form-variety"
            className="h-12 text-base md:text-base"
          />
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {presets.map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={disabled || submitting}
                onClick={() => {
                  setVariety(preset);
                  if (localError) setLocalError(null);
                }}
                data-testid={`card-form-variety-preset-${preset}`}
                className={cn(
                  "cursor-pointer rounded-full border px-2.5 py-1 font-mono text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
                  variety === preset
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-secondary/50 text-foreground hover:bg-secondary",
                )}
              >
                {preset}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{t("varietyHint")}</p>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={usageNoteId}>
            {t("usageNoteLabel", { max: DECK_LIMITS.usageNote })}
          </Label>
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {usageNote.length}/{DECK_LIMITS.usageNote}
          </span>
        </div>
        <Input
          id={usageNoteId}
          value={usageNote}
          onChange={(event) => setUsageNote(event.target.value)}
          placeholder={t("usageNotePlaceholder")}
          maxLength={DECK_LIMITS.usageNote}
          disabled={disabled || submitting}
          data-testid="card-form-usage-note"
          className="h-12 text-base md:text-base"
        />
      </div>

      {displayError ? (
        <div
          role="alert"
          data-testid="card-form-error"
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
          data-testid="card-form-submit"
          className="min-h-12"
        >
          {submitting ? t("saving") : t("save")}
        </Button>
      </DialogFooter>
    </form>
  );
}
