# cardfeed

App de idiomas por repetição espaçada (SRS) com cara de rede social: os cards do dia aparecem como posts num
feed e a revisão roda em formato de stories. O currículo é o mesmo para todos que estão no mesmo idioma e nível
CEFR, e subir de nível exige passar numa prova. Fase atual: MVP de uso pessoal, sem cobrança, mas com o domínio
de planos (Free, VIP, pausa) já modelado para virar produto sem reescrita.

O `Enforced in` aponta onde a regra vai morar no servidor. Enquanto o módulo não existe, o caminho vem marcado
com "(a implementar)"; quem implementar confere o caminho e tira a marca na mesma mudança.

## Business rules

### BR-001: Currículo compartilhado por idioma e nível

- **Rule:** cada idioma tem uma trilha oficial e ordenada de cards por nível CEFR (A1 → A2 → B1 → B2 → C1 →
  C2). Todo usuário num nível estuda os mesmos cards, na mesma ordem. Só um admin cria ou edita cards.
- **Why:** decisão do dono: o áudio do catálogo é gerado uma vez e servido a todos, o que mantém o custo de IA
  perto de zero por usuário, e a prova de nível só é justa se todos estudaram o mesmo conteúdo.
- **Enforced in:** `apps/api/app/modules/curriculum/` (a implementar); `language_code` e `cefr_level` são enums
  no banco; escrita só com papel `admin`.
- **Exceptions:** none

### BR-002: 5 cards novos por dia civil

- **Rule:** no máximo 5 cards novos por dia civil do usuário, liberados em sequência dentro do nível atual.
- **Why:** decisão do dono: ritmo sustentável; mais cards novos por dia vira uma avalanche de revisões depois.
- **Enforced in:** `apps/api/app/modules/srs/service.py` (a implementar); o dia é calculado com o fuso salvo no
  perfil (BR-009), nunca com data ou hora enviada pelo cliente.
- **Exceptions:** none

### BR-003: Revisões não disputam o limite de novos

- **Rule:** cards já estudados com `due_at` vencido entram na fila de revisão do dia sem contar no limite de 5,
  inclusive cards de níveis anteriores.
- **Why:** é o que faz a repetição espaçada funcionar; cortar revisão para caber cards novos faz esquecer o que
  já foi aprendido.
- **Enforced in:** `apps/api/app/modules/srs/service.py` (a implementar).
- **Exceptions:** conta pausada não recebe fila nenhuma (BR-010).

### BR-004: Prova de nível só depois de concluir o nível

- **Rule:** a prova de avanço (ex.: A1 → A2) só é liberada quando todos os cards do nível atual foram liberados
  e tiveram ao menos uma revisão concluída.
- **Why:** decisão do dono: a prova mede o que foi estudado; liberar antes vira chute.
- **Enforced in:** `apps/api/app/modules/exams/service.py` (a implementar).
- **Exceptions:** none

### BR-005: Aprovação com 75% ou mais, corrigida só no servidor

- **Rule:** aprova com `score_percent >= 75.0`. O servidor sorteia as questões, guarda um snapshot da tentativa
  com prazo de validade e aceita uma única submissão por tentativa. O gabarito nunca vai ao cliente. A
  aprovação grava a tentativa e promove o nível na mesma transação.
- **Why:** decisão do dono (nota de corte); gabarito ou nota calculados no cliente podem ser forjados.
- **Enforced in:** `apps/api/app/modules/exams/service.py` (a implementar); `UNIQUE` na submissão por
  `exam_attempt_id`.
- **Exceptions:** none

### BR-006: Reprovação mantém o nível e espera 12 horas

- **Rule:** abaixo de 75% o nível não muda, a resposta lista os cards a revisar e uma nova tentativa só abre
  12 horas depois.
- **Why:** decisão do dono: sem espera, a prova vira tentativa e erro até decorar as questões.
- **Enforced in:** `apps/api/app/modules/exams/service.py` (a implementar).
- **Exceptions:** none

### BR-007: Áudio do catálogo não gasta cota

- **Rule:** o áudio dos cards do currículo (novos, revisões, replays e questões de escuta da prova) é gerado uma
  vez por card e servido do storage; não desconta da cota de IA do usuário.
