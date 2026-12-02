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
import { Label } from "@/components/ui/label";

export function AdminConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  submittingLabel,
  destructive = false,
  submitting = false,
  disabled = false,
  error = null,
  requireReason = false,
  reasonLabel,
  reasonPlaceholder,
  reasonMinLength = 3,
  reasonMaxLength = 500,
  testId = "admin-confirm-dialog",
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  submittingLabel: string;
  destructive?: boolean;
  submitting?: boolean;
  disabled?: boolean;
  error?: string | null;
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  reasonMinLength?: number;
  reasonMaxLength?: number;
  testId?: string;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason?: string) => void;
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
        data-testid={testId}
        closeLabel={tUi("close")}
        showCloseButton={!submitting}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
      >
        <AdminConfirmDialogBody
          title={title}
          description={description}
          confirmLabel={confirmLabel}
          cancelLabel={cancelLabel}
          submittingLabel={submittingLabel}
          destructive={destructive}
          submitting={submitting}
          disabled={disabled}
          error={error}
          requireReason={requireReason}
          reasonLabel={reasonLabel}
          reasonPlaceholder={reasonPlaceholder}
          reasonMinLength={reasonMinLength}
          reasonMaxLength={reasonMaxLength}
          onCancel={() => onOpenChange(false)}
          onConfirm={onConfirm}
        />
      </DialogContent>
    </Dialog>
  );
}

function AdminConfirmDialogBody({
  title,
  description,
  confirmLabel,
  cancelLabel,
  submittingLabel,
  destructive,
  submitting,
  disabled,
  error,
  requireReason,
  reasonLabel,
  reasonPlaceholder,
  reasonMinLength,
  reasonMaxLength,
  onCancel,
  onConfirm,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  submittingLabel: string;
  destructive: boolean;
  submitting: boolean;
  disabled: boolean;
  error: string | null;
  requireReason: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  reasonMinLength: number;
  reasonMaxLength: number;
  onCancel: () => void;
  onConfirm: (reason?: string) => void;
}) {
  const reasonId = useId();
  const [reason, setReason] = useState("");
  const trimmed = reason.trim();
  const reasonValid =
    !requireReason ||
    (trimmed.length >= reasonMinLength && trimmed.length <= reasonMaxLength);

  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>

      {requireReason ? (
        <div className="space-y-1.5">
          <Label htmlFor={reasonId}>{reasonLabel}</Label>
          <textarea
            id={reasonId}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder={reasonPlaceholder}
            rows={3}
            minLength={reasonMinLength}
            maxLength={reasonMaxLength}
            disabled={disabled || submitting}
            data-testid="admin-confirm-reason"
            className="w-full rounded-md border border-input bg-card px-3 py-2.5 text-base text-foreground shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
          />
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          data-testid="admin-confirm-error"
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
          className="min-h-12"
        >
          {cancelLabel}
        </Button>
        <Button
          type="button"
          variant={destructive ? "destructive" : "default"}
          data-testid="admin-confirm-submit"
          loading={submitting}
          disabled={disabled || submitting || !reasonValid}
          onClick={() => onConfirm(requireReason ? trimmed : undefined)}
          className="min-h-12"
        >
          {submitting ? submittingLabel : confirmLabel}
        </Button>
      </DialogFooter>
    </>
  );
}
