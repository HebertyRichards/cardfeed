import { describe, expect, it } from "vitest";
import {
  AdminActionSchema,
  AdminActionsInSchema,
  AdminAiUsageOutSchema,
  AdminCardDecisionInSchema,
  AdminDeckDecisionInSchema,
  AdminDeckQueueInSchema,
  AdminQueueOutSchema,
  AdminUserIdInSchema,
  AdminUserSchema,
  AdminUsersSearchInSchema,
  EndCourtesyInSchema,
  GrantCourtesyInSchema,
  GrantPromoInSchema,
  UserAiUsageInSchema,
  UserAiUsageOutSchema,
} from "./admin";

const USER_ID = "11111111-1111-4111-8111-111111111111";

describe("admin schemas", () => {
  it("parses AdminUser and strips extra server fields", () => {
    const parsed = AdminUserSchema.parse({
      id: USER_ID,
      email: "learner@example.com",
      role: "user",
      email_verified: true,
      created_at: "2026-11-01T10:00:00Z",
      plan: "vip",
      status: "active",
      current_period_end: "2027-01-01T00:00:00Z",
      levels: [{ language: "en-US", level: "B1" }],
      password_hash: "should-be-stripped",
    });

    expect("password_hash" in parsed).toBe(false);
    expect(parsed.levels).toEqual([{ language: "en-US", level: "B1" }]);
  });

  it("enforces strict bounds on search, courtesy, usage, and action inputs", () => {
    expect(AdminUsersSearchInSchema.safeParse({ q: "a".repeat(100), limit: 50 }).success).toBe(true);
    expect(AdminUsersSearchInSchema.safeParse({ q: "a".repeat(101) }).success).toBe(false);
    expect(AdminUsersSearchInSchema.safeParse({ limit: 0 }).success).toBe(false);
    expect(AdminUsersSearchInSchema.safeParse({ limit: 101 }).success).toBe(false);
    expect(AdminUsersSearchInSchema.safeParse({ extra: true }).success).toBe(false);

    expect(AdminUserIdInSchema.safeParse({ user_id: "not-a-uuid" }).success).toBe(false);

    expect(
      GrantCourtesyInSchema.safeParse({
        user_id: USER_ID,
        days: 30,
        reason: "Beta tester reward",
      }).success,
    ).toBe(true);
    expect(
      GrantCourtesyInSchema.safeParse({
        user_id: USER_ID,
        days: 0,
        reason: "Beta tester",
      }).success,
    ).toBe(false);
    expect(
      GrantCourtesyInSchema.safeParse({
        user_id: USER_ID,
        days: 366,
        reason: "Beta tester",
      }).success,
    ).toBe(false);
    expect(
      GrantCourtesyInSchema.safeParse({
        user_id: USER_ID,
        days: 7,
        reason: "ab",
      }).success,
    ).toBe(false);
    expect(
      GrantCourtesyInSchema.safeParse({
        user_id: USER_ID,
        days: 7,
        reason: "r".repeat(501),
      }).success,
    ).toBe(false);
    expect(
      GrantCourtesyInSchema.safeParse({
        user_id: "bad-id",
        days: 7,
        reason: "Valid reason",
      }).success,
    ).toBe(false);

    expect(
      EndCourtesyInSchema.safeParse({
        user_id: USER_ID,
        reason: "Requested cancellation",
      }).success,
    ).toBe(true);
    expect(
      EndCourtesyInSchema.safeParse({
        user_id: USER_ID,
        reason: "no",
      }).success,
    ).toBe(false);

    expect(
      GrantPromoInSchema.safeParse({
        user_id: USER_ID,
        credits: 20,
        days: 30,
        reason: "Promo campaign",
      }).success,
    ).toBe(true);
    expect(
      GrantPromoInSchema.safeParse({
        user_id: USER_ID,
        credits: 0,
        days: 30,
        reason: "Promo campaign",
      }).success,
    ).toBe(false);
    expect(
      GrantPromoInSchema.safeParse({
        user_id: USER_ID,
        credits: 101,
        days: 30,
        reason: "Promo campaign",
      }).success,
    ).toBe(false);
    expect(
      GrantPromoInSchema.safeParse({
        user_id: USER_ID,
        credits: 10,
        days: 91,
        reason: "Promo campaign",
      }).success,
    ).toBe(false);
    expect(
      GrantPromoInSchema.safeParse({
        user_id: USER_ID,
        credits: 10,
        days: 30,
        reason: "ab",
      }).success,
    ).toBe(false);
    expect(
      GrantPromoInSchema.safeParse({
        user_id: USER_ID,
        credits: 10,
        days: 30,
        reason: "Valid reason",
        extra: true,
      }).success,
    ).toBe(false);

    expect(UserAiUsageInSchema.safeParse({ user_id: USER_ID, days: 90 }).success).toBe(true);
    expect(UserAiUsageInSchema.safeParse({ user_id: USER_ID, days: 91 }).success).toBe(false);
    expect(UserAiUsageInSchema.safeParse({ user_id: USER_ID, days: 0 }).success).toBe(false);

    expect(
      AdminActionsInSchema.safeParse({
        limit: 50,
        before: "2026-12-01T12:00:00Z",
      }).success,
    ).toBe(true);
    expect(
      AdminActionsInSchema.safeParse({
        before: "not-a-date",
      }).success,
    ).toBe(false);
  });

  it("allows null cost_usd in AI usage responses and validates action types", () => {
    const userUsage = UserAiUsageOutSchema.parse({
      days: 30,
      by_feature: [
        {
          feature: "tutor",
          calls: 12,
          input_tokens: 4000,
          output_tokens: 1500,
          cost_usd: null,
        },
        {
          feature: "speech",
          calls: 3,
          input_tokens: 900,
          output_tokens: 200,
          cost_usd: 0.002,
        },
      ],
      by_day: [{ day: "2026-12-01", calls: 4, cost_usd: null }],
    });
    expect(userUsage.by_feature[0]?.cost_usd).toBeNull();
    expect(userUsage.by_feature[1]?.feature).toBe("speech");

    const overview = AdminAiUsageOutSchema.parse({
      days: 30,
      by_plan: [
        {
          plan: "vip",
          calls: 100,
          input_tokens: 50000,
          output_tokens: 20000,
          cost_usd: 1.25,
        },
      ],
      top_users: [
        {
          user_id: USER_ID,
          email: "vip@example.com",
          plan: "vip",
          calls: 50,
          input_tokens: 25000,
          output_tokens: 10000,
          cost_usd: 0.62,
        },
      ],
    });
    expect(overview.top_users).toHaveLength(1);

    expect(
      AdminActionSchema.safeParse({
        id: USER_ID,
        created_at: "2026-12-01T12:00:00Z",
        admin_email: "admin@example.com",
        action: "courtesy_granted",
        target_email: "learner@example.com",
        reason: "Partner access",
        until: "2027-01-01T12:00:00Z",
      }).success,
    ).toBe(true);

    expect(
      AdminActionSchema.safeParse({
        id: USER_ID,
        created_at: "2026-12-01T12:00:00Z",
        admin_email: "admin@example.com",
        action: "promo_granted",
        target_email: "learner@example.com",
        reason: "Promo campaign",
        until: "2027-01-01T12:00:00Z",
      }).success,
    ).toBe(true);

    expect(
      AdminActionSchema.safeParse({
        id: USER_ID,
        created_at: "2026-12-01T12:00:00Z",
        admin_email: "admin@example.com",
        action: "unknown_action",
        target_email: null,
        reason: null,
        until: null,
      }).success,
    ).toBe(false);

    for (const kind of [
      "deck_card_listed",
      "deck_card_blocked",
      "deck_listed",
      "deck_blocked",
    ] as const) {
      const parsedAction = AdminActionSchema.parse({
        id: USER_ID,
        created_at: "2026-12-01T12:00:00Z",
        admin_email: "admin@example.com",
        action: kind,
        target_email: "learner@example.com",
        target_content_id: USER_ID,
        reason: "Reviewed by admin",
        until: null,
      });
      expect(parsedAction.target_content_id).toBe(USER_ID);
    }
  });

  it("validates admin deck queue and decision schemas", () => {
    expect(
      AdminDeckQueueInSchema.safeParse({ language: "en-US", limit: 25 }).success,
    ).toBe(true);
    expect(AdminDeckQueueInSchema.safeParse({ limit: 0 }).success).toBe(false);

    const parsedQueue = AdminQueueOutSchema.parse({
      items: [
        {
          kind: "card",
          id: USER_ID,
          deck_id: USER_ID,
          deck_title: "Street English",
          language: "en-US",
          author_id: USER_ID,
          reason: "review",
          version: "2026-12-01T12:00:00Z",
          block_category: null,
          front: "gonna",
          back: "vou",
          example: "I'm gonna go.",
          example_back: "Eu vou.",
          usage_note: null,
          register: "informal",
          variety: "en-US",
          review_verdict: "unsure",
          review_register: "slang",
          review_suggestion: "Add context",
          review_reason: "Borderline",
          review_disputed: true,
          internal_flag: "strip-me",
        },
      ],
    });
    expect(parsedQueue.items).toHaveLength(1);
    expect("internal_flag" in parsedQueue.items[0]!).toBe(false);

    expect(
      AdminCardDecisionInSchema.safeParse({
        card_id: USER_ID,
        approve: true,
        version: "2026-12-01T12:00:00Z",
        reason: "Valid informal usage",
        edit: { front: "gonna", example: "I'm gonna grab coffee." },
      }).success,
    ).toBe(true);

    expect(
      AdminCardDecisionInSchema.safeParse({
        card_id: USER_ID,
        approve: false,
        version: "2026-12-01T12:00:00Z",
        category: "harassment",
        reason: "Contains insult",
        edit: { front: "not-allowed-with-block" },
      }).success,
    ).toBe(false);

    expect(
      AdminDeckDecisionInSchema.safeParse({
        deck_id: USER_ID,
        approve: false,
        version: "2026-12-01T12:00:00Z",
        category: "spam",
        reason: "Promotional links",
      }).success,
    ).toBe(true);
  });
});
