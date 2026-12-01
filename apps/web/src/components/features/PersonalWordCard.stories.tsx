import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { StudyCardOut } from "@/schema/srs";
import { PersonalWordCard } from "./PersonalWordCard";

const SAMPLE_WORD: StudyCardOut = {
  card_id: "55555555-5555-4555-8555-555555555555",
  source: "personal",
  level: "A1",
  front: "serendipity",
  back: "acaso feliz",
  example: "Finding that small bookshop was pure serendipity.",
  example_back: "Encontrar aquela pequena livraria foi um puro acaso feliz.",
  usage_note: "Substantivo incontável usado para descobertas felizes por acaso.",
};

const meta = {
  title: "Features/PersonalWordCard",
  component: PersonalWordCard,
  decorators: [
    (Story) => (
      <div className="w-80 sm:w-[28rem]">
        <Story />
      </div>
    ),
  ],
  args: {
    card: SAMPLE_WORD,
    language: "en-US",
    onOpenTutor: () => {},
    onDelete: () => {},
  },
} satisfies Meta<typeof PersonalWordCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Deleting: Story = {
  args: {
    deleting: true,
  },
};

export const Loading: Story = {
  args: {
    loading: true,
  },
};

export const ErrorState: Story = {
  args: {
    error: "Não foi possível carregar esta palavra.",
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
