import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { AdminConfirmDialog } from "./AdminConfirmDialog";

const meta = {
  title: "Features/AdminConfirmDialog",
  component: AdminConfirmDialog,
  args: {
    open: true,
    title: "Publicar rascunhos revisados de A1?",
    description:
      "Todos os rascunhos completos sem pendências deste nível ficarão visíveis para os alunos.",
    confirmLabel: "Publicar nível",
    cancelLabel: "Cancelar",
    submittingLabel: "Publicando...",
    onOpenChange: () => {},
    onConfirm: () => {},
  },
} satisfies Meta<typeof AdminConfirmDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithRequiredReason: Story = {
  args: {
    title: "Encerrar cortesia VIP?",
    description: "O acesso VIP termina imediatamente para este aluno.",
    confirmLabel: "Encerrar cortesia",
    submittingLabel: "Encerrando...",
    destructive: true,
    requireReason: true,
    reasonLabel: "Motivo",
    reasonPlaceholder: "Descreva o motivo (mín. 3 caracteres)",
  },
};

export const Loading: Story = {
  args: {
    submitting: true,
  },
};

export const ErrorState: Story = {
  args: {
    error: "Esta ação entra em conflito com o estado atual.",
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
