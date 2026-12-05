import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { StudyCardOut } from "@/schema/srs";
import { StoryReviewDeck } from "./StoryReviewDeck";

const SAMPLE_CARDS: StudyCardOut[] = [
  {
    card_id: "11111111-1111-4111-8111-111111111111",
    source: "official",
    level: "A1",
    front: "actually",
    back: "na verdade",
    example: "Actually, I moved here last year.",
    example_back: "Na verdade, eu me mudei para cá no ano passado.",
    usage_note:
      "Falso cognato: significa 'na verdade', não 'atualmente' (currently).",
  },
  {
    card_id: "22222222-2222-4222-8222-222222222222",
    source: "personal",
    level: "A1",
    front: "station",
    back: "estação",
    example: "Excuse me, where is the nearest subway station?",
    example_back: "Com licença, onde fica a estação de metrô mais próxima?",
    usage_note: null,
    register: "neutral",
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
    onGrade: async (_cardId, grade) => ({
      status: "ok",
      message: grade === "again" ? "Volta em 10 minutos" : "Volta em 1 dia",
    }),
    onOpenTutor: () => {},
    onReport: () => {},
  },
} satisfies Meta<typeof StoryReviewDeck>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const PersonalCard: Story = {
  args: {
    cards: [SAMPLE_CARDS[1]!],
  },
};

export const WithAudio: Story = {
  args: {
    audioUrls: {
      "11111111-1111-4111-8111-111111111111": SILENT_WAV,
    },
  },
};

const STORY_AUDIO_ASSET_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

export const LazyAudioTrigger: Story = {
  args: {
    cards: [
      {
        ...SAMPLE_CARDS[0]!,
        example_audio_asset_id: STORY_AUDIO_ASSET_ID,
      },
    ],
    onRequestAudio: () => {},
  },
};

export const LazyAudioError: Story = {
  args: {
    cards: [
      {
        ...SAMPLE_CARDS[0]!,
        example_audio_asset_id: STORY_AUDIO_ASSET_ID,
      },
    ],
    audioStates: {
      [STORY_AUDIO_ASSET_ID]: {
        status: "error",
        error: "Áudio indisponível no momento. Tente novamente mais tarde.",
      },
    },
    onRequestAudio: () => {},
  },
};

export const ReportedCard: Story = {
  args: {
    reportedCardIds: new Set(["11111111-1111-4111-8111-111111111111"]),
  },
};

export const Empty: Story = {
  args: {
    cards: [],
  },
};

export const EmptyWithNextReview: Story = {
  args: {
    cards: [],
    statusNotice: "Volta em 10 minutos",
    labels: {
      emptyDescription:
        "Nenhuma revisão pendente agora. Próxima revisão em 8 minutos.",
    },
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
