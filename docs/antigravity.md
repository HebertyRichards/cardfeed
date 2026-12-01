# Tarefas delegadas ao Antigravity

O Antigravity cuida do frontend e de algumas partes do backend (dono marcado no [roadmap](roadmap.md)). Cada bloco
abaixo é um prompt pronto para colar numa conversa nova do Antigravity, na raiz deste repositório. Rode um por vez,
na ordem, e só depois que as etapas de que ele depende estiverem com o estado `feito` no roadmap.

Regras que valem para todos os prompts (já estão no `AGENTS.md`, repetidas aqui porque são as que mais quebram):

- leia `AGENTS.md`, `CONTEXT.md` e as ADRs citadas antes de escrever código;
- o frontend nunca decide nota, cota, plano, nível ou datas: só mostra o que a API devolve;
- TypeScript sem `any`, Zod na fronteira com a API, nada de `dangerouslySetInnerHTML` nem token no `localStorage`;
- mobile first (CSS base do celular, `min-width` nas media queries), conferido em 360px, contraste WCAG AA;
- um commit por etapa, em Conventional Commits, sem linha `Co-Authored-By`; ao terminar, mude o estado da etapa
  no `docs/roadmap.md` no mesmo commit.

---

## 1.0 Identidade visual e primitivos de UI

Depende de: 0.4.

```text
Leia AGENTS.md, CONTEXT.md e docs/adr/0005-next-js-como-bff-e-api-python-privada.md.
Tarefa: criar a identidade visual do app em apps/web. É um app de idiomas com cara de rede social: feed de cards
como posts e revisão em formato de stories. Evite a cara genérica de template de IA (gradiente roxo, cards
iguais, emoji como ícone).
1. Defina tokens (cores, tipografia, espaçamentos, raios) em apps/web/src/app/globals.css, com tema claro e
   escuro e contraste WCAG AA.
2. Crie os primitivos em apps/web/src/components/ui/: Button, Avatar, Modal, ProgressBar, LevelBadge,
   QuotaBadge, TextReveal e AudioPlayer (o AudioPlayer só recebe uma URL já resolvida pelo servidor).
3. Uma página /design só em desenvolvimento mostrando todos os primitivos e estados (carregando, erro,
   desabilitado).
Pronto quando: pnpm check passa, a página /design funciona em 360px e em desktop, e docs/roadmap.md marca 1.0
como feito. Um commit: feat(web): identidade visual e primitivos de UI.
```

## 1.2 Sessão no BFF

Depende de: 1.1 (rotas de auth da API).

```text
Leia AGENTS.md, docs/adr/0005-* e docs/adr/0007-*.
Tarefa: ligar o login do web à API.
1. Route handlers em apps/web/src/app/api/auth/ que chamam a API Python pelo servidor (variável API_URL) e
   gravam o id da sessão em cookie HttpOnly, Secure, SameSite=Lax. O navegador nunca recebe o id em JSON.
2. Token CSRF nas mutações e checagem de Origin.
3. Um helper server-only que lê a sessão para os page.tsx; rota sem sessão redireciona para /login com
   next= só para caminho interno (começa com / e não com //).
4. QueryClient novo por requisição no servidor; queryClient.clear() no logout e em qualquer 401; queryKey de
   dado privado sempre com o userId.
5. Telas /login e /cadastro (page.tsx + PageClient.tsx), com erro genérico "e-mail ou senha incorretos" e botão
   "Entrar com Google" que inicia o fluxo no servidor.
Pronto quando: pnpm check passa, login e logout funcionam contra a API local, e o roadmap marca 1.2 como feito.
```

## 1.3 Módulo de currículo (backend)

Depende de: 1.1.

