# StreamLab portfolio screenshot checklist

Screenshots have **not** been collected by this documentation milestone. Capture them manually from an approved localhost demo with synthetic data; review each image before committing.

| Suggested filename         | Capture                                | Privacy / quality check                              |
| -------------------------- | -------------------------------------- | ---------------------------------------------------- |
| `01-discovery.png`         | Public video grid and category search  | Synthetic titles/posters; no personal data           |
| `02-video-player.png`      | READY video with HLS playback UI       | Licensed or self-created media; no signed media URLs |
| `03-creator-dashboard.png` | Creator upload/status and KPI overview | Synthetic account and metrics                        |
| `04-upload.png`            | Browser direct S3 upload/resume        | No tokens, presigned URLs or identifiable files      |
| `05-watch-history.png`     | Continue watching / history            | Only generated demo viewing data                     |

Prefer consistent viewport dimensions (for example 1440×900), keep the user interface readable, and avoid displaying browser developer tools or full request headers. If an image contains private data, sanitize it **before** adding it to the repository. Do not imply these assets exist until they have actually been captured.
