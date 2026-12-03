"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  Globe,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  UserRound,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { AccountPausedNotice } from "@/components/features/AccountPausedNotice";
import { AdminConfirmDialog } from "@/components/features/AdminConfirmDialog";
import {
  DeckCardEditorDialog,
  type DeckCardFormValues,
} from "@/components/features/DeckCardEditorDialog";
import { DeckCardItem } from "@/components/features/DeckCardItem";
import {
  DeckFormDialog,
  type DeckFormValues,
} from "@/components/features/DeckFormDialog";
import { WhatsNewHeaderButton } from "@/components/features/WhatsNewHeaderButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Toast } from "@/components/ui/Toast";
import { extractSafeErrorCode, type AppErrorCode } from "@/lib/errors";
import {
  DECK_LIMITS,
  ModerationCategorySchema,
  type DeckCardOut,
  type DeckPublicState,
} from "@/schema/decks";
import { useTRPC } from "@/server/trpc/client";

function publicStateVariant(
  state: DeckPublicState,
): "secondary" | "success" | "warning" | "destructive" {
  switch (state) {
    case "pending":
      return "secondary";
    case "listed":
      return "success";
    case "flagged":
      return "warning";
    case "blocked":
      return "destructive";
  }
}

export function DeckEditorPageClient({
  deckId,
  defaultLanguage,
}: {
  deckId: string;
  defaultLanguage: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const trpc = useTRPC();

  const tApp = useTranslations("app");
  const tNav = useTranslations("study.nav");
  const tDecks = useTranslations("decks");
  const t = useTranslations("decks.editor");
  const tErrors = useTranslations("errors");
  const tUi = useTranslations("ui");

  const [cardEditor, setCardEditor] = useState<
    | { open: false }
    | { open: true; mode: "create" }
    | { open: true; mode: "edit"; card: DeckCardOut }
  >({ open: false });
  const [cardFormError, setCardFormError] = useState<string | null>(null);

  const [deckFormOpen, setDeckFormOpen] = useState(false);
  const [deckFormErrorCode, setDeckFormErrorCode] =
    useState<AppErrorCode | null>(null);

  const [deleteDeckOpen, setDeleteDeckOpen] = useState(false);
  const [deleteDeckError, setDeleteDeckError] = useState<string | null>(null);

  const [pendingDeleteCard, setPendingDeleteCard] =
    useState<DeckCardOut | null>(null);
  const [deleteCardError, setDeleteCardError] = useState<string | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);
  const [disputingCardId, setDisputingCardId] = useState<string | null>(null);
  const [appealingCardId, setAppealingCardId] = useState<string | null>(null);
  const [appealUnavailableCards, setAppealUnavailableCards] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const [deckAppealUnavailable, setDeckAppealUnavailable] = useState(false);

  const [pausedByMutation, setPausedByMutation] = useState(false);
  const [toast, setToast] = useState<{
    id: number;
    tone: "success" | "error" | "info";
    message: string;
  } | null>(null);

  const decksQuery = useQuery({
    ...trpc.decks.list.queryOptions({ language: defaultLanguage }),
    retry: false,
  });

  const cardsQuery = useQuery({
    ...trpc.decks.cards.queryOptions({ deck_id: deckId }),
    retry: false,
  });

  const updateDeckMutation = useMutation(trpc.decks.update.mutationOptions());
  const removeDeckMutation = useMutation(trpc.decks.remove.mutationOptions());
  const addCardMutation = useMutation(trpc.decks.addCard.mutationOptions());
  const updateCardMutation = useMutation(
    trpc.decks.updateCard.mutationOptions(),
  );
  const deleteCardMutation = useMutation(
    trpc.decks.deleteCard.mutationOptions(),
  );
  const publishMutation = useMutation(trpc.decks.publish.mutationOptions());
  const unpublishMutation = useMutation(trpc.decks.unpublish.mutationOptions());
  const appealDeckMutation = useMutation(
    trpc.decks.appealDeck.mutationOptions(),
  );
  const appealCardMutation = useMutation(
    trpc.decks.appealCard.mutationOptions(),
  );
  const disputeCardMutation = useMutation(
    trpc.decks.disputeCard.mutationOptions(),
  );

  function showToast(tone: "success" | "error" | "info", message: string) {
    setToast((prev) => ({ id: (prev?.id ?? 0) + 1, tone, message }));
  }

  function handleAuthOrPause(code: AppErrorCode): boolean {
    if (code === "UNAUTHORIZED") {
      queryClient.clear();
      router.replace(`/login?next=${encodeURIComponent(`/decks/${deckId}`)}`);
      return true;
    }
    if (code === "ACCOUNT_PAUSED") {
      setPausedByMutation(true);
      return true;
    }
    return false;
  }

  useEffect(() => {
    const err =
      (decksQuery.isError ? decksQuery.error : null) ??
      (cardsQuery.isError ? cardsQuery.error : null);
    if (!err) return;
    if (extractSafeErrorCode(err) === "UNAUTHORIZED") {
      queryClient.clear();
      router.replace(`/login?next=${encodeURIComponent(`/decks/${deckId}`)}`);
    }
  }, [
    cardsQuery.error,
    cardsQuery.isError,
    deckId,
    decksQuery.error,
    decksQuery.isError,
    queryClient,
    router,
  ]);

  const deck =
    decksQuery.data?.decks.find((item) => item.deck_id === deckId) ?? null;
  const cards = cardsQuery.data?.cards ?? [];

  const cardsErrorCode = cardsQuery.isError
    ? extractSafeErrorCode(cardsQuery.error)
    : null;
  const decksErrorCode = decksQuery.isError
    ? extractSafeErrorCode(decksQuery.error)
    : null;
  const accountPaused =
    pausedByMutation ||
    cardsErrorCode === "ACCOUNT_PAUSED" ||
    decksErrorCode === "ACCOUNT_PAUSED";
  const isNotFound =
    cardsErrorCode === "NOT_FOUND" ||
    (!decksQuery.isPending && !decksQuery.isError && !deck);

  async function refreshAll() {
    await Promise.all([decksQuery.refetch(), cardsQuery.refetch()]);
  }

  async function handleSaveDeck(values: DeckFormValues) {
    if (!deck) return;
    setDeckFormErrorCode(null);
    try {
      await updateDeckMutation.mutateAsync({
        deck_id: deck.deck_id,
        title: values.title,
        description: values.description,
      });
      setDeckFormOpen(false);
      setDeckAppealUnavailable(false);
      showToast("success", tDecks("toasts.updated"));
      await refreshAll();
    } catch (error: unknown) {
      const code = extractSafeErrorCode(error);
      if (handleAuthOrPause(code)) {
        if (code === "ACCOUNT_PAUSED") setDeckFormOpen(false);
        return;
      }
      setDeckFormErrorCode(code);
      await refreshAll();
    }
  }

  async function handleConfirmDeleteDeck() {
    if (!deck || removeDeckMutation.isPending) return;
    setDeleteDeckError(null);
    try {
      await removeDeckMutation.mutateAsync({ deck_id: deck.deck_id });
      await queryClient.invalidateQueries({
        queryKey: trpc.decks.list.queryKey({ language: defaultLanguage }),
      });
      router.push("/decks");
    } catch (error: unknown) {
      const code = extractSafeErrorCode(error);
      if (handleAuthOrPause(code)) {
        if (code === "ACCOUNT_PAUSED") setDeleteDeckOpen(false);
        return;
      }
      setDeleteDeckError(tErrors(code));
    }
  }

  async function handleSaveCard(values: DeckCardFormValues) {
    if (!cardEditor.open) return;
    setCardFormError(null);
    try {
      if (cardEditor.mode === "create") {
        await addCardMutation.mutateAsync({
          deck_id: deckId,
          ...values,
        });
        showToast("success", tDecks("toasts.cardAdded"));
      } else {
        await updateCardMutation.mutateAsync({
          card_id: cardEditor.card.card_id,
          ...values,
        });
        setAppealUnavailableCards((prev) => {
          const next = new Set(prev);
          next.delete(cardEditor.card.card_id);
          return next;
        });
        showToast("success", tDecks("toasts.cardUpdated"));
      }
      setCardEditor({ open: false });
      await refreshAll();
    } catch (error: unknown) {
      const code = extractSafeErrorCode(error);
      if (handleAuthOrPause(code)) {
        if (code === "ACCOUNT_PAUSED") setCardEditor({ open: false });
        return;
      }
      setCardFormError(tErrors(code));
      await refreshAll();
    }
  }

  async function handleConfirmDeleteCard() {
    if (!pendingDeleteCard || deleteCardMutation.isPending) return;
    setDeleteCardError(null);
    try {
      await deleteCardMutation.mutateAsync({
        card_id: pendingDeleteCard.card_id,
      });
      setPendingDeleteCard(null);
      showToast("success", tDecks("toasts.cardDeleted"));
      await refreshAll();
    } catch (error: unknown) {
      const code = extractSafeErrorCode(error);
      if (handleAuthOrPause(code)) {
        if (code === "ACCOUNT_PAUSED") setPendingDeleteCard(null);
        return;
      }
      setDeleteCardError(tErrors(code));
    }
  }

  async function handlePublish() {
    if (publishMutation.isPending) return;
    setActionError(null);
    try {
      const res = await publishMutation.mutateAsync({ deck_id: deckId });
      showToast(
        "success",
        tDecks("toasts.published", {
          listed: res.listed,
          pending: res.pending,
          flagged: res.flagged,
          blocked: res.blocked,
        }),
      );
      await refreshAll();
    } catch (error: unknown) {
      const code = extractSafeErrorCode(error);
      if (handleAuthOrPause(code)) return;
      setActionError(tErrors(code));
    }
  }

  async function handleUnpublish() {
    if (unpublishMutation.isPending) return;
    setActionError(null);
    try {
      await unpublishMutation.mutateAsync({ deck_id: deckId });
      setDeckAppealUnavailable(false);
      setAppealUnavailableCards(new Set());
      showToast("success", tDecks("toasts.unpublished"));
      await refreshAll();
    } catch (error: unknown) {
      const code = extractSafeErrorCode(error);
      if (handleAuthOrPause(code)) return;
      setActionError(tErrors(code));
    }
  }

  async function handleAppealDeck() {
    if (appealDeckMutation.isPending) return;
    setActionError(null);
    try {
      await appealDeckMutation.mutateAsync({ deck_id: deckId });
      showToast("success", tDecks("toasts.deckAppealed"));
      await decksQuery.refetch();
    } catch (error: unknown) {
      const code = extractSafeErrorCode(error);
      if (handleAuthOrPause(code)) return;
      if (code === "APPEAL_NOT_ALLOWED") {
        setDeckAppealUnavailable(true);
      }
      setActionError(tErrors(code));
    }
  }

  async function handleAppealCard(card: DeckCardOut) {
    if (appealingCardId !== null) return;
    setAppealingCardId(card.card_id);
    setActionError(null);
    try {
      await appealCardMutation.mutateAsync({ card_id: card.card_id });
      showToast("success", tDecks("toasts.cardAppealed"));
      await cardsQuery.refetch();
    } catch (error: unknown) {
      const code = extractSafeErrorCode(error);
      if (handleAuthOrPause(code)) return;
      if (code === "APPEAL_NOT_ALLOWED") {
        setAppealUnavailableCards((prev) => {
          const next = new Set(prev);
          next.add(card.card_id);
          return next;
        });
      }
      setActionError(tErrors(code));
    } finally {
      setAppealingCardId(null);
    }
  }

  async function handleDisputeCard(card: DeckCardOut) {
    if (disputingCardId !== null) return;
    setDisputingCardId(card.card_id);
    setActionError(null);
    try {
      await disputeCardMutation.mutateAsync({ card_id: card.card_id });
      showToast("success", tDecks("toasts.disputed"));
      await cardsQuery.refetch();
    } catch (error: unknown) {
      const code = extractSafeErrorCode(error);
      if (handleAuthOrPause(code)) return;
      setActionError(tErrors(code));
    } finally {
      setDisputingCardId(null);
    }
  }

  const parsedDeckCategory = deck?.block_category
    ? ModerationCategorySchema.safeParse(deck.block_category)
    : null;
  const deckCategoryLabel =
    parsedDeckCategory && parsedDeckCategory.success
      ? tDecks(`categories.${parsedDeckCategory.data}`)
      : deck?.block_category;

  const counts = cards.reduce(
    (acc, c) => {
      if (c.public_state === "listed") acc.listed += 1;
      else if (c.public_state === "pending") acc.pending += 1;
      else if (c.public_state === "flagged") acc.flagged += 1;
      else if (c.public_state === "blocked") acc.blocked += 1;
      return acc;
    },
    { listed: 0, pending: 0, flagged: 0, blocked: 0 },
  );

  const hasPending =
    deck?.visibility === "public" &&
    (deck.public_state === "pending" || counts.pending > 0);
  const canAppealDeck =
    deck?.visibility === "public" &&
    deck.public_state === "blocked" &&
    !deck.appealed &&
    !deckAppealUnavailable;
  const isCustomDeck = deck?.kind === "custom";

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-background/95 backdrop-blur-xs">
        <div className="mx-auto flex min-h-14 w-full max-w-xl flex-wrap items-center justify-between gap-x-2 gap-y-1 px-4 py-1.5 sm:flex-nowrap sm:py-0">
          <Link
            href="/"
            className="shrink-0 font-mono text-xs font-semibold uppercase tracking-widest text-primary hover:underline"
          >
            {tApp("name")}
          </Link>

          <nav
            aria-label={tApp("name")}
            className="flex flex-wrap items-center gap-0.5 sm:flex-nowrap sm:gap-1"
          >
            <Link
              href="/feed"
              className="shrink-0 rounded-full px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:px-3"
            >
              {tNav("feed")}
            </Link>
            <Link
              href="/review"
              className="shrink-0 rounded-full px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:px-3"
            >
              {tNav("review")}
            </Link>
            <Link
              href="/words"
              className="shrink-0 rounded-full px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:px-3"
            >
              {tNav("words")}
            </Link>
            <Link
              href="/decks"
              aria-current="page"
              className="shrink-0 rounded-full bg-secondary px-2.5 py-1.5 text-xs font-semibold text-foreground sm:px-3"
            >
              {tNav("decks")}
            </Link>
            <Link
              href="/exam"
              className="shrink-0 rounded-full px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:px-3"
            >
              {tNav("exam")}
            </Link>
            <Link
              href="/account"
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:px-3"
            >
              <UserRound className="size-4 sm:hidden" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">{tNav("account")}</span>
            </Link>
            <WhatsNewHeaderButton />
          </nav>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-6">
        <Link
          href="/decks"
          className="inline-flex min-h-10 w-fit items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>{t("backToDecks")}</span>
        </Link>

        {accountPaused ? <AccountPausedNotice /> : null}

        {decksQuery.isPending || cardsQuery.isPending ? (
          <div
            aria-label={t("loading")}
            aria-busy="true"
            className="space-y-4"
          >
            <Skeleton className="h-36 w-full rounded-xl" />
            <DeckCardItem loading />
            <DeckCardItem loading />
          </div>
        ) : isNotFound ? (
          <section
            data-testid="deck-editor-not-found"
            className="rounded-xl border border-border bg-card p-6 text-center shadow-xs"
          >
            <h1 className="font-display text-xl font-semibold text-card-foreground">
              {t("notFoundTitle")}
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {t("notFoundDescription")}
            </p>
            <Button asChild className="mt-5 min-h-12">
              <Link href="/decks">{t("backToDecks")}</Link>
            </Button>
          </section>
        ) : decksQuery.isError || cardsQuery.isError ? (
          <section
            role="alert"
            data-testid="deck-editor-error"
            className="rounded-xl border border-destructive/40 bg-card p-6 text-center shadow-xs"
          >
            <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-danger-soft text-danger-text">
              <AlertCircle className="size-5" aria-hidden="true" />
            </div>
            <h1 className="mt-3 font-display text-lg font-semibold text-card-foreground">
              {t("errorTitle")}
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {tErrors(cardsErrorCode ?? decksErrorCode ?? "UNKNOWN_ERROR")}
            </p>
            <Button
              type="button"
              className="mt-5 min-h-12"
              onClick={() => {
                void refreshAll();
              }}
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              <span>{t("retry")}</span>
            </Button>
          </section>
        ) : deck ? (
          <>
            <section
              data-testid="deck-editor-header"
              className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-display text-2xl font-semibold tracking-tight text-card-foreground break-words">
                      {deck.kind === "words"
                        ? tDecks("savedWordsBadge")
                        : deck.title}
                    </h1>
                    <Badge
                      variant={
                        deck.visibility === "public" ? "default" : "secondary"
                      }
                      data-testid="deck-visibility-badge"
                    >
                      {deck.visibility === "public" ? (
                        <Globe className="size-3" aria-hidden="true" />
                      ) : (
                        <Lock className="size-3" aria-hidden="true" />
                      )}
                      <span>{tDecks(`visibility.${deck.visibility}`)}</span>
                    </Badge>
                    {deck.visibility === "public" && deck.public_state ? (
                      <Badge
                        variant={publicStateVariant(deck.public_state)}
                        data-testid={`deck-public-state-${deck.public_state}`}
                      >
                        {deck.public_state === "blocked" && deckCategoryLabel
                          ? tDecks("blockedWithCategory", {
                              category: deckCategoryLabel,
                            })
                          : tDecks(`publicState.${deck.public_state}`)}
                      </Badge>
                    ) : null}
                  </div>

                  {deck.description ? (
                    <p className="text-sm text-muted-foreground break-words">
                      {deck.description}
                    </p>
                  ) : null}

                  <p className="font-mono text-xs text-muted-foreground tabular-nums">
                    {deck.language} ·{" "}
                    {t("cardsLimit", {
                      count: cards.length,
                      max: DECK_LIMITS.cardsPerDeck,
                    })}
                  </p>
                </div>
              </div>

              {deck.visibility === "public" ? (
                <p
                  data-testid="deck-public-summary"
                  className="rounded-lg bg-secondary/60 px-3 py-2 font-mono text-xs text-muted-foreground"
                >
                  {t("publicSummary", counts)}
                </p>
              ) : null}

              {deck.visibility === "public" &&
              deck.public_state === "pending" ? (
                <div
                  role="status"
                  data-testid="deck-pending-notice"
                  className="flex items-start gap-2 rounded-lg border border-border bg-secondary/40 px-3.5 py-2.5 text-xs text-foreground"
                >
                  <Clock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <span>{t("deckPendingNotice")}</span>
                </div>
              ) : null}

              {deck.visibility === "public" &&
              deck.public_state === "blocked" ? (
                <div
                  data-testid="deck-blocked-notice"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-danger-soft px-3.5 py-2.5 text-xs text-danger-text"
                >
                  <div className="flex items-start gap-2">
                    <ShieldAlert
                      className="mt-0.5 size-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      {deck.appealed
                        ? t("deckAppealedNotice")
                        : deckAppealUnavailable
                          ? t("appealUnavailableNotice")
                          : t("deckBlockedNotice", {
                              category:
                                deckCategoryLabel ??
                                tDecks("categories.other"),
                            })}
                    </span>
                  </div>

                  {canAppealDeck ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      loading={appealDeckMutation.isPending}
                      disabled={accountPaused || appealDeckMutation.isPending}
                      onClick={() => {
                        void handleAppealDeck();
                      }}
                      data-testid="appeal-deck-button"
                      className="min-h-10 border-destructive/40 bg-background text-foreground"
                    >
                      {appealDeckMutation.isPending
                        ? t("appealing")
                        : t("appealDeck")}
                    </Button>
                  ) : null}
                </div>
              ) : null}

              {actionError ? (
                <div
                  role="alert"
                  data-testid="deck-editor-action-error"
                  className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
                >
                  <AlertCircle
                    className="mt-0.5 size-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{actionError}</span>
                </div>
              ) : null}

              {isCustomDeck ? (
                <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                  <Button
                    type="button"
                    disabled={
                      accountPaused || cards.length >= DECK_LIMITS.cardsPerDeck
                    }
                    onClick={() => {
                      setCardFormError(null);
                      setCardEditor({ open: true, mode: "create" });
                    }}
                    data-testid="add-card-button"
                    className="min-h-11"
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    <span>{t("addCard")}</span>
                  </Button>

                  {deck.visibility === "private" ? (
                    <Button
                      type="button"
                      variant="outline"
                      loading={publishMutation.isPending}
                      disabled={accountPaused || publishMutation.isPending}
                      onClick={() => {
                        void handlePublish();
                      }}
                      data-testid="publish-deck-button"
                      className="min-h-11"
                    >
                      <Globe className="size-4" aria-hidden="true" />
                      <span>
                        {publishMutation.isPending
                          ? t("publishing")
                          : t("publish")}
                      </span>
                    </Button>
                  ) : (
                    <>
                      {hasPending ? (
                        <Button
                          type="button"
                          variant="outline"
                          loading={publishMutation.isPending}
                          disabled={accountPaused || publishMutation.isPending}
                          onClick={() => {
                            void handlePublish();
                          }}
                          data-testid="recheck-pending-button"
                          className="min-h-11"
                        >
                          <RefreshCw className="size-4" aria-hidden="true" />
                          <span>
                            {publishMutation.isPending
                              ? t("rechecking")
                              : t("recheckPending")}
                          </span>
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        variant="outline"
                        loading={unpublishMutation.isPending}
                        disabled={accountPaused || unpublishMutation.isPending}
                        onClick={() => {
                          void handleUnpublish();
                        }}
                        data-testid="unpublish-deck-button"
                        className="min-h-11"
                      >
                        <Lock className="size-4" aria-hidden="true" />
                        <span>
                          {unpublishMutation.isPending
                            ? t("unpublishing")
                            : t("unpublish")}
                        </span>
                      </Button>
                    </>
                  )}

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={accountPaused}
                    onClick={() => {
                      setDeckFormErrorCode(null);
                      setDeckFormOpen(true);
                    }}
                    data-testid="editor-edit-deck-button"
                    className="min-h-11"
                  >
                    <Pencil className="size-3.5" aria-hidden="true" />
                    <span>{tDecks("editDeck")}</span>
                  </Button>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={accountPaused}
                    onClick={() => {
                      setDeleteDeckError(null);
                      setDeleteDeckOpen(true);
                    }}
                    data-testid="editor-delete-deck-button"
                    className="min-h-11 text-danger-text hover:bg-danger-soft hover:text-danger-text"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                    <span>{tDecks("deleteDeck")}</span>
                  </Button>
                </div>
              ) : null}
            </section>

            {cards.length === 0 ? (
              <section
                data-testid="deck-cards-empty"
                className="rounded-xl border border-border bg-card p-6 text-center shadow-xs sm:p-8"
              >
                <h2 className="font-display text-lg font-semibold text-card-foreground">
                  {t("emptyTitle")}
                </h2>
                <p className="mt-1.5 text-sm text-muted-foreground">
                  {t("emptyDescription")}
                </p>
              </section>
            ) : (
              <div data-testid="deck-cards-list" className="space-y-4">
                {cards.map((card) => (
                  <DeckCardItem
                    key={card.card_id}
                    card={card}
                    disabled={accountPaused}
                    disputing={disputingCardId === card.card_id}
                    appealing={appealingCardId === card.card_id}
                    appealUnavailable={appealUnavailableCards.has(card.card_id)}
                    onEdit={
                      isCustomDeck
                        ? (target) => {
                            setCardFormError(null);
                            setCardEditor({
                              open: true,
                              mode: "edit",
                              card: target,
                            });
                          }
                        : undefined
                    }
                    onDelete={
                      isCustomDeck
                        ? (target) => {
                            setDeleteCardError(null);
                            setPendingDeleteCard(target);
                          }
                        : undefined
                    }
                    onDispute={(target) => {
                      void handleDisputeCard(target);
                    }}
                    onAppeal={(target) => {
                      void handleAppealCard(target);
                    }}
                  />
                ))}
              </div>
            )}
          </>
        ) : null}
      </main>

      <DeckCardEditorDialog
        open={cardEditor.open}
        mode={cardEditor.open ? cardEditor.mode : "create"}
        card={cardEditor.open && cardEditor.mode === "edit" ? cardEditor.card : null}
        deckLanguage={deck?.language ?? defaultLanguage}
        submitting={addCardMutation.isPending || updateCardMutation.isPending}
        error={cardFormError}
        onOpenChange={(open) => {
          if (!open) {
            setCardEditor({ open: false });
            setCardFormError(null);
          }
        }}
        onSubmit={(values) => {
          void handleSaveCard(values);
        }}
      />

      <DeckFormDialog
        open={deckFormOpen}
        mode="edit"
        deck={deck}
        defaultLanguage={deck?.language ?? defaultLanguage}
        submitting={updateDeckMutation.isPending}
        error={deckFormErrorCode ? tErrors(deckFormErrorCode) : null}
        showVerifyEmailLink={deckFormErrorCode === "EMAIL_NOT_VERIFIED"}
        onOpenChange={(open) => {
          if (!open) {
            setDeckFormOpen(false);
            setDeckFormErrorCode(null);
          }
        }}
        onSubmit={(values) => {
          void handleSaveDeck(values);
        }}
      />

      <AdminConfirmDialog
        open={deleteDeckOpen}
        title={
          deck
            ? tDecks("deleteDialog.title", { title: deck.title })
            : tDecks("deleteDialog.confirm")
        }
        description={tDecks("deleteDialog.description")}
        confirmLabel={tDecks("deleteDialog.confirm")}
        cancelLabel={tDecks("deleteDialog.cancel")}
        submittingLabel={tDecks("deleteDialog.submitting")}
        destructive
        submitting={removeDeckMutation.isPending}
        error={deleteDeckError}
        testId="editor-delete-deck-dialog"
        onOpenChange={(open) => {
          if (!open) {
            setDeleteDeckOpen(false);
            setDeleteDeckError(null);
          }
        }}
        onConfirm={() => {
          void handleConfirmDeleteDeck();
        }}
      />

      <AdminConfirmDialog
        open={pendingDeleteCard !== null}
        title={
          pendingDeleteCard
            ? t("deleteCardTitle", { word: pendingDeleteCard.front })
            : t("deleteCardConfirm")
        }
        description={t("deleteCardDescription")}
        confirmLabel={t("deleteCardConfirm")}
        cancelLabel={t("deleteCardCancel")}
        submittingLabel={t("deletingCard")}
        destructive
        submitting={deleteCardMutation.isPending}
        error={deleteCardError}
        testId="delete-deck-card-dialog"
        onOpenChange={(open) => {
          if (!open) {
            setPendingDeleteCard(null);
            setDeleteCardError(null);
          }
        }}
        onConfirm={() => {
          void handleConfirmDeleteCard();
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
