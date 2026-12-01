# HLS playback

After worker transcoding, the application exposes authorized HLS manifests, rendition variants and segments. The React player uses hls.js where needed, supports quality selection, loading/buffering/error states and watch progress. Playback analytics and watch-progress history are separate concerns.

- API playback routes verify viewer permissions and media availability.
- Master and variant manifests, segment URLs and signature handling must work from the **browser-reachable** S3 endpoint, not only an internal Docker hostname.
- Tests cover authorization, signed delivery, playlist references, browser playback and quality behavior.

See [current architecture](../architecture/current-system.md) and [E2E guide](../operations/e2e-testing.md). Browser success on localhost does not establish public CDN, DRM or TLS deployment readiness.
