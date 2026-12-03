import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { DeckCardOut } from "@/schema/decks";
import { DeckCardEditorDialog } from "./DeckCardEditorDialog";

const SAMPLE_CARD: DeckCardOut = {
  card_id: "22222222-2222-4222-8222-222222222222",
  deck_id: "11111111-1111-4111-8111-111111111111",
  position: 1,
  front: "gonna",
  back: "vou",
  example: "I'm gonna grab a coffee.",
  example_back: "Eu vou pegar um café.",
  usage_note: "Contração informal de going to.",
  register: "informal",
  variety: "en-US",
  public_state: null,
  block_category: null,
  appealed: false,
  review_verdict: null,
  review_register: null,
  review_suggestion: null,
  review_reason: null,
  review_disputed: false,
};

const meta = {
  title: "Features/DeckCardEditorDialog",
  component: DeckCardEditorDialog,
  args: {
    open: true,
    mode: "create",
    deckLanguage: "en-US",
    onOpenChange: () => {},
    onSubmit: () => {},
  },
} satisfies Meta<typeof DeckCardEditorDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const EditMode: Story = {
  args: {
    mode: "edit",
    card: SAMPLE_CARD,
  },
};

export const Loading: Story = {
  args: {
    submitting: true,
    mode: "edit",
    card: SAMPLE_CARD,
  },
};

export const ErrorState: Story = {
  args: {
    error: "Use a palavra na frase de exemplo e não inclua links ou marcações.",
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
