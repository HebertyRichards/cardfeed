import { describe, expect, it } from "vitest";
import { MAX_IMPORT_WORDS, parseWordListCsv } from "./word-list-csv";

describe("parseWordListCsv", () => {
  it("parses headered CSV with commas, trims whitespace, and strips UTF-8 BOM", () => {
    const csv = [
      "\uFEFFrank,word",
      "1, hello ",
      '2, "ice cream"',
      "3, don't",
      "4, café",
      "",
    ].join("\r\n");

    expect(parseWordListCsv(csv)).toEqual({
      words: [
        { rank: 1, word: "hello" },
        { rank: 2, word: "ice cream" },
        { rank: 3, word: "don't" },
        { rank: 4, word: "café" },
      ],
      invalidLines: [],
      truncated: false,
    });
  });

  it("supports semicolon-separated CSV without a header", () => {
    const csv = "10;good-morning\n20;time";
    expect(parseWordListCsv(csv)).toEqual({
      words: [
        { rank: 10, word: "good-morning" },
        { rank: 20, word: "time" },
      ],
      invalidLines: [],
      truncated: false,
    });
  });

  it("records invalid lines for bad ranks, missing columns, or unsafe punctuation", () => {
    const csv = [
      "rank,word",
      "1,valid",
      "0,zero-rank",
      "abc,not-a-number",
      "2,bad{injection}",
      "3",
      "4,also-valid",
    ].join("\n");

    expect(parseWordListCsv(csv)).toEqual({
      words: [
        { rank: 1, word: "valid" },
        { rank: 4, word: "also-valid" },
      ],
      invalidLines: [3, 4, 5, 6],
      truncated: false,
    });
  });

  it("rejects unclosed quoted fields while accepting closed quoted fields and combining marks", () => {
    const csv = ['1,"hello', '2,"hello"', "3,नमस्ते"].join("\n");

    expect(parseWordListCsv(csv)).toEqual({
      words: [
        { rank: 2, word: "hello" },
        { rank: 3, word: "नमस्ते" },
      ],
      invalidLines: [1],
      truncated: false,
    });
  });

  it("rejects quotes after unquoted content or trailing text after a closing quote while allowing quoted fields", () => {
    const csv = [
      '"10",hello',
      '1,he"ll"o',
      '2,"hello"extra',
      '3, "valid"',
    ].join("\n");

    expect(parseWordListCsv(csv)).toEqual({
      words: [
        { rank: 10, word: "hello" },
        { rank: 3, word: "valid" },
      ],
      invalidLines: [2, 3],
      truncated: false,
    });
  });

  it("truncates to MAX_IMPORT_WORDS when CSV has more rows than allowed", () => {
    const rows = Array.from(
      { length: MAX_IMPORT_WORDS + 5 },
      (_, i) => `${i + 1},word${i + 1}`,
    ).join("\n");

    const parsed = parseWordListCsv(rows);
    expect(parsed.words).toHaveLength(MAX_IMPORT_WORDS);
    expect(parsed.invalidLines).toEqual([]);
    expect(parsed.truncated).toBe(true);
  });
});
