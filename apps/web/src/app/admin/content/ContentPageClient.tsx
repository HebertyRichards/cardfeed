"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  AudioWaveform,
  CheckCircle2,
  Flag,
  Globe,
  Layers,
  Plus,
  RefreshCw,
  Sparkles,
  Upload,
} from "lucide-react";
import { useTranslations } from "next-intl";
import {
  AdminCardEditorDialog,
  type AdminCardEditorValues,
} from "@/components/features/AdminCardEditorDialog";
import { AdminCardRow } from "@/components/features/AdminCardRow";
import { AdminCatalogAudioPanel } from "@/components/features/AdminCatalogAudioPanel";
import { AdminConfirmDialog } from "@/components/features/AdminConfirmDialog";
import { AdminShellHeader } from "@/components/features/AdminShellHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Toast } from "@/components/ui/Toast";
import { extractSafeErrorCode } from "@/lib/errors";
import {
  parseWordListCsv,
  type ParsedWordListCsv,
} from "@/lib/word-list-csv";
import {
  BandsMapSchema,
  CEFR_LEVELS,
  LanguageInSchema,
  type AdminCardOut,
  type BandsApiOut,
  type CardStatus,
  type FillOut,
  type ImportOut,
  type LanguageOut,
  type Level,
} from "@/schema/curriculum";
import { useTRPC } from "@/server/trpc/client";

type ContentTab = "cards" | "pipeline" | "languages";
type StatusFilter = "all" | CardStatus;
type FlagFilter = "all" | "flagged" | "unflagged";

const DEFAULT_BAND_INPUTS: Record<Level, string> = {
  A1: "500",
  A2: "1500",
  B1: "3000",
  B2: "5000",
  C1: "8000",
  C2: "12000",
};

function resolveSelectedLanguage(
  choice: string,
  options: readonly LanguageOut[],
): string | null {
  if (options.some((lang) => lang.code === choice)) {
    return choice;
  }
  return options[0]?.code ?? null;
}

function bandsToInputs(bands: BandsApiOut): Record<Level, string> {
  const hasSavedBands = CEFR_LEVELS.some((level) => bands[level] !== undefined);
  if (!hasSavedBands) {
    return { ...DEFAULT_BAND_INPUTS };
  }
  return {
    A1: bands.A1 !== undefined ? String(bands.A1) : "",
    A2: bands.A2 !== undefined ? String(bands.A2) : "",
    B1: bands.B1 !== undefined ? String(bands.B1) : "",
    B2: bands.B2 !== undefined ? String(bands.B2) : "",
    C1: bands.C1 !== undefined ? String(bands.C1) : "",
    C2: bands.C2 !== undefined ? String(bands.C2) : "",
  };
}

