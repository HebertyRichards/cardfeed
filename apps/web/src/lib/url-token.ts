export function readQueryToken(search: string): string | null {
  const params = new URLSearchParams(search);
  return params.get("token")?.trim() || null;
}

export function buildUrlWithoutToken(
  pathname: string,
  search: string,
  hash: string,
): string | null {
  const params = new URLSearchParams(search);
  if (!params.has("token")) {
    return null;
  }
  params.delete("token");
  const remaining = params.toString();
  return `${pathname}${remaining ? `?${remaining}` : ""}${hash}`;
}

export function readTokenFromWindow(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  return readQueryToken(window.location.search);
}

export function stripTokenFromWindowUrl(): void {
  if (typeof window === "undefined") {
    return;
  }
  const cleanUrl = buildUrlWithoutToken(
    window.location.pathname,
    window.location.search,
    window.location.hash,
  );
  if (cleanUrl !== null) {
    window.history.replaceState(window.history.state, "", cleanUrl);
  }
}
