# Startup transition

Date: 2026-08-15
Status: Accepted

## Requirement

Startup must feel like a short RedCrown introduction, not a loading screen.
Fixture or catalog media must never flash before the initial catalog state is
coherent.

## Decision

The renderer keeps a dedicated full-window RedCrown stage visible while
bootstrap, library state, and the first real home request are resolving. The
stage uses the existing vector mark and ambient CSS motion without progress,
spinner, status copy, or catalog artwork. Once initialization succeeds, a
single exit transition reveals the assembled application.

The title bar remains draggable and its window controls remain usable during
startup. Initialization errors replace the silent stage with an accessible
error message and keep the stage open instead of revealing partial content.
Reduced-motion preference disables ambient movement and makes the exit nearly
instant.

## Invariants

- Fixture media is never presented as live catalog content during startup.
- The home surface is revealed only after the first catalog request completes.
- Missing catalog configuration transitions directly to Settings.
- Startup errors remain readable and do not trap native window controls.
- The transition contains no synthetic progress or arbitrary loading claim.
