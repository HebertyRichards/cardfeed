"use client";

import { useEffect } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

export function Toast({
  message,
  tone = "success",
  closeLabel = "Fechar",
  durationMs = 5000,
  onDismiss,
  className,
}: {
  message: string;
  tone?: "success" | "error" | "info";
  closeLabel?: string;
  durationMs?: number;
  onDismiss?: () => void;
  className?: string;
}) {
  useEffect(() => {
    if (!onDismiss || durationMs <= 0) return;
    const timer = window.setTimeout(onDismiss, durationMs);
    return () => window.clearTimeout(timer);
  }, [durationMs, message, onDismiss]);

  const Icon =
    tone === "success"
      ? CheckCircle2
      : tone === "error"
        ? AlertCircle
        : Info;

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      aria-live={tone === "error" ? "assertive" : "polite"}
      data-testid="toast"
      data-tone={tone}
      className={cn(
        "flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm font-medium shadow-md",
        tone === "success" &&
          "border-success/35 bg-success-soft text-success-text",
        tone === "error" &&
          "border-destructive/40 bg-danger-soft text-danger-text",
        tone === "info" && "border-border bg-card text-card-foreground",
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1 leading-snug">{message}</p>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={closeLabel}
          className="-m-1 rounded-md p-1 opacity-80 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
