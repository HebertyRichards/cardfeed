---
status: accepted
date: 2026-12-02
---

# ADR 0015: Voice through Amazon Polly, apart from the text model

## Context

ADR 0003 tied speech to `AI_PROVIDER`: each text provider would bring its own TTS, and Ollama mode had no voice.
Text is cheap and voice is the expensive part, so the two are better chosen apart. The app speaks two things:
catalog audio of official deck cards, once for everyone (BR-007), and dynamic audio of a tutor reply, within the
quota (BR-008). The first phase runs only on the owner's machine.

## Decision

- **Provider:** `TTS_PROVIDER` picks `polly` or `none`, apart from `AI_PROVIDER`. Polly uses neural voices,
  one per language (`ai_audio/speech.py`), MP3 out, behind a circuit breaker; the IAM key may only call
  `polly:SynthesizeSpeech`.
- **Length:** one dynamic audio speaks at most 300 characters. A longer tutor reply is summarized by the cheaper
  text model first; if that fails it is cut at a sentence or a word.
- **Once:** each audio records what it speaks (`audio_assets.source`), so a card or a tutor reply is generated
  and charged once.
- **Storage in dev:** SeaweedFS in `compose.yaml`, an S3-compatible server; production keeps the private bucket of
  ADR 0014. The code is the same, only the `S3_*` settings change.
- **Speech to text:** not built; no feature uses it yet.

## Alternatives

- **Gemini TTS:** more natural voices and priced per audio token, but one more Google key and less predictable
  cost per character.
- **Voice from the text provider (ADR 0003 as written):** one key fewer, but Groq's voice covers few languages
  and Ollama has none.
- **MinIO for local storage:** the usual choice, but its community images stopped being published.
- **Speaking the whole reply:** no summary call, but about 2.4 times the cost per audio.

## Consequences

- Text and voice bills come from two vendors; the admin console shows text cost, voice cost is per character in
  the AWS bill.
- Ollama mode can have voice now.
- A language without a voice in `VOICES` gets no audio until one is added.
- The local SeaweedFS runs without auth, so it binds to `127.0.0.1` only; the web's CSP must allow its origin in
  `media-src` in dev.
