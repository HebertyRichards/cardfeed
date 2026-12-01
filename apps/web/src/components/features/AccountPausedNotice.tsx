"use client";

import Link from "next/link";
import { ArrowRight, CirclePause } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

export function AccountPausedNotice({ className }: { className?: string }) {
  const t = useTranslations("account.pausedNotice");

  return (
    <div
      role="alert"
      data-testid="account-paused-notice"
      className={cn(
        "flex items-start gap-3 rounded-xl border border-warning/30 bg-warning-soft p-4 text-sm text-warning-text shadow-lg",
        className,
      )}
    >
      <CirclePause className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 space-y-2">
        <p className="leading-relaxed">{t("message")}</p>
        <Link
          href="/account"
          data-testid="account-paused-notice-link"
          className="inline-flex items-center gap-1.5 font-semibold underline-offset-4 hover:underline"
        >
          <span>{t("link")}</span>
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
