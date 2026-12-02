"use client";

import { CheckCircle2, Flag, Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { AdminCardOut, CardStatus } from "@/schema/curriculum";

function statusBadgeVariant(
  status: CardStatus,
): "secondary" | "warning" | "success" | "destructive" {
  switch (status) {
    case "published":
      return "success";
    case "draft":
      return "warning";
    case "dropped":
      return "destructive";
    case "pending":
      return "secondary";
  }
}

export function AdminCardRow({
  card,
  busyAction = null,
  disabled = false,
  onEdit,
  onPublish,
  onDrop,
  className,
}: {
  card: AdminCardOut;
  busyAction?: "publish" | "drop" | null;
  disabled?: boolean;
  onEdit: (card: AdminCardOut) => void;
  onPublish: (card: AdminCardOut) => void;
  onDrop: (card: AdminCardOut) => void;
  className?: string;
}) {
  const t = useTranslations("admin.content");
  const isBusy = busyAction !== null;
  const canPublish =
    card.status !== "dropped" &&
    (card.status !== "published" || card.flag !== null);
  const canDrop = card.status !== "published" && card.status !== "dropped";

  return (
    <article
      data-testid={`admin-card-row-${card.id}`}
      className={cn(
        "rounded-xl border border-border bg-card p-4 shadow-xs",
        card.flag && "border-warning/60",
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              #{card.position}
            </span>
            {card.rank !== null ? (
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                · {t("cards.rankLabel", { rank: card.rank })}
              </span>
            ) : null}
            <Badge variant={statusBadgeVariant(card.status)}>
              {t(`statuses.${card.status}`)}
            </Badge>
            {card.flag ? (
              <Badge variant="warning">
                <Flag className="size-3" aria-hidden="true" />
                <span>{t(`flags.${card.flag}`)}</span>
              </Badge>
            ) : null}
            {card.part_of_speech ? (
              <Badge variant="outline">{card.part_of_speech}</Badge>
            ) : null}
          </div>

          <h3 className="text-base font-semibold text-foreground break-words">
            {card.front}
          </h3>
          {card.back ? (
            <p className="text-sm text-foreground break-words">{card.back}</p>
          ) : (
            <p className="text-xs italic text-muted-foreground">
              {t("cards.noTranslation")}
            </p>
          )}
        </div>
      </div>

      {card.example || card.example_back || card.usage_note ? (
        <div className="mt-3 space-y-1 border-t border-border/70 pt-3 text-xs text-muted-foreground">
          {card.example ? (
            <p className="text-foreground break-words">{card.example}</p>
          ) : null}
          {card.example_back ? (
            <p className="break-words">{card.example_back}</p>
          ) : null}
          {card.usage_note ? (
            <p className="italic break-words">{card.usage_note}</p>
          ) : null}
        </div>
      ) : null}

      {card.flag_note ? (
        <p className="mt-3 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning-text break-words">
          {card.flag_note}
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2 border-t border-border/70 pt-3">
        <Button
          type="button"
          variant="outline"
          disabled={disabled || isBusy}
          onClick={() => onEdit(card)}
          className="min-h-12"
        >
          <Pencil className="size-4" aria-hidden="true" />
          <span>{t("cards.edit")}</span>
        </Button>

        {canPublish ? (
          <Button
            type="button"
            variant="default"
            loading={busyAction === "publish"}
            disabled={disabled || isBusy}
            onClick={() => onPublish(card)}
            className="min-h-12"
          >
            <CheckCircle2 className="size-4" aria-hidden="true" />
            <span>
              {busyAction === "publish"
                ? t("cards.publishing")
                : t("cards.publish")}
            </span>
          </Button>
        ) : null}

        {canDrop ? (
          <Button
            type="button"
            variant="destructive"
            loading={busyAction === "drop"}
            disabled={disabled || isBusy}
            onClick={() => onDrop(card)}
            className="min-h-12"
          >
            <Trash2 className="size-4" aria-hidden="true" />
            <span>
              {busyAction === "drop" ? t("cards.dropping") : t("cards.drop")}
            </span>
          </Button>
        ) : null}
      </div>
    </article>
  );
}
