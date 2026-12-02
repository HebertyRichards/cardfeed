---
status: accepted
date: 2026-12-01
---

# ADR 0014: Audio in a private Railway bucket, played through presigned URLs

## Context

Catalog audio (BR-007) is generated once per card and played by every learner; dynamic audio (BR-008) belongs to
one learner. Both need object storage. The API runs on Railway (ADR 0006), and the API must never fetch or
return a URL sent by the client.

## Decision

- **Storage:** a Railway bucket, reached through the S3 API with `boto3` (`app/core/storage.py`). Settings
  `S3_BUCKET`, `S3_ENDPOINT_URL`, `S3_REGION`, `S3_ADDRESSING_STYLE`, `S3_ACCESS_KEY_ID`,
  `S3_SECRET_ACCESS_KEY`; empty means audio is off.
- **Records:** every file is a row in `audio_assets` (module `ai_audio`): catalog audio has no owner, dynamic
  audio has the user as owner. The server builds the key (`catalog/{id}.mp3`, `users/{user}/{id}.mp3`); cards
  keep `audio_asset_id` and `example_audio_asset_id` as plain ids.
- **Playback:** the bucket is private. `GET /audio/{audio_asset_id}` checks the session and the owner, then
  returns a presigned GET URL valid for 1 hour; the browser downloads straight from the bucket.

## Alternatives

- **Cloudflare R2.** Same price per GB, free egress, 10 GB free and a CDN in front. But it is one more vendor and
  account. Switch if egress or CDN needs grow: it has the same S3 API, so switching is a settings change plus
  copying the files.

## Rejected alternatives

- **Amazon S3.** The reference API. But internet egress is paid per GB.
- **Proxying the bytes through the API.** Hides the bucket host. But every play becomes paid service egress and
  ties up the API.

## Consequences

- Bucket egress and S3 operations are free on Railway; uploads from the API count as service egress (small:
  audio is generated once).
- Railway buckets are not on the private network, so the API reaches them over the public endpoint with keys.
- The web's CSP allows `https:` in `media-src`, which covers the bucket host.
- A presigned URL can be shared for up to an hour; acceptable for catalog audio, and dynamic audio ids are only
  given to their owner.

## Amendment (SeaweedFS for audio storage in dev)

Accepted 2026-12-02, with the voice amendment of ADR 0003. In dev, audio goes to SeaweedFS in `compose.yaml`, an
S3-compatible server; production keeps the private bucket above. The code is the same, only the `S3_*` settings
change.

Rejected alternative:

- **MinIO for local storage.** The usual choice. But its community images stopped being published.

Consequences:

- The local SeaweedFS runs without auth, so it binds to `127.0.0.1` only.
- The web's CSP must allow its origin in `media-src` in dev.
