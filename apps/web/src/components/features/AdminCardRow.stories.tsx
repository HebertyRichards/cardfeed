import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { AdminCardRow } from "./AdminCardRow";

const BASE_CARD = {
  id: "11111111-1111-4111-8111-111111111111",
  level: "A1" as const,
  position: 12,
  status: "draft" as const,
  flag: "ai_review" as const,
  flag_note: "Review whether this sense is the most common at A1.",
  rank: 120,
  front: "actually",
  back: "na verdade",
  example: "Actually, I prefer tea in the morning.",
  example_back: "Na verdade, eu prefiro chá de manhã.",
  usage_note: "Falso cognato: não significa atualmente.",
  part_of_speech: "adverb",
};

const meta = {
  title: "Features/AdminCardRow",
  component: AdminCardRow,
  args: {
    card: BASE_CARD,
    onEdit: () => {},
    onPublish: () => {},
    onDrop: () => {},
  },
} satisfies Meta<typeof AdminCardRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const FlaggedDraft: Story = {};

export const PendingWord: Story = {
  args: {
    card: {
      ...BASE_CARD,
      status: "pending",
      flag: null,
      flag_note: null,
      back: null,
      example: null,
      example_back: null,
      usage_note: null,
      part_of_speech: null,
    },
  },
};

export const PublishedCard: Story = {
  args: {
    card: {
      ...BASE_CARD,
      status: "published",
      flag: null,
      flag_note: null,
    },
  },
};

export const Publishing: Story = {
  args: {
    busyAction: "publish",
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
