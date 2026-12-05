import { describe, expect, it } from "vitest";
import { getCardCatalogAudioAssetId } from "./catalog-audio";

const WORD_AUDIO_ID = "11111111-1111-4111-8111-111111111111";
const EXAMPLE_AUDIO_ID = "22222222-2222-4222-8222-222222222222";

describe("getCardCatalogAudioAssetId", () => {
  it("prefers example_audio_asset_id when both are present", () => {
    expect(
      getCardCatalogAudioAssetId({
        audio_asset_id: WORD_AUDIO_ID,
        example_audio_asset_id: EXAMPLE_AUDIO_ID,
      }),
    ).toBe(EXAMPLE_AUDIO_ID);
  });

  it("falls back to audio_asset_id when example_audio_asset_id is null or absent", () => {
    expect(
      getCardCatalogAudioAssetId({
        audio_asset_id: WORD_AUDIO_ID,
        example_audio_asset_id: null,
      }),
    ).toBe(WORD_AUDIO_ID);
    expect(
      getCardCatalogAudioAssetId({
        audio_asset_id: WORD_AUDIO_ID,
      }),
    ).toBe(WORD_AUDIO_ID);
  });

  it("returns null when neither audio asset id is present", () => {
    expect(
      getCardCatalogAudioAssetId({
        audio_asset_id: null,
        example_audio_asset_id: null,
      }),
    ).toBeNull();
    expect(getCardCatalogAudioAssetId({})).toBeNull();
  });
});
