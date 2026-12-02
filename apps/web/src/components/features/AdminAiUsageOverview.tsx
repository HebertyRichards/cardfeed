"use client";

import { useId } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import type { AdminAiUsageOut } from "@/schema/admin";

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

export function AdminAiUsageOverview({
  data = null,
  days,
  loading = false,
  error = null,
  disabled = false,
  onDaysChange,
  onRetry,
  onInspectUser,
}: {
  data?: AdminAiUsageOut | null;
  days: 7 | 30 | 90;
  loading?: boolean;
  error?: string | null;
  disabled?: boolean;
  onDaysChange: (days: 7 | 30 | 90) => void;
  onRetry?: () => void;
  onInspectUser?: (userId: string) => void;
}) {
  const t = useTranslations("admin.console.aiUsage");
  const tUsers = useTranslations("admin.console.users");
  const format = useFormatter();
  const windowId = useId();

  return (
    <section className="space-y-5" aria-label={t("title")}>
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-border bg-card p-5 shadow-xs">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-foreground">{t("title")}</h2>
          <p className="text-sm text-muted-foreground">{t("description")}</p>
        </div>

        <div className="flex items-center gap-2">
          <Label htmlFor={windowId} className="text-xs">
            {t("windowLabel")}
          </Label>
          <select
            id={windowId}
            value={days}
            disabled={disabled}
            onChange={(event) =>
              onDaysChange(Number(event.target.value) as 7 | 30 | 90)
            }
            className="h-12 rounded-md border border-input bg-card px-3 text-base text-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <option value={7}>{t("daysOption", { days: 7 })}</option>
            <option value={30}>{t("daysOption", { days: 30 })}</option>
            <option value={90}>{t("daysOption", { days: 90 })}</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div
          aria-label={t("loading")}
          aria-busy="true"
          className="space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Skeleton className="h-32 w-full rounded-xl" />
            <Skeleton className="h-32 w-full rounded-xl" />
          </div>
          <Skeleton className="h-52 w-full rounded-xl" />
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-xl border border-destructive/40 bg-card p-6 text-center shadow-xs"
        >
          <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-danger-soft text-danger-text">
            <AlertCircle className="size-5" aria-hidden="true" />
          </div>
          <h3 className="mt-3 text-base font-semibold text-foreground">
            {t("errorTitle")}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">{error}</p>
          {onRetry ? (
            <Button
              type="button"
              variant="outline"
              onClick={onRetry}
              className="mt-4 min-h-12"
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              <span>{t("retry")}</span>
            </Button>
          ) : null}
        </div>
      ) : (
        <>
          <div className="space-y-3">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              {t("byPlanTitle")}
            </h3>
            {!data || data.by_plan.length === 0 ? (
              <div className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
                {t("byPlanEmpty")}
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {data.by_plan.map((row) => (
                  <article
                    key={row.plan}
                    className="rounded-xl border border-border bg-card p-5 shadow-xs"
                  >
                    <Badge variant={row.plan === "vip" ? "default" : "secondary"}>
                      {row.plan === "vip"
                        ? tUsers("planVip")
                        : tUsers("planFree")}
                    </Badge>
                    <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <dt className="text-muted-foreground">
                          {t("callsLabel")}
                        </dt>
                        <dd className="font-mono text-lg font-semibold text-foreground tabular-nums">
                          {format.number(row.calls)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">
                          {t("costLabel")}
                        </dt>
                        <dd className="font-mono text-lg font-semibold text-foreground tabular-nums">
                          {formatUsdOrDash(format, row.cost_usd)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">
                          {t("inputTokensLabel")}
                        </dt>
                        <dd className="font-mono text-sm text-foreground tabular-nums">
                          {format.number(row.input_tokens)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">
                          {t("outputTokensLabel")}
                        </dt>
                        <dd className="font-mono text-sm text-foreground tabular-nums">
                          {format.number(row.output_tokens)}
                        </dd>
                      </div>
                    </dl>
                  </article>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              {t("topUsersTitle")}
            </h3>
            {!data || data.top_users.length === 0 ? (
              <div className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
                {t("topUsersEmpty")}
              </div>
            ) : (
              <ul className="divide-y divide-border rounded-xl border border-border bg-card shadow-xs">
                {data.top_users.map((row) => (
                  <li
                    key={row.user_id}
                    className="flex flex-wrap items-center justify-between gap-3 p-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-foreground break-all">
                          {row.email}
                        </span>
                        <Badge
                          variant={row.plan === "vip" ? "default" : "secondary"}
                        >
                          {row.plan === "vip"
                            ? tUsers("planVip")
                            : tUsers("planFree")}
                        </Badge>
                      </div>
                      <p className="font-mono text-xs text-muted-foreground tabular-nums">
                        {t("callsLabel")}: {format.number(row.calls)} ·{" "}
                        {t("inputTokensLabel")}:{" "}
                        {format.number(row.input_tokens)} ·{" "}
                        {t("outputTokensLabel")}:{" "}
                        {format.number(row.output_tokens)} ·{" "}
                        {formatUsdOrDash(format, row.cost_usd)}
                      </p>
                    </div>
                    {onInspectUser ? (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={disabled}
                        onClick={() => onInspectUser(row.user_id)}
                        className="min-h-12"
                      >
                        {t("inspectUser")}
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  );
}
