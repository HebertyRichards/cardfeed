import { splitSentenceByWord } from "@/lib/highlight-word";
import { cn } from "@/lib/utils";

export function HighlightedSentence({
  sentence,
  word,
  as: Tag = "p",
  align = "left",
  sentenceTestId,
  fallbackWordTestId,
  className,
  sentenceClassName,
}: {
  sentence: string;
  word: string;
  as?: "p" | "h1" | "h2";
  align?: "left" | "center";
  sentenceTestId?: string;
  fallbackWordTestId?: string;
  className?: string;
  sentenceClassName?: string;
}) {
  const { matched, segments } = splitSentenceByWord(sentence, word);
  const trimmedWord = word.trim();

  return (
    <div
      className={cn(
        "flex flex-col gap-2.5",
        align === "center" && "items-center text-center",
        className,
      )}
    >
      <Tag
        data-testid={sentenceTestId}
        className={cn(
          "font-display text-2xl leading-snug font-semibold tracking-tight text-card-foreground",
          sentenceClassName,
        )}
      >
        {segments.map((segment, index) =>
          segment.highlighted ? (
            <mark
              key={`${index}-${segment.text}`}
              data-testid="highlighted-word"
              className="rounded-sm bg-accent px-1 py-0.5 text-accent-foreground"
            >
              {segment.text}
            </mark>
          ) : (
            <span key={`${index}-${segment.text}`}>{segment.text}</span>
          ),
        )}
      </Tag>

      {!matched && trimmedWord ? (
        <p
          data-testid={fallbackWordTestId ?? "fallback-word"}
          className="inline-flex w-fit items-center rounded-md bg-accent px-2.5 py-1 text-sm font-semibold text-accent-foreground"
        >
          {trimmedWord}
        </p>
      ) : null}
    </div>
  );
}
