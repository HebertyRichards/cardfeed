"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  FileQuestion,
  RefreshCw,
  Send,
} from "lucide-react";
import { useFormatter } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { LevelBadge } from "@/components/ui/LevelBadge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCountdown, getRemainingMs } from "@/lib/exam-time";
import { cn } from "@/lib/utils";
import type { Language } from "@/schema/curriculum";
import type { AnswerIn, AttemptOut, QuestionKind } from "@/schema/exams";

const URGENT_THRESHOLD_MS = 2 * 60 * 1000;
const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];

const DEFAULT_LABELS = {
  levelPrefix: "Nível",
  progressLabel: "Progresso do exame",
  timeRemainingLabel: "Tempo restante",
  timeExpiredLabel: "Tempo esgotado",
  kindMeaning: "Escolha a tradução correta",
  kindReverse: "Escolha a palavra correspondente",
  kindCloze: "Escolha a palavra que completa ____",
  optionsGroupLabel: "Opções de resposta",
  previousQuestion: "Anterior",
  nextQuestion: "Próxima",
  questionNavLabel: "Navegação entre questões",
  submitButton: "Enviar exame",
  submittingButton: "Enviando...",
  confirmTitle: "Enviar com questões sem resposta?",
  confirmCancel: "Voltar às questões",
  confirmSubmit: "Enviar mesmo assim",
  expiredTitle: "O tempo desta tentativa acabou",
  expiredDescription:
    "O prazo definido pelo servidor foi encerrado e esta tentativa não pode mais ser enviada. Uma nova tentativa abrirá após 12 horas.",
  emptyTitle: "Nenhuma questão disponível",
  emptyDescription: "Esta tentativa não contém questões para responder.",
  loadingTitle: "Carregando questões do exame...",
  errorTitle: "Não foi possível enviar o exame",
  backToStatus: "Voltar ao status do exame",
  retry: "Tentar novamente",
  closeLabel: "Fechar",
};

function renderPrompt(prompt: string, kind: QuestionKind) {
  if (kind !== "cloze" || !prompt.includes("____")) {
    return prompt;
  }

  const parts = prompt.split(/(____)/g);
  return parts.map((part, index) =>
    part === "____" ? (
      <span
        key={index}
        className="mx-1 inline-block rounded-md border-b-2 border-primary bg-accent/70 px-2 py-0.5 font-mono text-lg font-semibold text-accent-foreground align-baseline"
      >
        ____
      </span>
    ) : (
      <span key={index}>{part}</span>
    ),
  );
}

function getKindLabel(
  kind: QuestionKind,
  labels: typeof DEFAULT_LABELS,
): string {
  switch (kind) {
    case "meaning":
      return labels.kindMeaning;
    case "reverse":
      return labels.kindReverse;
    case "cloze":
      return labels.kindCloze;
  }
}

