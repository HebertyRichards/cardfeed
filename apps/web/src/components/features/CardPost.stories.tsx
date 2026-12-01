import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { StudyCardOut } from "@/schema/srs";
import { CardPost } from "./CardPost";

const SAMPLE_CARD: StudyCardOut = {
  card_id: "11111111-1111-4111-8111-111111111111",
  level: "A1",
  front: "Could I get a coffee to go, please?",
  back: "Posso pedir um café para viagem, por favor?",
  example: "I usually get a coffee to go before work.",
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

export const WithAudio: Story = {
  args: {
    audioUrl: SILENT_WAV,
  },
};

export const WithGradeActions: Story = {
  args: {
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
  },
};
