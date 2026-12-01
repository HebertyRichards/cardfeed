# AGENTS.md

Guia para agentes de IA (Claude Code, Antigravity e outros) e pessoas que trabalham neste repositório. Estas
regras valem acima do comportamento padrão de qualquer agente. Fica aqui só o que um agente erraria sem ser
avisado.

## Projeto

App de idiomas por repetição espaçada com cara de rede social (feed de cards, revisão em stories, prova de nível
CEFR com 75%). MVP de uso pessoal, sem cobrança, já modelado para planos Free/VIP e pausa. Regras de negócio e
vocabulário em [CONTEXT.md](CONTEXT.md); decisões difíceis de desfazer em [docs/adr/](docs/adr/); ordem do
trabalho e quem faz cada parte em [docs/roadmap.md](docs/roadmap.md).

O que nunca pode quebrar: correção da prova e promoção de nível (BR-005), limites de cota (BR-008) e a trava da
pausa (BR-010). Os três são decididos só no servidor e falham fechados.

Stack:

- **`apps/api`:** Python 3.13, FastAPI, SQLAlchemy 2 async, Alembic, PostgreSQL e Redis.
- **`apps/web`:** Next.js (App Router) como BFF, TypeScript estrito, TanStack Query e Zod.
- **IA:** Groq, Google Gemini ou Ollama, um por implantação (ADR 0004).
- **Hospedagem:** Railway (ADR 0006).

## Comandos

Cada app roda de dentro da própria pasta. Desenvolvimento local precisa do Docker para os serviços.

| Tarefa | Comando |
|---|---|
| Subir PostgreSQL e Redis | copie `.env.example` para `.env`, preencha as senhas e rode `docker compose up -d --wait` (raiz; só em `127.0.0.1`) |
| O mesmo, com Ollama | `docker compose --profile local-ai up -d --wait` |
| Conferir os docs | `python ~/.claude/skills/project-init/scripts/project_docs.py check .` |

Os comandos do `compose.yaml` ainda não rodaram numa máquina com Docker; confira-os na primeira vez. Os comandos da API e do web entram aqui quando cada app existir.

## Layout

- `apps/api/app/modules/<módulo>/`: um módulo por domínio (ADR 0003). Cada um é dono das próprias tabelas e
  expõe só o `service.py`; outro módulo nunca importa os `models` dele nem faz JOIN nas tabelas dele.
- `apps/api/app/core/`: configuração, banco, Redis, erros e utilidades sem regra de negócio.
- `apps/web/src/components/ui/`: primitivos reutilizáveis (`Button`, `AudioPlayer`, `LevelBadge`...).
- `apps/web/src/components/features/`: composições de domínio (`CardPost`, `StoryReviewDeck`,
  `LevelExamRunner`, `PausedAccountBanner`...).

## Regras que não aparecem no código

- Leia o `CONTEXT.md` antes de mudar um comportamento que ele cobre, e atualize-o na mesma mudança quando uma
  regra mudar. Não desfaça uma ADR sem uma ADR nova que a substitua.
- **Servidor decide tudo.** Nota de prova, gabarito, nível, cota, plano, status, `due_at`, `role` e datas da
  pausa são calculados no servidor. DTO de entrada com `extra="forbid"` e lista explícita de campos; o
  frontend só mostra.
- **Data e hora** vêm do relógio do servidor no fuso salvo no perfil, nunca do request.
- **Dono do dado:** toda query de dado privado filtra pelo usuário da sessão; registro de outro usuário
  responde 404.
- **Falha fechada** em login, sessão, permissão, CSRF, cota, pausa, prova e Prompt Guard. Só leitura de catálogo
  em cache pode cair para o PostgreSQL (fail-open).
- **IA:** o cliente nunca manda URL, modelo ou provedor. Texto do usuário vai só como `role: "user"`, depois de
  passar pelo Prompt Guard. A saída da IA é texto não confiável: nunca HTML bruto, `innerHTML` ou
  `dangerouslySetInnerHTML`.
- **Proibido:** `eval`, `exec`, `pickle`, `yaml.load`, `any` no TypeScript, token em `localStorage` ou
  `AsyncStorage`, URL arbitrária vinda do cliente (o áudio é sempre por `audio_asset_id`).
- **Segredos:** só em variáveis de ambiente. O `.env` nunca é lido, mostrado, logado ou commitado; o
  `.env.example` de cada app lista as chaves sem valor.
- **Documentos em português, código em inglês** (nomes, comentários, mensagens de log). Texto para o usuário
  passa pelo i18n do web.
- **Sem citar outros projetos** nos documentos deste repositório.

## Quem faz o quê

Dois agentes trabalham aqui. O [docs/roadmap.md](docs/roadmap.md) marca o dono de cada etapa.

- **Claude Code:** núcleo de segurança e domínio no backend (`auth`, `exams`, `quota`, `billing`, `ai_audio`),
  infra e revisão.
- **Antigravity:** frontend (`apps/web`, depois `apps/mobile`) e as partes de backend marcadas para ele
  (`curriculum`, `feed`, seed).

Se uma tarefa exigir mexer num módulo do outro dono, faça a menor mudança possível e cite o motivo no commit.
Contrato da API (schema Pydantic) muda junto com o schema Zod do web, no mesmo commit.

## Pronto quando

- Os checks do app tocado passam (comandos na tabela acima, quando existirem).
- Regra de negócio nova ou alterada está no `CONTEXT.md`; decisão difícil de desfazer tem ADR.
- Nenhum segredo, credencial ou dado pessoal no código, logs, commits ou docs.
- Commits em Conventional Commits (`tipo(área): resumo`), sem linha `Co-Authored-By`.
