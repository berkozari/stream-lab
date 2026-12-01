# StreamLab — Current Prisma entity relationships

Source: `apps/api/prisma/schema.prisma` at the STREAM-010.6 documentation checkpoint. Prisma schema and migrations belong to the API; worker has a separately generated Prisma client.

```mermaid
erDiagram
  User ||--o{ AuthSession : has
  User ||--o{ Video : owns
  User ||--o{ WatchProgress : tracks
  User o|--o{ PlaybackAnalyticsSession : views
  AuthSession ||--o{ ConsumedRefreshToken : consumes
  Video ||--o{ VideoUpload : uploads
  Video ||--o{ MediaAsset : assets
  Video ||--o{ VideoRendition : renditions
  Video ||--o{ VideoTranscodeOutbox : dispatches
  Video ||--o{ WatchProgress : watched
  Video ||--o{ PlaybackAnalyticsSession : analytics
  Video ||--o| VideoAnalyticsArchive : archive
  Video ||--o{ VideoCategory : categories
  Category ||--o{ VideoCategory : videos

  User {
    uuid id PK
    string email UK
    enum role
  }
  AuthSession {
    uuid id PK
    uuid userId FK
    string refreshTokenHash UK
  }
  ConsumedRefreshToken {
    string tokenHash PK
    uuid sessionId FK
  }
  Video {
    uuid id PK
    uuid ownerId FK
    enum status
    enum visibility
    int processingVersion
  }
  VideoUpload {
    uuid id PK
    uuid videoId FK
    enum status
    enum uploadMode
  }
  MediaAsset {
    uuid id PK
    uuid videoId FK
    enum kind
    string storageKey UK
  }
  VideoRendition {
    uuid id PK
    uuid videoId FK
    string playlistKey UK
  }
  VideoTranscodeOutbox {
    uuid id PK
    uuid videoId FK
    string jobId UK
    enum status
  }
  Category {
    uuid id PK
    string slug UK
  }
  VideoCategory {
    uuid videoId PK,FK
    uuid categoryId PK,FK
  }
  WatchProgress {
    uuid userId PK,FK
    uuid videoId PK,FK
  }
  PlaybackAnalyticsSession {
    uuid id PK
    uuid videoId FK
    uuid viewerId FK
  }
  VideoAnalyticsArchive {
    uuid videoId PK,FK
    bigint qualifiedViews
    bigint watchSeconds
    bigint completedViews
  }
```

## Important semantics

- `Video.status` has `DRAFT`, `UPLOADING`, `UPLOADED`, `QUEUED`, `PROCESSING`, `READY`, `FAILED` and `DELETING`. Upload completion can be followed immediately by `QUEUED`; tests must not assume `UPLOADED` persists.
- `VideoTranscodeOutbox` uses unique `(videoId, processingVersion)` and `jobId` to bridge the PostgreSQL commit/Redis enqueue gap. Child rows must be accounted for during test-only video deletion.
- `VideoCategory` is a join entity with a composite primary key; `WatchProgress` also has a composite primary key.
- `PlaybackAnalyticsSession` raw rows and `VideoAnalyticsArchive` aggregate totals are distinct. Automatic retention writes are **not** implicitly permitted.
- Some relations restrict parent deletion; do not treat this diagram as permission to cascade-delete test or production data. Only use the scoped cleanup and restore tools documented in the relevant milestones.

See [database recovery](../stream-010.4-database-backup-restore.md) and the actual Prisma schema for authoritative field constraints and `onDelete` policies.
