---
status: accepted
date: 2026-11-30
type: software
---

# 7. Sessão opaca no servidor e login Google pelo servidor

## Contexto

O plano original sugere refresh token com rotação. Com o Next.js como BFF (ADR 0005), o navegador não precisa de
token, e o mobile futuro precisa de algo que possa ser revogado na hora (pausa, chargeback, troca de senha).

## Decisão

- **Sessão:** um identificador aleatório de 32 bytes; o banco guarda só o hash dele.
- **Web:** o identificador vai num cookie `HttpOnly`, `Secure`, `SameSite=Lax` gerenciado pelo Next.js.
- **Mobile:** o mesmo identificador, guardado no `expo-secure-store`.
- **Senha:** Argon2id.
- **Login com Google:** OAuth com troca de código no servidor; a conta é ligada pelo `sub` do Google, nunca só
  pelo e-mail.
- **Revogação:** sair, trocar a senha ou um chargeback apagam as sessões no banco e no Redis.

## Alternativas

- **JWT com refresh token rotativo:** não consulta o banco a cada requisição, mas revogar exige lista negra e
  detecção de reuso, mais código de segurança para errar.
- **Login com Google no navegador (token enviado pelo cliente):** mais simples, mas confia num token que passou
  pelo cliente e espalha OAuth pelo frontend.

## Custos e ganhos

- **Ganhamos:** revogação imediata e um formato de sessão só para web e mobile.
- **Pagamos:** uma leitura no Redis (com o PostgreSQL de reserva) por requisição autenticada.
- **A opção rejeitada custaria:** lista de revogação e regras de rotação de token para manter (JWT).

## Consequências

Sem sessão válida a resposta é 401 (fail-closed). Revisitar se a leitura de sessão virar gargalo medido.
