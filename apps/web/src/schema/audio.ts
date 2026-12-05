import { z } from "zod";
import { LanguageCodeSchema, LevelSchema } from "./curriculum";

const HttpUrlSchema = z.url().refine(
  (value) => {
    try {
      const parsed = new URL(value);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  },
  { message: "Audio URL must use http or https" },
);

export const AudioUrlInSchema = z.strictObject({
  audio_asset_id: z.uuid(),
});
export type AudioUrlIn = z.infer<typeof AudioUrlInSchema>;

export const AudioUrlOutSchema = z.object({
  url: HttpUrlSchema,
  expires_at: z.iso.datetime({ offset: true }),
});
export type AudioUrlOut = z.infer<typeof AudioUrlOutSchema>;

export const AudioUrlClientOutSchema = AudioUrlOutSchema.pick({ url: true });
export type AudioUrlClientOut = z.infer<typeof AudioUrlClientOutSchema>;

export const TutorAudioInSchema = z.strictObject({
  message_id: z.uuid(),
});
export type TutorAudioIn = z.infer<typeof TutorAudioInSchema>;

export const DynamicAudioOutSchema = z.object({
  audio_asset_id: z.uuid(),
  url: HttpUrlSchema,
  expires_at: z.iso.datetime({ offset: true }),
});
export type DynamicAudioOut = z.infer<typeof DynamicAudioOutSchema>;

export const CatalogFillInSchema = z.strictObject({
  language: LanguageCodeSchema,
  level: LevelSchema,
});
export type CatalogFillIn = z.infer<typeof CatalogFillInSchema>;

export const CatalogFillOutSchema = z.object({
  filled: z.number().int().nonnegative(),
  remaining: z.number().int().nonnegative(),
});
export type CatalogFillOut = z.infer<typeof CatalogFillOutSchema>;
