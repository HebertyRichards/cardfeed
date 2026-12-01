---
status: accepted
date: 2026-11-30
type: business-rule
---

# 8. Reset da cota às 00:00 no fuso do usuário

## Contexto

A cota de áudio dinâmico (BR-008) precisa de um ciclo. O jeito mais simples é uma janela móvel de 24 horas, mas
ela é difícil de explicar ao usuário. Um reset à meia-noite UTC para todos cai às 21:00 no Brasil.

## Decisão

- **VIP:** reset às 00:00 do fuso IANA salvo no perfil.
- **Free:** reset às 00:00 do `free_reset_weekday`, o dia da semana em que a conta foi criada.
- **Contador:** no Redis, com chave por período (`quota:audio:daily:{user_id}:{YYYY-MM-DD}` ou
  `quota:audio:weekly:{user_id}:{period_key}`), incrementado por script Lua, com `EXPIREAT` na próxima 00:00
  local.
- **Registro:** cada geração também vai para `audio_usage_logs` no PostgreSQL.
- **Falha:** se o Redis cair, a conta é feita no PostgreSQL; se os dois falharem, nega (503).

## Alternativas

- **Janela móvel de 24h:** justa, mas o usuário não sabe quando ganha cota de novo.
- **Meia-noite UTC para todos:** um ponto só de reset, mas o brasileiro ganharia cota às 21:00.
- **Free reseta no domingo para todos:** simples, mas concentra a carga num dia e abre o furo de criar conta no
  domingo às 23:50.

## Custos e ganhos

- **Ganhamos:** horário previsível ("volta à meia-noite") e a carga do Free espalhada pela semana.
- **Pagamos:** cálculo de fuso em toda checagem e pico de uso às 00:00 nos fusos com mais VIPs.
- **A opção rejeitada custaria:** suporte explicando a janela móvel, ou reset num horário estranho (UTC).

## Consequências

A troca de fuso tem espera de 30 dias (BR-009). Revisitar se o pico das 00:00 estourar o limite de requisições
do provedor de IA (fila assíncrona).
