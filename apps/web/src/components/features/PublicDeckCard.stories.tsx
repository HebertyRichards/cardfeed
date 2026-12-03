import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { PublicDeckOut } from "@/schema/decks";
import { PublicDeckCard } from "./PublicDeckCard";

const SAMPLE_PUBLIC_DECK: PublicDeckOut = {
  deck_id: "44444444-4444-4444-8444-444444444444",
  language: "en-US",
  title: "Podcast English",
  description: "Natural conversational expressions heard on tech podcasts.",
  card_count: 18,
};

const meta = {
  title: "Features/PublicDeckCard",
  component: PublicDeckCard,
  decorators: [
    (Story) => (
      <div className="w-80 sm:w-[32rem]">
        <Story />
      </div>
    ),
  ],
  args: {
    deck: SAMPLE_PUBLIC_DECK,
    onViewCards: () => {},
    onCopy: () => {},
  },
} satisfies Meta<typeof PublicDeckCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Copying: Story = {
  args: {
    copying: true,
  },
};

export const Loading: Story = {
  args: {
    loading: true,
  },
};

export const ErrorState: Story = {
  args: {
    error: "Não foi possível carregar este deck público.",
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
