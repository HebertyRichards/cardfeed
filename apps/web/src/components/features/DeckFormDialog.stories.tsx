import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { DeckOut } from "@/schema/decks";
import { DeckFormDialog } from "./DeckFormDialog";

const SAMPLE_DECK: DeckOut = {
  deck_id: "11111111-1111-4111-8111-111111111111",
  language: "en-US",
  kind: "custom",
  title: "Everyday slang",
  description: "Casual expressions from podcasts.",
  active: true,
  card_count: 12,
  created_at: "2026-12-01T12:00:00Z",
  visibility: "private",
  public_state: null,
  block_category: null,
  appealed: false,
};

const meta = {
  title: "Features/DeckFormDialog",
  component: DeckFormDialog,
  args: {
    open: true,
    mode: "create",
    defaultLanguage: "en-US",
    onOpenChange: () => {},
    onSubmit: () => {},
  },
} satisfies Meta<typeof DeckFormDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const EditMode: Story = {
  args: {
    mode: "edit",
    deck: SAMPLE_DECK,
  },
};

export const Loading: Story = {
  args: {
    submitting: true,
  },
};

export const ErrorState: Story = {
  args: {
    error: "Seu plano atingiu o limite de decks.",
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
