import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { HighlightedSentence } from "./HighlightedSentence";

const meta = {
  title: "UI/HighlightedSentence",
  component: HighlightedSentence,
  decorators: [
    (Story) => (
      <div className="w-80 rounded-xl border border-border bg-card p-5 sm:w-[28rem]">
        <Story />
      </div>
    ),
  ],
  args: {
    sentence: "I usually get a coffee before work.",
    word: "coffee",
  },
} satisfies Meta<typeof HighlightedSentence>;

export default meta;
type Story = StoryObj<typeof meta>;

export const MiddleMatch: Story = {};

export const StartMatchDifferentCase: Story = {
  args: {
    sentence: "Morning is my favorite part of the day.",
    word: "morning",
  },
};

export const MissingWordFallback: Story = {
  args: {
    sentence: "She caught the early train downtown.",
    word: "commute",
  },
};

export const CenteredStory: Story = {
  args: {
    sentence: "Actually, I moved here last year.",
    word: "actually",
    as: "h1",
    align: "center",
  },
};
