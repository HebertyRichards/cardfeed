import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { StudyNav } from "@/components/features/StudyNav";
import { WhatsNewDialog } from "@/components/features/WhatsNewDialog";

const noop = () => {};

const meta = {
  title: "Features/StudyNav",
  component: StudyNav,
  parameters: {
    layout: "fullscreen",
  },
  args: {
    active: "feed",
    whatsNewSlot: (
      <WhatsNewDialog
        open={false}
        entries={[]}
        hasUnread={false}
        onOpenChange={noop}
      />
    ),
  },
  decorators: [
    (Story) => (
      <div className="min-h-80 bg-background pb-24 md:pb-8">
        <Story />
        <main className="mx-auto max-w-xl px-4 py-6">
          <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
            Conteúdo principal da página com espaço reservado para a barra
            inferior no celular.
          </div>
        </main>
      </div>
    ),
  ],
} satisfies Meta<typeof StudyNav>;

export default meta;
type Story = StoryObj<typeof meta>;

export const FeedActive: Story = {
  args: { active: "feed" },
};

export const DecksActiveWithUnread: Story = {
  args: {
    active: "decks",
    whatsNewSlot: (
      <WhatsNewDialog
        open={false}
        entries={[
          {
            id: "11111111-1111-4111-8111-111111111111",
            title: "Nova navegação no celular",
            body: "Barra inferior fixa com acesso direto às áreas de estudo.",
            published_at: "2026-06-01T12:00:00Z",
          },
        ]}
        hasUnread={true}
        onOpenChange={noop}
      />
    ),
  },
};

export const ExamActive: Story = {
  args: { active: "exam" },
};

export const AccountActive: Story = {
  args: { active: "account" },
};
