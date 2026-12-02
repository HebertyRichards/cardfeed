export const WHATS_NEW_LAST_SEEN_KEY = "cardfeed_changelog_seen_at";

const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeChangelogLastSeen(callback: () => void): () => void {
  listeners.add(callback);
  if (typeof window === "undefined") {
    return () => {
      listeners.delete(callback);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === WHATS_NEW_LAST_SEEN_KEY) {
      callback();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

export function getNewestPublishedAt(
  entries: readonly { published_at: string }[],
): string | null {
  let newestIso: string | null = null;
  let newestMs = -Infinity;

  for (const entry of entries) {
    const ms = Date.parse(entry.published_at);
    if (!Number.isNaN(ms) && ms > newestMs) {
      newestMs = ms;
      newestIso = entry.published_at;
    }
  }

  return newestIso;
}

export function hasUnreadChangelog(
  entries: readonly { published_at: string }[],
  lastSeenAt: string | null,
): boolean {
  const newestIso = getNewestPublishedAt(entries);
  if (!newestIso) {
    return false;
  }

  if (!lastSeenAt) {
    return true;
  }

  const lastSeenMs = Date.parse(lastSeenAt);
  if (Number.isNaN(lastSeenMs)) {
    return true;
  }

  return Date.parse(newestIso) > lastSeenMs;
}

// Only the last-seen changelog timestamp is stored in localStorage; never session or user data.
export function readChangelogLastSeen(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const value = window.localStorage.getItem(WHATS_NEW_LAST_SEEN_KEY);
    if (!value) return null;
    return Number.isNaN(Date.parse(value)) ? null : value;
  } catch {
    return null;
  }
}

export function writeChangelogLastSeen(publishedAtIso: string): void {
  if (typeof window === "undefined") {
    return;
  }
  if (Number.isNaN(Date.parse(publishedAtIso))) {
    return;
  }
  try {
    window.localStorage.setItem(WHATS_NEW_LAST_SEEN_KEY, publishedAtIso);
    notifyListeners();
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}
