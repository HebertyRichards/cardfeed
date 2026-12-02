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
import {
  CreateChangelogInSchema,
  type AdminChangelogEntry,
} from "@/schema/changelog";

export function AdminChangelogEditorDialog({
  open,
  mode,
  entry = null,
  submitting = false,
  disabled = false,
  error = null,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  mode: "create" | "edit";
  entry?: AdminChangelogEntry | null;
  submitting?: boolean;
  disabled?: boolean;
  error?: string | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: { title: string; body: string }) => void;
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
        data-testid="admin-changelog-editor-dialog"
        closeLabel={tUi("close")}
        showCloseButton={!submitting}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg"
      >
        <AdminChangelogEditorBody
          key={entry?.id ?? mode}
          mode={mode}
          entry={entry}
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

function AdminChangelogEditorBody({
  mode,
  entry,
  submitting,
  disabled,
  error,
  onCancel,
  onSubmit,
}: {
  mode: "create" | "edit";
  entry: AdminChangelogEntry | null;
  submitting: boolean;
  disabled: boolean;
  error: string | null;
  onCancel: () => void;
  onSubmit: (values: { title: string; body: string }) => void;
}) {
  const t = useTranslations("admin.console.changelog.editor");
  const titleId = useId();
  const bodyId = useId();

  const [title, setTitle] = useState(entry?.title ?? "");
  const [body, setBody] = useState(entry?.body ?? "");
  const [localError, setLocalError] = useState<string | null>(null);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = CreateChangelogInSchema.safeParse({ title, body });
    if (!parsed.success) {
      setLocalError(t("requiredError"));
      return;
    }
    setLocalError(null);
    onSubmit(parsed.data);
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

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={titleId}>{t("titleLabel")}</Label>
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {title.trim().length}/120
          </span>
        </div>
        <Input
          id={titleId}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={120}
          required
          disabled={disabled || submitting}
          data-testid="changelog-title-input"
          className="h-12 text-base md:text-base"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={bodyId}>{t("bodyLabel")}</Label>
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {body.trim().length}/2000
          </span>
        </div>
        <textarea
          id={bodyId}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          maxLength={2000}
          rows={6}
          required
          disabled={disabled || submitting}
          data-testid="changelog-body-input"
          className="w-full rounded-md border border-input bg-card px-3 py-2.5 text-base text-foreground shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
        />
        <p className="text-xs text-muted-foreground">{t("plainTextHint")}</p>
      </div>

      {displayError ? (
        <div
          role="alert"
          data-testid="changelog-editor-error"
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
          data-testid="changelog-save-button"
          className="min-h-12"
        >
          {submitting ? t("saving") : t("save")}
        </Button>
      </DialogFooter>
    </form>
  );
}