export function LevelExamRunner({
  attempt,
  language = "en-US",
  loading = false,
  error = null,
  submitError = null,
  disabled = false,
  initialAnswers,
  nowMs,
  onSubmit,
  onBackToStatus,
  onRetry,
  formatAnsweredCounter,
  formatQuestionJumpLabel,
  formatConfirmDescription,
  labels,
  className,
}: {
  attempt?: AttemptOut;
  language?: Language;
  loading?: boolean;
  error?: string | null;
  submitError?: string | null;
  disabled?: boolean;
  initialAnswers?: Record<number, number>;
  /** Optional fixed timestamp (ms) for deterministic stories or tests. */
  nowMs?: number;
  onSubmit?: (answers: AnswerIn[]) => Promise<void> | void;
  onBackToStatus?: () => void;
  onRetry?: () => void;
  formatAnsweredCounter?: (answered: number, total: number) => string;
  formatQuestionJumpLabel?: (number: number) => string;
  formatConfirmDescription?: (unanswered: number) => string;
  labels?: Partial<typeof DEFAULT_LABELS>;
  className?: string;
}) {
  const format = useFormatter();
  const text = { ...DEFAULT_LABELS, ...labels };

  const [currentIndex, setCurrentIndex] = useState(0);
  // Keep only chosen option indexes by question_id; the server holds the key and grades (BR-005).
  const [selectedOptions, setSelectedOptions] = useState<
    Record<number, number>
  >(() => ({ ...initialAnswers }));
  const [currentNowMs, setCurrentNowMs] = useState<number>(
    () => nowMs ?? Date.now(),
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const effectiveNowMs = nowMs ?? currentNowMs;
  const remainingMs = attempt
    ? getRemainingMs(attempt.expires_at, effectiveNowMs)
    : 0;
  const isExpired = Boolean(attempt) && remainingMs <= 0;
  const isUrgent = !isExpired && remainingMs <= URGENT_THRESHOLD_MS;

  useEffect(() => {
    if (!attempt || nowMs !== undefined) {
      return;
    }

    const interval = window.setInterval(() => {
      const nextNow = Date.now();
      setCurrentNowMs(nextNow);
      if (getRemainingMs(attempt.expires_at, nextNow) <= 0) {
        setConfirmOpen(false);
        window.clearInterval(interval);
      }
    }, 1000);

    return () => {
      window.clearInterval(interval);
    };
  }, [attempt, nowMs]);

  if (loading) {
    return (
      <section
        aria-label={text.loadingTitle}
        aria-busy="true"
        data-testid="exam-runner-loading"
        className={cn(
          "space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs",
          className,
        )}
      >
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-7 w-24 rounded-full" />
          <Skeleton className="h-7 w-24 rounded-full" />
        </div>
        <Skeleton className="h-2.5 w-full rounded-full" />
        <div className="space-y-2.5 pt-2">
          <Skeleton className="h-5 w-44 rounded-full" />
          <Skeleton className="h-8 w-4/5" />
        </div>
        <div className="space-y-2.5 pt-2">
          <Skeleton className="h-14 w-full rounded-xl" />
          <Skeleton className="h-14 w-full rounded-xl" />
          <Skeleton className="h-14 w-full rounded-xl" />
          <Skeleton className="h-14 w-full rounded-xl" />
        </div>
      </section>
    );
  }

  if (error || !attempt) {
    return (
      <section
        role="alert"
        data-testid="exam-runner-error"
        className={cn(
          "rounded-xl border border-destructive/40 bg-card p-6 text-center shadow-xs",
          className,
        )}
      >
        <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-danger-soft text-danger-text">
          <AlertCircle className="size-5" aria-hidden="true" />
        </div>
        <h2 className="mt-3 font-display text-lg font-semibold text-card-foreground">
          {text.errorTitle}
        </h2>
        {error ? (
          <p className="mt-1.5 text-sm text-muted-foreground">{error}</p>
        ) : null}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {onRetry ? (
            <Button type="button" onClick={onRetry} disabled={disabled}>
              <RefreshCw className="size-4" aria-hidden="true" />
              <span>{text.retry}</span>
            </Button>
          ) : null}
          {onBackToStatus ? (
            <Button
              type="button"
              variant="outline"
              onClick={onBackToStatus}
              disabled={disabled}
            >
              <span>{text.backToStatus}</span>
            </Button>
          ) : null}
        </div>
      </section>
    );
  }

  if (attempt.questions.length === 0) {
    return (
      <section
        data-testid="exam-runner-empty"
        className={cn(
          "rounded-xl border border-border bg-card p-6 text-center shadow-xs sm:p-8",
          className,
        )}
      >
        <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-secondary text-muted-foreground">
          <FileQuestion className="size-5" aria-hidden="true" />
        </div>
        <h2 className="mt-3 font-display text-xl font-semibold text-card-foreground">
          {text.emptyTitle}
        </h2>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {text.emptyDescription}
        </p>
        {onBackToStatus ? (
          <div className="mt-5">
            <Button type="button" variant="outline" onClick={onBackToStatus}>
              {text.backToStatus}
            </Button>
          </div>
        ) : null}
      </section>
    );
  }

  const totalQuestions = attempt.questions.length;
  const safeIndex = Math.min(currentIndex, totalQuestions - 1);
  const currentQuestion = attempt.questions[safeIndex]!;
  const chosenOption = selectedOptions[currentQuestion.question_id];

  const answeredCount = attempt.questions.reduce(
    (count, question) =>
      selectedOptions[question.question_id] !== undefined ? count + 1 : count,
    0,
  );
  const unansweredCount = totalQuestions - answeredCount;
  const progressPercent = (answeredCount / totalQuestions) * 100;
  const interactionLocked = disabled || submitting || isExpired;

  const answeredSummary = formatAnsweredCounter
    ? formatAnsweredCounter(answeredCount, totalQuestions)
    : `${format.number(answeredCount)} de ${format.number(totalQuestions)} respondidas`;

  const confirmDescription = formatConfirmDescription
    ? formatConfirmDescription(unansweredCount)
    : unansweredCount === 1
      ? "Ainda há 1 questão sem resposta. Questões sem resposta contam como erradas."
      : `Ainda há ${format.number(unansweredCount)} questões sem resposta. Questões sem resposta contam como erradas.`;

  function handleSelectOption(questionId: number, optionIndex: number) {
    if (interactionLocked) return;
    setSelectedOptions((prev) => ({
      ...prev,
      [questionId]: optionIndex,
    }));
  }

  async function executeSubmit() {
    if (submittingRef.current || disabled || !attempt) {
      return;
    }

    const latestRemaining = getRemainingMs(
      attempt.expires_at,
      nowMs ?? Date.now(),
    );
    if (latestRemaining <= 0) {
      if (nowMs === undefined) {
        setCurrentNowMs(Date.now());
      }
      setConfirmOpen(false);
      return;
    }

    if (!onSubmit) {
      setConfirmOpen(false);
      return;
    }

    const answers: AnswerIn[] = [];
    for (const question of attempt.questions) {
      const option = selectedOptions[question.question_id];
      if (option !== undefined) {
        answers.push({ question_id: question.question_id, option });
      }
    }

    submittingRef.current = true;
    setSubmitting(true);
    setConfirmOpen(false);

    try {
      await onSubmit(answers);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  function handleSubmitClick() {
    if (interactionLocked || submittingRef.current) {
      return;
    }

    if (unansweredCount > 0) {
      setConfirmOpen(true);
      return;
    }

    void executeSubmit();
  }

  return (
    <section
      data-testid="exam-runner"
      className={cn("flex flex-col gap-4", disabled && "opacity-65", className)}
    >
      <div className="rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <LevelBadge
            level={attempt.level}
            language={language}
            levelPrefix={text.levelPrefix}
            disabled={disabled}
          />

          <div
            data-testid="exam-countdown"
            aria-live={isExpired ? "assertive" : "off"}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-xs font-semibold tabular-nums",
              isExpired
                ? "bg-danger-soft text-danger-text"
                : isUrgent
                  ? "bg-warning-soft text-warning-text"
                  : "bg-secondary text-foreground",
            )}
          >
            <Clock className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="sr-only">
              {isExpired ? text.timeExpiredLabel : text.timeRemainingLabel}:
            </span>
            <span>{formatCountdown(remainingMs)}</span>
          </div>
        </div>

        <div className="mt-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span
              data-testid="exam-question-counter"
              className="font-mono font-semibold text-foreground tabular-nums"
            >
              {format.number(safeIndex + 1)} / {format.number(totalQuestions)}
            </span>
            <span
              data-testid="exam-answered-counter"
              className="text-muted-foreground"
            >
              {answeredSummary}
            </span>
          </div>
          <Progress
            value={progressPercent}
            aria-label={text.progressLabel}
            className="h-2"
          />
        </div>

        <nav
          aria-label={text.questionNavLabel}
          className="mt-3.5 flex flex-wrap gap-1.5"
        >
          {attempt.questions.map((question, idx) => {
            const isCurrent = idx === safeIndex;
            const isAnswered =
              selectedOptions[question.question_id] !== undefined;
            const jumpLabel = formatQuestionJumpLabel
              ? formatQuestionJumpLabel(idx + 1)
              : `Questão ${format.number(idx + 1)}`;

            return (
              <button
                key={question.question_id}
                type="button"
                aria-label={jumpLabel}
                aria-current={isCurrent ? "step" : undefined}
                disabled={disabled || submitting}
                onClick={() => setCurrentIndex(idx)}
                className={cn(
                  "flex size-8 items-center justify-center rounded-lg border font-mono text-xs font-semibold tabular-nums transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
                  isCurrent
                    ? "border-primary bg-primary text-primary-foreground"
                    : isAnswered
                      ? "border-primary/40 bg-accent text-accent-foreground hover:bg-accent/80"
                      : "border-border bg-background text-muted-foreground hover:bg-secondary hover:text-foreground",
                )}
              >
                {format.number(idx + 1)}
              </button>
            );
          })}
        </nav>
      </div>

      {isExpired ? (
        <div
          role="alert"
          data-testid="exam-expired-banner"
          className="rounded-xl border border-destructive/40 bg-danger-soft p-4 text-sm text-danger-text"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className="mt-0.5 size-5 shrink-0"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-semibold">{text.expiredTitle}</p>
              <p className="text-xs leading-relaxed opacity-95">
                {text.expiredDescription}
              </p>
            </div>
          </div>
          {onBackToStatus ? (
            <div className="mt-3.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onBackToStatus}
              >
                {text.backToStatus}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      <article
        data-testid="exam-question-card"
        className="flex flex-col gap-5 rounded-xl border border-border bg-card p-5 shadow-xs sm:p-6"
      >
        <div className="space-y-2.5">
          <Badge variant="secondary" data-testid="exam-question-kind">
            {getKindLabel(currentQuestion.kind, text)}
          </Badge>
          <h2
            data-testid="exam-question-prompt"
            className="font-display text-2xl leading-snug font-semibold tracking-tight text-card-foreground sm:text-[1.65rem]"
          >
            {renderPrompt(currentQuestion.prompt, currentQuestion.kind)}
          </h2>
        </div>

        <div
          role="group"
          aria-label={text.optionsGroupLabel}
          className="flex flex-col gap-2.5"
        >
          {currentQuestion.options.map((optionText, optionIndex) => {
            const isSelected = chosenOption === optionIndex;
            const letter =
              OPTION_LETTERS[optionIndex] ?? String(optionIndex + 1);

            return (
              <button
                key={`${currentQuestion.question_id}-${optionIndex}`}
                type="button"
                data-testid={`exam-option-${optionIndex}`}
                aria-pressed={isSelected}
                disabled={interactionLocked}
                onClick={() =>
                  handleSelectOption(currentQuestion.question_id, optionIndex)
                }
                className={cn(
                  "flex min-h-14 w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors touch-manipulation cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-55",
                  isSelected
                    ? "border-primary bg-accent/65 text-foreground ring-1 ring-primary"
                    : "border-border bg-background/70 text-card-foreground hover:bg-secondary/70",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold",
                    isSelected
                      ? "bg-primary text-primary-foreground"
                      : "bg-secondary text-muted-foreground",
                  )}
                >
                  {letter}
                </span>
                <span className="flex-1 text-base leading-snug font-medium">
                  {optionText}
                </span>
                {isSelected ? (
                  <Check
                    className="size-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 border-t border-border pt-4">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            disabled={safeIndex === 0 || disabled || submitting}
            onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
            data-testid="exam-prev-button"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span>{text.previousQuestion}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            disabled={safeIndex >= totalQuestions - 1 || disabled || submitting}
            onClick={() =>
              setCurrentIndex((prev) => Math.min(totalQuestions - 1, prev + 1))
            }
            data-testid="exam-next-button"
          >
            <span>{text.nextQuestion}</span>
            <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </article>

      {submitError ? (
        <div
          role="alert"
          data-testid="exam-submit-error"
          className="flex flex-col gap-3 rounded-xl border border-destructive/40 bg-danger-soft p-4 text-sm text-danger-text"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <span>{submitError}</span>
          </div>
          {onBackToStatus ? (
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onBackToStatus}
              >
                {text.backToStatus}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      <Button
        type="button"
        size="lg"
        className="w-full"
        loading={submitting}
        disabled={interactionLocked}
        onClick={handleSubmitClick}
        data-testid="exam-submit-button"
      >
        {!submitting ? <Send className="size-4" aria-hidden="true" /> : null}
        <span>{submitting ? text.submittingButton : text.submitButton}</span>
      </Button>

      <Dialog
        open={confirmOpen && !isExpired}
        onOpenChange={(open) => {
          if (!submitting) {
            setConfirmOpen(open);
          }
        }}
      >
        <DialogContent
          closeLabel={text.closeLabel}
          data-testid="exam-confirm-dialog"
        >
          <DialogHeader>
            <DialogTitle>{text.confirmTitle}</DialogTitle>
            <DialogDescription>{confirmDescription}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => setConfirmOpen(false)}
              data-testid="exam-confirm-cancel"
            >
              {text.confirmCancel}
            </Button>
            <Button
              type="button"
              loading={submitting}
              disabled={interactionLocked}
              onClick={() => {
                void executeSubmit();
              }}
              data-testid="exam-confirm-submit"
            >
              {submitting ? text.submittingButton : text.confirmSubmit}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
