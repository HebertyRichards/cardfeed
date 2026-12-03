import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { DeckCardOut } from "@/schema/decks";
import { DeckCardItem } from "./DeckCardItem";

const BASE_CARD: DeckCardOut = {
  card_id: "22222222-2222-4222-8222-222222222222",
  deck_id: "11111111-1111-4111-8111-111111111111",
  position: 1,
  front: "gonna",
  back: "vou / indo",
  example: "I'm gonna grab a coffee before the call.",
  example_back: "Eu vou pegar um café antes da ligação.",
  usage_note: "Contração informal de going to.",
  register: "informal",
  variety: "en-US",
  public_state: "listed",
  block_category: null,
  appealed: false,
  review_verdict: "ok",
  review_register: "informal",
  review_suggestion: null,
  review_reason: null,
  review_disputed: false,
};

const meta = {
  title: "Features/DeckCardItem",
  component: DeckCardItem,
  decorators: [
    (Story) => (
      <div className="w-80 sm:w-[32rem]">
        <Story />
      </div>
    ),
  ],
  args: {
    card: BASE_CARD,
    onEdit: () => {},
    onDelete: () => {},
    onDispute: () => {},
    onAppeal: () => {},
  },
} satisfies Meta<typeof DeckCardItem>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const FlaggedWithSuggestion: Story = {
  args: {
    card: {
      ...BASE_CARD,
      public_state: "flagged",
      review_verdict: "likely_error",
      review_register: "slang",
      review_reason: "A tradução está mais formal que a frase em inglês.",
      review_suggestion: "Use uma tradução mais coloquial como 'Tô indo pegar um café'.",
    },
  },
};

export const PendingState: Story = {
  args: {
    card: {
      ...BASE_CARD,
      public_state: "pending",
      review_verdict: null,
    },
  },
};

export const BlockedWithAppeal: Story = {
  args: {
    card: {
      ...BASE_CARD,
      public_state: "blocked",
      block_category: "personal_data",
      appealed: false,
      review_verdict: null,
    },
  },
};

export const Loading: Story = {
  args: {
    loading: true,
  },
};

export const ErrorState: Story = {
  args: {
    error: "Não foi possível carregar este card.",
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
