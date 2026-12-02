"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Dialog as DialogPrimitive } from "radix-ui";
import {
  AlertCircle,
  Loader2,
  MessageCircle,
  RefreshCw,
  Send,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import { useFormatter } from "next-intl";
import { AudioPlayer } from "@/components/ui/AudioPlayer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LevelBadge } from "@/components/ui/LevelBadge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatApiTime } from "@/i18n/format";
import {
  isTutorReplyAudioPlayable,
  TUTOR_AUDIO_EXPIRY_BUFFER_MS,
  type TutorReplyAudioState,
} from "@/lib/tutor-audio";
import { useLocalTimeZone } from "@/lib/use-local-time-zone";
import { cn } from "@/lib/utils";
import type { Language } from "@/schema/curriculum";
import type { MessageOut } from "@/schema/feed";
import type { StudyCardOut } from "@/schema/srs";
import { useAudioPlayerStore } from "@/stores/audio-player";

export type { TutorReplyAudioState } from "@/lib/tutor-audio";

const MAX_MESSAGE_LENGTH = 500;
const MAX_TIMEOUT_MS = 2_147_483_647;

const DEFAULT_LABELS = {
  title: "Tutor deste card",
  subtitle: "Conversa privada com o tutor de IA — só você vê.",
  close: "Fechar",
  levelPrefix: "Nível",
  personalTag: "Pessoal",
  loading: "Carregando conversa...",
  errorTitle: "Não foi possível carregar a conversa",
  retry: "Tentar novamente",
  emptyTitle: "Tire sua dúvida sobre este card",
  emptyDescription:
    "Peça outro exemplo, uma explicação de uso ou compare com palavras parecidas.",
  roleLearner: "Você",
  roleTutor: "Tutor",
  inputLabel: "Sua pergunta para o tutor",
  inputPlaceholder:
    "Pergunte sobre uso, gramática ou peça outro exemplo...",
  send: "Enviar",
  sending: "Enviando...",
  verifyEmailLink: "Verificar e-mail",
  listen: "Ouvir",
  listening: "Gerando áudio...",
  listenCaption: "Resposta do tutor",
  audioRetry: "Tentar novamente",
  audio: {
    play: "Reproduzir áudio",
    pause: "Pausar áudio",
    loading: "Carregando áudio...",
    unavailable: "Áudio indisponível",
    playbackError: "Não foi possível reproduzir este áudio.",
    progress: "Progresso do áudio",
  },
};

