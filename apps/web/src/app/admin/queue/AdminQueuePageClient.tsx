"use client";

import { useId, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  AdminDeckDecisionDialog,
  type AdminDeckDecisionMode,
  type AdminDeckDecisionSubmit,
} from "@/components/features/AdminDeckDecisionDialog";
import { AdminDeckQueueItemCard } from "@/components/features/AdminDeckQueueItemCard";
import { AdminShellHeader } from "@/components/features/AdminShellHeader";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Toast } from "@/components/ui/Toast";
import { extractSafeErrorCode } from "@/lib/errors";
import type { AdminQueueItemOut } from "@/schema/admin";
import { useTRPC } from "@/server/trpc/client";

export function AdminQueuePageClient({ adminEmail }: { adminEmail: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const t = useTranslations("admin.queue");
  const tErrors = useTranslations("errors");
  const tUi = useTranslations("ui");

  const languageFilterId = useId();

  const [languageFilter, setLanguageFilter] = useState<string>("");
  const [decisionState, setDecisionState] = useState<
    | { open: false }
    | { open: true; item: AdminQueueItemOut; mode: AdminDeckDecisionMode }
  >({ open: false });
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [conflictNotice, setConflictNotice] = useState(false);
  const [toast, setToast] = useState<{
    id: number;
    tone: "success" | "error" | "info";
    message: string;
  } | null>(null);

  const languagesQuery = useQuery({
    ...trpc.curriculum.languages.queryOptions(),
    retry: false,
  });

  const queueQuery = useQuery({
    ...trpc.admin.deckQueue.queryOptions({
      language: languageFilter || undefined,
      limit: 50,
    }),
    retry: false,
  });

  const decideCardMutation = useMutation(
    trpc.admin.decideDeckCard.mutationOptions(),
  );
  const decideDeckMutation = useMutation(
    trpc.admin.decideDeck.mutationOptions(),
  );

  function showToast(tone: "success" | "error" | "info", message: string) {
    setToast((prev) => ({ id: (prev?.id ?? 0) + 1, tone, message }));
  }

  async function handleSubmitDecision(payload: AdminDeckDecisionSubmit) {
    if (!decisionState.open) return;
    const { item } = decisionState;
    setDecisionError(null);
    setConflictNotice(false);

    try {
      if (item.kind === "card") {
        await decideCardMutation.mutateAsync({
          card_id: item.id,
          approve: payload.approve,
          version: item.version,
          category: payload.category,
          reason: payload.reason,
          edit: payload.edit,
        });
      } else {
        await decideDeckMutation.mutateAsync({
          deck_id: item.id,
          approve: payload.approve,
          version: item.version,
          category: payload.category,
          reason: payload.reason,
        });
      }

      setDecisionState({ open: false });
      showToast(
        "success",
        payload.approve ? t("toasts.approved") : t("toasts.blocked"),
      );
      await Promise.all([
        queueQuery.refetch(),
        queryClient.invalidateQueries({
          queryKey: trpc.admin.actions.queryKey(),
        }),
      ]);
    } catch (error: unknown) {
      const code = extractSafeErrorCode(error);
      if (code === "CONFLICT") {
        setDecisionState({ open: false });
        setConflictNotice(true);
        await queueQuery.refetch();
        return;
      }
      setDecisionError(tErrors(code));
    }
  }

  const targetLanguages = (languagesQuery.data?.languages ?? []).filter(
    (lang) => lang.target,
  );
  const items = queueQuery.data?.items ?? [];
  const submitting =
    decideCardMutation.isPending || decideDeckMutation.isPending;

  return (
    <div className="min-h-dvh bg-background">
      <AdminShellHeader activeSection="queue" adminEmail={adminEmail} />

      <main className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-6 sm:px-6">
        <div className="space-y-1">
          <p className="font-mono text-[0.7rem] font-semibold uppercase tracking-widest text-primary">
            {t("eyebrow")}
          </p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {t("heading")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("subheading")}</p>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-border bg-card p-4 shadow-xs">
          <div className="space-y-1.5">
            <Label htmlFor={languageFilterId}>{t("languageFilterLabel")}</Label>
            <select
              id={languageFilterId}
              value={languageFilter}
              onChange={(event) => {
                setConflictNotice(false);
                setLanguageFilter(event.target.value);
              }}
              data-testid="admin-queue-language-filter"
              className="h-11 min-w-44 rounded-md border border-input bg-background px-3 text-sm text-foreground shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <option value="">{t("allLanguages")}</option>
              {targetLanguages.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name} ({lang.code})
                </option>
              ))}
            </select>
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setConflictNotice(false);
              void queueQuery.refetch();
            }}
            data-testid="admin-queue-refresh"
            className="min-h-11"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            <span>{t("refresh")}</span>
          </Button>
        </div>

        {conflictNotice ? (
          <div
            role="alert"
            data-testid="admin-queue-conflict-banner"
            className="flex items-start gap-2.5 rounded-xl border border-warning/40 bg-warning-soft px-4 py-3 text-sm text-warning-text"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{t("conflictBanner")}</span>
          </div>
        ) : null}

        {queueQuery.isPending ? (
          <div
            aria-label={t("loading")}
            aria-busy="true"
            className="space-y-4"
          >
            <AdminDeckQueueItemCard loading />
            <AdminDeckQueueItemCard loading />
          </div>
        ) : queueQuery.isError ? (
          <section
            role="alert"
            data-testid="admin-queue-error"
            className="rounded-xl border border-destructive/40 bg-card p-6 text-center shadow-xs"
          >
            <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-danger-soft text-danger-text">
              <AlertCircle className="size-5" aria-hidden="true" />
            </div>
            <h2 className="mt-3 font-display text-lg font-semibold text-card-foreground">
              {t("errorTitle")}
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {tErrors(extractSafeErrorCode(queueQuery.error))}
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                void queueQuery.refetch();
              }}
              className="mt-4 min-h-12"
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              <span>{t("retry")}</span>
            </Button>
          </section>
        ) : items.length === 0 ? (
          <section
            data-testid="admin-queue-empty"
            className="rounded-xl border border-border bg-card p-6 text-center shadow-xs sm:p-8"
          >
            <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-success-soft text-success-text">
              <CheckCircle2 className="size-5" aria-hidden="true" />
            </div>
            <h2 className="mt-3 font-display text-xl font-semibold text-card-foreground">
              {t("emptyTitle")}
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {t("emptyDescription")}
            </p>
          </section>
        ) : (
          <div data-testid="admin-queue-list" className="space-y-4">
            {items.map((item) => (
              <AdminDeckQueueItemCard
                key={`${item.kind}-${item.id}`}
                item={item}
                onApprove={(target) => {
                  setDecisionError(null);
                  setDecisionState({
                    open: true,
                    item: target,
                    mode: "approve",
                  });
                }}
                onEditApprove={
                  item.kind === "card"
                    ? (target) => {
                        setDecisionError(null);
                        setDecisionState({
                          open: true,
                          item: target,
                          mode: "editApprove",
                        });
                      }
                    : undefined
                }
                onBlock={(target) => {
                  setDecisionError(null);
                  setDecisionState({
                    open: true,
                    item: target,
                    mode: "block",
                  });
                }}
              />
            ))}
          </div>
        )}
      </main>

      <AdminDeckDecisionDialog
        open={decisionState.open}
        item={decisionState.open ? decisionState.item : null}
        mode={decisionState.open ? decisionState.mode : "approve"}
        submitting={submitting}
        error={decisionError}
        onOpenChange={(open) => {
          if (!open) {
            setDecisionState({ open: false });
            setDecisionError(null);
          }
        }}
        onSubmit={(payload) => {
          void handleSubmitDecision(payload);
        }}
      />

      {toast ? (
        <div className="fixed bottom-4 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2">
          <Toast
            key={toast.id}
            message={toast.message}
            tone={toast.tone}
            closeLabel={tUi("close")}
            onDismiss={() => setToast(null)}
          />
        </div>
      ) : null}
    </div>
  );
}