- **Why:** é conteúdo compartilhado; cobrar cota por ele puniria o estudo básico.
- **Enforced in:** `apps/api/app/modules/curriculum/` e `apps/api/app/modules/quota/` (a implementar).
- **Exceptions:** none

### BR-008: Cota de áudio dinâmico de IA

- **Rule:** áudio gerado sob demanda (chat, comentários, exemplos personalizados) tem cota por plano:
  - VIP: 10 por dia civil, renovando às 00:00 do fuso do usuário;
  - Free: 10 por semana, renovando às 00:00 do dia da semana em que a conta foi criada (`free_reset_weekday`,
    0 a 6, gravado no cadastro e nunca alterado pelo cliente);
  - conta pausada: 0.
  - Créditos promocionais ficam num saldo separado (`promo_audio_credits`) com validade, sem mexer na cota base.
- **Why:** decisão do dono para controlar o custo de IA. Janela móvel de 24h está proibida: reset em horário fixo
  é previsível para o usuário. O dia da semana de criação espalha os resets do Free pelos 7 dias e fecha o furo
  de criar conta no domingo às 23:50.
- **Enforced in:** `apps/api/app/modules/quota/` (a implementar): script Lua atômico no Redis com `EXPIREAT` na
  próxima 00:00 local e registro em `audio_usage_logs`. Ver ADR 0008.
- **Exceptions:** none

### BR-009: Fuso horário do usuário

- **Rule:** o fuso é um nome IANA validado numa lista fechada no servidor (ex.: `America/Sao_Paulo`). Trocar o
  fuso só é permitido 30 dias depois da última troca.
- **Why:** todo limite diário depende do fuso; trocar à vontade daria cota extra.
- **Enforced in:** `apps/api/app/modules/auth/` (perfil, a implementar).
- **Exceptions:** none

### BR-010: Pausa com congelamento da conta

- **Rule:** o VIP pode pausar a assinatura. Antes, aceita os termos da pausa (`pause_terms_accepted_at`).
  Durante a pausa a conta fica congelada: sem feed, cards, provas ou IA, só o painel da conta, faturas e
  pedidos LGPD. A retomada só é aceita depois de 15 dias (`min_resume_at`); antes disso o servidor responde
  `409 PAUSE_MIN_DURATION_NOT_REACHED`. Aos 6 meses (`max_resume_at`) a conta volta sozinha, com aviso por
  e-mail 7 dias e 24 horas antes. Na volta, o `due_at` de todos os cards é empurrado pelos dias congelados.
- **Why:** decisão do dono (retenção comercial). O congelamento total impede usar a pausa como plano Free
  gratuito; empurrar o `due_at` evita uma avalanche de revisões vencidas no retorno.
- **Enforced in:** `apps/api/app/modules/billing/` (a implementar); o job diário de retomada fica no mesmo
  módulo.
- **Exceptions:** none

### BR-011: Direito de arrependimento de 7 dias

- **Rule:** compra online pode ser cancelada com reembolso integral em até 7 dias corridos. Depois disso o plano
  vale até o fim do período pago, com a pausa (BR-010) como alternativa.
- **Why:** Código de Defesa do Consumidor, art. 49. Nenhuma cláusula dos termos pode anular esse prazo. A
  redação final dos termos passa por revisão jurídica antes de vender.
- **Enforced in:** `apps/api/app/modules/billing/` (a implementar, junto com o gateway de pagamento).
- **Exceptions:** none

### BR-012: Mudança de plano não zera a cota

- **Rule:** Free → VIP libera a cota diária VIP na hora. VIP → VIP (renovação) mantém o uso do dia. VIP → Free
  não reseta nada: o saldo que sobrou continua, e a cota cheia do Free só vem na próxima virada semanal. Cancelar
  mantém o VIP até `current_period_end`. Reembolso, chargeback ou atraso vencido revogam o VIP na hora.
- **Why:** decisão do dono: trocar de plano não pode virar um jeito de ganhar cota extra.
- **Enforced in:** `apps/api/app/modules/billing/` (a implementar); a troca apaga a chave
  `user:{id}:entitlement` no Redis na mesma operação.
- **Exceptions:** none

### BR-013: IA e planos só com e-mail verificado

