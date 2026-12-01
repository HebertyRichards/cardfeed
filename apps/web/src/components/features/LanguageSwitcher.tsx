"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Globe, Loader2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { setLocaleAction, type SetLocaleActionResult } from "@/i18n/actions";
import {
  LOCALE_LABELS,
  SUPPORTED_LOCALES,
  type AppLocale,
} from "@/i18n/config";
import { cn } from "@/lib/utils";

export function LanguageSwitcher({
  onSelectLocale = setLocaleAction,
  disabled = false,
  loading = false,
  error: forcedError = null,
  className,
}: {
  onSelectLocale?: (locale: AppLocale) => Promise<SetLocaleActionResult>;
  disabled?: boolean;
  loading?: boolean;
  error?: string | null;
  className?: string;
}) {
  const router = useRouter();
  const activeLocale = useLocale() as AppLocale;
  const t = useTranslations("localeSwitcher");
  const [isPending, startTransition] = useTransition();
  const [actionError, setActionError] = useState<string | null>(null);

  const isBusy = loading || isPending;
  const visibleError = forcedError ?? actionError;

  function handleSelect(nextLocale: AppLocale) {
    if (disabled || isBusy || nextLocale === activeLocale) {
      return;
    }

    setActionError(null);
    startTransition(async () => {
      try {
        const result = await onSelectLocale(nextLocale);
        if (result.ok) {
          router.refresh();
        } else {
          setActionError(t("error"));
        }
      } catch {
        setActionError(t("error"));
      }
    });
  }

  return (
    <div className={cn("inline-flex flex-col items-end gap-1", className)}>
      <div
        role="group"
        aria-label={t("label")}
        data-testid="language-switcher"
        className={cn(
          "inline-flex items-center gap-1 rounded-full border border-border bg-card p-0.5 shadow-2xs",
          disabled && "opacity-60",
        )}
      >
        <span
          className="inline-flex items-center pl-2 pr-0.5 text-muted-foreground"
          aria-hidden="true"
        >
          {isBusy ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Globe className="size-3.5" />
          )}
        </span>

        {SUPPORTED_LOCALES.map((locale) => {
          const isActive = locale === activeLocale;
          return (
            <button
              key={locale}
              type="button"
              lang={locale}
              aria-pressed={isActive}
              disabled={disabled || isBusy}
              data-testid={`locale-option-${locale}`}
              onClick={() => handleSelect(locale)}
              className={cn(
                "rounded-full px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none cursor-pointer",
                isActive
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground",
              )}
            >
              {LOCALE_LABELS[locale]}
            </button>
          );
        })}
      </div>

      {visibleError ? (
        <p role="alert" className="text-xs font-medium text-danger-text">
          {visibleError}
        </p>
      ) : null}
    </div>
  );
}
