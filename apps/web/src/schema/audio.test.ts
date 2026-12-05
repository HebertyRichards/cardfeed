import { describe, expect, it } from "vitest";
import {
  AudioUrlClientOutSchema,
  AudioUrlInSchema,
  AudioUrlOutSchema,
  CatalogFillInSchema,
  CatalogFillOutSchema,
  DynamicAudioOutSchema,
  TutorAudioInSchema,
} from "./audio";

const MESSAGE_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ASSET_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

describe("audio schemas", () => {
  it("validates audio URL requests and strips expires_at from client output", () => {
    expect(AudioUrlInSchema.safeParse({ audio_asset_id: ASSET_ID }).success).toBe(
      true,
    );
    expect(
      AudioUrlInSchema.safeParse({ audio_asset_id: "../admin" }).success,
    ).toBe(false);
    expect(
      AudioUrlInSchema.safeParse({
        audio_asset_id: ASSET_ID,
        extra: true,
      }).success,
    ).toBe(false);

    const apiOut = AudioUrlOutSchema.parse({
      url: "https://storage.cardfeed.example/catalog/word.mp3?sig=1",
      expires_at: "2026-12-01T16:00:00Z",
      storage_key: "strip-me",
    });
    expect(apiOut).toEqual({
      url: "https://storage.cardfeed.example/catalog/word.mp3?sig=1",
      expires_at: "2026-12-01T16:00:00Z",
    });

    const clientOut = AudioUrlClientOutSchema.parse(apiOut);
    expect(clientOut).toEqual({
      url: "https://storage.cardfeed.example/catalog/word.mp3?sig=1",
    });
    expect("expires_at" in clientOut).toBe(false);
  });

  it("enforces strict uuid validation for tutor audio requests", () => {
    expect(TutorAudioInSchema.safeParse({ message_id: MESSAGE_ID }).success).toBe(
      true,
    );
    expect(
      TutorAudioInSchema.safeParse({ message_id: "../admin" }).success,
    ).toBe(false);
    expect(
      TutorAudioInSchema.safeParse({
        message_id: MESSAGE_ID,
        extra: "nope",
      }).success,
    ).toBe(false);
  });

  it("parses DynamicAudioOut, allows http/https URLs, and rejects non-http protocols", () => {
    const parsed = DynamicAudioOutSchema.parse({
      audio_asset_id: ASSET_ID,
      url: "https://storage.cardfeed.example/audio/123.mp3?sig=abc",
      expires_at: "2026-12-01T16:00:00Z",
      storage_key: "strip-me",
    });

    expect(parsed).toEqual({
      audio_asset_id: ASSET_ID,
      url: "https://storage.cardfeed.example/audio/123.mp3?sig=abc",
      expires_at: "2026-12-01T16:00:00Z",
    });
    expect("storage_key" in parsed).toBe(false);

    expect(
      DynamicAudioOutSchema.safeParse({
        audio_asset_id: ASSET_ID,
        url: "http://127.0.0.1:8333/cardfeed/tutor/123.mp3",
        expires_at: "2026-12-01T16:00:00Z",
      }).success,
    ).toBe(true);

    expect(
      DynamicAudioOutSchema.safeParse({
        audio_asset_id: ASSET_ID,
        url: "javascript:alert(1)",
        expires_at: "2026-12-01T16:00:00Z",
      }).success,
    ).toBe(false);

    expect(
      DynamicAudioOutSchema.safeParse({
        audio_asset_id: ASSET_ID,
        url: "data:audio/mpeg;base64,AAAA",
        expires_at: "2026-12-01T16:00:00Z",
      }).success,
    ).toBe(false);
  });

  it("validates catalog fill inputs strictly and strips extra response fields", () => {
    expect(
      CatalogFillInSchema.safeParse({ language: "en-US", level: "A1" }).success,
    ).toBe(true);
    expect(
      CatalogFillInSchema.safeParse({ language: "../bad", level: "A1" }).success,
    ).toBe(false);
    expect(
      CatalogFillInSchema.safeParse({ language: "en-US", level: "Z9" }).success,
    ).toBe(false);
    expect(
      CatalogFillInSchema.safeParse({
        language: "en-US",
        level: "A1",
        extra: 1,
      }).success,
    ).toBe(false);

    const out = CatalogFillOutSchema.parse({
      filled: 10,
      remaining: 25,
      debug_ms: 912,
    });
    expect(out).toEqual({ filled: 10, remaining: 25 });
    expect("debug_ms" in out).toBe(false);
  });
});
