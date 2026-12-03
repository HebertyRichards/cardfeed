import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { DeckOut } from "@/schema/decks";
import { DeckSummaryCard } from "./DeckSummaryCard";

const PRIVATE_DECK: DeckOut = {
  deck_id: "11111111-1111-4111-8111-111111111111",
  language: "en-US",
  kind: "custom",
  title: "Everyday slang",
  description: "Informal phrases from podcasts and interviews.",
  active: true,
  card_count: 14,
  created_at: "2026-12-01T12:00:00Z",
  visibility: "private",
  public_state: null,
  block_category: null,
  appealed: false,
};

const BLOCKED_DECK: DeckOut = {
  ...PRIVATE_DECK,
  deck_id: "22222222-2222-4222-8222-222222222222",
  visibility: "public",
  public_state: "blocked",
  block_category: "harassment",
};

const WORDS_DECK: DeckOut = {
  ...PRIVATE_DECK,
  deck_id: "33333333-3333-4333-8333-333333333333",
  kind: "words",
  title: "Saved words",
  description: null,
  card_count: 0,
};

const meta = {
  title: "Features/DeckSummaryCard",
  component: DeckSummaryCard,
  decorators: [
    (Story) => (
      <div className="w-80 sm:w-[32rem]">
        <Story />
      </div>
    ),
  ],
  args: {
    deck: PRIVATE_DECK,
    onToggleActive: () => {},
    onEdit: () => {},
    onDelete: () => {},
  },
} satisfies Meta<typeof DeckSummaryCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const PublicBlocked: Story = {
  args: {
    deck: BLOCKED_DECK,
  },
};

export const EmptySavedWordsDeck: Story = {
  args: {
    deck: WORDS_DECK,
  },
};

export const Loading: Story = {
  args: {
    loading: true,
  },
};

export const ErrorState: Story = {
  args: {
    error: "Não foi possível carregar este deck.",
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
