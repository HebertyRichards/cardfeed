"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  FolderPlus,
  Globe,
  Layers,
  Plus,
  RefreshCw,
  Search,
  UserRound,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { AccountPausedNotice } from "@/components/features/AccountPausedNotice";
import { AdminConfirmDialog } from "@/components/features/AdminConfirmDialog";
import {
  DeckFormDialog,
  type DeckFormValues,
} from "@/components/features/DeckFormDialog";
import { DeckSummaryCard } from "@/components/features/DeckSummaryCard";
import { PublicDeckCard } from "@/components/features/PublicDeckCard";
import { PublicDeckPreviewDialog } from "@/components/features/PublicDeckPreviewDialog";
import { WhatsNewHeaderButton } from "@/components/features/WhatsNewHeaderButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Toast } from "@/components/ui/Toast";
import { extractSafeErrorCode, type AppErrorCode } from "@/lib/errors";
import { cn } from "@/lib/utils";
import {
  DECK_LIMITS,
  type DeckOut,
  type PublicDeckOut,
} from "@/schema/decks";
import { useTRPC } from "@/server/trpc/client";

type DecksTab = "mine" | "public";

const FALLBACK_DECK_ID = "00000000-0000-4000-8000-000000000000";
const TARGET_LANGUAGES = ["en-US"] as const;

