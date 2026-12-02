import { describe, expect, it } from "vitest";
import { AudioQuotaOutSchema } from "./quota";

describe("quota schemas", () => {
  it("parses daily and weekly audio quotas and strips extra server fields", () => {
    const daily = AudioQuotaOutSchema.parse({
      period: "day",
      used: 3,
      limit: 10,
      resets_at: "2026-12-02T03:00:00Z",
      promo_credits: 5,
      promo_expires_at: "2026-12-20T12:00:00Z",
      internal_user_id: "strip-me",
    });

    expect(daily).toEqual({
      period: "day",
      used: 3,
      limit: 10,
      resets_at: "2026-12-02T03:00:00Z",
      promo_credits: 5,
      promo_expires_at: "2026-12-20T12:00:00Z",
    });
    expect("internal_user_id" in daily).toBe(false);

    const paused = AudioQuotaOutSchema.parse({
      period: "week",
      used: 0,
      limit: 0,
      resets_at: "2026-12-07T03:00:00Z",
      promo_credits: 0,
      promo_expires_at: null,
    });
    expect(paused.limit).toBe(0);
    expect(paused.promo_expires_at).toBeNull();
  });

  it("rejects invalid periods, negative counts, and malformed timestamps", () => {
    expect(
      AudioQuotaOutSchema.safeParse({
        period: "month",
        used: 0,
        limit: 10,
        resets_at: "2026-12-02T03:00:00Z",
        promo_credits: 0,
        promo_expires_at: null,
      }).success,
    ).toBe(false);

    expect(
      AudioQuotaOutSchema.safeParse({
        period: "day",
        used: -1,
        limit: 10,
        resets_at: "2026-12-02T03:00:00Z",
        promo_credits: 0,
        promo_expires_at: null,
      }).success,
    ).toBe(false);

    expect(
      AudioQuotaOutSchema.safeParse({
        period: "day",
        used: 0,
        limit: 10,
        resets_at: "not-a-datetime",
        promo_credits: 0,
        promo_expires_at: null,
      }).success,
    ).toBe(false);
  });
});
