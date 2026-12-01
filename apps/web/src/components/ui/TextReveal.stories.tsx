import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { TextReveal } from "./TextReveal";

const meta = {
  title: "UI/TextReveal",
  component: TextReveal,
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
  args: {
    text: "Posso pedir um café para viagem, por favor?",
    exampleText: "I usually get a coffee to go before work.",
  },
} satisfies Meta<typeof TextReveal>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Revealed: Story = {
  args: {
    defaultRevealed: true,
  },
};

export const Loading: Story = {
  args: {
    loading: true,
  },
};

export const ErrorState: Story = {
  args: {
    error: "Não foi possível carregar a tradução deste card.",
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
