import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { AddWordForm } from "./AddWordForm";

const meta = {
  title: "Features/AddWordForm",
  component: AddWordForm,
  decorators: [
    (Story) => (
      <div className="w-80 sm:w-[32rem]">
        <Story />
      </div>
    ),
  ],
  args: {
    viewAllHref: "/words",
    onAdd: async (): Promise<boolean> => true,
  },
} satisfies Meta<typeof AddWordForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Collapsed: Story = {
  args: {
    collapsible: true,
    defaultExpanded: false,
  },
};

export const Submitting: Story = {
  args: {
    submitting: true,
    initialWord: "serendipity",
  },
};

export const UnavailableKeepsWord: Story = {
  args: {
    initialWord: "serendipity",
    error: "Tutor indisponível, tente novamente.",
    onAdd: async () => false,
  },
};

export const DuplicateWord: Story = {
  args: {
    initialWord: "serendipity",
    error: "Esta palavra já está na sua lista de palavras.",
  },
};

export const LimitReached: Story = {
  args: {
    error:
      "Você atingiu o limite diário de palavras pessoais. Renova às 00:00.",
  },
};

export const EmailNotVerified: Story = {
  args: {
    error: "Confirme seu e-mail para usar o tutor e salvar palavras pessoais.",
    showVerifyEmailLink: true,
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
