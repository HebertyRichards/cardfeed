# Roadmap

Ordem de trabalho do MVP de uso pessoal. Os prompts das etapas do Antigravity estão em [antigravity.md](antigravity.md). Cada etapa tem um dono (Claude Code ou Antigravity) e termina com os
checks do app passando e um commit por etapa. Regras citadas como BR-xxx estão no [CONTEXT.md](../CONTEXT.md).

## Fase 0: base (feita nesta ordem)

| # | Etapa | Dono | Estado |
|---|---|---|---|
| 0.1 | Docs: `AGENTS.md`, `CONTEXT.md`, ADRs 0001 a 0008 | Claude | feito |
| 0.2 | Infra de dev: `compose.yaml` (PostgreSQL, Redis, MinIO, Ollama opcional), Nginx de dev | Claude | a fazer |
| 0.3 | API: esqueleto FastAPI, health, erros padronizados, interface de IA (Groq, Gemini, Ollama), Dockerfile | Claude | a fazer |
| 0.4 | Web: esqueleto Next.js com `page.tsx` + `PageClient.tsx`, TypeScript estrito, headers de segurança | Claude | a fazer |

## Fase 1: estudar sozinho (MVP pessoal)

| # | Etapa | Dono | Regras |
|---|---|---|---|
| 1.0 | Identidade visual, tokens e primitivos de `components/ui/` | Antigravity | — |
| 1.1 | `auth`: cadastro, login com senha (Argon2id), login Google, sessão opaca, verificação de e-mail, rate limit | Claude | BR-009, BR-013, BR-014, ADR 0007 |
| 1.2 | BFF de sessão no web: cookie `HttpOnly`, CSRF, `QueryClient` por requisição, `clear()` no logout | Antigravity | ADR 0005 |
| 1.3 | `curriculum`: tabelas, seed `en-US` A1 e A2, rotas de leitura com cache, escrita só admin | Antigravity | BR-001 |
| 1.4 | `srs`: estado por card, 5 novos por dia, fila de revisões | Claude | BR-002, BR-003 |
| 1.5 | Telas: feed do dia (`CardPost`), revisão em stories (`StoryReviewDeck`), player global (um áudio por vez) | Antigravity | — |
| 1.6 | `exams`: tentativa com snapshot, correção server-side, 75%, cooldown de 12h, promoção | Claude | BR-004 a BR-006 |
| 1.7 | Tela da prova (`LevelExamRunner`) e resultado com cards a revisar | Antigravity | BR-005 |

## Fase 2: IA e áudio

| # | Etapa | Dono | Regras |
|---|---|---|---|
| 2.1 | Storage S3 (MinIO no dev), `audio_asset_id`, geração do áudio de catálogo | Claude | BR-007 |
| 2.2 | `quota`: script Lua, reset às 00:00 no fuso, Free semanal, créditos promocionais | Claude | BR-008, ADR 0008 |
| 2.3 | `ai_audio`: Prompt Guard (entrada e saída), TTS e STT por provedor, circuit breaker no Redis | Claude | ADR 0004 |
| 2.4 | `feed`: comentários e chat com a IA | Antigravity (rotas) + Claude (revisão de segurança) | BR-008 |
| 2.5 | `QuotaBadge`, `CommentDrawer`, estados de erro quando a IA estiver fora | Antigravity | — |

## Fase 3: planos (sem gateway de pagamento)

| # | Etapa | Dono | Regras |
|---|---|---|---|
| 3.1 | `billing`: `plan_tier`, `subscription_status`, transições e entitlements no Redis | Claude | BR-012, BR-015 |
| 3.2 | Pausa: trava de 15 dias (409), retomada automática em 6 meses, deslocamento do `due_at`, e-mails de aviso | Claude | BR-010 |
| 3.3 | `PauseConfirmModal` e `PausedAccountBanner` com o botão bloqueado e a contagem regressiva | Antigravity | BR-010 |

## Fase 4: antes de abrir para outras pessoas

- Gateway de pagamento, direito de arrependimento (BR-011) e termos revisados por jurídico.
- Custo por usuário (LLM, TTS, tráfego) contra o preço dos planos.
- Pico das 00:00 (fila ou mais limite no provedor de IA), TTL de 7 a 30 dias nos áudios dinâmicos.
- Teste de carga de 100 a 500 usuários e avaliação de separar o `ai_audio` (ADR 0003).
- App mobile (`apps/mobile`, Expo): API com entrada pública e sessão no `expo-secure-store` (ADR 0005 e 0007).
