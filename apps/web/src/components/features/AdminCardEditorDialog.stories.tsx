import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { AdminCardEditorDialog } from "./AdminCardEditorDialog";

const SAMPLE_CARD = {
  id: "11111111-1111-4111-8111-111111111111",
  level: "A1" as const,
  position: 4,
  status: "draft" as const,
  flag: "ai_review" as const,
  flag_note: "Possible false friend in Portuguese.",
  rank: 42,
  front: "actually",
  back: "na verdade",
  example: "Actually, I moved here last year.",
  example_back: "Na verdade, eu me mudei para cá no ano passado.",
  usage_note: "Falso cognato: não significa atualmente.",
  part_of_speech: "adverb",
};

const meta = {
  title: "Features/AdminCardEditorDialog",
  component: AdminCardEditorDialog,
  args: {
    open: true,
    mode: "edit",
    card: SAMPLE_CARD,
    onOpenChange: () => {},
    onSubmit: () => {},
  },
} satisfies Meta<typeof AdminCardEditorDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const EditFlagged: Story = {};

export const CreateNew: Story = {
  args: {
    mode: "create",
    card: null,
  },
};

export const Loading: Story = {
  args: {
    submitting: true,
  },
};

export const ErrorState: Story = {
  args: {
    error: "Adicione o exemplo e a tradução antes de publicar.",
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
