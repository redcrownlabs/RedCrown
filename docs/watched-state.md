# Watched state and new episodes

Date: 2026-08-15
Status: Accepted

## Requirement

Users must be able to mark a movie, one selected series episode, or every
regular episode through the selected episode as watched, including content
they watched outside RedCrown. Continue Watching must offer the first
watchable regular episode after the latest watched point. Repeated
visible buttons are avoided: media cards expose the same actions through one
custom context menu on Home, catalog pages, title artwork, and My Library.

## Decision

Movie watched state is stored directly against the canonical catalog identity.
For a series, each mutation targets exactly the episode selected in the detail
view. The library summary retains every exact episode identity and also projects
the highest watched season/episode as the continuation frontier. Home compares
that frontier with a freshly loaded episode list and adds the first newer,
watchable episode to Continue Watching. Older holes remain visible as unwatched
history but never move continuation backwards.

Watched history and continuation intent are separate durable concepts. Imported
history is retained but does not automatically populate Continue Watching.
Explicitly marking an episode, marking through an episode, or restoring a
suppressed series records current continuation intent. This avoids guessing
that every old half-watched imported series is still being followed.

The Continue Watching card keeps the current catalog metadata when available,
falls back to metadata imported from Popcorn Time, and opens the exact newer
episode instead of resetting selection to the first episode.

Opening a series detail page without an explicit episode selects the first
playable regular episode after the watched frontier and opens that episode's
season. An explicit episode from Continue Watching or playback navigation
remains authoritative. When the user is caught up, the latest playable regular
episode stays selected instead of jumping back to season one. This opening
selection is a snapshot: changing watched state while the page is open never
unexpectedly moves the active episode.

The card context menu provides a separate title-level series operation. It
loads the current catalog episode snapshot and marks every known regular
episode watched in one transaction. This does not weaken the detail view's
single-selected-episode contract.

The detail view also provides an atomic `Mark through here watched` operation.
It submits the complete current regular-episode snapshot and selected identity;
the backend validates both, marks only the ordered prefix in one transaction,
and preserves any later episode that was already watched.

Removing a series from Continue Watching stores a dedicated suppression flag.
It never changes watched episodes or favorites. The same context menu can
restore a suppressed series, and explicitly marking an episode watched also
restores it as evidence of renewed engagement.

`Hide watched movies` is a global discovery preference and defaults to on,
including for settings files created before the preference existed. Home and
every loaded catalog page filter against the same canonical watched-movie set.
Disabling it restores those cards immediately without changing library state or
requesting different data from catalog providers. Series and anime are not
removed by this movie-level preference.

## Invariants

- Watched updates are committed in one SQLite transaction.
- A series watched mutation changes exactly one selected episode.
- A title-level series action marks only the regular episodes present in its
  freshly loaded catalog snapshot.
- Marking through an episode validates the selected identity against the same
  current snapshot and never clears later watched history.
- Unwatching an episode never clears watched state from sibling episodes.
- Marking a title watched never clears favorites or imported history.
- Repeating the same update is idempotent and does not duplicate episodes.
- New catalog episodes do not rewrite or invalidate earlier watched records.
- Exact episode identities remain authoritative for watched styling and undo.
- Continue Watching advances from the highest watched regular episode and never
  jumps back to an older gap.
- A newly opened series detail view uses the same watched frontier and opens the
  season containing the selected next episode.
- Explicit episode navigation takes precedence over automatic detail selection.
- Watched history alone does not imply active continuation intent.
- Continue Watching suppression is durable and independent of watched state.
- Hiding watched movies is presentation-only and never deletes catalog or
  library records.
- Season zero specials do not advance the regular-series watched frontier.
- Only a regular episode after the watched frontier with at least one playable
  torrent enters Continue Watching.
- Missing display metadata is not fabricated. A history-only series appears
  after catalog metadata or imported metadata can identify it to the user.

## Tradeoffs

An older unmarked episode remains unwatched even when a higher episode is
marked, but it no longer pulls Continue Watching backwards. This preserves
exact history while matching the user's expected viewing direction.

Existing imported histories intentionally start without continuation intent
after the schema migration. The user can establish that intent by marking the
current episode or using `Mark through here watched`; no watched records are
deleted or rewritten.

Automatic preloading is deferred. It changes cache ownership, bandwidth use,
and user controls, so it requires a separate design rather than being coupled
to watched-state detection.

The context menu uses the browser popover top layer with native light-dismiss
and Escape behavior. Its actions remain ordinary buttons instead of claiming
the stricter ARIA menu keyboard contract.
