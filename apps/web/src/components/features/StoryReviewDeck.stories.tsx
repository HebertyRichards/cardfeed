import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { StudyCardOut } from "@/schema/srs";
import { StoryReviewDeck } from "./StoryReviewDeck";

const SAMPLE_CARDS: StudyCardOut[] = [
  {
    card_id: "11111111-1111-4111-8111-111111111111",
    level: "A1",
    front: "Could I get a coffee to go, please?",
    back: "Posso pedir um café para viagem, por favor?",
    example: "I usually get a coffee to go before work.",
  },
  {
    card_id: "22222222-2222-4222-8222-222222222222",
    level: "A1",
    front: "Where is the nearest subway station?",
    back: "Onde fica a estação de metrô mais próxima?",
    example: "Excuse me, where is the nearest subway station?",
  },
];

const SILENT_WAV =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";

const meta = {
  title: "Features/StoryReviewDeck",
  component: StoryReviewDeck,
  parameters: {
    layout: "fullscreen",
  },
  args: {
    cards: SAMPLE_CARDS,
    language: "en-US",
    onGrade: async () => ({ status: "ok" }),
  },
} satisfies Meta<typeof StoryReviewDeck>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithAudio: Story = {
  args: {
    audioUrls: {
      "11111111-1111-4111-8111-111111111111": SILENT_WAV,
    },
  },
};

export const Empty: Story = {
  args: {
    cards: [],
  },
};

export const Loading: Story = {
  args: {
    cards: [],
    loading: true,
  },
};

export const ErrorState: Story = {
  args: {
    cards: [],
    error: "Serviço temporariamente indisponível. Tente novamente em alguns minutos.",
    onRetry: () => {},
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
