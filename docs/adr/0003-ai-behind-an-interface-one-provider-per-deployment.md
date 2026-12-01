---
status: accepted
date: 2026-11-30
---

# ADR 0003: AI behind an interface, one provider per deployment

## Context

The app needs chat, text-to-speech and speech-to-text. The owner wants to use Groq, Google Gemini or local models
through Ollama. Ollama only does text, not speech.

## Decision

`AI_PROVIDER` picks `groq`, `google` or `ollama`, one per deployment.

- **Text:** one OpenAI-compatible client (`ChatModel` in `modules/ai_audio/`). URL, model and key come from env,
  with no defaults in code. Timeout, at most 2 retries with backoff, and a circuit breaker.
- **Speech:** `TTSProvider` and `STTProvider` interfaces, one implementation per provider.
- **`ollama` mode:** no TTS, so dynamic audio is off and the app runs on catalog audio only.
- Keys stay on the server. The client never sends a provider URL or model.

## Alternatives

- **One hard-wired provider:** less code, but lock-in and no local development without paying.
- **Multi-provider router with automatic fallback:** more resilient, but more code and cost to reason about for
  an MVP.

## Consequences

- TTS and STT need one implementation per provider, and behavior differs slightly between providers.
- Switching provider is a config change, not a code change.
