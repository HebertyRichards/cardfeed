import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { AdminChangelogEditorDialog } from "./AdminChangelogEditorDialog";

const SAMPLE_ENTRY = {
  id: "22222222-2222-4222-8222-222222222222",
  title: "Novo fluxo de revisão por stories",
  body: "Agora você pode deslizar para responder nos stories.\nTambém adicionamos atalhos de teclado.",
  published_at: null,
  created_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-01T10:00:00Z",
};

const meta = {
  title: "Features/AdminChangelogEditorDialog",
  component: AdminChangelogEditorDialog,
  args: {
    open: true,
    mode: "create",
    onOpenChange: () => {},
    onSubmit: () => {},
  },
} satisfies Meta<typeof AdminChangelogEditorDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const CreateDraft: Story = {};

export const EditEntry: Story = {
  args: {
    mode: "edit",
    entry: SAMPLE_ENTRY,
  },
};

export const Loading: Story = {
  args: {
    submitting: true,
  },
};

export const ErrorState: Story = {
  args: {
    error: "Verifique os campos informados e tente novamente.",
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
