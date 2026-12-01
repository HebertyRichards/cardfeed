import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { LevelExamResult } from "./LevelExamResult";

const meta = {
  title: "Features/LevelExamResult",
  component: LevelExamResult,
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
    language: "en-US",
    timeZone: "UTC",
    onBackToExam: () => {},
  },
} satisfies Meta<typeof LevelExamResult>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Passed: Story = {
  args: {
    result: {
      score_percent: 85,
      passed: true,
      level: "A2",
      cards_to_review: [],
      retry_at: null,
    },
  },
};

export const FailedWithCards: Story = {
  args: {
    result: {
      score_percent: 60,
      passed: false,
      level: "A1",
      cards_to_review: [
        {
          card_id: "11111111-1111-4111-8111-111111111111",
          front: "Could I get a coffee to go, please?",
        },
        {
          card_id: "22222222-2222-4222-8222-222222222222",
          front: "Where is the nearest subway station?",
        },
        {
          card_id: "33333333-3333-4333-8333-333333333333",
          front: "Nice to meet you",
        },
      ],
      retry_at: "2026-12-02T03:00:00Z",
    },
  },
};

export const FailedEmptyCards: Story = {
  args: {
    result: {
      score_percent: 50,
      passed: false,
      level: "A1",
      cards_to_review: [],
      retry_at: "2026-12-02T03:00:00Z",
    },
  },
};

export const Loading: Story = {
  args: {
    result: undefined,
    loading: true,
  },
};

export const ErrorState: Story = {
  args: {
    result: undefined,
    error: "Serviço temporariamente indisponível. Tente novamente em alguns minutos.",
    onRetry: () => {},
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
    result: {
      score_percent: 90,
      passed: true,
      level: "A2",
      cards_to_review: [],
      retry_at: null,
    },
  },
};
