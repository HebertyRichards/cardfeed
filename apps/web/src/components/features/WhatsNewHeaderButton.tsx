"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { WhatsNewDialog } from "@/components/features/WhatsNewDialog";
import { extractSafeErrorCode } from "@/lib/errors";
import {
  getNewestPublishedAt,
  hasUnreadChangelog,
  readChangelogLastSeen,
  subscribeChangelogLastSeen,
  writeChangelogLastSeen,
} from "@/lib/whats-new";
import { useTRPC } from "@/server/trpc/client";

function getServerSnapshot(): string | null | undefined {
  return undefined;
}

export function WhatsNewHeaderButton({ className }: { className?: string }) {
  const trpc = useTRPC();
  const tErrors = useTranslations("errors");

  const [open, setOpen] = useState(false);
  const lastSeenAt = useSyncExternalStore(
    subscribeChangelogLastSeen,
    readChangelogLastSeen,
    getServerSnapshot,
  );

  const changelogQuery = useQuery({
    ...trpc.changelog.list.queryOptions(),
    retry: false,
    staleTime: 60_000,
  });

  const entries = useMemo(
    () => changelogQuery.data?.entries ?? [],
    [changelogQuery.data?.entries],
  );
  const unread =
    lastSeenAt !== undefined && hasUnreadChangelog(entries, lastSeenAt);

  function markNewestSeen() {
    const newest = getNewestPublishedAt(entries);
    if (newest) {
      writeChangelogLastSeen(newest);
    }
  }

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (nextOpen) {
      markNewestSeen();
    }
  }

  useEffect(() => {
    if (!open || entries.length === 0 || lastSeenAt === undefined) return;
    const newest = getNewestPublishedAt(entries);
    if (newest && hasUnreadChangelog(entries, lastSeenAt)) {
      writeChangelogLastSeen(newest);
    }
  }, [entries, lastSeenAt, open]);

  const errorMessage = changelogQuery.isError
    ? tErrors(extractSafeErrorCode(changelogQuery.error))
    : null;

  return (
    <WhatsNewDialog
      open={open}
      entries={entries}
      hasUnread={unread}
      loading={changelogQuery.isPending}
      error={errorMessage}
      onOpenChange={handleOpenChange}
      onRetry={() => void changelogQuery.refetch()}
      className={className}
    />
  );
}
