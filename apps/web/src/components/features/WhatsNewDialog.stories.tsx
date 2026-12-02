import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { WhatsNewDialog } from "./WhatsNewDialog";

const SAMPLE_ENTRIES = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    title: "Áudio mais nítido nos exemplos",
    body: "Melhoramos o áudio das frases de exemplo.\nAgora você pode ouvir de novo direto no feed.",
    published_at: "2026-12-01T15:00:00Z",
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    title: "Pausa de assinatura disponível",
    body: "Assinantes VIP podem pausar a conta na página Minha conta.",
    published_at: "2026-11-24T12:00:00Z",
  },
];

const meta = {
  title: "Features/WhatsNewDialog",
  component: WhatsNewDialog,
  args: {
    open: true,
    entries: SAMPLE_ENTRIES,
    hasUnread: true,
    onOpenChange: () => {},
    onRetry: () => {},
  },
} satisfies Meta<typeof WhatsNewDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const ClosedWithUnreadDot: Story = {
  args: {
    open: false,
    hasUnread: true,
  },
};

export const Loading: Story = {
  args: {
    loading: true,
    entries: [],
  },
};

export const Empty: Story = {
  args: {
    entries: [],
    hasUnread: false,
  },
};

export const ErrorState: Story = {
  args: {
    entries: [],
    error: "Serviço temporariamente indisponível. Tente novamente em alguns minutos.",
  },
};

export const Disabled: Story = {
  args: {
    open: false,
    disabled: true,
  },
};