export function DecksPageClient({
  defaultLanguage,
}: {
  defaultLanguage: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const trpc = useTRPC();

  const tApp = useTranslations("app");
  const tNav = useTranslations("study.nav");
  const t = useTranslations("decks");
  const tErrors = useTranslations("errors");
  const tUi = useTranslations("ui");

  const languageSelectId = useId();
  const searchInputId = useId();

  const [activeTab, setActiveTab] = useState<DecksTab>("mine");
  const [language, setLanguage] = useState(defaultLanguage);

  // Create / Edit deck modal
  const [formState, setFormState] = useState<
    { open: false } | { open: true; mode: "create" } | { open: true; mode: "edit"; deck: DeckOut }
  >({ open: false });
  const [formErrorCode, setFormErrorCode] = useState<AppErrorCode | null>(null);

  // Delete deck modal
  const [pendingDeleteDeck, setPendingDeleteDeck] = useState<DeckOut | null>(
    null,
  );
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [togglingDeckId, setTogglingDeckId] = useState<string | null>(null);

  // Public search & preview state
  const [searchDraft, setSearchDraft] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [previewDeck, setPreviewDeck] = useState<PublicDeckOut | null>(null);
  const [copyingDeckId, setCopyingDeckId] = useState<string | null>(null);
  const [publicActionError, setPublicActionError] = useState<string | null>(
    null,
  );
  const [copiedDeck, setCopiedDeck] = useState<DeckOut | null>(null);

  const [pausedByMutation, setPausedByMutation] = useState(false);
  const [toast, setToast] = useState<{
    id: number;
    tone: "success" | "error" | "info";
    message: string;
  } | null>(null);

  const myDecksQuery = useQuery({
    ...trpc.decks.list.queryOptions({ language }),
    retry: false,
  });

  const publicDecksQuery = useQuery({
    ...trpc.decks.publicList.queryOptions({
      language,
      q: searchQuery || undefined,
    }),
    enabled: activeTab === "public",
    retry: false,
  });

  const publicCardsQuery = useQuery({
    ...trpc.decks.publicCards.queryOptions({
      deck_id: previewDeck?.deck_id ?? FALLBACK_DECK_ID,
    }),
    enabled: previewDeck !== null,
    retry: false,
  });

  const createDeckMutation = useMutation(trpc.decks.create.mutationOptions());
  const updateDeckMutation = useMutation(trpc.decks.update.mutationOptions());
  const removeDeckMutation = useMutation(trpc.decks.remove.mutationOptions());
  const copyPublicMutation = useMutation(
    trpc.decks.copyPublic.mutationOptions(),
  );

  function showToast(tone: "success" | "error" | "info", message: string) {
    setToast((prev) => ({ id: (prev?.id ?? 0) + 1, tone, message }));
  }

  function handleAuthOrPause(code: AppErrorCode): boolean {
    if (code === "UNAUTHORIZED") {
      queryClient.clear();
      router.replace("/login?next=/decks");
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
      (myDecksQuery.isError ? myDecksQuery.error : null) ??
      (publicDecksQuery.isError ? publicDecksQuery.error : null);
    if (!err) return;
    if (extractSafeErrorCode(err) === "UNAUTHORIZED") {
      queryClient.clear();
      router.replace("/login?next=/decks");
    }
  }, [
    myDecksQuery.error,
    myDecksQuery.isError,
    publicDecksQuery.error,
    publicDecksQuery.isError,
    queryClient,
    router,
  ]);

  async function handleSaveDeck(values: DeckFormValues) {
    if (!formState.open) return;
    setFormErrorCode(null);

    try {
      if (formState.mode === "create") {
        await createDeckMutation.mutateAsync({
          language: values.language,
          title: values.title,
          description: values.description,
        });
        setLanguage(values.language);
        showToast("success", t("toasts.created"));
      } else {
        await updateDeckMutation.mutateAsync({
          deck_id: formState.deck.deck_id,
          title: values.title,
          description: values.description,
        });
        showToast("success", t("toasts.updated"));
      }
      setFormState({ open: false });
      await queryClient.invalidateQueries({
        queryKey: trpc.decks.list.queryKey({ language: values.language }),
      });
    } catch (error: unknown) {
      const code = extractSafeErrorCode(error);
      if (handleAuthOrPause(code)) {
        if (code === "ACCOUNT_PAUSED") {
          setFormState({ open: false });
        }
        return;
      }
      setFormErrorCode(code);
    }
  }

  async function handleToggleActive(deck: DeckOut, active: boolean) {
    if (togglingDeckId !== null) return;
    setTogglingDeckId(deck.deck_id);
    try {
      await updateDeckMutation.mutateAsync({
        deck_id: deck.deck_id,
        active,
      });
      await myDecksQuery.refetch();
    } catch (error: unknown) {
      const code = extractSafeErrorCode(error);
      if (handleAuthOrPause(code)) return;
      showToast("error", tErrors(code));
    } finally {
      setTogglingDeckId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!pendingDeleteDeck || removeDeckMutation.isPending) return;
    setDeleteError(null);
    try {
      await removeDeckMutation.mutateAsync({
        deck_id: pendingDeleteDeck.deck_id,
      });
      setPendingDeleteDeck(null);
      showToast("success", t("toasts.deleted"));
      await myDecksQuery.refetch();
    } catch (error: unknown) {
      const code = extractSafeErrorCode(error);
      if (handleAuthOrPause(code)) {
        if (code === "ACCOUNT_PAUSED") {
          setPendingDeleteDeck(null);
        }
        return;
      }
      setDeleteError(tErrors(code));
    }
  }

  async function handleCopyPublicDeck(deck: PublicDeckOut) {
    if (copyingDeckId !== null) return;
    setCopyingDeckId(deck.deck_id);
    setPublicActionError(null);
    setCopiedDeck(null);
    try {
      const created = await copyPublicMutation.mutateAsync({
        deck_id: deck.deck_id,
      });
      setCopiedDeck(created);
      setPreviewDeck(null);
      showToast("success", t("toasts.copied"));
      await queryClient.invalidateQueries({
        queryKey: trpc.decks.list.queryKey({ language: created.language }),
      });
    } catch (error: unknown) {
      const code = extractSafeErrorCode(error);
      if (handleAuthOrPause(code)) {
        if (code === "ACCOUNT_PAUSED") {
          setPreviewDeck(null);
        }
        return;
      }
      setPublicActionError(tErrors(code));
    } finally {
      setCopyingDeckId(null);
    }
  }

  function handleSearchSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPublicActionError(null);
    setSearchQuery(searchDraft.trim());
  }

  const decks = myDecksQuery.data?.decks ?? [];
  const publicDecks = publicDecksQuery.data?.decks ?? [];
  const myDecksErrorCode = myDecksQuery.isError
    ? extractSafeErrorCode(myDecksQuery.error)
    : null;
  const publicErrorCode = publicDecksQuery.isError
    ? extractSafeErrorCode(publicDecksQuery.error)
    : null;
  const accountPaused =
    pausedByMutation ||
    myDecksErrorCode === "ACCOUNT_PAUSED" ||
    publicErrorCode === "ACCOUNT_PAUSED";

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
        {accountPaused ? <AccountPausedNotice /> : null}

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="font-mono text-[0.7rem] font-semibold uppercase tracking-widest text-primary">
              {t("eyebrow")}
            </p>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">
              {t("heading")}
            </h1>
            <p className="text-sm text-muted-foreground">{t("subheading")}</p>
          </div>

          <Button
            type="button"
            disabled={accountPaused}
            onClick={() => {
              setFormErrorCode(null);
              setFormState({ open: true, mode: "create" });
            }}
            data-testid="create-deck-button"
            className="min-h-12"
          >
            <Plus className="size-4" aria-hidden="true" />
            <span>{t("createButton")}</span>
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div
            role="tablist"
            aria-label={t("heading")}
            className="flex flex-wrap gap-2"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "mine"}
              data-testid="decks-tab-mine"
              onClick={() => setActiveTab("mine")}
              className={cn(
                "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                activeTab === "mine"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "border border-border bg-card text-foreground hover:bg-secondary",
              )}
            >
              <Layers className="size-4" aria-hidden="true" />
              <span>{t("tabs.mine")}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "public"}
              data-testid="decks-tab-public"
              onClick={() => {
                setPublicActionError(null);
                setActiveTab("public");
              }}
              className={cn(
                "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                activeTab === "public"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "border border-border bg-card text-foreground hover:bg-secondary",
              )}
            >
              <Globe className="size-4" aria-hidden="true" />
              <span>{t("tabs.public")}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <Label htmlFor={languageSelectId} className="text-xs">
              {t("languageLabel")}
            </Label>
            <select
              id={languageSelectId}
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
              data-testid="decks-language-select"
              className="h-10 rounded-md border border-input bg-card px-2.5 text-xs font-medium text-foreground shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              {TARGET_LANGUAGES.map((code) => (
                <option key={code} value={code}>
                  {t(`languages.${code}`)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {activeTab === "mine" ? (
          myDecksQuery.isPending ? (
            <div
              aria-label={t("loading")}
              aria-busy="true"
              className="space-y-4"
            >
              <DeckSummaryCard loading />
              <DeckSummaryCard loading />
            </div>
          ) : myDecksQuery.isError ? (
            <section
              role="alert"
              data-testid="decks-error"
              className="rounded-xl border border-destructive/40 bg-card p-6 text-center shadow-xs"
            >
              <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-danger-soft text-danger-text">
                <AlertCircle className="size-5" aria-hidden="true" />
              </div>
              <h2 className="mt-3 font-display text-lg font-semibold text-card-foreground">
                {t("errorTitle")}
              </h2>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {myDecksErrorCode ? tErrors(myDecksErrorCode) : null}
              </p>
              <Button
                type="button"
                className="mt-5 min-h-12"
                onClick={() => {
                  void myDecksQuery.refetch();
                }}
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                <span>{t("retry")}</span>
              </Button>
            </section>
          ) : decks.length === 0 ? (
            <section
              data-testid="decks-empty"
              className="rounded-xl border border-border bg-card p-6 text-center shadow-xs sm:p-8"
            >
              <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-accent text-accent-foreground">
                <FolderPlus className="size-5" aria-hidden="true" />
              </div>
              <h2 className="mt-3 font-display text-xl font-semibold text-card-foreground">
                {t("emptyTitle")}
              </h2>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {t("emptyDescription")}
              </p>
            </section>
          ) : (
            <div data-testid="my-decks-list" className="space-y-4">
              {decks.map((deck) => (
                <DeckSummaryCard
                  key={deck.deck_id}
                  deck={deck}
                  disabled={accountPaused}
                  togglingActive={togglingDeckId === deck.deck_id}
                  onToggleActive={(target, nextActive) => {
                    void handleToggleActive(target, nextActive);
                  }}
                  onEdit={(target) => {
                    setFormErrorCode(null);
                    setFormState({ open: true, mode: "edit", deck: target });
                  }}
                  onDelete={(target) => {
                    setDeleteError(null);
                    setPendingDeleteDeck(target);
                  }}
                />
              ))}
            </div>
          )
        ) : (
          <section className="space-y-4" aria-label={t("tabs.public")}>
            <form
              onSubmit={handleSearchSubmit}
              className="rounded-xl border border-border bg-card p-4 shadow-xs"
            >
              <Label htmlFor={searchInputId}>{t("public.searchLabel")}</Label>
              <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                <Input
                  id={searchInputId}
                  value={searchDraft}
                  onChange={(event) => setSearchDraft(event.target.value)}
                  placeholder={t("public.searchPlaceholder")}
                  maxLength={DECK_LIMITS.searchQuery}
                  data-testid="public-deck-search-input"
                  className="h-12 text-base md:text-base"
                />
                <div className="flex gap-2">
                  <Button
                    type="submit"
                    data-testid="public-deck-search-submit"
                    className="min-h-12 flex-1 sm:flex-none"
                  >
                    <Search className="size-4" aria-hidden="true" />
                    <span>{t("public.searchButton")}</span>
                  </Button>
                  {searchQuery ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setSearchDraft("");
                        setSearchQuery("");
                      }}
                      className="min-h-12"
                    >
                      {t("public.clearButton")}
                    </Button>
                  ) : null}
                </div>
              </div>
            </form>

            {publicActionError ? (
              <div
                role="alert"
                data-testid="public-decks-action-error"
                className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-danger-soft px-4 py-3 text-sm text-danger-text"
              >
                <AlertCircle
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{publicActionError}</span>
              </div>
            ) : null}

            {copiedDeck ? (
              <div
                role="status"
                data-testid="public-deck-copied-banner"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-success-soft px-4 py-3 text-sm text-success-text"
              >
                <span>{t("toasts.copied")}</span>
                <Button asChild size="sm" variant="outline" className="min-h-10 bg-background text-foreground">
                  <Link href={`/decks/${copiedDeck.deck_id}`}>
                    {t("public.openCopiedDeck")}
                  </Link>
                </Button>
              </div>
            ) : null}

            {publicDecksQuery.isPending ? (
              <div
                aria-label={t("public.loading")}
                aria-busy="true"
                className="space-y-4"
              >
                <PublicDeckCard loading />
                <PublicDeckCard loading />
              </div>
            ) : publicDecksQuery.isError ? (
              <section
                role="alert"
                data-testid="public-decks-error"
                className="rounded-xl border border-destructive/40 bg-card p-6 text-center shadow-xs"
              >
                <p className="text-sm font-semibold text-foreground">
                  {t("public.errorTitle")}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {publicErrorCode ? tErrors(publicErrorCode) : null}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    void publicDecksQuery.refetch();
                  }}
                  className="mt-4 min-h-12"
                >
                  <RefreshCw className="size-4" aria-hidden="true" />
                  <span>{t("public.retry")}</span>
                </Button>
              </section>
            ) : publicDecks.length === 0 ? (
              <section
                data-testid="public-decks-empty"
                className="rounded-xl border border-border bg-card p-6 text-center shadow-xs"
              >
                <h2 className="font-display text-lg font-semibold text-card-foreground">
                  {t("public.emptyTitle")}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("public.emptyDescription")}
                </p>
              </section>
            ) : (
              <div data-testid="public-decks-list" className="space-y-4">
                {publicDecks.map((deck) => (
                  <PublicDeckCard
                    key={deck.deck_id}
                    deck={deck}
                    disabled={accountPaused}
                    copying={copyingDeckId === deck.deck_id}
                    onViewCards={(target) => {
                      setPublicActionError(null);
                      setPreviewDeck(target);
                    }}
                    onCopy={(target) => {
                      void handleCopyPublicDeck(target);
                    }}
                  />
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      <DeckFormDialog
        open={formState.open}
        mode={formState.open ? formState.mode : "create"}
        deck={formState.open && formState.mode === "edit" ? formState.deck : null}
        defaultLanguage={language}
        submitting={
          createDeckMutation.isPending || updateDeckMutation.isPending
        }
        error={formErrorCode ? tErrors(formErrorCode) : null}
        showVerifyEmailLink={formErrorCode === "EMAIL_NOT_VERIFIED"}
        onOpenChange={(open) => {
          if (!open) {
            setFormState({ open: false });
            setFormErrorCode(null);
          }
        }}
        onSubmit={(values) => {
          void handleSaveDeck(values);
        }}
      />

      <AdminConfirmDialog
        open={pendingDeleteDeck !== null}
        title={
          pendingDeleteDeck
            ? t("deleteDialog.title", { title: pendingDeleteDeck.title })
            : t("deleteDialog.confirm")
        }
        description={t("deleteDialog.description")}
        confirmLabel={t("deleteDialog.confirm")}
        cancelLabel={t("deleteDialog.cancel")}
        submittingLabel={t("deleteDialog.submitting")}
        destructive
        submitting={removeDeckMutation.isPending}
        error={deleteError}
        testId="delete-deck-dialog"
        onOpenChange={(open) => {
          if (!open) {
            setPendingDeleteDeck(null);
            setDeleteError(null);
          }
        }}
        onConfirm={() => {
          void handleConfirmDelete();
        }}
      />

      <PublicDeckPreviewDialog
        open={previewDeck !== null}
        deck={previewDeck}
        data={publicCardsQuery.data ?? null}
        loading={previewDeck !== null && publicCardsQuery.isPending}
        error={
          previewDeck !== null && publicCardsQuery.isError
            ? tErrors(extractSafeErrorCode(publicCardsQuery.error))
            : null
        }
        copying={
          previewDeck !== null && copyingDeckId === previewDeck.deck_id
        }
        copyError={publicActionError}
        disabled={accountPaused}
        onOpenChange={(open) => {
          if (!open) {
            setPreviewDeck(null);
          }
        }}
        onRetry={() => {
          void publicCardsQuery.refetch();
        }}
        onCopy={(target) => {
          void handleCopyPublicDeck(target);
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
