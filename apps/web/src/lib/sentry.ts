import type {
  Breadcrumb,
  ErrorEvent,
  Event,
  init,
  RequestEventData,
} from "@sentry/nextjs";

type SentryInitOptions = Parameters<typeof init>[0];
type TransactionEvent = Parameters<
  NonNullable<SentryInitOptions["beforeSendTransaction"]>
>[0];
type StreamedSpan = Parameters<
  NonNullable<SentryInitOptions["beforeSendSpan"]>
>[0];
type SpanData = NonNullable<Event["spans"]>[number]["data"];

const SENSITIVE_KEY_PATTERN =
  /(?:^|[._-])(?:query(?:_?(?:string|params))?|querystring|queryparams|fragment|cookies?|headers?|authorization|password|current_password|new_password|confirm_password|token|secret)(?:$|[._-])|(?:^|[._-])body(?:\.content)?$/i;

const EXACT_DELETED_KEYS = new Set(["search", "hash", "input", "trpc.input"]);

const URL_LIKE_KEY_PATTERN =
  /(?:^|[._-])(?:url|uri|href|target|route|path|pathname|location|from|to|redirect|referer|referrer|endpoint)(?:$|[._-])/i;

const LOOKS_LIKE_URL_OR_HTTP_REQUEST = /^(?:[A-Z]+\s+)?(?:https?:\/\/|\/)/;

const URL_BREADCRUMB_CATEGORIES = new Set([
  "http",
  "fetch",
  "xhr",
  "navigation",
]);

function stripQueryAndHash(value: string): string {
  const queryIndex = value.indexOf("?");
  const hashIndex = value.indexOf("#");
  const cutIndex =
    queryIndex === -1
      ? hashIndex
      : hashIndex === -1
        ? queryIndex
        : Math.min(queryIndex, hashIndex);
  return cutIndex === -1 ? value : value.slice(0, cutIndex);
}

function shouldDeleteDataKey(key: string): boolean {
  const lower = key.toLowerCase();
  return EXACT_DELETED_KEYS.has(lower) || SENSITIVE_KEY_PATTERN.test(lower);
}

function isUrlLikeKey(key: string): boolean {
  return URL_LIKE_KEY_PATTERN.test(key);
}

function scrubUrlAttributeValue(value: unknown): unknown {
  if (typeof value === "string") {
    return stripQueryAndHash(value);
  }
  if (
    typeof value === "object" &&
    value !== null &&
    "value" in value &&
    typeof value.value === "string"
  ) {
    return { ...value, value: stripQueryAndHash(value.value) };
  }
  return value;
}

function scrubRecord(
  record: Record<string, unknown>,
): Record<string, unknown> {
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (shouldDeleteDataKey(key)) {
      continue;
    }
    cleaned[key] = isUrlLikeKey(key) ? scrubUrlAttributeValue(value) : value;
  }
  return cleaned;
}

function scrubRequest(
  request: RequestEventData | undefined,
): RequestEventData | undefined {
  if (!request) {
    return undefined;
  }

  const scrubbed: RequestEventData = {};
  if (typeof request.method === "string") {
    scrubbed.method = request.method;
  }
  if (typeof request.url === "string") {
    scrubbed.url = stripQueryAndHash(request.url);
  }

  return scrubbed.method !== undefined || scrubbed.url !== undefined
    ? scrubbed
    : undefined;
}

export function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb | null {
  if (
    breadcrumb.category === "console" ||
    breadcrumb.category?.startsWith("console.") ||
    breadcrumb.type === "console"
  ) {
    return null;
  }

  const nextBreadcrumb: Breadcrumb = { ...breadcrumb };
  if (
    typeof nextBreadcrumb.message === "string" &&
    nextBreadcrumb.category !== undefined &&
    URL_BREADCRUMB_CATEGORIES.has(nextBreadcrumb.category) &&
    LOOKS_LIKE_URL_OR_HTTP_REQUEST.test(nextBreadcrumb.message)
  ) {
    nextBreadcrumb.message = stripQueryAndHash(nextBreadcrumb.message);
  }

  if (nextBreadcrumb.data) {
    nextBreadcrumb.data = scrubRecord(nextBreadcrumb.data);
  }

  return nextBreadcrumb;
}

export function scrubSpan(span: StreamedSpan): StreamedSpan {
  const nextSpan: StreamedSpan = { ...span };
  if (
    typeof nextSpan.name === "string" &&
    LOOKS_LIKE_URL_OR_HTTP_REQUEST.test(nextSpan.name)
  ) {
    nextSpan.name = stripQueryAndHash(nextSpan.name);
  }
  if (nextSpan.attributes) {
    nextSpan.attributes = scrubRecord(
      nextSpan.attributes,
    ) as StreamedSpan["attributes"];
  }
  return nextSpan;
}

export function scrubEvent<T extends Event>(event: T): T {
  delete event.user;

  const scrubbedRequest = scrubRequest(event.request);
  if (scrubbedRequest) {
    event.request = scrubbedRequest;
  } else {
    delete event.request;
  }

  if (typeof event.transaction === "string") {
    event.transaction = stripQueryAndHash(event.transaction);
  }

  if (Array.isArray(event.breadcrumbs)) {
    event.breadcrumbs = event.breadcrumbs
      .map((crumb) => scrubBreadcrumb(crumb))
      .filter((crumb): crumb is Breadcrumb => crumb !== null);
  }

  if (Array.isArray(event.spans)) {
    event.spans = event.spans.map((span) => {
      const nextSpan = { ...span };
      if (
        typeof nextSpan.description === "string" &&
        LOOKS_LIKE_URL_OR_HTTP_REQUEST.test(nextSpan.description)
      ) {
        nextSpan.description = stripQueryAndHash(nextSpan.description);
      }
      if (nextSpan.data) {
        nextSpan.data = scrubRecord(nextSpan.data) as SpanData;
      }
      return nextSpan;
    });
  }

  if (event.contexts?.trace?.data) {
    event.contexts = {
      ...event.contexts,
      trace: {
        ...event.contexts.trace,
        data: scrubRecord(event.contexts.trace.data),
      },
    };
  }

  return event;
}

export const sentryOptions = {
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  enabled: process.env.NODE_ENV === "production",
  tracesSampleRate: 0.1,
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [] as Array<
      | "incomingRequest"
      | "outgoingRequest"
      | "incomingResponse"
      | "outgoingResponse"
    >,
    urlQueryParams: false,
  },
  beforeSend(event: ErrorEvent) {
    return scrubEvent(event);
  },
  beforeSendTransaction(event: TransactionEvent) {
    return scrubEvent(event);
  },
  beforeSendSpan(span: StreamedSpan) {
    return scrubSpan(span);
  },
  beforeBreadcrumb(breadcrumb: Breadcrumb) {
    return scrubBreadcrumb(breadcrumb);
  },
};
