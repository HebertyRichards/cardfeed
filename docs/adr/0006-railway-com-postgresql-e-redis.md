---
status: accepted
date: 2026-11-30
type: software
---

# 6. Railway com PostgreSQL e Redis

## Contexto

A API precisa de PostgreSQL (transações com lock na prova e no billing), Redis (cotas atômicas, rate limit,
circuit breaker, sessões) e um storage de arquivos para os áudios. O dono não quer administrar servidor nesta
fase.

## Decisão

- **Produção:** Railway, com um serviço por app (`apps/api`, `apps/web`) construído pelo `Dockerfile` de cada um,
  mais PostgreSQL e Redis gerenciados pelo Railway.
- **Áudios:** storage compatível com S3, escolhido (dev e produção) na etapa 2.1, quando o áudio entrar.
- **Ollama:** só no desenvolvimento, na máquina do dono.
- **Desenvolvimento:** o `compose.yaml` da raiz sobe PostgreSQL e Redis e, com o perfil `local-ai`, o Ollama,
  todos presos a `127.0.0.1`. Sem Nginx local: o roteamento de produção é o do Railway.

## Alternativas

- **VPS (ex.: Hostinger):** roda tudo, inclusive o Ollama, por preço fixo, mas backup, TLS, atualizações e
  segurança do servidor ficam com o dono.
- **Hospedagem compartilhada PHP:** não roda FastAPI nem Redis.

## Custos e ganhos

- **Ganhamos:** banco, Redis, TLS e deploy gerenciados, sem servidor para atualizar.
- **Pagamos:** custo por uso que cresce com os usuários; Ollama fora da produção; o Nginx do plano original vira o
  roteamento do próprio Railway, sem regras finas de Ingress.
- **A opção rejeitada custaria:** horas de operação de servidor por mês (VPS).

## Consequências

Revisitar quando o custo mensal do Railway passar o de uma VPS com operação terceirizada, ou se o Ollama precisar
rodar em produção.
