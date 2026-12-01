import type { Breadcrumb, ErrorEvent } from "@sentry/nextjs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { scrubBreadcrumb, scrubEvent, scrubSpan, sentryOptions } from "./sentry";

type TransactionEvent = Parameters<typeof sentryOptions.beforeSendTransaction>[0];
type StreamedSpan = Parameters<typeof scrubSpan>[0];

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("sentryOptions", () => {
  it("disables SDK outside production and configures strict dataCollection", () => {
    expect(sentryOptions.enabled).toBe(false);
    expect(sentryOptions.tracesSampleRate).toBe(0.1);
    expect(sentryOptions.dataCollection).toEqual({
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    });
  });

  it("enables SDK only when NODE_ENV is production and reads NEXT_PUBLIC_SENTRY_DSN", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv(
      "NEXT_PUBLIC_SENTRY_DSN",
      "https://public@o1.ingest.de.sentry.io/42",
    );
    vi.resetModules();

    const prodModule = await import("./sentry");
    expect(prodModule.sentryOptions.enabled).toBe(true);
    expect(prodModule.sentryOptions.dsn).toBe(
      "https://public@o1.ingest.de.sentry.io/42",
    );

    vi.stubEnv("NODE_ENV", "development");
    vi.resetModules();

    const devModule = await import("./sentry");
    expect(devModule.sentryOptions.enabled).toBe(false);
  });
});

describe("scrubEvent (beforeSend and beforeSendTransaction)", () => {
  it("strips tRPC login and card-review bodies, headers, cookies, user and ?next= from error events", () => {
    const errorEvent: ErrorEvent = {
      type: undefined,
      transaction: "POST /api/trpc/auth.login?next=%2Freview&batch=1#form",
      user: {
        id: "user-123",
        email: "learner@example.com",
        ip_address: "203.0.113.42",
        username: "learner",
      },
      request: {
        method: "POST",
        url: "https://cardfeed.app/api/trpc/auth.login?next=%2Freview&batch=1#form",
        query_string: "next=%2Freview&batch=1",
        cookies: { session_id: "opaque-session-secret" },
        headers: {
          authorization: "Bearer opaque-session-secret",
          cookie: "session_id=opaque-session-secret",
          "x-csrf-token": "csrf-secret",
        },
        env: { REMOTE_ADDR: "203.0.113.42" },
        data: JSON.stringify({
          0: {
            email: "learner@example.com",
            password: "correct-horse-battery-staple",
            card_id: "card-9",
            answer: "good",
          },
        }),
      },
      breadcrumbs: [
        {
          category: "console",
          message: "login payload learner@example.com correct-horse-battery-staple",
        },
        {
          category: "fetch",
          data: {
            method: "POST",
            url: "https://cardfeed.app/api/trpc/srs.review?next=%2Ffeed#top",
            "url.query": "next=%2Ffeed",
            "url.fragment": "top",
            body: '{"card_id":"card-9","answer":"good"}',
            status_code: 500,
          },
        },
        {
          category: "navigation",
          data: {
            from: "/login?next=%2Freview#step1",
            to: "/review?card=card-9&next=%2Ffeed",
            query_string: "next=%2Ffeed",
          },
        },
      ],
      contexts: {
        trace: {
          trace_id: "0123456789abcdef0123456789abcdef",
          span_id: "0123456789abcdef",
          data: {
            url: "https://cardfeed.app/login?next=%2Freview#anchor",
            "http.url": "https://cardfeed.app/api/trpc/auth.login?batch=1",
            "http.query": "next=%2Freview",
            "url.query": "batch=1",
            "http.request.method": "POST",
          },
        },
      },
    };

    const result = sentryOptions.beforeSend(errorEvent);

    expect("user" in result).toBe(false);
    expect(result.transaction).toBe("POST /api/trpc/auth.login");
    expect(result.request).toEqual({
      method: "POST",
      url: "https://cardfeed.app/api/trpc/auth.login",
    });

    expect(result.breadcrumbs).toEqual([
      {
        category: "fetch",
        data: {
          method: "POST",
          url: "https://cardfeed.app/api/trpc/srs.review",
          status_code: 500,
        },
      },
      {
        category: "navigation",
        data: {
          from: "/login",
          to: "/review",
        },
      },
    ]);

    expect(result.contexts?.trace?.data).toEqual({
      url: "https://cardfeed.app/login",
      "http.url": "https://cardfeed.app/api/trpc/auth.login",
      "http.request.method": "POST",
    });

    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain("learner@example.com");
    expect(serialized).not.toContain("correct-horse-battery-staple");
    expect(serialized).not.toContain("opaque-session-secret");
    expect(serialized).not.toContain("csrf-secret");
    expect(serialized).not.toContain("next=");
    expect(serialized).not.toContain("%2Freview");
    expect(serialized).not.toContain("card-9");
    expect(serialized).not.toContain('"answer"');
  });

  it("scrubs transaction events, spans and trace data through the same scrubEvent", () => {
    const txEvent: TransactionEvent = {
      type: "transaction",
      transaction: "GET /login?next=%2Freview#top",
      user: { email: "learner@example.com" },
      request: {
        method: "GET",
        url: "https://cardfeed.app/login?next=%2Freview#top",
        cookies: { session_id: "opaque-session-secret" },
      },
      spans: [
        {
          trace_id: "0123456789abcdef0123456789abcdef",
          span_id: "abcdef0123456789",
          start_timestamp: 1000,
          status: "ok",
          op: "http.client",
          description: "POST https://cardfeed.app/api/trpc/srs.review?next=%2Ffeed",
          data: {
            "url.full": "https://cardfeed.app/api/trpc/srs.review?next=%2Ffeed#x",
            "url.query": "next=%2Ffeed",
            "url.fragment": "x",
            "http.query": "batch=1",
            "http.target": "/api/trpc/srs.review?batch=1",
            "http.request.method": "POST",
            "http.response.status_code": 200,
            "http.request.body": '{"card_id":"card-9","answer":"again"}',
            "http.request.header.cookie": "session_id=opaque-session-secret",
            "trpc.input": '{"email":"learner@example.com"}',
          },
        },
      ],
      contexts: {
        trace: {
          trace_id: "0123456789abcdef0123456789abcdef",
          span_id: "0123456789abcdef",
          data: {
            "url.full": "https://cardfeed.app/login?next=%2Freview",
            "url.query": "next=%2Freview",
            "http.route": "/login?next=%2Freview",
            "sentry.op": "http.server",
          },
        },
      },
    };

    const result = sentryOptions.beforeSendTransaction(txEvent);

    expect("user" in result).toBe(false);
    expect(result.transaction).toBe("GET /login");
    expect(result.request).toEqual({
      method: "GET",
      url: "https://cardfeed.app/login",
    });
    expect(result.spans?.[0]?.description).toBe(
      "POST https://cardfeed.app/api/trpc/srs.review",
    );
    expect(result.spans?.[0]?.data).toEqual({
      "url.full": "https://cardfeed.app/api/trpc/srs.review",
      "http.target": "/api/trpc/srs.review",
      "http.request.method": "POST",
      "http.response.status_code": 200,
    });
    expect(result.contexts?.trace?.data).toEqual({
      "url.full": "https://cardfeed.app/login",
      "http.route": "/login",
      "sentry.op": "http.server",
    });

    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain("next=");
    expect(serialized).not.toContain("learner@example.com");
    expect(serialized).not.toContain("opaque-session-secret");
    expect(serialized).not.toContain("again");
  });

  it("removes request completely when it has neither method nor url", () => {
    const scrubbed = scrubEvent({
      request: {
        cookies: { session_id: "secret" },
        data: { password: "secret" },
      },
    });

    expect("request" in scrubbed).toBe(false);
  });
});

