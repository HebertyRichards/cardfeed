export interface HighlightSegment {
  text: string;
  highlighted: boolean;
}

export interface HighlightResult {
  matched: boolean;
  segments: HighlightSegment[];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function findMatchRange(
  sentence: string,
  needle: string,
): { start: number; end: number } | null {
  const escaped = escapeRegExp(needle);

  // Prefer a standalone word match so short words like "in" don't match inside "think".
  const boundaryRegex = new RegExp(
    `(^|[^\\p{L}\\p{N}_])(${escaped})(?=$|[^\\p{L}\\p{N}_])`,
    "iu",
  );
  const boundaryMatch = boundaryRegex.exec(sentence);
  if (boundaryMatch && boundaryMatch[2] !== undefined) {
    const start = boundaryMatch.index + (boundaryMatch[1]?.length ?? 0);
    return { start, end: start + boundaryMatch[2].length };
  }

  const substringRegex = new RegExp(escaped, "iu");
  const substringMatch = substringRegex.exec(sentence);
  if (substringMatch) {
    return {
      start: substringMatch.index,
      end: substringMatch.index + substringMatch[0].length,
    };
  }

  return null;
}

export function splitSentenceByWord(
  sentence: string,
  word: string,
): HighlightResult {
  const needle = word.trim();
  if (!sentence || !needle) {
    return {
      matched: false,
      segments: sentence ? [{ text: sentence, highlighted: false }] : [],
    };
  }

  const range = findMatchRange(sentence, needle);
  if (!range) {
    return {
      matched: false,
      segments: [{ text: sentence, highlighted: false }],
    };
  }

  const segments: HighlightSegment[] = [];
  if (range.start > 0) {
    segments.push({
      text: sentence.slice(0, range.start),
      highlighted: false,
    });
  }
  segments.push({
    text: sentence.slice(range.start, range.end),
    highlighted: true,
  });
  if (range.end < sentence.length) {
    segments.push({
      text: sentence.slice(range.end),
      highlighted: false,
    });
  }

  return { matched: true, segments };
}
