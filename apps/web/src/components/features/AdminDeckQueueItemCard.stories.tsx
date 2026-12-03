import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { AdminQueueItemOut } from "@/schema/admin";
import { AdminDeckQueueItemCard } from "./AdminDeckQueueItemCard";

const FLAGGED_CARD_ITEM: AdminQueueItemOut = {
  kind: "card",
  id: "11111111-1111-4111-8111-111111111111",
  deck_id: "22222222-2222-4222-8222-222222222222",
  deck_title: "Street English",
  language: "en-US",
  author_id: "33333333-3333-4333-8333-333333333333",
  reason: "review",
  version: "2026-12-01T14:00:00Z",
  block_category: null,
  description: null,
  front: "gonna",
  back: "vou",
  example: "I'm gonna grab a coffee.",
  example_back: "Eu vou pegar um café.",
  usage_note: "Contração informal de going to.",
  register: "informal",
  variety: "en-US",
  review_verdict: "likely_error",
  review_register: "slang",
  review_suggestion: "Considere usar uma tradução mais coloquial.",
  review_reason: "Diferença leve de registro.",
  review_disputed: true,
};

const APPEALED_DECK_ITEM: AdminQueueItemOut = {
  kind: "deck",
  id: "44444444-4444-4444-8444-444444444444",
  deck_id: "44444444-4444-4444-8444-444444444444",
  deck_title: "British Pub Slang",
  language: "en-US",
  author_id: "33333333-3333-4333-8333-333333333333",
  reason: "appeal",
  version: "2026-12-01T15:00:00Z",
  block_category: "harassment",
  description: "Everyday slang heard in London pubs.",
  front: null,
  back: null,
  example: null,
  example_back: null,
  usage_note: null,
  register: null,
  variety: null,
  review_verdict: null,
  review_register: null,
  review_suggestion: null,
  review_reason: null,
  review_disputed: false,
};

const meta = {
  title: "Features/AdminDeckQueueItemCard",
  component: AdminDeckQueueItemCard,
  decorators: [
    (Story) => (
      <div className="w-80 sm:w-[38rem]">
        <Story />
      </div>
    ),
  ],
  args: {
    item: FLAGGED_CARD_ITEM,
    onApprove: () => {},
    onEditApprove: () => {},
    onBlock: () => {},
  },
} satisfies Meta<typeof AdminDeckQueueItemCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const AppealedDeck: Story = {
  args: {
    item: APPEALED_DECK_ITEM,
  },
};

export const Loading: Story = {
  args: {
    loading: true,
  },
};

export const ErrorState: Story = {
  args: {
    error: "Não foi possível carregar este item da fila.",
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
