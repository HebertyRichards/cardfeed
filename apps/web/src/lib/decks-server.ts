import "server-only";
import { redirect } from "next/navigation";
import { TRPCError } from "@trpc/server";
import { hasSessionCookie } from "@/lib/session";
import { DEFAULT_STUDY_LANGUAGE } from "@/lib/srs-server";
import { createTRPCContext } from "@/server/trpc/context";
import { createCaller } from "@/server/trpc/root";
import { getQueryClient, trpc } from "@/server/trpc/server";

export async function loadDecksOnServer(nextPath = "/decks") {
  if (!(await hasSessionCookie())) {
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }

  const ctx = await createTRPCContext();
  const caller = createCaller(ctx);
  const queryClient = getQueryClient();

  try {
    const data = await caller.decks.list({ language: DEFAULT_STUDY_LANGUAGE });
    queryClient.setQueryData(
      trpc.decks.list.queryKey({ language: DEFAULT_STUDY_LANGUAGE }),
      data,
    );
  } catch (error: unknown) {
    if (error instanceof TRPCError && error.code === "UNAUTHORIZED") {
      redirect(`/login?next=${encodeURIComponent(nextPath)}`);
    }
    if (error instanceof TRPCError && error.message === "ACCOUNT_PAUSED") {
      redirect("/account");
    }
  }
}

export async function loadDeckEditorOnServer(deckId: string) {
  const nextPath = `/decks/${deckId}`;
  if (!(await hasSessionCookie())) {
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }

  const ctx = await createTRPCContext();
  const caller = createCaller(ctx);
  const queryClient = getQueryClient();

  try {
    const [decksData, cardsData] = await Promise.all([
      caller.decks.list({ language: DEFAULT_STUDY_LANGUAGE }),
      caller.decks.cards({ deck_id: deckId }),
    ]);
    queryClient.setQueryData(
      trpc.decks.list.queryKey({ language: DEFAULT_STUDY_LANGUAGE }),
      decksData,
    );
    queryClient.setQueryData(
      trpc.decks.cards.queryKey({ deck_id: deckId }),
      cardsData,
    );
  } catch (error: unknown) {
    if (error instanceof TRPCError && error.code === "UNAUTHORIZED") {
      redirect(`/login?next=${encodeURIComponent(nextPath)}`);
    }
    if (error instanceof TRPCError && error.message === "ACCOUNT_PAUSED") {
      redirect("/account");
    }
  }
}
