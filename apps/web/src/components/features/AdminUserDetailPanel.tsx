"use client";

import { useId, useState } from "react";
import { AlertCircle, Gift, RefreshCw, ShieldOff, Sparkles } from "lucide-react";
import { useFormatter, useTimeZone, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LevelBadge } from "@/components/ui/LevelBadge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatApiDate, formatApiDateTime } from "@/i18n/format";
import {
  GrantCourtesyInSchema,
  GrantPromoInSchema,
  type AdminUser,
  type AiUsageFeature,
  type UserAiUsageOut,
} from "@/schema/admin";

function formatUsdOrDash(
  format: ReturnType<typeof useFormatter>,
  costUsd: number | null,
): string {
  if (costUsd === null) return "—";
  return format.number(costUsd, {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
}

function statusVariant(
  status: AdminUser["status"],
): "success" | "warning" | "secondary" | "destructive" {
  switch (status) {
    case "active":
      return "success";
    case "paused":
      return "warning";
    case "canceled":
      return "secondary";
    case "expired":
      return "destructive";
  }
}

export function AdminUserDetailPanel({
  user,
  userLoading = false,
  userError = null,
  usage = null,
  usageDays,
  usageLoading = false,
  usageError = null,
  grantSubmitting = false,
  grantError = null,
  promoSubmitting = false,
  promoError = null,
  disabled = false,
  onRetryUser,
  onRetryUsage,
  onUsageDaysChange,
  onGrantCourtesy,
  onRequestEndCourtesy,
  onGrantPromo,
}: {
  user: AdminUser | null;
  userLoading?: boolean;
  userError?: string | null;
  usage?: UserAiUsageOut | null;
  usageDays: 7 | 30 | 90;
  usageLoading?: boolean;
  usageError?: string | null;
  grantSubmitting?: boolean;
  grantError?: string | null;
  promoSubmitting?: boolean;
  promoError?: string | null;
  disabled?: boolean;
  onRetryUser?: () => void;
  onRetryUsage?: () => void;
  onUsageDaysChange: (days: 7 | 30 | 90) => void;
  onGrantCourtesy: (days: number, reason: string) => void;
  onRequestEndCourtesy: () => void;
  onGrantPromo: (
    credits: number,
    days: number,
    reason: string,
  ) => Promise<boolean> | void;
}) {
  const t = useTranslations("admin.console.users");
  const tUi = useTranslations("ui");
  const format = useFormatter();
  const timeZone = useTimeZone();

  const daysId = useId();
  const reasonId = useId();
  const promoCreditsId = useId();
  const promoDaysId = useId();
  const promoReasonId = useId();
  const usageWindowId = useId();

  const [daysInput, setDaysInput] = useState("30");
  const [reasonInput, setReasonInput] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const [promoCreditsInput, setPromoCreditsInput] = useState("10");
  const [promoDaysInput, setPromoDaysInput] = useState("30");
  const [promoReasonInput, setPromoReasonInput] = useState("");
  const [promoLocalError, setPromoLocalError] = useState<string | null>(null);

  if (userLoading) {
    return (
      <section
        aria-label={t("detailLoading")}
        aria-busy="true"
        className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs"
      >
        <Skeleton className="h-6 w-56" />
        <div className="flex gap-2">
          <Skeleton className="h-6 w-16 rounded-full" />
          <Skeleton className="h-6 w-20 rounded-full" />
        </div>
        <Skeleton className="h-32 w-full rounded-lg" />
        <Skeleton className="h-40 w-full rounded-lg" />
      </section>
    );
  }

  if (userError) {
    return (
      <section
        role="alert"
        className="rounded-xl border border-destructive/40 bg-card p-6 text-center shadow-xs"
      >
        <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-danger-soft text-danger-text">
          <AlertCircle className="size-5" aria-hidden="true" />
        </div>
        <h2 className="mt-3 text-base font-semibold text-foreground">
          {t("detailErrorTitle")}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{userError}</p>
        {onRetryUser ? (
          <Button
            type="button"
            variant="outline"
            onClick={onRetryUser}
            className="mt-4 min-h-12"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            <span>{t("retry")}</span>
          </Button>
        ) : null}
      </section>
    );
  }

  if (!user) {
    return (
      <section className="rounded-xl border border-border bg-card p-6 text-center shadow-xs">
        <h2 className="text-base font-semibold text-foreground">
          {t("selectPromptTitle")}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("selectPromptDescription")}
        </p>
      </section>
    );
  }

  function handleGrantSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    if (!/^\d+$/.test(daysInput.trim())) {
      setLocalError(t("courtesy.invalidInput"));
      return;
    }
    const parsed = GrantCourtesyInSchema.safeParse({
      user_id: user.id,
      days: Number(daysInput.trim()),
      reason: reasonInput,
    });
    if (!parsed.success) {
      setLocalError(t("courtesy.invalidInput"));
      return;
    }
    setLocalError(null);
    onGrantCourtesy(parsed.data.days, parsed.data.reason);
  }

  async function handleGrantPromoSubmit(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    if (!user) return;
    if (
      !/^\d+$/.test(promoCreditsInput.trim()) ||
      !/^\d+$/.test(promoDaysInput.trim())
    ) {
      setPromoLocalError(t("promo.invalidInput"));
      return;
    }
    const parsed = GrantPromoInSchema.safeParse({
      user_id: user.id,
      credits: Number(promoCreditsInput.trim()),
      days: Number(promoDaysInput.trim()),
      reason: promoReasonInput,
    });
    if (!parsed.success) {
      setPromoLocalError(t("promo.invalidInput"));
      return;
    }
    setPromoLocalError(null);
    const ok = await onGrantPromo(
      parsed.data.credits,
      parsed.data.days,
      parsed.data.reason,
    );
    if (ok) {
      setPromoReasonInput("");
    }
  }

  function featureLabel(feature: AiUsageFeature): string {
    switch (feature) {
      case "tutor":
        return t("usage.featureTutor");
      case "word":
        return t("usage.featureWord");
      case "speech":
        return t("usage.featureSpeech");
    }
  }

  const createdFormatted = formatApiDateTime(format, user.created_at, timeZone);
  const periodEndFormatted = user.current_period_end
    ? formatApiDateTime(format, user.current_period_end, timeZone)
    : null;
  const displayGrantError = localError ?? grantError;
  const displayPromoError = promoLocalError ?? promoError;

  return (
    <section
      data-testid="admin-user-detail"
      className="space-y-5 rounded-xl border border-border bg-card p-5 shadow-xs"
    >
      <div className="space-y-2 border-b border-border pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold text-foreground break-all">
            {user.email}
          </h2>
          <Badge variant={user.plan === "vip" ? "default" : "secondary"}>
            {user.plan === "vip" ? t("planVip") : t("planFree")}
          </Badge>
          <Badge variant={statusVariant(user.status)}>
            {t(`statuses.${user.status}`)}
          </Badge>
          <Badge variant="outline">
            {user.role === "admin" ? t("roleAdmin") : t("roleUser")}
          </Badge>
          <Badge variant={user.email_verified ? "success" : "warning"}>
            {user.email_verified ? t("verified") : t("unverified")}
          </Badge>
        </div>

        <dl className="grid gap-2 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">{t("createdAtLabel")}</dt>
            <dd className="font-mono text-foreground">
              {createdFormatted ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t("periodEndLabel")}</dt>
            <dd
              data-testid="admin-user-period-end"
              className="font-mono text-foreground"
            >
              {periodEndFormatted ?? "—"}
            </dd>
          </div>
        </dl>

        <div className="space-y-1.5 pt-1">
          <p className="text-xs text-muted-foreground">{t("levelsLabel")}</p>
          {user.levels.length === 0 ? (
            <p className="text-xs italic text-muted-foreground">
              {t("noLevels")}
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {user.levels.map((entry) => (
                <LevelBadge
                  key={`${entry.language}-${entry.level}`}
                  level={entry.level}
                  language={entry.language}
                  levelPrefix={tUi("levelPrefix")}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="space-y-3 border-b border-border pb-5">
        <div>
          <h3 className="text-base font-semibold text-foreground">
            {t("courtesy.title")}
          </h3>
          <p className="text-xs text-muted-foreground">
            {t("courtesy.description")}
          </p>
        </div>

        <form onSubmit={handleGrantSubmit} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor={daysId}>{t("courtesy.daysLabel")}</Label>
              <Input
                id={daysId}
                inputMode="numeric"
                value={daysInput}
                onChange={(event) => setDaysInput(event.target.value)}
                disabled={disabled || grantSubmitting}
                data-testid="courtesy-days-input"
                className="h-12 font-mono text-base tabular-nums md:text-base"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor={reasonId}>{t("courtesy.reasonLabel")}</Label>
              <Input
                id={reasonId}
                value={reasonInput}
                onChange={(event) => setReasonInput(event.target.value)}
                placeholder={t("courtesy.reasonPlaceholder")}
                minLength={3}
                maxLength={500}
                disabled={disabled || grantSubmitting}
                data-testid="courtesy-reason-input"
                className="h-12 text-base md:text-base"
              />
            </div>
          </div>

          {displayGrantError ? (
            <div
              role="alert"
              data-testid="courtesy-form-error"
              className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
            >
              <AlertCircle
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <span>{displayGrantError}</span>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              loading={grantSubmitting}
              disabled={disabled || grantSubmitting}
              data-testid="grant-courtesy-button"
              className="min-h-12"
            >
              <Gift className="size-4" aria-hidden="true" />
              <span>
                {grantSubmitting
                  ? t("courtesy.granting")
                  : t("courtesy.grantButton")}
              </span>
            </Button>

            {user.plan === "vip" ? (
              <Button
                type="button"
                variant="destructive"
                disabled={disabled || grantSubmitting}
                onClick={onRequestEndCourtesy}
                data-testid="end-courtesy-button"
                className="min-h-12"
              >
                <ShieldOff className="size-4" aria-hidden="true" />
                <span>{t("courtesy.endButton")}</span>
              </Button>
            ) : null}
          </div>
        </form>
      </div>

      <div className="space-y-3 border-b border-border pb-5">
        <div>
          <h3 className="text-base font-semibold text-foreground">
            {t("promo.title")}
          </h3>
          <p className="text-xs text-muted-foreground">
            {t("promo.description")}
          </p>
        </div>

        <form
          onSubmit={(event) => void handleGrantPromoSubmit(event)}
          className="space-y-3"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={promoCreditsId}>{t("promo.creditsLabel")}</Label>
              <Input
                id={promoCreditsId}
                inputMode="numeric"
                value={promoCreditsInput}
                onChange={(event) => setPromoCreditsInput(event.target.value)}
                disabled={disabled || promoSubmitting}
                data-testid="promo-credits-input"
                className="h-12 font-mono text-base tabular-nums md:text-base"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={promoDaysId}>{t("promo.daysLabel")}</Label>
              <Input
                id={promoDaysId}
                inputMode="numeric"
                value={promoDaysInput}
                onChange={(event) => setPromoDaysInput(event.target.value)}
                disabled={disabled || promoSubmitting}
                data-testid="promo-days-input"
                className="h-12 font-mono text-base tabular-nums md:text-base"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={promoReasonId}>{t("promo.reasonLabel")}</Label>
            <Input
              id={promoReasonId}
              value={promoReasonInput}
              onChange={(event) => setPromoReasonInput(event.target.value)}
              placeholder={t("promo.reasonPlaceholder")}
              minLength={3}
              maxLength={500}
              disabled={disabled || promoSubmitting}
              data-testid="promo-reason-input"
              className="h-12 text-base md:text-base"
            />
          </div>

          {displayPromoError ? (
            <div
              role="alert"
              data-testid="promo-form-error"
              className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
            >
              <AlertCircle
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <span>{displayPromoError}</span>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              loading={promoSubmitting}
              disabled={disabled || promoSubmitting}
              data-testid="grant-promo-button"
              className="min-h-12"
            >
              <Sparkles className="size-4" aria-hidden="true" />
              <span>
                {promoSubmitting
                  ? t("promo.granting")
                  : t("promo.grantButton")}
              </span>
            </Button>
          </div>
        </form>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-foreground">
            {t("usage.title")}
          </h3>
          <div className="flex items-center gap-2">
            <Label htmlFor={usageWindowId} className="text-xs">
              {t("usage.windowLabel")}
            </Label>
            <select
              id={usageWindowId}
              value={usageDays}
              onChange={(event) =>
                onUsageDaysChange(Number(event.target.value) as 7 | 30 | 90)
              }
              disabled={disabled}
              className="h-12 rounded-md border border-input bg-card px-3 text-base text-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <option value={7}>{t("usage.daysOption", { days: 7 })}</option>
              <option value={30}>{t("usage.daysOption", { days: 30 })}</option>
              <option value={90}>{t("usage.daysOption", { days: 90 })}</option>
            </select>
          </div>
        </div>

        {usageLoading ? (
          <div
            aria-label={t("usage.loading")}
            aria-busy="true"
            className="space-y-2"
          >
            <Skeleton className="h-20 w-full rounded-lg" />
            <Skeleton className="h-20 w-full rounded-lg" />
          </div>
        ) : usageError ? (
          <div
            role="alert"
            className="rounded-lg border border-destructive/40 bg-danger-soft p-3.5 text-sm text-danger-text"
          >
            <p className="font-medium">{t("usage.errorTitle")}</p>
            <p className="mt-0.5">{usageError}</p>
            {onRetryUsage ? (
              <Button
                type="button"
                variant="outline"
                onClick={onRetryUsage}
                className="mt-2.5 min-h-12"
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                <span>{t("retry")}</span>
              </Button>
            ) : null}
          </div>
        ) : !usage ||
          (usage.by_feature.length === 0 && usage.by_day.length === 0) ? (
          <p className="text-sm text-muted-foreground">{t("usage.empty")}</p>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              {usage.by_feature.map((row) => (
                <div
                  key={row.feature}
                  className="rounded-lg border border-border bg-background/60 p-3.5"
                >
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {featureLabel(row.feature)}
                  </p>
                  <dl className="mt-2 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <dt className="text-muted-foreground">
                        {t("usage.callsLabel")}
                      </dt>
                      <dd className="font-mono font-semibold text-foreground tabular-nums">
                        {format.number(row.calls)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">
                        {t("usage.costLabel")}
                      </dt>
                      <dd className="font-mono font-semibold text-foreground tabular-nums">
                        {formatUsdOrDash(format, row.cost_usd)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">
                        {t("usage.inputTokensLabel")}
                      </dt>
                      <dd className="font-mono text-foreground tabular-nums">
                        {format.number(row.input_tokens)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">
                        {t("usage.outputTokensLabel")}
                      </dt>
                      <dd className="font-mono text-foreground tabular-nums">
                        {format.number(row.output_tokens)}
                      </dd>
                    </div>
                  </dl>
                </div>
              ))}
            </div>

            {usage.by_day.length > 0 ? (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t("usage.dailyTitle")}
                </h4>
                <ul className="divide-y divide-border rounded-lg border border-border text-xs">
                  {usage.by_day.map((row) => (
                    <li
                      key={row.day}
                      className="flex items-center justify-between gap-2 px-3 py-2"
                    >
                      <span className="font-mono text-foreground">
                        {formatApiDate(format, row.day) ?? row.day}
                      </span>
                      <span className="font-mono text-muted-foreground tabular-nums">
                        {format.number(row.calls)} ·{" "}
                        {formatUsdOrDash(format, row.cost_usd)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}
