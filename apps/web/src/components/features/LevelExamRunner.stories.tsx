import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { AttemptOut } from "@/schema/exams";
import { LevelExamRunner } from "./LevelExamRunner";

const FIXED_NOW = Date.parse("2026-12-01T15:00:00Z");

const SAMPLE_ATTEMPT: AttemptOut = {
  exam_attempt_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  level: "A1",
  expires_at: "2026-12-01T15:24:30Z",
  questions: [
    {
      question_id: 0,
      kind: "meaning",
      prompt: "Good morning",
      options: ["Boa noite", "Bom dia", "Obrigado", "Por favor"],
    },
    {
      question_id: 1,
      kind: "reverse",
      prompt: "Obrigado",
      options: ["Sorry", "Hello", "Thank you", "Goodbye"],
    },
    {
      question_id: 2,
      kind: "cloze",
      prompt: "I usually drink ____ in the morning.",
      options: ["coffee", "train", "window", "ticket"],
    },
  ],
};

const meta = {
  title: "Features/LevelExamRunner",
  component: LevelExamRunner,
  parameters: {
    layout: "padded",
  },
  decorators: [
    (Story) => (
      <div className="mx-auto w-full max-w-xl">
        <Story />
      </div>
    ),
  ],
  args: {
    attempt: SAMPLE_ATTEMPT,
    language: "en-US",
    nowMs: FIXED_NOW,
    onSubmit: async () => {},
    onBackToStatus: () => {},
  },
} satisfies Meta<typeof LevelExamRunner>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const PartiallyAnswered: Story = {
  args: {
    initialAnswers: { 0: 1 },
  },
};

export const AllAnswered: Story = {
  args: {
    initialAnswers: { 0: 1, 1: 2, 2: 0 },
  },
};

export const UrgentCountdown: Story = {
  args: {
    attempt: {
      ...SAMPLE_ATTEMPT,
      expires_at: "2026-12-01T15:01:25Z",
    },
  },
};

export const Expired: Story = {
  args: {
    attempt: {
      ...SAMPLE_ATTEMPT,
      expires_at: "2026-12-01T14:59:00Z",
    },
  },
};

export const SubmitError: Story = {
  args: {
    initialAnswers: { 0: 1, 1: 2, 2: 0 },
    submitError: "Serviço temporariamente indisponível. Tente novamente em alguns minutos.",
  },
};

export const Empty: Story = {
  args: {
    attempt: {
      ...SAMPLE_ATTEMPT,
      questions: [],
    },
  },
};

export const Loading: Story = {
  args: {
    attempt: undefined,
    loading: true,
  },
};

export const ErrorState: Story = {
  args: {
    attempt: undefined,
    error: "Não foi possível carregar as questões do exame.",
    onRetry: () => {},
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
