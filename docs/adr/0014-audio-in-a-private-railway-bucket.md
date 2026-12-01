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

- **Cloudflare R2:** same price per GB, free egress, 10 GB free and a CDN in front; one more vendor and
  account. Same S3 API, so switching is a settings change plus copying the files.
- **Amazon S3:** the reference API, but internet egress is paid per GB.
- **Proxying the bytes through the API:** hides the bucket host, but every play becomes paid service egress and
  ties up the API.

## Consequences

- Bucket egress and S3 operations are free on Railway; uploads from the API count as service egress (small:
  audio is generated once).
- Railway buckets are not on the private network, so the API reaches them over the public endpoint with keys.
- The web's CSP needs the bucket host in `media-src` before the player uses these URLs.
- A presigned URL can be shared for up to an hour; acceptable for catalog audio, and dynamic audio ids are only
  given to their owner.
