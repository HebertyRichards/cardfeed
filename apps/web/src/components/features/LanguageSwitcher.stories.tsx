import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { LanguageSwitcher } from "./LanguageSwitcher";

const meta = {
  title: "Features/LanguageSwitcher",
  component: LanguageSwitcher,
  args: {
    onSelectLocale: async (locale) => ({ ok: true, locale }),
  },
} satisfies Meta<typeof LanguageSwitcher>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Loading: Story = {
  args: {
    loading: true,
  },
};

export const ErrorState: Story = {
  args: {
    error: "Não foi possível alterar o idioma.",
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