describe("scrubBreadcrumb (beforeBreadcrumb)", () => {
  it("drops console breadcrumbs", () => {
    const crumb: Breadcrumb = {
      category: "console",
      level: "log",
      message: "email=learner@example.com password=secret",
    };

    expect(sentryOptions.beforeBreadcrumb(crumb)).toBeNull();
    expect(scrubBreadcrumb({ type: "console", message: "debug" })).toBeNull();
  });

  it("scrubs query keys and url-like keys on non-console breadcrumbs", () => {
    const crumb: Breadcrumb = {
      category: "xhr",
      message: "POST /api/trpc/auth.login?next=%2Ffeed",
      data: {
        method: "POST",
        url: "https://cardfeed.app/api/trpc/auth.login?next=%2Ffeed#submit",
        "http.query": "next=%2Ffeed",
        query: "next=%2Ffeed",
        search: "?next=%2Ffeed",
        hash: "#submit",
        body: '{"password":"secret"}',
        status_code: 401,
      },
    };

    const result = sentryOptions.beforeBreadcrumb(crumb);
    expect(result).toEqual({
      category: "xhr",
      message: "POST /api/trpc/auth.login",
      data: {
        method: "POST",
        url: "https://cardfeed.app/api/trpc/auth.login",
        status_code: 401,
      },
    });
  });
});

describe("scrubSpan (beforeSendSpan)", () => {
  it("strips queries from streamed span names and attributes", () => {
    const span: StreamedSpan = {
      trace_id: "0123456789abcdef0123456789abcdef",
      span_id: "abcdef0123456789",
      name: "GET /login?next=%2Freview#top",
      start_timestamp: 1000,
      end_timestamp: 1001,
      status: "ok",
      is_segment: true,
      attributes: {
        "url.full": "https://cardfeed.app/login?next=%2Freview#top",
        "url.path": { value: "/login?next=%2Freview" },
        "url.query": "next=%2Freview",
        "http.query": "next=%2Freview",
        "http.request.body": '{"answer":"good"}',
        "http.request.method": "GET",
      },
    };

    const result = scrubSpan(span);
    expect(result.name).toBe("GET /login");
    expect(result.attributes).toEqual({
      "url.full": "https://cardfeed.app/login",
      "url.path": { value: "/login" },
      "http.request.method": "GET",
    });
  });

  it("strips reset/email tokens from URLs and password/token attributes", () => {
    const span: StreamedSpan = {
      trace_id: "0123456789abcdef0123456789abcdef",
      span_id: "abcdef0123456789",
      name: "GET /reset-password?token=secret-reset-token",
      start_timestamp: 1000,
      end_timestamp: 1001,
      status: "ok",
      is_segment: true,
      attributes: {
        "url.full":
          "https://cardfeed.app/confirm-email-change?token=secret-email-token",
        token: "secret-reset-token",
        password: "super-secret-password",
        current_password: "old-secret-password",
        new_password: "new-secret-password",
        "http.request.method": "POST",
      },
    };

    const result = scrubSpan(span);
    expect(result.name).toBe("GET /reset-password");
    expect(result.attributes).toEqual({
      "url.full": "https://cardfeed.app/confirm-email-change",
      "http.request.method": "POST",
    });
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain("secret-reset-token");
    expect(serialized).not.toContain("secret-email-token");
    expect(serialized).not.toContain("super-secret-password");
    expect(serialized).not.toContain("old-secret-password");
    expect(serialized).not.toContain("new-secret-password");
  });
});