export function TutorThreadDrawer({
  open,
  card,
  language = "en-US",
  messages = [],
  loading = false,
  error = null,
  sending = false,
  sendError = null,
  showVerifyEmailLink = false,
  verifyEmailHref = "/account",
  disabled = false,
  initialDraft = "",
  timeZone,
  audioDisabled = false,
  replyAudioByMessageId,
  onOpenChange,
  onRetry,
  onSend,
  onClearSendError,
  onListenReply,
  labels,
}: {
  open: boolean;
  card: StudyCardOut | null;
  language?: Language;
  messages?: readonly MessageOut[];
  loading?: boolean;
  error?: string | null;
  sending?: boolean;
  sendError?: string | null;
  showVerifyEmailLink?: boolean;
  verifyEmailHref?: string;
  disabled?: boolean;
  initialDraft?: string;
  timeZone?: string | null;
  audioDisabled?: boolean;
  replyAudioByMessageId?: Readonly<Record<string, TutorReplyAudioState>>;
  onOpenChange: (open: boolean) => void;
  onRetry?: () => void;
  /** Returns true when the message was sent and the input should clear; false keeps the typed text for retry. */
  onSend?: (text: string) => Promise<boolean>;
  onClearSendError?: () => void;
  onListenReply?: (messageId: string) => void;
  labels?: Partial<Omit<typeof DEFAULT_LABELS, "audio">> & {
    audio?: Partial<typeof DEFAULT_LABELS.audio>;
  };
}) {
  const format = useFormatter();
  const localTimeZone = useLocalTimeZone(timeZone);
  const text = {
    ...DEFAULT_LABELS,
    ...labels,
    audio: { ...DEFAULT_LABELS.audio, ...labels?.audio },
  };

  const activeAudioId = useAudioPlayerStore((state) => state.activeId);
  const playAudio = useAudioPlayerStore((state) => state.play);
  const pauseAudio = useAudioPlayerStore((state) => state.pause);

  const [draft, setDraft] = useState(initialDraft);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const prevCardIdRef = useRef<string | null>(card?.card_id ?? null);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!open || !replyAudioByMessageId) return;
    const currentNow = Date.now();
    let nextDelay: number | null = null;
    for (const state of Object.values(replyAudioByMessageId)) {
      if (
        state.status !== "ready" ||
        !state.url ||
        state.expiresAtMs === undefined
      ) {
        continue;
      }
      const cutoff = state.expiresAtMs - TUTOR_AUDIO_EXPIRY_BUFFER_MS;
      if (cutoff <= nowMs) {
        continue;
      }
      const delay = Math.min(Math.max(0, cutoff - currentNow), MAX_TIMEOUT_MS);
      if (nextDelay === null || delay < nextDelay) {
        nextDelay = delay;
      }
    }
    if (nextDelay === null) return;
    const timer = window.setTimeout(() => {
      setNowMs(Date.now());
    }, nextDelay);
    return () => {
      window.clearTimeout(timer);
    };
  }, [nowMs, open, replyAudioByMessageId]);

  useEffect(() => {
    if (!open && activeAudioId?.startsWith("tutor-reply:")) {
      pauseAudio(activeAudioId);
    }
  }, [activeAudioId, open, pauseAudio]);

  useEffect(() => {
    return () => {
      const current = useAudioPlayerStore.getState().activeId;
      if (current?.startsWith("tutor-reply:")) {
        useAudioPlayerStore.getState().pause(current);
      }
    };
  }, []);

  useEffect(() => {
    const nextCardId = card?.card_id ?? null;
    if (prevCardIdRef.current !== nextCardId) {
      prevCardIdRef.current = nextCardId;
      setDraft(initialDraft);
    }
  }, [card?.card_id, initialDraft]);

  useEffect(() => {
    if (!open) return;
    listEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, open]);

  async function handleSubmit(event?: React.FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (!onSend || disabled || sending) return;
    const trimmed = draft.trim();
    if (trimmed.length === 0 || trimmed.length > MAX_MESSAGE_LENGTH) return;

    const sent = await onSend(trimmed);
    if (sent) {
      setDraft("");
      textareaRef.current?.focus();
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void handleSubmit();
    }
  }

  const trimmedLength = draft.trim().length;
  const canSend =
    Boolean(onSend) &&
    !disabled &&
    !sending &&
    !loading &&
    !error &&
    trimmedLength > 0 &&
    trimmedLength <= MAX_MESSAGE_LENGTH;

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-foreground/45 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          data-testid="tutor-drawer"
          className={cn(
            "fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] w-full flex-col rounded-t-2xl border-t border-border bg-card text-card-foreground shadow-xl outline-none duration-200",
            "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom",
            "sm:inset-y-0 sm:right-0 sm:left-auto sm:h-dvh sm:max-h-none sm:max-w-md sm:rounded-none sm:rounded-l-2xl sm:border-t-0 sm:border-l sm:data-[state=closed]:slide-out-to-right sm:data-[state=open]:slide-in-from-right",
          )}
        >
          <header className="flex items-start justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {card ? (
                  <LevelBadge
                    level={card.level}
                    language={language}
                    size="sm"
                    levelPrefix={text.levelPrefix}
                  />
                ) : null}
                {card?.source === "personal" ? (
                  <Badge variant="outline">{text.personalTag}</Badge>
                ) : null}
              </div>
              <DialogPrimitive.Title className="font-display text-lg font-semibold leading-snug text-card-foreground">
                {card ? `${text.title} · ${card.front}` : text.title}
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="text-xs leading-relaxed text-muted-foreground">
                {text.subtitle}
              </DialogPrimitive.Description>
            </div>

            <DialogPrimitive.Close
              data-testid="tutor-drawer-close"
              className="inline-flex size-12 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
            >
              <X className="size-5" aria-hidden="true" />
              <span className="sr-only">{text.close}</span>
            </DialogPrimitive.Close>
          </header>

          <div
            data-testid="tutor-thread-body"
            className="flex-1 overflow-y-auto px-4 py-4 sm:px-5"
          >
            {loading ? (
              <div
                role="status"
                aria-busy="true"
                aria-label={text.loading}
                data-testid="tutor-thread-loading"
                className="space-y-3"
              >
                <div className="flex justify-end">
                  <Skeleton className="h-14 w-3/4 rounded-2xl" />
                </div>
                <div className="flex justify-start">
                  <Skeleton className="h-20 w-4/5 rounded-2xl" />
                </div>
              </div>
            ) : error ? (
              <div
                role="alert"
                data-testid="tutor-thread-error"
                className="rounded-xl border border-destructive/40 bg-danger-soft p-4 text-center text-sm text-danger-text"
              >
                <AlertCircle
                  className="mx-auto size-5"
                  aria-hidden="true"
                />
                <p className="mt-2 font-semibold">{text.errorTitle}</p>
                <p className="mt-1 text-xs opacity-90">{error}</p>
                {onRetry ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-4 min-h-12"
                    onClick={onRetry}
                  >
                    <RefreshCw className="size-4" aria-hidden="true" />
                    <span>{text.retry}</span>
                  </Button>
                ) : null}
              </div>
            ) : messages.length === 0 ? (
              <div
                data-testid="tutor-thread-empty"
                className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-secondary/30 px-4 py-8 text-center"
              >
                <div className="flex size-10 items-center justify-center rounded-full bg-accent text-accent-foreground">
                  <MessageCircle className="size-5" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-semibold text-card-foreground">
                  {text.emptyTitle}
                </p>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
                  {text.emptyDescription}
                </p>
              </div>
            ) : (
              <ol
                role="log"
                aria-live="polite"
                data-testid="tutor-messages-list"
                className="space-y-3"
              >
                {messages.map((message) => {
                  const isLearner = message.role === "learner";
                  const messageTime = formatApiTime(
                    format,
                    message.created_at,
                    localTimeZone,
                  );

                  return (
                    <li
                      key={message.id}
                      data-testid={`tutor-message-${message.role}`}
                      className={cn(
                        "flex flex-col gap-1",
                        isLearner ? "items-end" : "items-start",
                      )}
                    >
                      <div className="flex items-center gap-1.5 px-1 text-[0.7rem] font-medium text-muted-foreground">
                        {!isLearner ? (
                          <Sparkles
                            className="size-3 text-primary"
                            aria-hidden="true"
                          />
                        ) : null}
                        <span>
                          {isLearner ? text.roleLearner : text.roleTutor}
                        </span>
                        {messageTime ? (
                          <time
                            dateTime={message.created_at}
                            className="font-mono tabular-nums opacity-80"
                          >
                            {messageTime}
                          </time>
                        ) : null}
                      </div>
                      <div
                        className={cn(
                          "max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
                          isLearner
                            ? "rounded-tr-sm bg-accent text-accent-foreground"
                            : "rounded-tl-sm border border-border bg-secondary/70 text-foreground",
                        )}
                      >
                        {/* AI replies are strictly plain text; never parse or render HTML. */}
                        <p className="whitespace-pre-wrap break-words">
                          {message.text}
                        </p>
                      </div>

                      {!isLearner && !audioDisabled && onListenReply
                        ? (() => {
                            const audioState =
                              replyAudioByMessageId?.[message.id];
                            const audioId = `tutor-reply:${message.id}`;
                            const isLoadingAudio =
                              audioState?.status === "loading";

                            if (isTutorReplyAudioPlayable(audioState, nowMs)) {
                              return (
                                <AudioPlayer
                                  src={audioState.url}
                                  label={text.listenCaption}
                                  caption={text.listenCaption}
                                  disabled={disabled}
                                  isPlaying={activeAudioId === audioId}
                                  onPlayStateChange={(next) => {
                                    if (next) {
                                      playAudio(audioId);
                                    } else {
                                      pauseAudio(audioId);
                                    }
                                  }}
                                  labels={text.audio}
                                  className="mt-1 w-full max-w-[88%]"
                                />
                              );
                            }

                            return (
                              <div className="mt-1 flex w-full max-w-[88%] flex-col items-start gap-1.5">
                                <button
                                  type="button"
                                  data-testid="tutor-listen-button"
                                  data-message-id={message.id}
                                  disabled={disabled || isLoadingAudio}
                                  aria-busy={isLoadingAudio || undefined}
                                  onClick={() => onListenReply(message.id)}
                                  className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
                                >
                                  {isLoadingAudio ? (
                                    <Loader2
                                      className="size-4 animate-spin text-primary"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <Volume2
                                      className="size-4 text-primary"
                                      aria-hidden="true"
                                    />
                                  )}
                                  <span>
                                    {isLoadingAudio
                                      ? text.listening
                                      : text.listen}
                                  </span>
                                </button>

                                {audioState?.status === "error" &&
                                audioState.error ? (
                                  <div
                                    role="alert"
                                    data-testid="tutor-audio-error"
                                    data-message-id={message.id}
                                    className="flex w-full flex-col gap-2 rounded-lg border border-destructive/40 bg-danger-soft px-3 py-2.5 text-xs font-medium text-danger-text"
                                  >
                                    <div className="flex items-start gap-2">
                                      <AlertCircle
                                        className="mt-0.5 size-3.5 shrink-0"
                                        aria-hidden="true"
                                      />
                                      <span>{audioState.error}</span>
                                    </div>
                                    {audioState.canRetry ? (
                                      <button
                                        type="button"
                                        data-testid="tutor-audio-retry"
                                        onClick={() =>
                                          onListenReply(message.id)
                                        }
                                        className="inline-flex min-h-12 cursor-pointer items-center gap-1.5 self-start rounded-md border border-destructive/30 bg-card px-3 text-xs font-semibold text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                      >
                                        <RefreshCw
                                          className="size-3.5"
                                          aria-hidden="true"
                                        />
                                        <span>{text.audioRetry}</span>
                                      </button>
                                    ) : null}
                                    {audioState.showVerifyEmailLink ? (
                                      <Link
                                        href={verifyEmailHref}
                                        onClick={() => onOpenChange(false)}
                                        className="inline-flex min-h-12 items-center self-start rounded-md border border-destructive/30 bg-card px-3 text-xs font-semibold text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                      >
                                        {text.verifyEmailLink}
                                      </Link>
                                    ) : null}
                                  </div>
                                ) : null}
                              </div>
                            );
                          })()
                        : null}
                    </li>
                  );
                })}
              </ol>
            )}
            <div ref={listEndRef} />
          </div>

          <footer className="border-t border-border bg-background/60 px-4 py-3 sm:px-5">
            {sendError ? (
              <div
                role="alert"
                data-testid="tutor-send-error"
                className="mb-3 flex flex-col gap-2 rounded-lg border border-destructive/40 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger-text"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle
                    className="mt-0.5 size-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{sendError}</span>
                </div>
                {showVerifyEmailLink ? (
                  <Link
                    href={verifyEmailHref}
                    data-testid="tutor-verify-email-link"
                    onClick={() => onOpenChange(false)}
                    className="inline-flex min-h-12 items-center self-start rounded-md border border-destructive/30 bg-card px-3 text-xs font-semibold text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {text.verifyEmailLink}
                  </Link>
                ) : null}
              </div>
            ) : null}

            <form
              onSubmit={(event) => {
                void handleSubmit(event);
              }}
              className="flex items-end gap-2"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <label htmlFor="tutor-message-input" className="sr-only">
                  {text.inputLabel}
                </label>
                <textarea
                  ref={textareaRef}
                  id="tutor-message-input"
                  data-testid="tutor-message-input"
                  rows={2}
                  maxLength={MAX_MESSAGE_LENGTH}
                  disabled={disabled || sending}
                  value={draft}
                  placeholder={text.inputPlaceholder}
                  onKeyDown={handleKeyDown}
                  onChange={(event) => {
                    setDraft(event.target.value);
                    if (sendError && onClearSendError) {
                      onClearSendError();
                    }
                  }}
                  className="min-h-12 w-full resize-none rounded-lg border border-input bg-card px-3 py-2.5 text-base leading-snug text-foreground shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 md:text-base"
                />
                <p className="text-right font-mono text-[0.65rem] text-muted-foreground tabular-nums">
                  {format.number(draft.length)}/{format.number(MAX_MESSAGE_LENGTH)}
                </p>
              </div>

              <Button
                type="submit"
                data-testid="tutor-send-button"
                loading={sending}
                disabled={!canSend}
                aria-label={sending ? text.sending : text.send}
                className="mb-5 min-h-12 min-w-12 shrink-0 px-3.5"
              >
                {!sending ? <Send className="size-4" aria-hidden="true" /> : null}
                <span className="hidden sm:inline">
                  {sending ? text.sending : text.send}
                </span>
              </Button>
            </form>
          </footer>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
