import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Skeleton } from "./skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";

const meta = {
  title: "UI/Tabs",
  component: Tabs,
} satisfies Meta<typeof Tabs>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Tabs defaultValue="cards">
      <TabsList aria-label="Conteúdo">
        <TabsTrigger value="cards">Cards e fila</TabsTrigger>
        <TabsTrigger value="pipeline">Importar e rascunhos</TabsTrigger>
        <TabsTrigger value="languages">Idiomas e faixas</TabsTrigger>
      </TabsList>
      <TabsContent value="cards">
        <p className="text-sm text-foreground">Lista de cards do nível.</p>
      </TabsContent>
      <TabsContent value="pipeline">
        <p className="text-sm text-foreground">Importação CSV e rascunhos.</p>
      </TabsContent>
      <TabsContent value="languages">
        <p className="text-sm text-foreground">Idiomas e faixas de frequência.</p>
      </TabsContent>
    </Tabs>
  ),
};

export const Loading: Story = {
  render: () => (
    <div className="space-y-4">
      <div className="flex gap-2 border-b border-border pb-3">
        <Skeleton className="h-12 w-32 rounded-lg" />
        <Skeleton className="h-12 w-40 rounded-lg" />
      </div>
      <Skeleton className="h-24 w-full rounded-xl" />
    </div>
  ),
};

export const ErrorState: Story = {
  render: () => (
    <Tabs defaultValue="cards">
      <TabsList aria-label="Conteúdo">
        <TabsTrigger value="cards">Cards e fila</TabsTrigger>
        <TabsTrigger value="pipeline">Importar e rascunhos</TabsTrigger>
      </TabsList>
      <TabsContent value="cards">
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-danger-soft p-4 text-sm text-danger-text"
        >
          Não foi possível carregar o conteúdo desta aba.
        </div>
      </TabsContent>
      <TabsContent value="pipeline">
        <p className="text-sm text-foreground">Importação CSV.</p>
      </TabsContent>
    </Tabs>
  ),
};

export const Empty: Story = {
  render: () => (
    <Tabs defaultValue="cards">
      <TabsList aria-label="Conteúdo">
        <TabsTrigger value="cards">Cards e fila</TabsTrigger>
      </TabsList>
      <TabsContent value="cards">
        <p className="text-sm text-muted-foreground">Nenhum item encontrado.</p>
      </TabsContent>
    </Tabs>
  ),
};

export const Disabled: Story = {
  render: () => (
    <Tabs defaultValue="cards">
      <TabsList aria-label="Conteúdo">
        <TabsTrigger value="cards">Cards e fila</TabsTrigger>
        <TabsTrigger value="pipeline" disabled>
          Importar e rascunhos
        </TabsTrigger>
      </TabsList>
      <TabsContent value="cards">
        <p className="text-sm text-foreground">Aba ativa com outra desabilitada.</p>
      </TabsContent>
    </Tabs>
  ),
};
