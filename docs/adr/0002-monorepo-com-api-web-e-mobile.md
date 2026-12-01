---
status: accepted
date: 2026-11-30
type: software
---

# 2. Monorepo com API, web e, depois, mobile

## Contexto

O produto tem uma API Python, um frontend Next.js e, no futuro, um app mobile. Duas ferramentas de IA vão
trabalhar no código ao mesmo tempo: o Claude Code no núcleo do backend e o Antigravity no frontend e em partes do
backend. Uma mudança de contrato (campo novo na API) costuma tocar os dois lados.

## Decisão

Um repositório só:
- `apps/api`: API FastAPI;
- `apps/web`: Next.js;
- `apps/mobile`: entra quando o app mobile começar.

Cada app tem as próprias dependências e o próprio lockfile. A infra de dev fica na raiz (`compose.yaml`,
`infra/`).

## Alternativas

- **Um repositório por app:** deploy e histórico separados, mas uma mudança de contrato vira duas PRs
  sincronizadas e cada agente enxerga só metade do sistema.
- **Workspace com ferramenta de monorepo (Turborepo, Nx):** cache de build e tarefas entre apps; para dois apps
  em linguagens diferentes, é mais uma ferramenta para pouco ganho agora.

## Custos e ganhos

- **Ganhamos:** contrato e implementação mudam no mesmo commit; os dois agentes leem as mesmas regras
  (`AGENTS.md`, `CONTEXT.md`).
- **Pagamos:** o CI precisa filtrar por pasta para não rodar tudo a cada commit, e no Railway cada serviço
  aponta para o próprio diretório raiz.
- **A opção rejeitada custaria:** PRs casadas entre repositórios e regras de negócio duplicadas.

## Consequências

Os comandos de cada app rodam de dentro da pasta dele. Revisitar se o mobile ganhar um time ou um ciclo de
release próprio.