```text
Leia AGENTS.md, CONTEXT.md (BR-001, BR-007) e docs/adr/0003-*.
Tarefa: criar apps/api/app/modules/curriculum/.
1. Tabela curriculum_cards (id UUID, language_code enum, cefr_level enum, sequence_order, front_text,
   back_text, example_text, audio_asset_id nulo por enquanto), UNIQUE(language_code, cefr_level,
   sequence_order) e índice em (language_code, cefr_level, sequence_order). Migração Alembic revisada.
2. service.py com as funções públicas que o srs vai usar (listar cards de um nível por ordem, buscar por ids
   com WHERE id IN). Nenhum outro módulo importa os models daqui.
3. Rotas de leitura (com cache no Redis na chave catalog:{lang}:{level}; se o Redis falhar, lê do banco) e de
   escrita só com papel admin.
4. Seed en-US A1 e A2 (pelo menos 20 cards por nível) num script, nunca rodado no startup.
5. Testes: leitura, escrita negada para usuário comum, cache caindo para o banco.
Pronto quando: make check passa em apps/api e o roadmap marca 1.3 como feito.
```

## 1.5 Feed do dia e revisão em stories

Depende de: 1.0, 1.2, 1.4.

```text
Leia AGENTS.md e CONTEXT.md (BR-002, BR-003; use os termos da seção Language).
Tarefa: telas de estudo em apps/web.
1. /feed: page.tsx busca no servidor os cards novos do dia e a contagem de revisões; PageClient.tsx mostra os
   cards como posts (components/features/CardPost) com tradução colapsável e áudio.
2. /revisao: StoryReviewDeck em tela cheia, um card por vez, gestos e teclado, botões de resposta que mandam
   só o id do card e a resposta; o servidor calcula o próximo due_at.
3. Store Zustand para o player: só um áudio toca por vez no app todo.
4. DailyProgressHeader com novos (x/5) e revisões pendentes, vindos da API.
5. Estados vazios, de erro e de carregamento em todas as telas.
Pronto quando: pnpm check passa, fluxo completo testado em 360px e desktop, roadmap marca 1.5 como feito.
```

## 1.7 Tela da prova de nível

Depende de: 1.6.

```text
Leia AGENTS.md e CONTEXT.md (BR-004 a BR-006).
Tarefa: components/features/LevelExamRunner e a rota /prova.
1. A tela só aparece se a API disser que a prova está liberada; senão mostra o que falta.
2. Questões vêm da tentativa criada pela API (sem gabarito); a tela guarda só as respostas e envia uma vez.
3. Resultado: nota, aprovado ou não, cards a revisar e, se reprovou, quando abre a próxima tentativa (data vinda
   da API, mostrada no fuso do usuário).
4. Prazo da tentativa visível; ao expirar, a tela avisa e não envia.
Pronto quando: pnpm check passa e o roadmap marca 1.7 como feito.
```

## 2.4 e 2.5 Comentários e chat com a IA

Depende de: 2.2 e 2.3. O Claude revisa a segurança antes do merge.

```text
Leia AGENTS.md, CONTEXT.md (BR-008) e docs/adr/0004-*.
Tarefa: comentários e chat com a IA nos posts do feed.
1. Backend em apps/api/app/modules/feed/: comentário do usuário passa pelo serviço do ai_audio (Prompt Guard já
   existe lá; não reimplemente). Gerar áudio da resposta consome cota pelo serviço do quota.
2. Web: CommentDrawer no CardPost, QuotaBadge com a cota restante e o horário do próximo reset vindos da API.
3. Quando a API responder 503 (IA fora) ou cota esgotada, mostrar mensagem clara e manter o estudo funcionando.
4. Resposta da IA mostrada como texto puro.
Pronto quando: make check e pnpm check passam e o roadmap marca 2.4 e 2.5 como feitos.
```

## 3.3 Telas de pausa

Depende de: 3.2.

```text
Leia AGENTS.md e CONTEXT.md (BR-010).
Tarefa: PauseConfirmModal e PausedAccountBanner.
1. O modal mostra as regras (mínimo de 15 dias, volta automática em 6 meses, conta congelada) e exige aceite
   explícito antes de chamar a API.
2. O banner mostra dias preservados, data da volta automática e o botão "Retomar assinatura" desabilitado com
   contagem regressiva até min_resume_at (data vinda da API). Se a API responder 409, mostrar a mesma mensagem.
3. Com a conta pausada, as rotas de estudo mostram só o banner e o link para o painel da conta.
Pronto quando: pnpm check passa e o roadmap marca 3.3 como feito.
```
