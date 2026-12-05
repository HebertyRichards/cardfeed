"use client";

import { useId, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Megaphone,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { useFormatter, useTimeZone, useTranslations } from "next-intl";
import { AdminAiUsageOverview } from "@/components/features/AdminAiUsageOverview";
import { AdminChangelogEditorDialog } from "@/components/features/AdminChangelogEditorDialog";
import { AdminConfirmDialog } from "@/components/features/AdminConfirmDialog";
import { AdminShellHeader } from "@/components/features/AdminShellHeader";
import { AdminUserDetailPanel } from "@/components/features/AdminUserDetailPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Toast } from "@/components/ui/Toast";
import { formatApiDateTime } from "@/i18n/format";
import { extractSafeErrorCode } from "@/lib/errors";
import { cn } from "@/lib/utils";
import type { AdminAction, AdminUser } from "@/schema/admin";
import type { AdminChangelogEntry } from "@/schema/changelog";
import { useTRPC } from "@/server/trpc/client";

type ConsoleTab = "users" | "aiUsage" | "actions" | "changelog";

const ACTIONS_PAGE_SIZE = 50;
const FALLBACK_USER_ID = "00000000-0000-4000-8000-000000000000";

function userStatusVariant(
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

export function AdminPageClient({ adminEmail }: { adminEmail: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const format = useFormatter();
  const timeZone = useTimeZone();
  const t = useTranslations("admin.console");
  const tHealth = useTranslations("health");
  const tErrors = useTranslations("errors");
  const tUi = useTranslations("ui");

  const searchInputId = useId();

  const [activeTab, setActiveTab] = useState<ConsoleTab>("users");
  const [toast, setToast] = useState<{
    id: number;
    tone: "success" | "error" | "info";
    message: string;
  } | null>(null);

  // Users tab state
  const [searchDraft, setSearchDraft] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [userUsageDays, setUserUsageDays] = useState<7 | 30 | 90>(30);
  const [grantError, setGrantError] = useState<{
    userId: string;
    message: string;
  } | null>(null);
  const [promoError, setPromoError] = useState<{
    userId: string;
    message: string;
  } | null>(null);
  const [endCourtesyOpen, setEndCourtesyOpen] = useState(false);
  const [endCourtesyError, setEndCourtesyError] = useState<string | null>(null);

  // AI usage overview state
  const [overviewDays, setOverviewDays] = useState<7 | 30 | 90>(30);

  // Action log paging state (keyed by first page's dataUpdatedAt so refetches reset extra pages)
  const [pagedActions, setPagedActions] = useState<{
    version: number;
    extra: AdminAction[];
    hasMoreOverride: boolean | null;
    loadMoreError: string | null;
  }>({
    version: 0,
    extra: [],
    hasMoreOverride: null,
    loadMoreError: null,
  });
  const [loadingMoreActions, setLoadingMoreActions] = useState(false);

  // Changelog editor state
  const [changelogEditor, setChangelogEditor] = useState<
    | { open: false }
    | { open: true; mode: "create" }
    | { open: true; mode: "edit"; entry: AdminChangelogEntry }
  >({ open: false });
  const [changelogEditorError, setChangelogEditorError] = useState<
    string | null
  >(null);
  const [publishingEntryId, setPublishingEntryId] = useState<string | null>(
    null,
  );
  const [pendingDeleteEntry, setPendingDeleteEntry] =
    useState<AdminChangelogEntry | null>(null);
  const [deleteEntryError, setDeleteEntryError] = useState<string | null>(null);

  const healthQuery = useQuery({
    ...trpc.health.ready.queryOptions(),
    retry: false,
  });

  const usersQuery = useQuery({
    ...trpc.admin.users.queryOptions({
      q: searchQuery || undefined,
      limit: 50,
    }),
    retry: false,
  });

  const userDetailQuery = useQuery({
    ...trpc.admin.userDetail.queryOptions({
      user_id: selectedUserId ?? FALLBACK_USER_ID,
    }),
    enabled: selectedUserId !== null,
    retry: false,
  });

  const userAiUsageQuery = useQuery({
    ...trpc.admin.userAiUsage.queryOptions({
      user_id: selectedUserId ?? FALLBACK_USER_ID,
      days: userUsageDays,
    }),
    enabled: selectedUserId !== null,
    retry: false,
  });

  const aiUsageOverviewQuery = useQuery({
    ...trpc.admin.aiUsage.queryOptions({ days: overviewDays }),
    enabled: activeTab === "aiUsage",
    retry: false,
  });

  const actionsQuery = useQuery({
    ...trpc.admin.actions.queryOptions({ limit: ACTIONS_PAGE_SIZE }),
    enabled: activeTab === "actions",
    retry: false,
  });

  const changelogQuery = useQuery({
    ...trpc.changelog.adminList.queryOptions(),
    enabled: activeTab === "changelog",
    retry: false,
  });

  const grantCourtesyMutation = useMutation(
    trpc.admin.grantCourtesy.mutationOptions(),
  );
  const grantPromoMutation = useMutation(
    trpc.admin.grantPromo.mutationOptions(),
  );
  const endCourtesyMutation = useMutation(
    trpc.admin.endCourtesy.mutationOptions(),
  );
  const createChangelogMutation = useMutation(
    trpc.changelog.create.mutationOptions(),
  );
  const updateChangelogMutation = useMutation(
    trpc.changelog.update.mutationOptions(),
  );
  const publishChangelogMutation = useMutation(
    trpc.changelog.publish.mutationOptions(),
  );
  const deleteChangelogMutation = useMutation(
    trpc.changelog.remove.mutationOptions(),
  );

  function showToast(tone: "success" | "error" | "info", message: string) {
    setToast((prev) => ({ id: (prev?.id ?? 0) + 1, tone, message }));
  }

  function formatError(error: unknown): string {
    return tErrors(extractSafeErrorCode(error));
  }

  function handleSearchSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearchQuery(searchDraft.trim());
  }

  function handleSelectUser(userId: string) {
    setSelectedUserId(userId);
    setGrantError(null);
    setPromoError(null);
    setEndCourtesyError(null);
  }

  async function handleGrantCourtesy(days: number, reason: string) {
    if (!selectedUserId) return;
    const targetUserId = selectedUserId;
    setGrantError(null);
    try {
      const updated = await grantCourtesyMutation.mutateAsync({
        user_id: targetUserId,
        days,
        reason,
      });
      queryClient.setQueryData(
        trpc.admin.userDetail.queryKey({ user_id: targetUserId }),
        updated,
      );
      showToast("success", t("users.courtesy.grantedToast"));
      await Promise.all([
        usersQuery.refetch(),
        queryClient.invalidateQueries({
          queryKey: trpc.admin.actions.queryKey({ limit: ACTIONS_PAGE_SIZE }),
        }),
      ]);
    } catch (error: unknown) {
      setGrantError({ userId: targetUserId, message: formatError(error) });
    }
  }

  async function handleGrantPromo(
    credits: number,
    days: number,
    reason: string,
  ): Promise<boolean> {
    if (!selectedUserId) return false;
    const targetUserId = selectedUserId;
    setPromoError(null);
    try {
      await grantPromoMutation.mutateAsync({
        user_id: targetUserId,
        credits,
        days,
        reason,
      });
      showToast("success", t("users.promo.grantedToast"));
      await queryClient.invalidateQueries({
        queryKey: trpc.admin.actions.queryKey({ limit: ACTIONS_PAGE_SIZE }),
      });
      return true;
    } catch (error: unknown) {
      setPromoError({ userId: targetUserId, message: formatError(error) });
      return false;
    }
  }

  async function handleConfirmEndCourtesy(reason?: string) {
    if (!selectedUserId || !reason) return;
    setEndCourtesyError(null);
    try {
      const updated = await endCourtesyMutation.mutateAsync({
        user_id: selectedUserId,
        reason,
      });
      queryClient.setQueryData(
        trpc.admin.userDetail.queryKey({ user_id: selectedUserId }),
        updated,
      );
      setEndCourtesyOpen(false);
      showToast("success", t("users.courtesy.endedToast"));
      await Promise.all([
        usersQuery.refetch(),
        queryClient.invalidateQueries({
          queryKey: trpc.admin.actions.queryKey({ limit: ACTIONS_PAGE_SIZE }),
        }),
      ]);
    } catch (error: unknown) {
      setEndCourtesyError(formatError(error));
    }
  }

  const actionsPageVersion = actionsQuery.dataUpdatedAt;
  const extraActions =
    pagedActions.version === actionsPageVersion ? pagedActions.extra : [];
  const hasMoreActionsOverride =
    pagedActions.version === actionsPageVersion
      ? pagedActions.hasMoreOverride
      : null;
  const actionsLoadMoreError =
    pagedActions.version === actionsPageVersion
      ? pagedActions.loadMoreError
      : null;

  const baseActions = actionsQuery.data?.actions ?? [];
  const allActions = (() => {
    const seen = new Set<string>();
    const combined: AdminAction[] = [];
    for (const item of [...baseActions, ...extraActions]) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        combined.push(item);
      }
    }
    return combined;
  })();

  const canLoadMoreActions =
    hasMoreActionsOverride !== null
      ? hasMoreActionsOverride
      : baseActions.length >= ACTIONS_PAGE_SIZE;

  async function handleLoadMoreActions() {
    if (loadingMoreActions || allActions.length === 0) return;
    const oldest = allActions[allActions.length - 1]!;
    const requestVersion = actionsPageVersion;
    setLoadingMoreActions(true);
    setPagedActions((prev) =>
      prev.version === requestVersion
        ? { ...prev, loadMoreError: null }
        : {
            version: requestVersion,
            extra: [],
            hasMoreOverride: null,
            loadMoreError: null,
          },
    );
    try {
      const nextPage = await queryClient.fetchQuery(
        trpc.admin.actions.queryOptions({
          limit: ACTIONS_PAGE_SIZE,
          before: oldest.created_at,
        }),
      );
      setPagedActions((prev) => {
        const baseExtra = prev.version === requestVersion ? prev.extra : [];
        const baseHasMore =
          prev.version === requestVersion ? prev.hasMoreOverride : null;
        return {
          version: requestVersion,
          extra: [...baseExtra, ...nextPage.actions],
          hasMoreOverride:
            nextPage.actions.length < ACTIONS_PAGE_SIZE ? false : baseHasMore,
          loadMoreError: null,
        };
      });
    } catch (error: unknown) {
      setPagedActions((prev) => ({
        version: requestVersion,
        extra: prev.version === requestVersion ? prev.extra : [],
        hasMoreOverride:
          prev.version === requestVersion ? prev.hasMoreOverride : null,
        loadMoreError: formatError(error),
      }));
    } finally {
      setLoadingMoreActions(false);
    }
  }

  async function handleSaveChangelog(values: { title: string; body: string }) {
    if (!changelogEditor.open) return;
    setChangelogEditorError(null);
    try {
      if (changelogEditor.mode === "create") {
        await createChangelogMutation.mutateAsync(values);
        showToast("success", t("changelog.createdToast"));
      } else {
        await updateChangelogMutation.mutateAsync({
          entry_id: changelogEditor.entry.id,
          ...values,
        });
        showToast("success", t("changelog.updatedToast"));
      }
      setChangelogEditor({ open: false });
      await Promise.all([
        changelogQuery.refetch(),
        queryClient.invalidateQueries({
          queryKey: trpc.admin.actions.queryKey({ limit: ACTIONS_PAGE_SIZE }),
        }),
      ]);
    } catch (error: unknown) {
      setChangelogEditorError(formatError(error));
    }
  }

  async function handlePublishChangelog(entry: AdminChangelogEntry) {
    if (publishingEntryId !== null) return;
    setPublishingEntryId(entry.id);
    try {
      await publishChangelogMutation.mutateAsync({ entry_id: entry.id });
      showToast("success", t("changelog.publishedToast"));
      await Promise.all([
        changelogQuery.refetch(),
        queryClient.invalidateQueries({
          queryKey: trpc.admin.actions.queryKey({ limit: ACTIONS_PAGE_SIZE }),
        }),
      ]);
    } catch (error: unknown) {
      showToast("error", formatError(error));
    } finally {
      setPublishingEntryId(null);
    }
  }

  async function handleConfirmDeleteChangelog() {
    if (!pendingDeleteEntry) return;
    setDeleteEntryError(null);
    try {
      await deleteChangelogMutation.mutateAsync({
        entry_id: pendingDeleteEntry.id,
      });
      setPendingDeleteEntry(null);
      showToast("success", t("changelog.deletedToast"));
      await Promise.all([
        changelogQuery.refetch(),
        queryClient.invalidateQueries({
          queryKey: trpc.admin.actions.queryKey({ limit: ACTIONS_PAGE_SIZE }),
        }),
      ]);
    } catch (error: unknown) {
      setDeleteEntryError(formatError(error));
    }
  }

  const users = usersQuery.data?.users ?? [];
  const selectedUserFromList =
    selectedUserId !== null
      ? (users.find((u) => u.id === selectedUserId) ?? null)
      : null;
  const activeUser = userDetailQuery.data ?? selectedUserFromList;
  const changelogEntries = changelogQuery.data?.entries ?? [];

  return (
    <div className="min-h-dvh bg-background">
      <AdminShellHeader activeSection="console" adminEmail={adminEmail} />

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

        <section
          aria-labelledby="admin-health-heading"
          data-testid="admin-service-status"
          className="rounded-xl border border-border bg-card p-4 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                id="admin-health-heading"
                className="text-sm font-semibold text-card-foreground"
              >
                {tHealth("heading")}
              </h2>
              <p className="text-xs text-muted-foreground">
                {tHealth("subheading")}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={healthQuery.isFetching}
              onClick={() => {
                void healthQuery.refetch();
              }}
            >
              {!healthQuery.isFetching ? (
                <RefreshCw className="size-3.5" aria-hidden="true" />
              ) : null}
              <span>
                {healthQuery.isFetching
                  ? tHealth("refreshing")
                  : tHealth("refresh")}
              </span>
            </Button>
          </div>

          {healthQuery.isPending ? (
            <div
              aria-label={tHealth("loadingLabel")}
              aria-busy="true"
              className="mt-3 flex flex-wrap gap-2"
            >
              <Skeleton className="h-7 w-24 rounded-full" />
              <Skeleton className="h-7 w-36 rounded-full" />
              <Skeleton className="h-7 w-28 rounded-full" />
            </div>
          ) : healthQuery.isError ? (
            <p
              role="alert"
              className="mt-3 rounded-lg border border-destructive/30 bg-danger-soft px-3 py-2 text-xs text-danger-text"
            >
              {formatError(healthQuery.error)}
            </p>
          ) : (
            (() => {
              const health = healthQuery.data;
              const isReady = health.state === "ready";
              const databaseStatus =
                health.state === "unreachable"
                  ? "unknown"
                  : health.checks.database;
              const redisStatus =
                health.state === "unreachable"
                  ? "unknown"
                  : health.checks.redis;
              return (
                <>
                  <ul className="mt-3 flex flex-wrap gap-2">
                    <li className="flex items-center gap-2 rounded-lg border border-border bg-background/60 px-3 py-1.5 text-xs">
                      <span className="font-medium text-foreground">
                        {tHealth("statusLabel")}
                      </span>
                      <Badge
                        variant={isReady ? "success" : "destructive"}
                        data-testid="health-overall"
                      >
                        {tHealth(`states.${health.state}`)}
                      </Badge>
                    </li>
                    <li className="flex items-center gap-2 rounded-lg border border-border bg-background/60 px-3 py-1.5 text-xs">
                      <span className="font-medium text-foreground">
                        {tHealth("databaseLabel")}
                      </span>
                      <Badge
                        variant={
                          databaseStatus === "ok" ? "success" : "destructive"
                        }
                        data-testid="health-database"
                      >
                        {tHealth(`checkStates.${databaseStatus}`)}
                      </Badge>
                    </li>
                    <li className="flex items-center gap-2 rounded-lg border border-border bg-background/60 px-3 py-1.5 text-xs">
                      <span className="font-medium text-foreground">
                        {tHealth("redisLabel")}
                      </span>
                      <Badge
                        variant={
                          redisStatus === "ok" ? "success" : "destructive"
                        }
                        data-testid="health-redis"
                      >
                        {tHealth(`checkStates.${redisStatus}`)}
                      </Badge>
                    </li>
                  </ul>
                  {health.state === "unreachable" ? (
                    <p
                      role="status"
                      className="mt-3 rounded-lg border border-destructive/30 bg-danger-soft px-3 py-2 text-xs text-danger-text"
                    >
                      {tHealth(`reasons.${health.reason}`)}
                    </p>
                  ) : null}
                </>
              );
            })()
          )}
        </section>

        <Tabs
          value={activeTab}
          onValueChange={(value) => setActiveTab(value as ConsoleTab)}
        >
          <TabsList aria-label={t("heading")}>
            {(
              [
                { id: "users", label: t("tabs.users"), Icon: Users },
                { id: "aiUsage", label: t("tabs.aiUsage"), Icon: BarChart3 },
                { id: "actions", label: t("tabs.actions"), Icon: Activity },
                { id: "changelog", label: t("tabs.changelog"), Icon: Megaphone },
              ] as const
            ).map(({ id, label, Icon }) => (
              <TabsTrigger
                key={id}
                value={id}
                data-testid={`admin-console-tab-${id}`}
              >
                <Icon className="size-4" aria-hidden="true" />
                <span>{label}</span>
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="users">
            <div className="grid gap-5 lg:grid-cols-12">
            <section className="space-y-4 lg:col-span-5">
              <form
                onSubmit={handleSearchSubmit}
                className="rounded-xl border border-border bg-card p-4 shadow-xs"
              >
                <Label htmlFor={searchInputId}>{t("users.searchLabel")}</Label>
                <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                  <Input
                    id={searchInputId}
                    value={searchDraft}
                    onChange={(event) => setSearchDraft(event.target.value)}
                    placeholder={t("users.searchPlaceholder")}
                    maxLength={100}
                    data-testid="admin-user-search-input"
                    className="h-12 text-base md:text-base"
                  />
                  <div className="flex gap-2">
                    <Button
                      type="submit"
                      data-testid="admin-user-search-submit"
                      className="min-h-12 flex-1 sm:flex-none"
                    >
                      <Search className="size-4" aria-hidden="true" />
                      <span>{t("users.searchButton")}</span>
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
                        {t("users.clearButton")}
                      </Button>
                    ) : null}
                  </div>
                </div>
              </form>

              {usersQuery.isPending ? (
                <div
                  aria-label={t("users.loading")}
                  aria-busy="true"
                  className="space-y-2.5"
                >
                  <Skeleton className="h-24 w-full rounded-xl" />
                  <Skeleton className="h-24 w-full rounded-xl" />
                </div>
              ) : usersQuery.isError ? (
                <div
                  role="alert"
                  className="rounded-xl border border-destructive/40 bg-card p-5 text-center shadow-xs"
                >
                  <p className="text-sm font-semibold text-foreground">
                    {t("users.errorTitle")}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatError(usersQuery.error)}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void usersQuery.refetch()}
                    className="mt-3 min-h-12"
                  >
                    <RefreshCw className="size-4" aria-hidden="true" />
                    <span>{t("users.retry")}</span>
                  </Button>
                </div>
              ) : users.length === 0 ? (
                <div className="rounded-xl border border-border bg-card p-6 text-center shadow-xs">
                  <p className="text-sm font-semibold text-foreground">
                    {t("users.emptyTitle")}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("users.emptyDescription")}
                  </p>
                </div>
              ) : (
                <ul className="space-y-2.5" data-testid="admin-users-list">
                  {users.map((user) => {
                    const isSelected = user.id === selectedUserId;
                    const periodEnd = user.current_period_end
                      ? formatApiDateTime(
                          format,
                          user.current_period_end,
                          timeZone,
                        )
                      : null;
                    return (
                      <li key={user.id}>
                        <button
                          type="button"
                          onClick={() => handleSelectUser(user.id)}
                          data-testid={`admin-user-row-${user.id}`}
                          className={cn(
                            "w-full min-h-12 cursor-pointer rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            isSelected
                              ? "border-primary bg-accent/40 shadow-xs"
                              : "border-border bg-card hover:bg-secondary/40",
                          )}
                        >
                          <p className="text-sm font-semibold text-foreground break-all">
                            {user.email}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            <Badge
                              variant={
                                user.plan === "vip" ? "default" : "secondary"
                              }
                            >
                              {user.plan === "vip"
                                ? t("users.planVip")
                                : t("users.planFree")}
                            </Badge>
                            <Badge variant={userStatusVariant(user.status)}>
                              {t(`users.statuses.${user.status}`)}
                            </Badge>
                            {user.levels.map((lvl) => (
                              <Badge
                                key={`${lvl.language}-${lvl.level}`}
                                variant="outline"
                              >
                                {lvl.language} {lvl.level}
                              </Badge>
                            ))}
                          </div>
                          {periodEnd ? (
                            <p className="mt-2 font-mono text-xs text-muted-foreground">
                              {t("users.periodEndLabel")}: {periodEnd}
                            </p>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <div className="lg:col-span-7">
              <AdminUserDetailPanel
                key={selectedUserId ?? "none"}
                user={activeUser}
                userLoading={selectedUserId !== null && userDetailQuery.isPending && !activeUser}
                userError={
                  selectedUserId !== null && userDetailQuery.isError
                    ? formatError(userDetailQuery.error)
                    : null
                }
                usage={userAiUsageQuery.data ?? null}
                usageDays={userUsageDays}
                usageLoading={selectedUserId !== null && userAiUsageQuery.isPending}
                usageError={
                  selectedUserId !== null && userAiUsageQuery.isError
                    ? formatError(userAiUsageQuery.error)
                    : null
                }
                grantSubmitting={grantCourtesyMutation.isPending}
                grantError={
                  grantError?.userId === selectedUserId
                    ? grantError.message
                    : null
                }
                promoSubmitting={grantPromoMutation.isPending}
                promoError={
                  promoError?.userId === selectedUserId
                    ? promoError.message
                    : null
                }
                onRetryUser={() => void userDetailQuery.refetch()}
                onRetryUsage={() => void userAiUsageQuery.refetch()}
                onUsageDaysChange={setUserUsageDays}
                onGrantCourtesy={(days, reason) =>
                  void handleGrantCourtesy(days, reason)
                }
                onGrantPromo={handleGrantPromo}
                onRequestEndCourtesy={() => {
                  setEndCourtesyError(null);
                  setEndCourtesyOpen(true);
                }}
              />
            </div>
            </div>
          </TabsContent>

          <TabsContent value="aiUsage">
            <AdminAiUsageOverview
              data={aiUsageOverviewQuery.data ?? null}
              days={overviewDays}
              loading={aiUsageOverviewQuery.isPending}
              error={
                aiUsageOverviewQuery.isError
                  ? formatError(aiUsageOverviewQuery.error)
                  : null
              }
              onDaysChange={setOverviewDays}
              onRetry={() => void aiUsageOverviewQuery.refetch()}
              onInspectUser={(userId) => {
                handleSelectUser(userId);
                setActiveTab("users");
              }}
            />
          </TabsContent>

          <TabsContent value="actions">
            <section className="space-y-4" aria-label={t("actions.title")}>
            <div className="rounded-xl border border-border bg-card p-5 shadow-xs">
              <h2 className="text-lg font-semibold text-foreground">
                {t("actions.title")}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("actions.description")}
              </p>
            </div>

            {actionsQuery.isPending ? (
              <div
                aria-label={t("actions.loading")}
                aria-busy="true"
                className="space-y-2.5"
              >
                <Skeleton className="h-24 w-full rounded-xl" />
                <Skeleton className="h-24 w-full rounded-xl" />
              </div>
            ) : actionsQuery.isError ? (
              <div
                role="alert"
                className="rounded-xl border border-destructive/40 bg-card p-6 text-center shadow-xs"
              >
                <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-danger-soft text-danger-text">
                  <AlertCircle className="size-5" aria-hidden="true" />
                </div>
                <h3 className="mt-3 text-base font-semibold text-foreground">
                  {t("actions.errorTitle")}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {formatError(actionsQuery.error)}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void actionsQuery.refetch()}
                  className="mt-4 min-h-12"
                >
                  <RefreshCw className="size-4" aria-hidden="true" />
                  <span>{t("actions.retry")}</span>
                </Button>
              </div>
            ) : allActions.length === 0 ? (
              <div className="rounded-xl border border-border bg-card p-6 text-center shadow-xs">
                <h3 className="text-base font-semibold text-foreground">
                  {t("actions.emptyTitle")}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("actions.emptyDescription")}
                </p>
              </div>
            ) : (
              <>
                <ul className="space-y-2.5" data-testid="admin-actions-list">
                  {allActions.map((item) => {
                    const created = formatApiDateTime(
                      format,
                      item.created_at,
                      timeZone,
                    );
                    const until = item.until
                      ? formatApiDateTime(format, item.until, timeZone)
                      : null;
                    return (
                      <li
                        key={item.id}
                        className="rounded-xl border border-border bg-card p-4 shadow-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="outline">
                              {t(`actions.types.${item.action}`)}
                            </Badge>
                            <span className="text-xs text-muted-foreground">
                              {t("actions.byAdmin", {
                                email: item.admin_email,
                              })}
                            </span>
                          </div>
                          {created ? (
                            <time
                              dateTime={item.created_at}
                              className="font-mono text-xs text-muted-foreground"
                            >
                              {created}
                            </time>
                          ) : null}
                        </div>

                        <dl className="mt-2.5 space-y-1 text-xs">
                          {item.target_email ? (
                            <div className="flex flex-wrap gap-1.5">
                              <dt className="font-semibold text-muted-foreground">
                                {t("actions.targetLabel")}:
                              </dt>
                              <dd className="text-foreground break-all">
                                {item.target_email}
                              </dd>
                            </div>
                          ) : null}
                          {item.target_content_id ? (
                            <div className="flex flex-wrap gap-1.5">
                              <dt className="font-semibold text-muted-foreground">
                                {t("actions.contentLabel")}:
                              </dt>
                              <dd className="font-mono text-foreground break-all">
                                {item.target_content_id}
                              </dd>
                            </div>
                          ) : null}
                          {until ? (
                            <div className="flex flex-wrap gap-1.5">
                              <dt className="font-semibold text-muted-foreground">
                                {item.action === "promo_granted"
                                  ? t("actions.creditsUntilLabel")
                                  : t("actions.untilLabel")}
                                :
                              </dt>
                              <dd className="font-mono text-foreground">
                                {until}
                              </dd>
                            </div>
                          ) : null}
                          {item.reason ? (
                            <div className="flex flex-wrap gap-1.5">
                              <dt className="font-semibold text-muted-foreground">
                                {t("actions.reasonLabel")}:
                              </dt>
                              <dd className="text-foreground break-words">
                                {item.reason}
                              </dd>
                            </div>
                          ) : null}
                        </dl>
                      </li>
                    );
                  })}
                </ul>

                {actionsLoadMoreError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
                  >
                    <AlertCircle
                      className="mt-0.5 size-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{actionsLoadMoreError}</span>
                  </div>
                ) : null}

                {canLoadMoreActions ? (
                  <div className="flex justify-center">
                    <Button
                      type="button"
                      variant="outline"
                      loading={loadingMoreActions}
                      onClick={() => void handleLoadMoreActions()}
                      data-testid="actions-load-more-button"
                      className="min-h-12"
                    >
                      {loadingMoreActions
                        ? t("actions.loadingMore")
                        : t("actions.loadMore")}
                    </Button>
                  </div>
                ) : null}
              </>
            )}
          </section>
          </TabsContent>

          <TabsContent value="changelog">
            <section className="space-y-4" aria-label={t("changelog.title")}>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-5 shadow-xs">
              <div className="space-y-1">
                <h2 className="text-lg font-semibold text-foreground">
                  {t("changelog.title")}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {t("changelog.description")}
                </p>
              </div>
              <Button
                type="button"
                data-testid="changelog-new-draft-button"
                onClick={() => {
                  setChangelogEditorError(null);
                  setChangelogEditor({ open: true, mode: "create" });
                }}
                className="min-h-12"
              >
                <Plus className="size-4" aria-hidden="true" />
                <span>{t("changelog.newDraft")}</span>
              </Button>
            </div>

            {changelogQuery.isPending ? (
              <div
                aria-label={t("changelog.loading")}
                aria-busy="true"
                className="space-y-3"
              >
                <Skeleton className="h-32 w-full rounded-xl" />
                <Skeleton className="h-32 w-full rounded-xl" />
              </div>
            ) : changelogQuery.isError ? (
              <div
                role="alert"
                className="rounded-xl border border-destructive/40 bg-card p-6 text-center shadow-xs"
              >
                <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-danger-soft text-danger-text">
                  <AlertCircle className="size-5" aria-hidden="true" />
                </div>
                <h3 className="mt-3 text-base font-semibold text-foreground">
                  {t("changelog.errorTitle")}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {formatError(changelogQuery.error)}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void changelogQuery.refetch()}
                  className="mt-4 min-h-12"
                >
                  <RefreshCw className="size-4" aria-hidden="true" />
                  <span>{t("changelog.retry")}</span>
                </Button>
              </div>
            ) : changelogEntries.length === 0 ? (
              <div className="rounded-xl border border-border bg-card p-6 text-center shadow-xs">
                <h3 className="text-base font-semibold text-foreground">
                  {t("changelog.emptyTitle")}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("changelog.emptyDescription")}
                </p>
              </div>
            ) : (
              <ul className="space-y-3" data-testid="admin-changelog-list">
                {changelogEntries.map((entry) => {
                  const publishedFormatted = entry.published_at
                    ? formatApiDateTime(format, entry.published_at, timeZone)
                    : null;
                  const updatedFormatted = formatApiDateTime(
                    format,
                    entry.updated_at,
                    timeZone,
                  );
                  const isPublishing = publishingEntryId === entry.id;

                  return (
                    <li
                      key={entry.id}
                      data-testid={`admin-changelog-entry-${entry.id}`}
                      className="rounded-xl border border-border bg-card p-5 shadow-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge
                          variant={entry.published_at ? "success" : "warning"}
                        >
                          {entry.published_at
                            ? t("changelog.statusPublished")
                            : t("changelog.statusDraft")}
                        </Badge>
                        <span className="font-mono text-xs text-muted-foreground">
                          {publishedFormatted
                            ? t("changelog.publishedAt", {
                                date: publishedFormatted,
                              })
                            : updatedFormatted
                              ? t("changelog.updatedAt", {
                                  date: updatedFormatted,
                                })
                              : null}
                        </span>
                      </div>

                      <h3 className="mt-2.5 text-base font-semibold text-foreground break-words">
                        {entry.title}
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground whitespace-pre-wrap break-words">
                        {entry.body}
                      </p>

                      <div className="mt-4 flex flex-wrap gap-2 border-t border-border/70 pt-3">
                        <Button
                          type="button"
                          variant="outline"
                          disabled={isPublishing}
                          onClick={() => {
                            setChangelogEditorError(null);
                            setChangelogEditor({
                              open: true,
                              mode: "edit",
                              entry,
                            });
                          }}
                          className="min-h-12"
                        >
                          <Pencil className="size-4" aria-hidden="true" />
                          <span>{t("changelog.edit")}</span>
                        </Button>

                        {!entry.published_at ? (
                          <Button
                            type="button"
                            loading={isPublishing}
                            disabled={publishingEntryId !== null && !isPublishing}
                            onClick={() => void handlePublishChangelog(entry)}
                            data-testid={`changelog-publish-${entry.id}`}
                            className="min-h-12"
                          >
                            <CheckCircle2
                              className="size-4"
                              aria-hidden="true"
                            />
                            <span>
                              {isPublishing
                                ? t("changelog.publishing")
                                : t("changelog.publish")}
                            </span>
                          </Button>
                        ) : null}

                        <Button
                          type="button"
                          variant="destructive"
                          disabled={isPublishing}
                          onClick={() => {
                            setDeleteEntryError(null);
                            setPendingDeleteEntry(entry);
                          }}
                          data-testid={`changelog-delete-${entry.id}`}
                          className="min-h-12"
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                          <span>{t("changelog.delete")}</span>
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          </TabsContent>
        </Tabs>
      </main>

      <AdminConfirmDialog
        open={endCourtesyOpen}
        title={t("users.courtesy.endConfirmTitle", {
          email: activeUser?.email ?? "",
        })}
        description={t("users.courtesy.endConfirmDescription")}
        confirmLabel={t("users.courtesy.endConfirmAction")}
        cancelLabel={t("users.courtesy.cancel")}
        submittingLabel={t("users.courtesy.ending")}
        destructive
        requireReason
        reasonLabel={t("users.courtesy.reasonLabel")}
        reasonPlaceholder={t("users.courtesy.endReasonPlaceholder")}
        submitting={endCourtesyMutation.isPending}
        error={endCourtesyError}
        testId="end-courtesy-confirm-dialog"
        onOpenChange={setEndCourtesyOpen}
        onConfirm={(reason) => void handleConfirmEndCourtesy(reason)}
      />

      <AdminChangelogEditorDialog
        open={changelogEditor.open}
        mode={changelogEditor.open ? changelogEditor.mode : "create"}
        entry={
          changelogEditor.open && changelogEditor.mode === "edit"
            ? changelogEditor.entry
            : null
        }
        submitting={
          createChangelogMutation.isPending || updateChangelogMutation.isPending
        }
        error={changelogEditorError}
        onOpenChange={(open) => {
          if (!open) setChangelogEditor({ open: false });
        }}
        onSubmit={(values) => void handleSaveChangelog(values)}
      />

      <AdminConfirmDialog
        open={pendingDeleteEntry !== null}
        title={t("changelog.deleteConfirmTitle", {
          title: pendingDeleteEntry?.title ?? "",
        })}
        description={t("changelog.deleteConfirmDescription")}
        confirmLabel={t("changelog.deleteConfirmAction")}
        cancelLabel={t("changelog.cancel")}
        submittingLabel={t("changelog.deleting")}
        destructive
        submitting={deleteChangelogMutation.isPending}
        error={deleteEntryError}
        testId="delete-changelog-confirm-dialog"
        onOpenChange={(open) => {
          if (!open) setPendingDeleteEntry(null);
        }}
        onConfirm={() => void handleConfirmDeleteChangelog()}
      />

      {toast ? (
        <Toast
          key={toast.id}
          tone={toast.tone}
          message={toast.message}
          closeLabel={tUi("close")}
          onDismiss={() => setToast(null)}
        />
      ) : null}
    </div>
  );
}
