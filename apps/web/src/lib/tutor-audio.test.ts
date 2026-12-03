import { describe, expect, it } from "vitest";
import {
  isTutorReplyAudioPlayable,
  shouldAutoPlayTutorReply,
  TUTOR_AUDIO_EXPIRY_BUFFER_MS,
} from "./tutor-audio";

describe("isTutorReplyAudioPlayable", () => {
  const now = 1_700_000_000_000;

  it("returns true for ready audio before expiresAtMs minus the 30s buffer", () => {
    expect(
      isTutorReplyAudioPlayable(
        {
          status: "ready",
          url: "https://audio.example/1.mp3",
          expiresAtMs: now + TUTOR_AUDIO_EXPIRY_BUFFER_MS + 1,
        },
        now,
      ),
    ).toBe(true);
  });

  it("returns false once expiresAtMs minus the 30s buffer is reached or passed", () => {
    expect(
      isTutorReplyAudioPlayable(
        {
          status: "ready",
          url: "https://audio.example/1.mp3",
          expiresAtMs: now + TUTOR_AUDIO_EXPIRY_BUFFER_MS,
        },
        now,
      ),
    ).toBe(false);

    expect(
      isTutorReplyAudioPlayable(
        {
          status: "ready",
          url: "https://audio.example/1.mp3",
          expiresAtMs: now - 1000,
        },
        now,
      ),
    ).toBe(false);
  });

  it("returns true when ready with no expiry, and false for loading, error, or missing url", () => {
    expect(
      isTutorReplyAudioPlayable(
        { status: "ready", url: "https://audio.example/1.mp3" },
        now,
      ),
    ).toBe(true);
    expect(isTutorReplyAudioPlayable({ status: "ready" }, now)).toBe(false);
    expect(isTutorReplyAudioPlayable({ status: "loading" }, now)).toBe(false);
    expect(
      isTutorReplyAudioPlayable({ status: "error", error: "fail" }, now),
    ).toBe(false);
    expect(isTutorReplyAudioPlayable(undefined, now)).toBe(false);
  });
});

describe("shouldAutoPlayTutorReply", () => {
  it("plays only when the tutor selection is still current and no other playback started", () => {
    expect(
      shouldAutoPlayTutorReply({
        requestToken: 2,
        currentToken: 2,
        startPlaySequence: 5,
        currentPlaySequence: 5,
      }),
    ).toBe(true);

    expect(
      shouldAutoPlayTutorReply({
        requestToken: 2,
        currentToken: 3,
        startPlaySequence: 5,
        currentPlaySequence: 5,
      }),
    ).toBe(false);

    expect(
      shouldAutoPlayTutorReply({
        requestToken: 2,
        currentToken: 2,
        startPlaySequence: 5,
        currentPlaySequence: 6,
      }),
    ).toBe(false);
  });
});
