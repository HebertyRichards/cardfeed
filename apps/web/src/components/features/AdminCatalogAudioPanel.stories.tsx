import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { AdminCatalogAudioPanel } from "./AdminCatalogAudioPanel";

const LANGUAGES = [
  { code: "en-US", name: "Inglês (EUA)", target: true, native: false },
  { code: "es-ES", name: "Espanhol", target: true, native: true },
];

const meta = {
  title: "Features/AdminCatalogAudioPanel",
  component: AdminCatalogAudioPanel,
  args: {
    languages: LANGUAGES,
    language: "en-US",
    level: "A1",
    onLanguageChange: () => {},
    onLevelChange: () => {},
    onStart: () => {},
    onStop: () => {},
  },
} satisfies Meta<typeof AdminCatalogAudioPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Running: Story = {
  args: {
    running: true,
    totalFilled: 20,
    remaining: 15,
  },
};

export const Completed: Story = {
  args: {
    running: false,
    totalFilled: 35,
    remaining: 0,
    completed: true,
  },
};

export const Stalled: Story = {
  args: {
    running: false,
    totalFilled: 10,
    remaining: 15,
    stalled: true,
  },
};

export const ErrorState: Story = {
  args: {
    running: false,
    totalFilled: 10,
    remaining: 25,
    error: "O áudio está indisponível no momento. Tente novamente mais tarde.",
  },
};

export const Empty: Story = {
  args: {
    languages: [],
    language: "",
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
