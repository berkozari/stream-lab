# Discovery, categories and watch history

Published videos are discoverable through public listing/search/category queries with safe filters and pagination. Creators manage video categories. Authenticated viewers can resume playback through persisted `WatchProgress` and inspect watch history.

The web implementation is feature-based under `apps/web/src/features`; API route, service and repository boundaries are under `apps/api/src`. Search input is sanitized for SQL LIKE wildcard semantics, pagination uses stable ordering, and queries enforce publication and ownership rules. Consult source integration and Playwright tests for exact response structures and role permissions.