export function ContentPageClient({ adminEmail }: { adminEmail: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const t = useTranslations("admin.content");
  const tErrors = useTranslations("errors");
  const tUi = useTranslations("ui");

  const [activeTab, setActiveTab] = useState<ContentTab>("cards");
  const [toast, setToast] = useState<{
    id: number;
    tone: "success" | "error" | "info";
    message: string;
  } | null>(null);

  // Shared language/level selection
  const [selectedLanguage, setSelectedLanguage] = useState("en-US");
  const [selectedNative, setSelectedNative] = useState("pt-BR");
  const [selectedLevel, setSelectedLevel] = useState<Level>("A1");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [flagFilter, setFlagFilter] = useState<FlagFilter>("all");

  // Card editor & per-card actions
  const [editorState, setEditorState] = useState<
    { open: false } | { open: true; mode: "create" } | { open: true; mode: "edit"; card: AdminCardOut }
  >({ open: false });
  const [editorError, setEditorError] = useState<string | null>(null);
  const [cardBusy, setCardBusy] = useState<{
    id: string;
    action: "publish" | "drop";
  } | null>(null);
  const [pendingDropCard, setPendingDropCard] = useState<AdminCardOut | null>(
    null,
  );
  const [dropError, setDropError] = useState<string | null>(null);
  const [bulkPublishOpen, setBulkPublishOpen] = useState(false);
  const [bulkPublishError, setBulkPublishError] = useState<string | null>(null);

  // Languages form state
  const [langCode, setLangCode] = useState("");
  const [langName, setLangName] = useState("");
  const [langTarget, setLangTarget] = useState(true);
  const [langNative, setLangNative] = useState(false);
  const [langFormError, setLangFormError] = useState<string | null>(null);

  // Level bands form state
  const [bandsLanguage, setBandsLanguage] = useState("en-US");
  const [bandDraft, setBandDraft] = useState<{
    language: string;
    revision: number;
    values: Record<Level, string>;
  } | null>(null);
  const bandDraftRevisionRef = useRef(0);
  const [bandsError, setBandsError] = useState<string | null>(null);

  // Import CSV form state
  const [importLanguage, setImportLanguage] = useState("en-US");
  const [sourceName, setSourceName] = useState("");
  const [license, setLicense] = useState("");
  const [parsedCsv, setParsedCsv] = useState<ParsedWordListCsv | null>(null);
  const [readingCsv, setReadingCsv] = useState(false);
  const csvReadTokenRef = useRef(0);
  const [importFormError, setImportFormError] = useState<string | null>(null);
  const [importConfirmOpen, setImportConfirmOpen] = useState(false);
  const [importResult, setImportResult] = useState<ImportOut | null>(null);

  // Fill drafts state
  const [fillLanguage, setFillLanguage] = useState("en-US");
  const [fillNative, setFillNative] = useState("pt-BR");
  const [fillConfirmOpen, setFillConfirmOpen] = useState(false);
  const [fillError, setFillError] = useState<string | null>(null);
  const [fillResult, setFillResult] = useState<FillOut | null>(null);

  // Catalog audio fill state
  const [audioLanguage, setAudioLanguage] = useState("en-US");
  const [audioLevel, setAudioLevel] = useState<Level>("A1");
  const [audioBatchLanguage, setAudioBatchLanguage] = useState<string | null>(
    null,
  );
  const [audioRunning, setAudioRunning] = useState(false);
  const [audioStopping, setAudioStopping] = useState(false);
  const [audioTotalFilled, setAudioTotalFilled] = useState(0);
  const [audioRemaining, setAudioRemaining] = useState<number | null>(null);
  const [audioCompleted, setAudioCompleted] = useState(false);
  const [audioStoppedByUser, setAudioStoppedByUser] = useState(false);
  const [audioStalled, setAudioStalled] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [showCatalogAudioInCards, setShowCatalogAudioInCards] = useState(false);
  const audioRunningRef = useRef(false);

  useEffect(() => {
    return () => {
      audioRunningRef.current = false;
    };
  }, []);

  const langCodeId = useId();
  const langNameId = useId();
  const langTargetId = useId();
  const langNativeId = useId();
  const bandsLangId = useId();
  const importLangId = useId();
  const importSourceId = useId();
  const importLicenseId = useId();
  const importFileId = useId();
  const fillLangId = useId();
  const fillNativeId = useId();
  const cardsLangId = useId();
  const cardsNativeId = useId();
  const cardsLevelId = useId();
  const cardsStatusId = useId();
  const cardsFlagId = useId();

  const languagesQuery = useQuery({
    ...trpc.curriculum.languages.queryOptions(),
    retry: false,
  });

  const targetLanguages = useMemo(
    () => (languagesQuery.data?.languages ?? []).filter((l) => l.target),
    [languagesQuery.data?.languages],
  );

  const nativeLanguages = useMemo(
    () => (languagesQuery.data?.languages ?? []).filter((l) => l.native),
    [languagesQuery.data?.languages],
  );

  const effectiveLanguage = resolveSelectedLanguage(
    selectedLanguage,
    targetLanguages,
  );
  const effectiveNative = resolveSelectedLanguage(
    selectedNative,
    nativeLanguages,
  );
  const effectiveBandsLanguage = resolveSelectedLanguage(
    bandsLanguage,
    targetLanguages,
  );
  const effectiveImportLanguage = resolveSelectedLanguage(
    importLanguage,
    targetLanguages,
  );
  const effectiveFillLanguage = resolveSelectedLanguage(
    fillLanguage,
    targetLanguages,
  );
  const effectiveFillNative = resolveSelectedLanguage(
    fillNative,
    nativeLanguages,
  );
  const effectiveAudioLanguage = resolveSelectedLanguage(
    audioLanguage,
    targetLanguages,
  );

  const hasCardsLanguages =
    effectiveLanguage !== null && effectiveNative !== null;
  const canFillDrafts =
    effectiveFillLanguage !== null && effectiveFillNative !== null;

  const cardsQuery = useQuery({
    ...trpc.curriculum.listCards.queryOptions({
      language: effectiveLanguage ?? "en-US",
      level: selectedLevel,
      status: statusFilter === "all" ? undefined : statusFilter,
      flagged:
        flagFilter === "all"
          ? undefined
          : flagFilter === "flagged"
            ? true
            : false,
      native: effectiveNative ?? "pt-BR",
    }),
    enabled: hasCardsLanguages,
    retry: false,
  });

  const bandsQuery = useQuery({
    ...trpc.curriculum.bands.queryOptions({
      language: effectiveBandsLanguage ?? "en-US",
    }),
    enabled: activeTab === "languages" && effectiveBandsLanguage !== null,
    retry: false,
  });

  const bandInputs = useMemo(() => {
    if (
      effectiveBandsLanguage !== null &&
      bandDraft?.language === effectiveBandsLanguage
    ) {
      return bandDraft.values;
    }
    if (bandsQuery.data) {
      return bandsToInputs(bandsQuery.data.bands);
    }
    return DEFAULT_BAND_INPUTS;
  }, [bandDraft, bandsQuery.data, effectiveBandsLanguage]);

  const saveLanguageMutation = useMutation(
    trpc.curriculum.saveLanguage.mutationOptions(),
  );
  const setBandsMutation = useMutation(
    trpc.curriculum.setBands.mutationOptions(),
  );
  const importWordsMutation = useMutation(
    trpc.curriculum.importWords.mutationOptions(),
  );
  const fillDraftsMutation = useMutation(
    trpc.curriculum.fillDrafts.mutationOptions(),
  );
  const createCardMutation = useMutation(
    trpc.curriculum.createCard.mutationOptions(),
  );
  const updateCardMutation = useMutation(
    trpc.curriculum.updateCard.mutationOptions(),
  );
  const publishCardMutation = useMutation(
    trpc.curriculum.publishCard.mutationOptions(),
  );
  const dropCardMutation = useMutation(
    trpc.curriculum.dropCard.mutationOptions(),
  );
  const publishLevelMutation = useMutation(
    trpc.curriculum.publishLevel.mutationOptions(),
  );
  const fillCatalogAudioMutation = useMutation(
    trpc.audio.fillCatalog.mutationOptions(),
  );

  function showToast(tone: "success" | "error" | "info", message: string) {
    setToast({ id: Date.now(), tone, message });
  }

  function formatError(error: unknown): string {
    return tErrors(extractSafeErrorCode(error));
  }

  function handleSelectLanguageForEdit(lang: LanguageOut) {
    setLangCode(lang.code);
    setLangName(lang.name);
    setLangTarget(lang.target);
    setLangNative(lang.native);
    setLangFormError(null);
  }

  async function handleSaveLanguage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = LanguageInSchema.safeParse({
      code: langCode,
      name: langName,
      target: langTarget,
      native: langNative,
    });
    if (!parsed.success) {
      setLangFormError(t("languages.invalidInput"));
      return;
    }

    setLangFormError(null);
    try {
      const saved = await saveLanguageMutation.mutateAsync(parsed.data);
      await languagesQuery.refetch();
      showToast("success", t("languages.savedToast", { code: saved.code }));
    } catch (error: unknown) {
      setLangFormError(formatError(error));
    }
  }

  async function handleSaveBands(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!effectiveBandsLanguage || bandsQuery.isPending || bandsQuery.isError) {
      return;
    }
    const rawBands: Partial<Record<Level, number>> = {};
    for (const level of CEFR_LEVELS) {
      const raw = bandInputs[level].trim();
      if (!raw) continue;
      if (!/^\d+$/.test(raw)) {
        setBandsError(t("bands.invalidBands"));
        return;
      }
      rawBands[level] = Number(raw);
    }

    const parsed = BandsMapSchema.safeParse(rawBands);
    if (!parsed.success) {
      setBandsError(t("bands.invalidBands"));
      return;
    }

    const submittedLanguage = effectiveBandsLanguage;
    const submittedRevision =
      bandDraft?.language === submittedLanguage ? bandDraft.revision : null;

    setBandsError(null);
    try {
      const saved = await setBandsMutation.mutateAsync({
        language: submittedLanguage,
        bands: parsed.data,
      });
      queryClient.setQueryData(
        trpc.curriculum.bands.queryKey({ language: submittedLanguage }),
        saved,
      );
      setBandDraft((prev) =>
        prev &&
        prev.language === submittedLanguage &&
        prev.revision === submittedRevision
          ? null
          : prev,
      );
      showToast(
        "success",
        t("bands.savedToast", { language: submittedLanguage }),
      );
    } catch (error: unknown) {
      setBandsError(formatError(error));
    }
  }

  async function handleCsvFileChange(
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    const requestToken = csvReadTokenRef.current + 1;
    csvReadTokenRef.current = requestToken;
    setImportFormError(null);
    setImportResult(null);
    setParsedCsv(null);
    const file = event.target.files?.[0];
    if (!file) {
      setReadingCsv(false);
      return;
    }
    setReadingCsv(true);
    try {
      const text = await file.text();
      if (csvReadTokenRef.current !== requestToken) return;
      setParsedCsv(parseWordListCsv(text));
    } catch {
      if (csvReadTokenRef.current !== requestToken) return;
      setParsedCsv(null);
      setImportFormError(t("import.fileReadError"));
    } finally {
      if (csvReadTokenRef.current === requestToken) {
        setReadingCsv(false);
      }
    }
  }

  function handleRequestImport(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (readingCsv || !effectiveImportLanguage) return;
    if (
      !sourceName.trim() ||
      !license.trim() ||
      !parsedCsv ||
      parsedCsv.words.length === 0
    ) {
      setImportFormError(t("import.invalidInput"));
      return;
    }
    setImportFormError(null);
    setImportConfirmOpen(true);
  }

  async function handleConfirmImport() {
    if (
      readingCsv ||
      !effectiveImportLanguage ||
      !parsedCsv ||
      parsedCsv.words.length === 0
    ) {
      return;
    }
    setImportFormError(null);
    try {
      const result = await importWordsMutation.mutateAsync({
        language: effectiveImportLanguage,
        source_name: sourceName.trim(),
        license: license.trim(),
        words: parsedCsv.words,
      });
      setImportResult(result);
      setImportConfirmOpen(false);
      showToast(
        "success",
        t("import.resultSummary", {
          added: result.added,
          skipped: result.skipped,
        }),
      );
      if (hasCardsLanguages) {
        await cardsQuery.refetch();
      }
    } catch (error: unknown) {
      setImportFormError(formatError(error));
    }
  }

  async function handleConfirmFillDrafts() {
    if (!effectiveFillLanguage || !effectiveFillNative) return;
    setFillError(null);
    try {
      const result = await fillDraftsMutation.mutateAsync({
        language: effectiveFillLanguage,
        native: effectiveFillNative,
      });
      setFillResult(result);
      setFillConfirmOpen(false);
      showToast(
        "success",
        t("fill.resultSummary", {
          filled: result.filled,
          flagged: result.flagged,
          pending: result.pending,
        }),
      );
      if (hasCardsLanguages) {
        await cardsQuery.refetch();
      }
    } catch (error: unknown) {
      setFillError(formatError(error));
    }
  }

  async function handleSaveCard(values: AdminCardEditorValues) {
    if (!editorState.open || !effectiveLanguage || !effectiveNative) return;
    setEditorError(null);
    try {
      if (editorState.mode === "create") {
        await createCardMutation.mutateAsync({
          language: effectiveLanguage,
          level: selectedLevel,
          native: effectiveNative,
          ...values,
        });
      } else {
        await updateCardMutation.mutateAsync({
          card_id: editorState.card.id,
          native: effectiveNative,
          ...values,
        });
      }
      setEditorState({ open: false });
      showToast("success", t("cards.savedToast"));
      await cardsQuery.refetch();
    } catch (error: unknown) {
      setEditorError(formatError(error));
    }
  }

  async function handlePublishCard(card: AdminCardOut) {
    if (cardBusy !== null || !effectiveNative) return;
    setCardBusy({ id: card.id, action: "publish" });
    try {
      await publishCardMutation.mutateAsync({
        card_id: card.id,
        native: effectiveNative,
      });
      showToast("success", t("cards.publishedToast"));
      await cardsQuery.refetch();
    } catch (error: unknown) {
      showToast("error", formatError(error));
    } finally {
      setCardBusy(null);
    }
  }

  async function handleConfirmDropCard() {
    if (!pendingDropCard || cardBusy !== null) return;
    setDropError(null);
    setCardBusy({ id: pendingDropCard.id, action: "drop" });
    try {
      await dropCardMutation.mutateAsync({ card_id: pendingDropCard.id });
      setPendingDropCard(null);
      showToast("success", t("cards.droppedToast"));
      if (hasCardsLanguages) {
        await cardsQuery.refetch();
      }
    } catch (error: unknown) {
      setDropError(formatError(error));
    } finally {
      setCardBusy(null);
    }
  }

  async function handleConfirmBulkPublish() {
    if (!effectiveLanguage || !effectiveNative) return;
    setBulkPublishError(null);
    try {
      const result = await publishLevelMutation.mutateAsync({
        language: effectiveLanguage,
        level: selectedLevel,
        native: effectiveNative,
      });
      setBulkPublishOpen(false);
      showToast(
        "success",
        t("cards.bulkResultToast", {
          published: result.published,
          flagged: result.flagged,
        }),
      );
      await cardsQuery.refetch();
    } catch (error: unknown) {
      setBulkPublishError(formatError(error));
    }
  }

  async function handleStartCatalogAudio() {
    if (audioRunningRef.current || !effectiveAudioLanguage) return;
    const languageToFill = effectiveAudioLanguage;
    const levelToFill = audioLevel;
    audioRunningRef.current = true;
    setAudioBatchLanguage(languageToFill);
    setAudioRunning(true);
    setAudioStopping(false);
    setAudioTotalFilled(0);
    setAudioRemaining(null);
    setAudioCompleted(false);
    setAudioStoppedByUser(false);
    setAudioStalled(false);
    setAudioError(null);

    let accumulated = 0;
    try {
      while (audioRunningRef.current) {
        const result = await fillCatalogAudioMutation.mutateAsync({
          language: languageToFill,
          level: levelToFill,
        });
        accumulated += result.filled;
        setAudioTotalFilled(accumulated);
        setAudioRemaining(result.remaining);
        if (result.remaining === 0) {
          setAudioCompleted(true);
          break;
        }
        if (result.filled === 0) {
          setAudioStalled(true);
          break;
        }
      }
    } catch (error: unknown) {
      setAudioError(formatError(error));
    } finally {
      audioRunningRef.current = false;
      setAudioRunning(false);
      setAudioStopping(false);
    }
  }

  function handleStopCatalogAudio() {
    audioRunningRef.current = false;
    setAudioStopping(true);
    setAudioStoppedByUser(true);
  }

  const cards = cardsQuery.data?.cards ?? [];
  const isFlaggedQueueActive = flagFilter === "flagged";

  const catalogAudioPanel = (
    <AdminCatalogAudioPanel
      languages={targetLanguages}
      language={effectiveAudioLanguage ?? ""}
      batchLanguage={audioBatchLanguage}
      level={audioLevel}
      disabled={effectiveAudioLanguage === null}
      running={audioRunning}
      stopping={audioStopping}
      totalFilled={audioTotalFilled}
      remaining={audioRemaining}
      completed={audioCompleted}
      stoppedByUser={audioStoppedByUser}
      stalled={audioStalled}
      error={audioError}
      onLanguageChange={(next) => {
        setAudioLanguage(next);
        setAudioBatchLanguage(null);
        setAudioError(null);
        setAudioRemaining(null);
        setAudioTotalFilled(0);
        setAudioCompleted(false);
        setAudioStoppedByUser(false);
        setAudioStalled(false);
      }}
      onLevelChange={(next) => {
        setAudioLevel(next);
        setAudioBatchLanguage(null);
        setAudioError(null);
        setAudioRemaining(null);
        setAudioTotalFilled(0);
        setAudioCompleted(false);
        setAudioStoppedByUser(false);
        setAudioStalled(false);
      }}
      onStart={() => void handleStartCatalogAudio()}
      onStop={handleStopCatalogAudio}
    />
  );

  return (
    <div className="min-h-dvh bg-background">
      <AdminShellHeader activeSection="content" adminEmail={adminEmail} />

      <main className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-6 sm:px-6">
        <div className="space-y-1">
          <p className="font-mono text-[0.7rem] font-semibold uppercase tracking-widest text-primary">
            {t("eyebrow")}
          </p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {t("heading")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("subheading")}</p>
        </div>

        <Tabs
          value={activeTab}
          onValueChange={(value) => setActiveTab(value as ContentTab)}
        >
          <TabsList aria-label={t("heading")}>
            {(
              [
                { id: "cards", label: t("tabs.cards"), Icon: Layers },
                { id: "pipeline", label: t("tabs.pipeline"), Icon: Upload },
                { id: "languages", label: t("tabs.languages"), Icon: Globe },
              ] as const
            ).map(({ id, label, Icon }) => (
              <TabsTrigger
                key={id}
                value={id}
                data-testid={`admin-content-tab-${id}`}
              >
                <Icon className="size-4" aria-hidden="true" />
                <span>{label}</span>
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="cards" className="space-y-4">
            <div className="rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div className="space-y-1.5">
                  <Label htmlFor={cardsLangId}>{t("cards.languageLabel")}</Label>
                  <select
                    id={cardsLangId}
                    value={effectiveLanguage ?? ""}
                    disabled={targetLanguages.length === 0}
                    onChange={(event) => setSelectedLanguage(event.target.value)}
                    className="h-12 w-full rounded-md border border-input bg-card px-3 text-base text-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {targetLanguages.length === 0 ? (
                      <option value="">{t("languages.noEligibleOption")}</option>
                    ) : (
                      targetLanguages.map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {lang.code} — {lang.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor={cardsNativeId}>{t("cards.nativeLabel")}</Label>
                  <select
                    id={cardsNativeId}
                    value={effectiveNative ?? ""}
                    disabled={nativeLanguages.length === 0}
                    onChange={(event) => setSelectedNative(event.target.value)}
                    className="h-12 w-full rounded-md border border-input bg-card px-3 text-base text-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {nativeLanguages.length === 0 ? (
                      <option value="">{t("languages.noEligibleOption")}</option>
                    ) : (
                      nativeLanguages.map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {lang.code} — {lang.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor={cardsLevelId}>{t("cards.levelLabel")}</Label>
                  <select
                    id={cardsLevelId}
                    value={selectedLevel}
                    onChange={(event) =>
                      setSelectedLevel(event.target.value as Level)
                    }
                    className="h-12 w-full rounded-md border border-input bg-card px-3 text-base text-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
                  >
                    {CEFR_LEVELS.map((level) => (
                      <option key={level} value={level}>
                        {level}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor={cardsStatusId}>{t("cards.statusLabel")}</Label>
                  <select
                    id={cardsStatusId}
                    value={statusFilter}
                    onChange={(event) =>
                      setStatusFilter(event.target.value as StatusFilter)
                    }
                    className="h-12 w-full rounded-md border border-input bg-card px-3 text-base text-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
                  >
                    <option value="all">{t("cards.statusAll")}</option>
                    <option value="pending">{t("statuses.pending")}</option>
                    <option value="draft">{t("statuses.draft")}</option>
                    <option value="published">{t("statuses.published")}</option>
                    <option value="dropped">{t("statuses.dropped")}</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor={cardsFlagId}>{t("cards.flagFilterLabel")}</Label>
                  <select
                    id={cardsFlagId}
                    value={flagFilter}
                    onChange={(event) =>
                      setFlagFilter(event.target.value as FlagFilter)
                    }
                    className="h-12 w-full rounded-md border border-input bg-card px-3 text-base text-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
                  >
                    <option value="all">{t("cards.flagAll")}</option>
                    <option value="flagged">{t("cards.flagOnly")}</option>
                    <option value="unflagged">{t("cards.flagNone")}</option>
                  </select>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-4">
                <Button
                  type="button"
                  variant={isFlaggedQueueActive ? "default" : "outline"}
                  data-testid="flagged-queue-toggle"
                  onClick={() =>
                    setFlagFilter(isFlaggedQueueActive ? "all" : "flagged")
                  }
                  className="min-h-12"
                >
                  <Flag className="size-4" aria-hidden="true" />
                  <span>{t("cards.flaggedQueueToggle")}</span>
                </Button>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant={showCatalogAudioInCards ? "default" : "outline"}
                    disabled={effectiveAudioLanguage === null}
                    aria-expanded={showCatalogAudioInCards}
                    data-testid="toggle-catalog-audio-panel"
                    onClick={() => {
                      setShowCatalogAudioInCards((prev) => {
                        const next = !prev;
                        if (next && !audioRunning && effectiveLanguage) {
                          setAudioLanguage(effectiveLanguage);
                          setAudioLevel(selectedLevel);
                        }
                        return next;
                      });
                    }}
                    className="min-h-12"
                  >
                    <AudioWaveform className="size-4" aria-hidden="true" />
                    <span>{t("catalogAudio.title")}</span>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    disabled={!hasCardsLanguages}
                    data-testid="add-card-button"
                    onClick={() => {
                      setEditorError(null);
                      setEditorState({ open: true, mode: "create" });
                    }}
                    className="min-h-12"
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    <span>{t("cards.addCard")}</span>
                  </Button>

                  <Button
                    type="button"
                    disabled={!hasCardsLanguages}
                    data-testid="bulk-publish-button"
                    onClick={() => {
                      setBulkPublishError(null);
                      setBulkPublishOpen(true);
                    }}
                    className="min-h-12"
                  >
                    <CheckCircle2 className="size-4" aria-hidden="true" />
                    <span>{t("cards.bulkPublish")}</span>
                  </Button>
                </div>
              </div>
            </div>

            {showCatalogAudioInCards ? catalogAudioPanel : null}

            {languagesQuery.isPending || (hasCardsLanguages && cardsQuery.isPending) ? (
              <div
                aria-label={t("cards.loading")}
                aria-busy="true"
                className="space-y-3"
              >
                <Skeleton className="h-36 w-full rounded-xl" />
                <Skeleton className="h-36 w-full rounded-xl" />
              </div>
            ) : languagesQuery.isError ? (
              <div
                role="alert"
                className="rounded-xl border border-destructive/40 bg-card p-6 text-center shadow-xs"
              >
                <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-danger-soft text-danger-text">
                  <AlertCircle className="size-5" aria-hidden="true" />
                </div>
                <h2 className="mt-3 text-base font-semibold text-foreground">
                  {t("languages.errorTitle")}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {formatError(languagesQuery.error)}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void languagesQuery.refetch()}
                  className="mt-4 min-h-12"
                >
                  <RefreshCw className="size-4" aria-hidden="true" />
                  <span>{t("languages.retry")}</span>
                </Button>
              </div>
            ) : !hasCardsLanguages ? (
              <div className="rounded-xl border border-border bg-card p-6 text-center shadow-xs">
                <h2 className="text-base font-semibold text-foreground">
                  {t("languages.noEligibleOption")}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("languages.description")}
                </p>
              </div>
            ) : cardsQuery.isError ? (
              <div
                role="alert"
                className="rounded-xl border border-destructive/40 bg-card p-6 text-center shadow-xs"
              >
                <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-danger-soft text-danger-text">
                  <AlertCircle className="size-5" aria-hidden="true" />
                </div>
                <h2 className="mt-3 text-base font-semibold text-foreground">
                  {t("cards.errorTitle")}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {formatError(cardsQuery.error)}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void cardsQuery.refetch()}
                  className="mt-4 min-h-12"
                >
                  <RefreshCw className="size-4" aria-hidden="true" />
                  <span>{t("cards.retry")}</span>
                </Button>
              </div>
            ) : cards.length === 0 ? (
              <div className="rounded-xl border border-border bg-card p-6 text-center shadow-xs">
                <h2 className="text-base font-semibold text-foreground">
                  {isFlaggedQueueActive
                    ? t("cards.emptyFlaggedTitle")
                    : t("cards.emptyTitle")}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {isFlaggedQueueActive
                    ? t("cards.emptyFlaggedDescription")
                    : t("cards.emptyDescription")}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {cards.map((card) => (
                  <AdminCardRow
                    key={card.id}
                    card={card}
                    busyAction={
                      cardBusy?.id === card.id ? cardBusy.action : null
                    }
                    disabled={cardBusy !== null && cardBusy.id !== card.id}
                    onEdit={(selected) => {
                      setEditorError(null);
                      setEditorState({
                        open: true,
                        mode: "edit",
                        card: selected,
                      });
                    }}
                    onPublish={(selected) => void handlePublishCard(selected)}
                    onDrop={(selected) => {
                      setDropError(null);
                      setPendingDropCard(selected);
                    }}
                  />
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="pipeline" className="grid gap-5 lg:grid-cols-2">
            <section className="rounded-xl border border-border bg-card p-5 shadow-xs">
              <h2 className="text-lg font-semibold text-foreground">
                {t("import.title")}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("import.description")}
              </p>

              <form onSubmit={handleRequestImport} className="mt-4 space-y-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor={importLangId}>
                    {t("import.languageLabel")}
                  </Label>
                  <select
                    id={importLangId}
                    value={effectiveImportLanguage ?? ""}
                    disabled={targetLanguages.length === 0}
                    onChange={(event) => setImportLanguage(event.target.value)}
                    className="h-12 w-full rounded-md border border-input bg-card px-3 text-base text-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {targetLanguages.length === 0 ? (
                      <option value="">{t("languages.noEligibleOption")}</option>
                    ) : (
                      targetLanguages.map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {lang.code} — {lang.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor={importSourceId}>
                    {t("import.sourceNameLabel")}
                  </Label>
                  <Input
                    id={importSourceId}
                    value={sourceName}
                    onChange={(event) => setSourceName(event.target.value)}
                    placeholder={t("import.sourceNamePlaceholder")}
                    maxLength={200}
                    className="h-12 text-base md:text-base"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor={importLicenseId}>
                    {t("import.licenseLabel")}
                  </Label>
                  <Input
                    id={importLicenseId}
                    value={license}
                    onChange={(event) => setLicense(event.target.value)}
                    placeholder={t("import.licensePlaceholder")}
                    maxLength={100}
                    className="h-12 text-base md:text-base"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor={importFileId}>{t("import.fileLabel")}</Label>
                  <Input
                    id={importFileId}
                    type="file"
                    accept=".csv,text/csv,text/plain"
                    onChange={(event) => void handleCsvFileChange(event)}
                    className="h-12 cursor-pointer pt-2.5 text-base md:text-base"
                  />
                </div>

                {readingCsv ? (
                  <p
                    role="status"
                    className="rounded-lg border border-border bg-secondary/40 px-3 py-2.5 text-xs text-muted-foreground"
                  >
                    {t("import.readingFile")}
                  </p>
                ) : parsedCsv ? (
                  <div className="space-y-1.5 rounded-lg border border-border bg-secondary/40 p-3 text-xs">
                    <p className="font-medium text-foreground">
                      {t("import.previewSummary", {
                        count: parsedCsv.words.length,
                      })}
                    </p>
                    {parsedCsv.invalidLines.length > 0 ? (
                      <p className="text-warning-text">
                        {t("import.invalidLinesWarning", {
                          count: parsedCsv.invalidLines.length,
                        })}
                      </p>
                    ) : null}
                    {parsedCsv.truncated ? (
                      <p className="text-warning-text">
                        {t("import.truncatedWarning")}
                      </p>
                    ) : null}
                    {parsedCsv.words.length > 0 ? (
                      <ul className="mt-2 space-y-0.5 font-mono text-muted-foreground">
                        {parsedCsv.words.slice(0, 5).map((item) => (
                          <li key={`${item.rank}-${item.word}`}>
                            {item.rank}: {item.word}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ) : null}

                {importFormError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
                  >
                    <AlertCircle
                      className="mt-0.5 size-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{importFormError}</span>
                  </div>
                ) : null}

                {importResult ? (
                  <p className="rounded-lg bg-success-soft px-3.5 py-2.5 text-sm text-success-text">
                    {t("import.resultSummary", {
                      added: importResult.added,
                      skipped: importResult.skipped,
                    })}
                  </p>
                ) : null}

                <Button
                  type="submit"
                  disabled={effectiveImportLanguage === null || readingCsv}
                  loading={importWordsMutation.isPending}
                  className="min-h-12 w-full sm:w-auto"
                >
                  <Upload className="size-4" aria-hidden="true" />
                  <span>
                    {importWordsMutation.isPending
                      ? t("import.submitting")
                      : t("import.submit")}
                  </span>
                </Button>
              </form>
            </section>

            <section className="rounded-xl border border-border bg-card p-5 shadow-xs">
              <h2 className="text-lg font-semibold text-foreground">
                {t("fill.title")}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("fill.description")}
              </p>

              <div className="mt-4 space-y-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor={fillLangId}>{t("fill.languageLabel")}</Label>
                  <select
                    id={fillLangId}
                    value={effectiveFillLanguage ?? ""}
                    disabled={targetLanguages.length === 0}
                    onChange={(event) => setFillLanguage(event.target.value)}
                    className="h-12 w-full rounded-md border border-input bg-card px-3 text-base text-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {targetLanguages.length === 0 ? (
                      <option value="">{t("languages.noEligibleOption")}</option>
                    ) : (
                      targetLanguages.map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {lang.code} — {lang.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor={fillNativeId}>{t("fill.nativeLabel")}</Label>
                  <select
                    id={fillNativeId}
                    value={effectiveFillNative ?? ""}
                    disabled={nativeLanguages.length === 0}
                    onChange={(event) => setFillNative(event.target.value)}
                    className="h-12 w-full rounded-md border border-input bg-card px-3 text-base text-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {nativeLanguages.length === 0 ? (
                      <option value="">{t("languages.noEligibleOption")}</option>
                    ) : (
                      nativeLanguages.map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {lang.code} — {lang.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                {fillResult ? (
                  <p className="rounded-lg bg-success-soft px-3.5 py-2.5 text-sm text-success-text">
                    {t("fill.resultSummary", {
                      filled: fillResult.filled,
                      flagged: fillResult.flagged,
                      pending: fillResult.pending,
                    })}
                  </p>
                ) : null}

                <Button
                  type="button"
                  disabled={!canFillDrafts}
                  loading={fillDraftsMutation.isPending}
                  onClick={() => {
                    setFillError(null);
                    setFillConfirmOpen(true);
                  }}
                  className="min-h-12 w-full sm:w-auto"
                >
                  <Sparkles className="size-4" aria-hidden="true" />
                  <span>
                    {fillDraftsMutation.isPending
                      ? t("fill.submitting")
                      : t("fill.submit")}
                  </span>
                </Button>
              </div>
            </section>

            <div className="lg:col-span-2">{catalogAudioPanel}</div>
          </TabsContent>

          <TabsContent value="languages" className="grid gap-5 lg:grid-cols-2">
            <section className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs">
              <div>
                <h2 className="text-lg font-semibold text-foreground">
                  {t("languages.title")}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("languages.description")}
                </p>
              </div>

              {languagesQuery.isPending ? (
                <div
                  aria-label={t("languages.loading")}
                  aria-busy="true"
                  className="space-y-2"
                >
                  <Skeleton className="h-14 w-full rounded-lg" />
                  <Skeleton className="h-14 w-full rounded-lg" />
                </div>
              ) : languagesQuery.isError ? (
                <div
                  role="alert"
                  className="rounded-lg border border-destructive/40 bg-danger-soft p-4 text-sm text-danger-text"
                >
                  <p className="font-medium">{t("languages.errorTitle")}</p>
                  <p className="mt-1">{formatError(languagesQuery.error)}</p>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void languagesQuery.refetch()}
                    className="mt-3 min-h-12"
                  >
                    <RefreshCw className="size-4" aria-hidden="true" />
                    <span>{t("languages.retry")}</span>
                  </Button>
                </div>
              ) : (languagesQuery.data?.languages ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("languages.empty")}
                </p>
              ) : (
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {(languagesQuery.data?.languages ?? []).map((lang) => (
                    <li
                      key={lang.code}
                      className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-sm font-semibold text-foreground">
                            {lang.code}
                          </span>
                          <span className="text-sm text-muted-foreground">
                            {lang.name}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {lang.target ? (
                            <Badge variant="default">
                              {t("languages.targetBadge")}
                            </Badge>
                          ) : null}
                          {lang.native ? (
                            <Badge variant="secondary">
                              {t("languages.nativeBadge")}
                            </Badge>
                          ) : null}
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => handleSelectLanguageForEdit(lang)}
                        className="min-h-12"
                      >
                        {t("languages.editButton")}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}

              <form
                onSubmit={(event) => void handleSaveLanguage(event)}
                className="space-y-3 border-t border-border pt-4"
              >
                <h3 className="text-sm font-semibold text-foreground">
                  {t("languages.formTitle")}
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor={langCodeId}>
                      {t("languages.codeLabel")}
                    </Label>
                    <Input
                      id={langCodeId}
                      value={langCode}
                      onChange={(event) => setLangCode(event.target.value)}
                      placeholder={t("languages.codePlaceholder")}
                      maxLength={16}
                      className="h-12 text-base md:text-base"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={langNameId}>
                      {t("languages.nameLabel")}
                    </Label>
                    <Input
                      id={langNameId}
                      value={langName}
                      onChange={(event) => setLangName(event.target.value)}
                      placeholder={t("languages.namePlaceholder")}
                      maxLength={64}
                      className="h-12 text-base md:text-base"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-4">
                  <label
                    htmlFor={langTargetId}
                    className="flex min-h-12 cursor-pointer items-center gap-2.5 text-sm text-foreground"
                  >
                    <Checkbox
                      id={langTargetId}
                      checked={langTarget}
                      onCheckedChange={(checked) =>
                        setLangTarget(checked === true)
                      }
                    />
                    <span>{t("languages.targetLabel")}</span>
                  </label>

                  <label
                    htmlFor={langNativeId}
                    className="flex min-h-12 cursor-pointer items-center gap-2.5 text-sm text-foreground"
                  >
                    <Checkbox
                      id={langNativeId}
                      checked={langNative}
                      onCheckedChange={(checked) =>
                        setLangNative(checked === true)
                      }
                    />
                    <span>{t("languages.nativeLabel")}</span>
                  </label>
                </div>

                {langFormError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
                  >
                    <AlertCircle
                      className="mt-0.5 size-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{langFormError}</span>
                  </div>
                ) : null}

                <Button
                  type="submit"
                  loading={saveLanguageMutation.isPending}
                  className="min-h-12 w-full sm:w-auto"
                >
                  {saveLanguageMutation.isPending
                    ? t("languages.saving")
                    : t("languages.save")}
                </Button>
              </form>
            </section>

            <section className="rounded-xl border border-border bg-card p-5 shadow-xs">
              <h2 className="text-lg font-semibold text-foreground">
                {t("bands.title")}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("bands.description")}
              </p>

              <form
                onSubmit={(event) => void handleSaveBands(event)}
                className="mt-4 space-y-4"
              >
                <div className="space-y-1.5">
                  <Label htmlFor={bandsLangId}>
                    {t("bands.languageLabel")}
                  </Label>
                  <select
                    id={bandsLangId}
                    value={effectiveBandsLanguage ?? ""}
                    disabled={targetLanguages.length === 0}
                    onChange={(event) => {
                      setBandsLanguage(event.target.value);
                      setBandDraft(null);
                      setBandsError(null);
                    }}
                    className="h-12 w-full rounded-md border border-input bg-card px-3 text-base text-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {targetLanguages.length === 0 ? (
                      <option value="">{t("languages.noEligibleOption")}</option>
                    ) : (
                      targetLanguages.map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {lang.code} — {lang.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                {effectiveBandsLanguage !== null && bandsQuery.isPending ? (
                  <div
                    aria-label={t("bands.loading")}
                    aria-busy="true"
                    className="grid grid-cols-2 gap-3 sm:grid-cols-3"
                  >
                    {CEFR_LEVELS.map((level) => (
                      <Skeleton key={level} className="h-16 w-full rounded-md" />
                    ))}
                  </div>
                ) : effectiveBandsLanguage !== null && bandsQuery.isError ? (
                  <div
                    role="alert"
                    className="rounded-lg border border-destructive/40 bg-danger-soft p-4 text-sm text-danger-text"
                  >
                    <p className="font-medium">{t("bands.errorTitle")}</p>
                    <p className="mt-1">{formatError(bandsQuery.error)}</p>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => void bandsQuery.refetch()}
                      className="mt-3 min-h-12"
                    >
                      <RefreshCw className="size-4" aria-hidden="true" />
                      <span>{t("bands.retry")}</span>
                    </Button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {CEFR_LEVELS.map((level) => (
                      <div key={level} className="space-y-1.5">
                        <Label htmlFor={`band-${level}`}>
                          {t("bands.levelRankLabel", { level })}
                        </Label>
                        <Input
                          id={`band-${level}`}
                          inputMode="numeric"
                          disabled={effectiveBandsLanguage === null}
                          value={bandInputs[level]}
                          onChange={(event) => {
                            if (!effectiveBandsLanguage) return;
                            const nextValue = event.target.value;
                            const nextRevision =
                              bandDraftRevisionRef.current + 1;
                            bandDraftRevisionRef.current = nextRevision;
                            setBandDraft((prev) => ({
                              language: effectiveBandsLanguage,
                              revision: nextRevision,
                              values: {
                                ...(prev &&
                                prev.language === effectiveBandsLanguage
                                  ? prev.values
                                  : bandInputs),
                                [level]: nextValue,
                              },
                            }));
                          }}
                          className="h-12 font-mono text-base tabular-nums md:text-base"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {bandsError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
                  >
                    <AlertCircle
                      className="mt-0.5 size-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{bandsError}</span>
                  </div>
                ) : null}

                <Button
                  type="submit"
                  disabled={
                    effectiveBandsLanguage === null ||
                    bandsQuery.isPending ||
                    bandsQuery.isError
                  }
                  loading={setBandsMutation.isPending}
                  className="min-h-12 w-full sm:w-auto"
                >
                  {setBandsMutation.isPending
                    ? t("bands.saving")
                    : t("bands.save")}
                </Button>
              </form>
            </section>
          </TabsContent>
        </Tabs>
      </main>

      <AdminCardEditorDialog
        open={editorState.open}
        mode={editorState.open ? editorState.mode : "edit"}
        card={
          editorState.open && editorState.mode === "edit"
            ? editorState.card
            : null
        }
        submitting={
          createCardMutation.isPending || updateCardMutation.isPending
        }
        error={editorError}
        onOpenChange={(open) => {
          if (!open) setEditorState({ open: false });
        }}
        onSubmit={(values) => void handleSaveCard(values)}
      />

      <AdminConfirmDialog
        open={bulkPublishOpen}
        title={t("cards.bulkConfirmTitle", {
          language: effectiveLanguage ?? "",
          level: selectedLevel,
        })}
        description={t("cards.bulkConfirmDescription")}
        confirmLabel={t("cards.bulkConfirmAction")}
        cancelLabel={t("cards.cancel")}
        submittingLabel={t("cards.bulkPublishing")}
        submitting={publishLevelMutation.isPending}
        error={bulkPublishError}
        testId="bulk-publish-confirm-dialog"
        onOpenChange={setBulkPublishOpen}
        onConfirm={() => void handleConfirmBulkPublish()}
      />

      <AdminConfirmDialog
        open={pendingDropCard !== null}
        title={t("cards.dropConfirmTitle", {
          front: pendingDropCard?.front ?? "",
        })}
        description={t("cards.dropConfirmDescription")}
        confirmLabel={t("cards.dropConfirmAction")}
        cancelLabel={t("cards.cancel")}
        submittingLabel={t("cards.dropping")}
        destructive
        submitting={dropCardMutation.isPending}
        error={dropError}
        testId="drop-card-confirm-dialog"
        onOpenChange={(open) => {
          if (!open) setPendingDropCard(null);
        }}
        onConfirm={() => void handleConfirmDropCard()}
      />

      <AdminConfirmDialog
        open={importConfirmOpen}
        title={t("import.confirmTitle", {
          count: parsedCsv?.words.length ?? 0,
          language: effectiveImportLanguage ?? "",
        })}
        description={t("import.confirmDescription")}
        confirmLabel={t("import.confirmAction")}
        cancelLabel={t("import.cancel")}
        submittingLabel={t("import.submitting")}
        submitting={importWordsMutation.isPending}
        error={importFormError}
        testId="import-words-confirm-dialog"
        onOpenChange={setImportConfirmOpen}
        onConfirm={() => void handleConfirmImport()}
      />

      <AdminConfirmDialog
        open={fillConfirmOpen}
        title={t("fill.confirmTitle", {
          language: effectiveFillLanguage ?? "",
        })}
        description={t("fill.confirmDescription", {
          native: effectiveFillNative ?? "",
        })}
        confirmLabel={t("fill.confirmAction")}
        cancelLabel={t("fill.cancel")}
        submittingLabel={t("fill.submitting")}
        submitting={fillDraftsMutation.isPending}
        error={fillError}
        testId="fill-drafts-confirm-dialog"
        onOpenChange={setFillConfirmOpen}
        onConfirm={() => void handleConfirmFillDrafts()}
      />

      {toast ? (
        <Toast
          key={toast.id}
          tone={toast.tone}
          message={toast.message}
          closeLabel={tUi("close")}
          onDismiss={() => setToast(null)}
        />
      ) : null}
    </div>
  );
}
