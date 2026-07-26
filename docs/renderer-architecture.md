# Renderer architecture

Date: 2026-07-18
Status: Accepted

## Requirement

The desktop renderer must remain easy to extend as individual product areas grow.
The previous renderer placed navigation, every screen, shared controls, and
feature-specific helpers in one root-level `App.tsx`, which obscured ownership
and made unrelated UI changes collide.

## Decision

Renderer source is organized by responsibility:

- `app/` owns application composition, navigation, and cross-feature state.
- `features/<name>/` owns a user-facing area, its components, pure models, and
  colocated tests.
- `shared/` owns generated renderer contracts, the typed IPC entry point, and
  UI primitives used by multiple features.
- Root-level files are limited to renderer bootstrapping, ambient declarations,
  and the global stylesheet.

Imports use concrete module paths instead of feature or UI barrel files. This
keeps the dependency graph statically analyzable and makes component ownership
visible at each call site.

## Invariants

- Feature modules do not import from `app/`.
- Shared modules contain no feature-specific behavior.
- Pure behavior is kept outside components and tested beside the owning feature.
- `App` coordinates screens but does not implement their presentation.
- Generated IPC projections remain the single renderer contract boundary.

## Tradeoff

The global stylesheet remains a single file because the renderer currently has
one theme and its selectors already form a coherent design layer. Splitting it
mechanically would add import ordering concerns without establishing meaningful
style ownership. It should be split only when feature-level style isolation or
CSS modules are adopted deliberately.

## Electron titlebar interaction

The player keeps the frameless window titlebar as a transparent draggable layer
so the window controls and window dragging remain available. Electron handles
`-webkit-app-region: drag` outside normal pointer-event hit testing, so
`pointer-events: none` alone does not make controls underneath that layer
interactive. Player controls occupying the titlebar height must therefore sit
above the titlebar stacking level and declare `-webkit-app-region: no-drag` on
the actual button. Button children do not receive pointer events; the complete
visual hitbox belongs to the native button element.

The normal application header follows the same hitbox rule: its full background
is draggable and only actual interactive controls opt out. Navigation and action
containers remain draggable between their buttons. Marking a whole container as
`no-drag` creates invisible dead zones and must be avoided.

## Playback selection state

The selected episode and torrent source form one playback context owned by
`App`. Entering playback snapshots both values, and returning to details restores
that exact context. The details feature remains responsible for deriving the
visible selection and falls back only when a previously selected episode or
source is no longer returned by the catalog.

Quality preference never manufactures availability. Settings store a preferred
resolution, while details derives its quality controls exclusively from the
current movie or episode sources. A missing preference falls back to the best
present resolution. This keeps the durable preference useful without implying
that every title offers every quality.

## Catalog drill-down state

Opening a title is a temporary drill-down from the catalog, not a new catalog
session. `App` therefore owns the active feature-level `CatalogSession`, while
`CatalogView` owns transient request coordination. The session retains category,
search text, sort, genre, loaded pages, paging state, and scroll position. Back
from details restores that exact snapshot without re-requesting page one.

Choosing another primary category starts a fresh session for that category.
This distinction prevents stale cross-category filters while preserving the
user's place during title inspection. The state is intentionally in memory: it
belongs to the current navigation session and is not a durable user preference.
