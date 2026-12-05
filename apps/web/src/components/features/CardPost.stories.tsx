import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { StudyCardOut } from "@/schema/srs";
import { CardPost } from "./CardPost";

const SAMPLE_CARD: StudyCardOut = {
  card_id: "11111111-1111-4111-8111-111111111111",
  source: "official",
  level: "A1",
  front: "actually",
  back: "na verdade",
  example: "Actually, I moved here last year.",
  example_back: "Na verdade, eu me mudei para cá no ano passado.",
  usage_note:
    "Falso cognato: significa 'na verdade', não 'atualmente' (currently).",
};

const FALLBACK_WORD_CARD: StudyCardOut = {
  card_id: "22222222-2222-4222-8222-222222222222",
  source: "official",
  level: "A1",
  front: "commute",
  back: "trajeto diário",
  example: "She takes the train to work every morning.",
  example_back: "Ela pega o trem para o trabalho todas as manhãs.",
  usage_note: null,
};

const PERSONAL_CARD: StudyCardOut = {
  card_id: "55555555-5555-4555-8555-555555555555",
  source: "personal",
  level: "A1",
  front: "gonna",
  back: "vou",
  example: "I'm gonna grab a coffee before work.",
  example_back: "Eu vou pegar um café antes do trabalho.",
  usage_note: null,
  register: "informal",
};

const SILENT_WAV =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";

const meta = {
  title: "Features/CardPost",
  component: CardPost,
  decorators: [
    (Story) => (
      <div className="w-80 sm:w-[28rem]">
        <Story />
      </div>
    ),
  ],
  args: {
    card: SAMPLE_CARD,
    language: "en-US",
    positionLabel: "1/5",
    audioUrl: null,
  },
} satisfies Meta<typeof CardPost>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithTutorReportAndGradeActions: Story = {
  args: {
    onGrade: () => {},
    onOpenTutor: () => {},
    onReport: () => {},
  },
};

export const PersonalCardWithTutor: Story = {
  args: {
    card: PERSONAL_CARD,
    onGrade: () => {},
    onOpenTutor: () => {},
    onReport: () => {},
  },
};

export const Reported: Story = {
  args: {
    reported: true,
    onGrade: () => {},
    onOpenTutor: () => {},
    onReport: () => {},
  },
};

export const FallbackWordWithoutUsageNote: Story = {
  args: {
    card: FALLBACK_WORD_CARD,
    onOpenTutor: () => {},
    onReport: () => {},
  },
};

export const WithAudio: Story = {
  args: {
    audioUrl: SILENT_WAV,
  },
};

const AUDIO_ASSET_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

export const LazyAudioTrigger: Story = {
  args: {
    card: {
      ...SAMPLE_CARD,
      example_audio_asset_id: AUDIO_ASSET_ID,
    },
    onRequestAudio: () => {},
    onGrade: () => {},
    onOpenTutor: () => {},
    onReport: () => {},
  },
};

export const LazyAudioLoading: Story = {
  args: {
    card: {
      ...SAMPLE_CARD,
      example_audio_asset_id: AUDIO_ASSET_ID,
    },
    audioState: { status: "loading" },
    onRequestAudio: () => {},
  },
};

export const LazyAudioError: Story = {
  args: {
    card: {
      ...SAMPLE_CARD,
      example_audio_asset_id: AUDIO_ASSET_ID,
    },
    audioState: {
      status: "error",
      error: "Áudio indisponível no momento. Tente novamente mais tarde.",
    },
    onRequestAudio: () => {},
    onGrade: () => {},
  },
};

export const QuietNotice: Story = {
  args: {
    notice: {
      kind: "info",
      text: "Este card ainda não está vencido para revisão.",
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
    onGrade: () => {},
    onOpenTutor: () => {},
    onReport: () => {},
  },
};