- **Rule:** nenhuma função de IA ou de plano funciona sem e-mail verificado. O e-mail é normalizado em
  `canonical_email` (sem `+tag`, sem pontos no Gmail), que é `UNIQUE`, e domínios de e-mail descartável são
  recusados. Login com Google conta como e-mail verificado.
- **Why:** sem isso, uma pessoa cria várias contas Free para multiplicar a cota de IA.
- **Enforced in:** `apps/api/app/modules/auth/` (a implementar); `UNIQUE(canonical_email)` no banco.
- **Exceptions:** none

### BR-014: IP só para limite de velocidade

- **Rule:** o IP serve só para rate limit de janela curta (no máximo 3 cadastros por IP por hora e 5 por dia) e
  como sinal de risco para pedir captcha. Nunca bane uma conta ou um IP de vez.
- **Why:** operadoras usam CGNAT e muitas pessoas dividem o mesmo IP; banir por IP bloqueia inocentes.
- **Enforced in:** `apps/api/app/modules/auth/` (a implementar), contadores no Redis.
- **Exceptions:** none

### BR-015: MVP sem cobrança, domínio de planos já modelado

- **Rule:** nesta fase não há gateway de pagamento. Mesmo assim, `plan_tier` (`free`, `vip`) e
  `subscription_status` (`active`, `paused`, `canceled`, `expired`) existem no banco e todo limite já lê deles.
- **Why:** decisão do dono: uso pessoal agora, produto pago depois, sem reescrever as regras de cota e pausa.
- **Enforced in:** `apps/api/app/modules/billing/` (a implementar); os dois campos são enums no banco e só o
  servidor os altera.
- **Exceptions:** none

## Language

**Card**:
Unidade de estudo do currículo: frente no idioma alvo, verso com tradução, frase de exemplo e áudio.
_Avoid_: flashcard, carta, nota

**Currículo**:
A trilha oficial e ordenada de cards de um idioma, dividida por nível CEFR.
_Avoid_: deck, baralho, curso

**Nível**:
Um nível CEFR (A1 a C2) de um idioma. Cada usuário tem um nível atual por idioma.
_Avoid_: fase, estágio, level

**Revisão**:
Estudar de novo um card já visto cujo `due_at` venceu.
_Avoid_: repetição, replay (replay é só tocar o áudio de novo)

**Prova de nível**:
A prova que, com 75% ou mais, promove o usuário ao próximo nível.
_Avoid_: teste, quiz, exame final

**Tentativa**:
Uma execução da prova de nível, com questões sorteadas, prazo e uma única submissão.
_Avoid_: rodada, sessão de prova

**Áudio de catálogo**:
Áudio de um card do currículo, gerado uma vez e servido a todos.
_Avoid_: áudio padrão, áudio grátis

**Áudio dinâmico**:
Áudio gerado pela IA para um usuário (chat, comentário, exemplo personalizado); gasta cota.
_Avoid_: áudio IA (ambíguo, o de catálogo também vem de IA)

**Cota**:
Quantos áudios dinâmicos o usuário ainda pode gerar no ciclo atual (dia no VIP, semana no Free).
_Avoid_: créditos (créditos são só os promocionais), limite

**Pausa**:
Estado `paused` da assinatura VIP, com a conta congelada (BR-010).
_Avoid_: trancamento, suspensão (suspensão seria punição)

## Relationships

- Um **Currículo** tem muitos **Cards**, cada um em um **Nível**.
- Um usuário tem um **Nível** atual por idioma e um estado SRS (`due_at`) por **Card** já liberado.
- Uma **Prova de nível** tem muitas **Tentativas**; a **Tentativa** aprovada muda o **Nível** do usuário.
- O plano do usuário define a **Cota** de **Áudio dinâmico**; o **Áudio de catálogo** não passa pela cota.

## Example dialogue

> **Dev:** Se o usuário usar os 10 áudios VIP às 23:50, quando ele ganha mais?
> **Owner:** À meia-noite do fuso dele, dez minutos depois. Se usar tudo às 00:05, só na meia-noite seguinte.

## Flagged ambiguities

- "Concluir o nível" (BR-004) assume 100% dos cards com uma revisão; o dono pode querer outra porcentagem.
- Questões abertas corrigidas pela IA na prova: o documento original as trata como opcionais. Ficam fora do
  MVP até definir como a nota da IA entra no cálculo dos 75%.
