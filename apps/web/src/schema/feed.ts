import { z } from "zod";

export const MessageRoleSchema = z.enum(["learner", "tutor"]);
export type MessageRole = z.infer<typeof MessageRoleSchema>;

export const MessageOutSchema = z.object({
  id: z.uuid(),
  role: MessageRoleSchema,
  text: z.string(),
  created_at: z.iso.datetime({ offset: true }),
});
export type MessageOut = z.infer<typeof MessageOutSchema>;

export const ThreadInSchema = z.strictObject({
  card_id: z.uuid(),
});
export type ThreadIn = z.infer<typeof ThreadInSchema>;

export const ThreadOutSchema = z.object({
  messages: z.array(MessageOutSchema),
});
export type ThreadOut = z.infer<typeof ThreadOutSchema>;

export const SendMessageInSchema = z.strictObject({
  card_id: z.uuid(),
  text: z.string().trim().min(1).max(500),
});
export type SendMessageIn = z.infer<typeof SendMessageInSchema>;

export const ExchangeOutSchema = z.object({
  question: MessageOutSchema,
  reply: MessageOutSchema,
});
export type ExchangeOut = z.infer<typeof ExchangeOutSchema>;

export const UsageOutSchema = z.object({
  used: z.number().int().nonnegative(),
  limit: z.number().int().nonnegative(),
  resets_at: z.iso.datetime({ offset: true }),
});
export type UsageOut = z.infer<typeof UsageOutSchema>;

export const UsagesOutSchema = z.object({
  chat: UsageOutSchema,
  words: UsageOutSchema,
});
export type UsagesOut = z.infer<typeof UsagesOutSchema>;
