import { ImportWordInSchema, type ImportWordIn } from "@/schema/curriculum";

export const MAX_IMPORT_WORDS = 5000;

export type ParsedWordListCsv = {
  words: ImportWordIn[];
  invalidLines: number[];
  truncated: boolean;
};

function splitCsvRow(line: string, delimiter: "," | ";"): string[] | null {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;
  let quotedClosed = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
          quotedClosed = true;
        }
      } else {
        current += ch;
      }
    } else if (ch === delimiter) {
      fields.push(current.trim());
      current = "";
      quotedClosed = false;
    } else if (quotedClosed) {
      if (!/\s/.test(ch)) {
        return null;
      }
    } else if (ch === '"') {
      if (current.trim().length > 0) {
        return null;
      }
      current = "";
      inQuotes = true;
    } else {
      current += ch;
    }
  }

  if (inQuotes) {
    return null;
  }

  fields.push(current.trim());
  return fields;
}

function isHeaderRow(firstCell: string, secondCell: string): boolean {
  const first = firstCell.toLowerCase();
  const second = secondCell.toLowerCase();
  return (
    (first === "rank" || first === "pos" || first === "position") &&
    (second === "word" || second === "lemma" || second === "term" || second === "palavra" || second === "palabra")
  );
}

export function parseWordListCsv(raw: string): ParsedWordListCsv {
  const cleaned = raw.replace(/^\uFEFF/, "");
  const lines = cleaned.split(/\r?\n/);
  const words: ImportWordIn[] = [];
  const invalidLines: number[] = [];
  let truncated = false;
  let seenFirstDataLine = false;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!.trim();
    if (!line) {
      continue;
    }

    const delimiter: "," | ";" =
      line.includes(";") && !line.includes(",") ? ";" : ",";
    const cols = splitCsvRow(line, delimiter);

    if (cols === null) {
      seenFirstDataLine = true;
      invalidLines.push(index + 1);
      continue;
    }

    if (!seenFirstDataLine) {
      seenFirstDataLine = true;
      if (cols.length >= 2 && isHeaderRow(cols[0]!, cols[1]!)) {
        continue;
      }
    }

    if (cols.length < 2) {
      invalidLines.push(index + 1);
      continue;
    }

    const rankText = cols[0]!;
    const wordText = cols[1]!;

    if (!/^\d+$/.test(rankText)) {
      invalidLines.push(index + 1);
      continue;
    }

    const parsed = ImportWordInSchema.safeParse({
      rank: Number(rankText),
      word: wordText,
    });

    if (!parsed.success) {
      invalidLines.push(index + 1);
      continue;
    }

    if (words.length >= MAX_IMPORT_WORDS) {
      truncated = true;
      continue;
    }

    words.push(parsed.data);
  }

  return { words, invalidLines, truncated };
}
