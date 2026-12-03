import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { AdminQueueItemOut } from "@/schema/admin";
import { AdminDeckDecisionDialog } from "./AdminDeckDecisionDialog";

const SAMPLE_CARD_ITEM: AdminQueueItemOut = {
  kind: "card",
  id: "11111111-1111-4111-8111-111111111111",
  deck_id: "22222222-2222-4222-8222-222222222222",
  deck_title: "Street English",
  language: "en-US",
  author_id: "33333333-3333-4333-8333-333333333333",
  reason: "review",
  version: "2026-12-01T14:00:00Z",
  block_category: null,
  description: null,
  front: "gonna",
  back: "vou",
  example: "I'm gonna grab a coffee.",
  example_back: "Eu vou pegar um café.",
  usage_note: "Contração informal.",
  register: "informal",
  variety: "en-US",
  review_verdict: "likely_error",
  review_register: "slang",
  review_suggestion: "Use uma tradução mais informal.",
  review_reason: "Registro diferente.",
  review_disputed: true,
};

const meta = {
  title: "Features/AdminDeckDecisionDialog",
  component: AdminDeckDecisionDialog,
  args: {
    open: true,
    item: SAMPLE_CARD_ITEM,
    mode: "approve",
    onOpenChange: () => {},
    onSubmit: () => {},
  },
} satisfies Meta<typeof AdminDeckDecisionDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const EditAndApprove: Story = {
  args: {
    mode: "editApprove",
  },
};

export const BlockMode: Story = {
  args: {
    mode: "block",
  },
};

export const Loading: Story = {
  args: {
    submitting: true,
  },
};

export const ErrorState: Story = {
  args: {
    mode: "editApprove",
    error: "Use a palavra na frase de exemplo e não inclua links ou marcações.",
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
