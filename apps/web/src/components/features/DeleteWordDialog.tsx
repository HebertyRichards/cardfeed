"use client";

import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const DEFAULT_LABELS = {
  title: "Remover palavra?",
  description:
    "Este card pessoal e o progresso dele serão removidos permanentemente da sua fila de estudo.",
  cancel: "Cancelar",
  confirm: "Remover palavra",
  submitting: "Removendo...",
  close: "Fechar",
};

export function DeleteWordDialog({
  open,
  submitting = false,
  error = null,
  disabled = false,
  onOpenChange,
  onConfirm,
  labels,
}: {
  open: boolean;
  submitting?: boolean;
  error?: string | null;
  disabled?: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  labels?: Partial<typeof DEFAULT_LABELS>;
}) {
  const text = { ...DEFAULT_LABELS, ...labels };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (submitting) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent
        data-testid="delete-word-dialog"
        closeLabel={text.close}
        showCloseButton={!submitting}
      >
        <DialogHeader>
          <DialogTitle>{text.title}</DialogTitle>
          <DialogDescription>{text.description}</DialogDescription>
        </DialogHeader>

        {error ? (
          <div
            role="alert"
            data-testid="delete-word-dialog-error"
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
            className="min-h-12"
            disabled={submitting}
            onClick={() => onOpenChange(false)}
          >
            {text.cancel}
          </Button>
          <Button
            type="button"
            variant="destructive"
            data-testid="delete-word-confirm-button"
            className="min-h-12"
            loading={submitting}
            disabled={disabled || submitting}
            onClick={onConfirm}
          >
            {submitting ? text.submitting : text.confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
