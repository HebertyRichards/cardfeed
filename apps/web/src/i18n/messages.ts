import "server-only";
import { getMessages } from "next-intl/server";
import type ptBR from "@/messages/pt-BR.json";
import type { AppLocale } from "./config";

export type AppMessages = typeof ptBR;
export type MessageNamespace = keyof AppMessages;

export async function loadLocaleMessages(
  locale: AppLocale,
): Promise<AppMessages> {
  switch (locale) {
    case "pt-BR":
      return (await import("@/messages/pt-BR.json")).default;
    case "en":
      return (await import("@/messages/en.json")).default;
    case "es":
      return (await import("@/messages/es.json")).default;
  }
}

export function pickMessageNamespaces<
  const K extends readonly MessageNamespace[],
>(messages: AppMessages, namespaces: K): Pick<AppMessages, K[number]> {
  const picked: Partial<AppMessages> = {};
  for (const namespace of namespaces) {
    picked[namespace] = messages[namespace] as never;
  }
  return picked as Pick<AppMessages, K[number]>;
}

export async function getClientMessages<
  const K extends readonly MessageNamespace[],
>(namespaces: K): Promise<Pick<AppMessages, K[number]>> {
  const messages = (await getMessages()) as AppMessages;
  return pickMessageNamespaces(messages, namespaces);
}

export async function getAllServerMessages(): Promise<AppMessages> {
  return (await getMessages()) as AppMessages;
}
