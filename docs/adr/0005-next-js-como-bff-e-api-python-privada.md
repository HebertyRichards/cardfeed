---
status: accepted
date: 2026-11-30
type: software
---

# 5. Next.js como BFF; API Python privada

## Contexto

O frontend web é Next.js (App Router) e, no futuro, haverá um app mobile. Regras de cota, prova e plano não
podem ficar no cliente, e um navegador que chama a API direto exige CORS e token acessível ao JavaScript.

## Decisão

- **Navegador:** fala só com o servidor do Next.js, que guarda a sessão em cookie `HttpOnly` e chama a API Python
  pela rede privada do Railway.
- **Rotas:** toda rota tem `page.tsx` (Server Component, carrega a sessão e os dados iniciais) e `PageClient.tsx`
  (Client Component com `"use client"`).
- **API:** não fica exposta à internet nesta fase.
- **Mobile:** quando chegar, a API ganha uma entrada pública com sessão por token opaco guardado no
  `expo-secure-store` (ADR 0007).

## Alternativas

- **SPA chamando a API direto:** uma camada a menos, mas com CORS, token no navegador e a API exposta desde o
  primeiro dia.
- **Backend todo em Next.js:** um runtime só, mas a IA, o SRS e os jobs ficam melhor em Python, e a API já precisa
  existir para o mobile.

## Custos e ganhos

- **Ganhamos:** sem CORS e sem token no JavaScript; o frontend não vê segredo nem gabarito.
- **Pagamos:** um salto de rede a mais por requisição e duas camadas para manter em sincronia (os tipos da API no
  TypeScript).
- **A opção rejeitada custaria:** superfície de ataque maior (SPA) ou lógica de domínio dividida entre dois
  backends (só Next).

## Consequências

O `QueryClient` do TanStack Query é criado por requisição no servidor e limpo (`clear()`) no logout e no 401.
Revisitar quando o mobile exigir a API pública.
