import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { MessageOut } from "@/schema/feed";
import type { StudyCardOut } from "@/schema/srs";
import { TutorThreadDrawer } from "./TutorThreadDrawer";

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

const SAMPLE_MESSAGES: MessageOut[] = [
  {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    role: "learner",
    text: "Quando devo usar actually em vez de currently?",
    created_at: "2026-12-01T14:00:00Z",
  },
  {
    id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    role: "tutor",
    text: "Use 'actually' para corrigir uma ideia ou dizer 'na verdade' (ex.: Actually, I prefer tea). Para 'atualmente', use 'currently'.",
    created_at: "2026-12-01T14:00:02Z",
  },
];

const meta = {
  title: "Features/TutorThreadDrawer",
  component: TutorThreadDrawer,
  parameters: {
    layout: "fullscreen",
  },
  args: {
    open: true,
    card: SAMPLE_CARD,
    language: "en-US",
    messages: SAMPLE_MESSAGES,
    timeZone: "America/Sao_Paulo",
    onOpenChange: () => {},
    onSend: async (): Promise<boolean> => true,
    onListenReply: () => {},
  },
} satisfies Meta<typeof TutorThreadDrawer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = {
  args: {
    messages: [],
  },
};

export const Loading: Story = {
  args: {
    messages: [],
    loading: true,
  },
};

export const LoadError: Story = {
  args: {
    messages: [],
    error: "Este card não está disponível na sua fila de estudo.",
    onRetry: () => {},
  },
};

export const TutorUnavailableKeepsText: Story = {
  args: {
    sendError: "Tutor indisponível, tente novamente.",
    initialDraft: "Pode me dar outro exemplo no passado?",
    onSend: async () => false,
  },
};

export const LimitReached: Story = {
  args: {
    sendError:
      "Você atingiu o limite diário de mensagens ao tutor. Renova às 00:00.",
  },
};

export const EmailNotVerified: Story = {
  args: {
    sendError:
      "Confirme seu e-mail para usar o tutor e salvar palavras pessoais.",
    showVerifyEmailLink: true,
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};

export const AudioLoading: Story = {
  args: {
    replyAudioByMessageId: {
      "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb": {
        status: "loading",
      },
    },
  },
};

export const AudioQuotaReached: Story = {
  args: {
    replyAudioByMessageId: {
      "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb": {
        status: "error",
        error: "Sua cota de áudio acabou. Renova às 00:00.",
        canRetry: false,
      },
    },
  },
};

export const AudioUnavailableWithRetry: Story = {
  args: {
    replyAudioByMessageId: {
      "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb": {
        status: "error",
        error:
          "Não foi possível gerar o áudio; sua unidade foi devolvida. Tente novamente.",
        canRetry: true,
      },
    },
  },
};

export const AudioDisabledHidden: Story = {
  args: {
    audioDisabled: true,
  },
};
