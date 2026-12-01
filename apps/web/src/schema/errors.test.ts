import { describe, expect, it } from "vitest";
import {
  ApiErrorEnvelopeSchema,
  ErrorCodeSchema,
  ErrorTypeSchema,
} from "./errors";

describe("error schemas", () => {
  it("strips extra fields from the FastAPI error envelope", () => {
    const parsed = ApiErrorEnvelopeSchema.parse({
      error: {
        code: "INVALID_CREDENTIALS",
        type: "authentication",
        message: "Incorrect email or password",
        request_id: "req-123",
        stack: "internal stack trace",
      },
      debug_meta: { host: "api-1" },
    });

    expect(parsed).toEqual({
      error: {
        code: "INVALID_CREDENTIALS",
        type: "authentication",
        message: "Incorrect email or password",
        request_id: "req-123",
      },
    });
    expect("debug_meta" in parsed).toBe(false);
    expect("stack" in parsed.error).toBe(false);
  });

  it("rejects unknown or over-long error codes and types", () => {
    expect(ErrorCodeSchema.safeParse("E".repeat(200)).success).toBe(false);
    expect(ErrorTypeSchema.safeParse("t".repeat(200)).success).toBe(false);

    expect(
      ApiErrorEnvelopeSchema.safeParse({
        error: {
          code: "UNKNOWN_CODE_" + "X".repeat(200),
          type: "authentication",
          message: "fail",
          request_id: "req-1",
        },
      }).success,
    ).toBe(false);

    expect(
      ApiErrorEnvelopeSchema.safeParse({
        error: {
          code: "INTERNAL_ERROR",
          type: "unknown_" + "y".repeat(200),
          message: "fail",
          request_id: "req-1",
        },
      }).success,
    ).toBe(false);
  });
});
