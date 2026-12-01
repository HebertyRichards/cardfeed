---
status: accepted
date: 2026-11-30
type: software
---

# 4. IA atrás de uma interface, com o provedor escolhido por variável

## Contexto

O app usa IA para texto (chat, comentários, correção de respostas curtas), voz (TTS) e transcrição (STT). O dono
quer poder usar Groq, Google Gemini ou modelos locais no Ollama. Os três aceitam chat no formato da API da OpenAI
(`/chat/completions`). Voz não segue esse padrão:

- o Groq tem TTS compatível com a OpenAI, mas as vozes atuais são só em inglês e árabe e o texto por chamada é
  curto;
- o Gemini tem TTS multilíngue pela API própria;
- o Ollama não gera áudio.

## Decisão

- Um provedor ativo por implantação, escolhido em `AI_PROVIDER` (`groq`, `google` ou `ollama`).
- **Texto:** um cliente só, compatível com a OpenAI (`ChatModel` em `apps/api/app/modules/ai_audio/`). URL,
  modelo e chave vêm do ambiente, sem padrão no código. Timeout, até 2 novas tentativas com espera crescente e
  circuit breaker.
- **Voz e transcrição:** interfaces próprias (`TTSProvider`, `STTProvider`), com uma implementação por provedor.
- **Modo `ollama`:** sem TTS. O áudio dinâmico fica desligado e o app segue com o áudio de catálogo já gerado.
- **Chaves:** só no servidor. O cliente nunca envia URL de provedor nem modelo; os dois saem do ambiente ou de uma
  lista fechada no servidor.

## Alternativas

- **SDK oficial de cada provedor para tudo:** três implementações de chat para manter, sem ganho de recurso.
- **Só Gemini:** multilíngue e com TTS, mas sem rodar local nem usar a cota grátis do Groq no desenvolvimento.
- **Vários provedores ativos com fallback automático:** mais disponível, mas cada provedor responde de um jeito e
  o custo fica difícil de prever.

## Custos e ganhos

- **Ganhamos:** trocar de provedor é trocar variáveis; desenvolvimento local sem custo com Ollama.
- **Pagamos:** o TTS tem um caminho por provedor; o modo `ollama` não tem áudio dinâmico; uma queda do provedor
  ativo para a IA até ele voltar (o catálogo, as revisões e as provas objetivas continuam).
- **A opção rejeitada custaria:** código de chat triplicado (SDKs) ou ficar preso a um fornecedor (só Gemini).

## Consequências

Recursos que exigem schema na resposta (`response_format`) precisam ser testados em cada provedor antes de virar
padrão. Revisitar se um TTS local (ex.: Piper) entrar no modo `ollama`.
