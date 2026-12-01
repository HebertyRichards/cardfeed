import { describe, expect, it } from "vitest";
import { HealthReadyOutputSchema, HealthReadyOutSchema } from "./health";

describe("health schemas", () => {
  it("strips extra fields from /health/ready and client output", () => {
    const parsedApi = HealthReadyOutSchema.parse({
      status: "ok",
      version: "1.2.3",
      checks: {
        database: "ok",
        redis: "ok",
        internal_queue: "fail",
      },
    });

    expect(parsedApi).toEqual({
      status: "ok",
      checks: {
        database: "ok",
        redis: "ok",
      },
    });
    expect("version" in parsedApi).toBe(false);
    expect("internal_queue" in parsedApi.checks).toBe(false);

    const parsedOutput = HealthReadyOutputSchema.parse({
      state: "ready",
      status: "ok",
      internal_host: "api.internal",
      checks: {
        database: "ok",
        redis: "fail",
        secret_probe: "ok",
      },
    });

    expect(parsedOutput).toEqual({
      state: "ready",
      checks: {
        database: "ok",
        redis: "fail",
      },
    });
    expect("status" in parsedOutput).toBe(false);
    expect("internal_host" in parsedOutput).toBe(false);
    if (parsedOutput.state !== "unreachable") {
      expect("secret_probe" in parsedOutput.checks).toBe(false);
    }
  });

  it("rejects invalid and over-long status, check, or reason values", () => {
    expect(
      HealthReadyOutSchema.safeParse({
        status: "x".repeat(200),
        checks: { database: "ok", redis: "ok" },
      }).success,
    ).toBe(false);

    expect(
      HealthReadyOutSchema.safeParse({
        status: "ok",
        checks: { database: "y".repeat(200), redis: "ok" },
      }).success,
    ).toBe(false);

    expect(
      HealthReadyOutputSchema.safeParse({
        state: "unreachable",
        reason: "r".repeat(200),
      }).success,
    ).toBe(false);
  });
});
