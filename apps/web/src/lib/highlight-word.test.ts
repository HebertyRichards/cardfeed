import { describe, expect, it } from "vitest";
import { splitSentenceByWord } from "./highlight-word";

describe("splitSentenceByWord", () => {
  it("highlights a word at the start of the sentence", () => {
    expect(splitSentenceByWord("Morning, everyone!", "morning")).toEqual({
      matched: true,
      segments: [
        { text: "Morning", highlighted: true },
        { text: ", everyone!", highlighted: false },
      ],
    });
  });

  it("highlights a word in the middle of the sentence", () => {
    expect(
      splitSentenceByWord("I drink coffee before work.", "coffee"),
    ).toEqual({
      matched: true,
      segments: [
        { text: "I drink ", highlighted: false },
        { text: "coffee", highlighted: true },
        { text: " before work.", highlighted: false },
      ],
    });
  });

  it("matches case-insensitively and preserves the original sentence casing", () => {
    expect(
      splitSentenceByWord("She ordered COFFEE to go.", "Coffee"),
    ).toEqual({
      matched: true,
      segments: [
        { text: "She ordered ", highlighted: false },
        { text: "COFFEE", highlighted: true },
        { text: " to go.", highlighted: false },
      ],
    });
  });

  it("returns matched false when the word is missing from the sentence", () => {
    expect(
      splitSentenceByWord("She takes the train to work.", "commute"),
    ).toEqual({
      matched: false,
      segments: [
        { text: "She takes the train to work.", highlighted: false },
      ],
    });
  });

  it("prefers standalone word matches before substring matches", () => {
    expect(splitSentenceByWord("I think it is in the box.", "in")).toEqual({
      matched: true,
      segments: [
        { text: "I think it is ", highlighted: false },
        { text: "in", highlighted: true },
        { text: " the box.", highlighted: false },
      ],
    });
  });

  it("falls back to a case-insensitive substring match for inflected forms", () => {
    expect(splitSentenceByWord("Apples are red.", "apple")).toEqual({
      matched: true,
      segments: [
        { text: "Apple", highlighted: true },
        { text: "s are red.", highlighted: false },
      ],
    });
  });

  it("handles regex punctuation and empty inputs safely", () => {
    expect(splitSentenceByWord("We meet at 8 a.m. sharp.", "a.m.")).toEqual({
      matched: true,
      segments: [
        { text: "We meet at 8 ", highlighted: false },
        { text: "a.m.", highlighted: true },
        { text: " sharp.", highlighted: false },
      ],
    });

    expect(splitSentenceByWord("Hello world.", "   ")).toEqual({
      matched: false,
      segments: [{ text: "Hello world.", highlighted: false }],
    });
  });
});
