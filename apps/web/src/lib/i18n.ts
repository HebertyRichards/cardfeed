import "server-only";
import en from "@/messages/en.json";
import ptBR from "@/messages/pt-BR.json";

const dictionaries = {
  "pt-BR": ptBR,
  en,
} as const;

export type Locale = keyof typeof dictionaries;
export type Messages = typeof ptBR;

export const DEFAULT_LOCALE: Locale = "pt-BR";

export function getMessages(locale: Locale = DEFAULT_LOCALE): Messages {
  return dictionaries[locale];
}
