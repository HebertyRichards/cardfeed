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
- **Speech:** replaced by the amendment below: voice has its own `TTS_PROVIDER`, apart from the text provider.
- Keys stay on the server. The client never sends a provider URL or model.

## Rejected alternatives

- **One hard-wired provider.** Less code. But it locks the app in, and there is no local development without
  paying.
- **Multi-provider router with automatic fallback.** More resilient. But more code and cost to reason about for an
  MVP.

## Consequences

- TTS and STT need one implementation per provider, and behavior differs slightly between providers.
- Switching provider is a config change, not a code change.

## Amendment (voice through Amazon Polly, apart from the text model)

Accepted 2026-12-02.

The Decision tied speech to `AI_PROVIDER`: each text provider would bring its own TTS, and Ollama mode had no
voice. Text is cheap and voice is the expensive part, so the two are better chosen apart. The app speaks two
things: catalog audio of official deck cards, once for everyone (BR-007), and dynamic audio of a tutor reply,
within the quota (BR-008). The first phase runs only on the owner's machine.

- **Provider:** `TTS_PROVIDER` picks `polly` or `none`, apart from `AI_PROVIDER`. Polly uses neural voices, one
  per language (`ai_audio/speech.py`), MP3 out, behind a circuit breaker; the IAM key may only call
  `polly:SynthesizeSpeech`.
- **Length:** one dynamic audio speaks at most 300 characters. A longer tutor reply is summarized by the cheaper
  text model first; if that fails it is cut at a sentence or a word.
- **Once:** each audio records what it speaks (`audio_assets.source`), so a card or a tutor reply is generated and
  charged once.
- **Speech to text:** not built; no feature uses it yet.
- **Storage in dev:** SeaweedFS, recorded as an amendment of ADR 0014.

The Consequences line "TTS and STT need one implementation per provider" no longer holds: voice has one
implementation per `TTS_PROVIDER`, whatever the text provider, and STT has none.

Rejected alternatives:

- **Gemini TTS.** More natural voices, priced per audio token. But one more Google key and a less predictable cost
  per character.
- **Voice from the text provider (the Decision as first written).** One key fewer. But Groq's voice covers few
  languages and Ollama has none.
- **Speaking the whole reply.** No summary call. But about 2.4 times the cost per audio.

Consequences:

- Text and voice bills come from two vendors; the admin console shows text cost, voice cost is per character in
  the AWS bill.
- Ollama mode can have voice now.
- A language without a voice in `VOICES` gets no audio until one is added.
