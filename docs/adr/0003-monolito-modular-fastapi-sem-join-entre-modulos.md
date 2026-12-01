---
status: accepted
date: 2026-11-30
type: software
---

# 3. Monólito modular FastAPI, sem JOIN entre módulos

## Contexto

O MVP é de uso pessoal, mas o domínio já prevê planos, cotas e um módulo de IA com I/O pesado que pode precisar
escalar sozinho com 100+ usuários.

## Decisão

Um único processo FastAPI, sem estado em memória (sessão, cota e circuit breaker ficam no Redis), dividido em
módulos em `apps/api/app/modules/`: `auth`, `curriculum`, `srs`, `exams`, `feed`, `ai_audio`, `quota` e
`billing`.

- Cada módulo é dono das próprias tabelas.
- Um módulo não faz `JOIN` com tabela de outro nem importa model de outro: chama o serviço público dele
  (`modules/<nome>/service.py`).
- Assim o `ai_audio` pode virar um serviço separado sem reescrever os outros.

## Alternativas

- **Microsserviços desde já:** rede, deploy e observabilidade multiplicados para um usuário só.
- **Monólito sem fronteiras:** mais rápido no começo, mas extrair o módulo de IA depois exigiria desfazer JOINs
  espalhados.

## Custos e ganhos

- **Ganhamos:** um deploy só hoje e um caminho de extração claro amanhã.
- **Pagamos:** algumas consultas viram duas (ex.: buscar os cards e depois o estado SRS com `WHERE id IN (...)`),
  um pouco mais lentas que um JOIN.
- **A opção rejeitada custaria:** infra de microsserviços sem necessidade, ou uma reescrita na hora de escalar.

## Consequências

A revisão de código recusa import de `app.modules.<outro>.models`. Revisitar se a separação custar desempenho
medido num caso real.
