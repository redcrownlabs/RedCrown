# Image cache

Date: 2026-08-15
Status: Accepted

## Requirement

Frequently used posters and backdrops should appear immediately across Home,
catalog, details, and playback without allowing image storage to grow without
bound.

## Decision

Electron owns one persistent disk cache under its private user-data directory.
Renderer image URLs are wrapped in the `redcrown-image` protocol only when the
trusted preload bridge confirms that the app is running inside Electron. Plain
browser development keeps using the original URL.

The cache retains the source's compressed raster bytes instead of decoding and
re-encoding them. Catalog images already arrive as JPEG, PNG, WebP, AVIF, or
GIF. Preserving those bytes avoids quality loss, main-thread work, native image
dependencies, and larger decoded files. SVG and unrecognized content types are
not cached.

The cache keeps at most 100 entries and 256 MiB. Least frequently used entries
are evicted first; least recently used breaks equal-frequency ties. Entries
older than 30 days are served immediately and refreshed in the background.
Individual responses are limited to 16 MiB before allocation completes.

The custom protocol accepts only credential-free HTTPS URLs, removes fragments,
blocks explicit local/private addresses, omits credentials, validates every
redirect destination before requesting it, limits redirects to five hops,
validates response status and content type, and uses atomic file and manifest
replacement. A cache failure falls back through the same validated network
path, so caching is never required for artwork to render and cannot weaken the
source-address policy.

## Invariants

- The cache never exceeds both its entry and byte limits after insertion.
- A cache key is the SHA-256 digest of the normalized source URL.
- Paths are derived only from validated hexadecimal keys.
- Concurrent requests for one source share one network download.
- Every redirect target satisfies the same source-address policy as the first
  request and redirect loops are bounded.
- Frequently used entries survive less-used entries; recency resolves ties.
- Cached responses are served with `nosniff` and are not duplicated in the
  custom protocol's HTTP cache.
- Renderer code receives no filesystem paths or image bytes through IPC.
- Cache corruption or unavailability cannot prevent direct image loading.

## Tradeoffs

The cache does not resize oversized source dimensions. Doing that correctly
would require a separately maintained image-processing pipeline and quality
policy. The current bounded compressed-byte cache improves repeat rendering
without introducing decode cost or visible quality changes.
