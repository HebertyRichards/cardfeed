import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { AlertCircle } from "lucide-react";
import { Button } from "./button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./dialog";

const meta = {
  title: "UI/Dialog",
  component: Dialog,
} satisfies Meta<typeof Dialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Dialog open>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Confirmar pausa da assinatura</DialogTitle>
          <DialogDescription>
            Enquanto a conta estiver pausada, feed, revisões, exame de nível e
            áudio dinâmico ficam congelados.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="secondary">Voltar</Button>
          <Button variant="destructive">Continuar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
};

export const Loading: Story = {
  render: () => (
    <Dialog open>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Confirmar pausa da assinatura</DialogTitle>
          <DialogDescription>
            Processando sua solicitação com o servidor...
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="secondary" disabled>
            Voltar
          </Button>
          <Button variant="destructive" loading>
            Pausando...
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
};

export const ErrorState: Story = {
  render: () => (
    <Dialog open>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Confirmar pausa da assinatura</DialogTitle>
          <DialogDescription>
            Não foi possível concluir esta ação.
          </DialogDescription>
        </DialogHeader>
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>A retomada só é permitida após 15 dias de pausa.</span>
        </div>
        <DialogFooter>
          <Button variant="secondary">Fechar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
};

export const Disabled: Story = {
  render: () => (
    <Dialog open>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Retomar assinatura</DialogTitle>
          <DialogDescription>
            A retomada ficará disponível após o período mínimo de 15 dias.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button disabled>Retomar assinatura</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
};
