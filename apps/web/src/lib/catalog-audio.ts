import type { StudyCardOut } from "@/schema/srs";

export type CatalogAudioState =
  | { status: "loading" }
  | { status: "ready"; url: string }
  | { status: "error"; error: string };

/** Prefer the example sentence audio when available, falling back to word audio (BR-007). */
export function getCardCatalogAudioAssetId(
  card: Pick<StudyCardOut, "audio_asset_id" | "example_audio_asset_id">,
): string | null {
  return card.example_audio_asset_id ?? card.audio_asset_id ?? null;
}
