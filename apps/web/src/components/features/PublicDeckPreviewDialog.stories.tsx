import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { PublicCardsOut } from "@/schema/decks";
import { PublicDeckPreviewDialog } from "./PublicDeckPreviewDialog";

const SAMPLE_DATA: PublicCardsOut = {
  deck: {
    deck_id: "44444444-4444-4444-8444-444444444444",
    language: "en-US",
    title: "Podcast English",
    description: "Natural conversational expressions heard on tech podcasts.",
    card_count: 2,
  },
  cards: [
    {
      front: "gonna",
      back: "vou",
      example: "I'm gonna test this build later.",
      example_back: "Eu vou testar essa versão depois.",
      usage_note: "Contração informal de going to.",
      register: "informal",
      variety: "en-US",
    },
    {
      front: "spot on",
      back: "exato / na mosca",
      example: "Your estimate was spot on.",
      example_back: "Sua estimativa foi na mosca.",
      usage_note: null,
      register: "informal",
      variety: "en-GB",
    },
  ],
};

const meta = {
  title: "Features/PublicDeckPreviewDialog",
  component: PublicDeckPreviewDialog,
  args: {
    open: true,
    deck: SAMPLE_DATA.deck,
    data: SAMPLE_DATA,
    onOpenChange: () => {},
    onRetry: () => {},
    onCopy: () => {},
  },
} satisfies Meta<typeof PublicDeckPreviewDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Loading: Story = {
  args: {
    data: null,
    loading: true,
  },
};

export const ErrorState: Story = {
  args: {
    data: null,
    error: "Registro não encontrado.",
  },
};

export const Empty: Story = {
  args: {
    data: {
      ...SAMPLE_DATA,
      cards: [],
    },
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
