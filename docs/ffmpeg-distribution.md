# FFmpeg distribution and media compatibility

Date: 2026-07-17

## Requirement

Torrent media commonly contains E-AC-3, AC-3, DTS, and multiple audio or
subtitle tracks. Chromium cannot provide reliable native selection and decoding
for that set. RedCrown therefore owns a media-compatibility boundary instead of
silently playing video without audio or depending on software installed on the
user's machine.

## Pinned toolchain

Development uses the BtbN FFmpeg master shared LGPL build identified by
`ffmpeg-N-126168-gb16b5f2a01-win64-lgpl-shared`, from the immutable upstream
release `autobuild-2026-08-15-13-02`. `scripts/ensure-ffmpeg.ps1` downloads the
project-controlled mirror and verifies SHA-256
`ed07727cb878b4f161bf9605dbf080a837dd26cdc463ca2223e0792372331480`
before extraction. That digest matches BtbN's named upstream checksum
manifest. A checksum mismatch is fatal; mutable or unverified media
executables must never run.

This exact build contains FFmpeg commit `2a072b4961`, which corrects Vulkan
encode synchronization when filtered source frames cross GPU queues. The
requirement is intentional: RedCrown's HDR path uses libplacebo on a Vulkan
filter queue followed by Vulkan Video H.264 encoding. Builds before that fix
can produce intermittent corrupt output even though the resulting H.264
bitstream remains structurally decodable. A release must not replace this
toolchain with an older stable-branch build unless it contains an equivalent
backport and passes the long-duration HDR qualification.

Using a pinned master build instead of the older 8.1 stable branch is an
explicit tradeoff: at the time of this release, the stable branch does not
contain the required synchronization fix. Exact revision and checksum pinning,
the existing focused media integration test, and the long-duration HDR
qualification bound that risk until the fix is available in a stable release.

Downloaded tools live under the ignored `.redcrown/tools` development folder.
A packaged build must place the complete shared-build directory in its
resources and pass the bundled `ffmpeg.exe` and `ffprobe.exe` paths to the Rust
backend. Falling back to `PATH` is prohibited because it would make codec
behavior machine-dependent.

## Licensing invariant

The selected build is marked LGPL and shared. Distribution must include the
corresponding FFmpeg notices, build configuration, and corresponding source as
required by the FFmpeg legal checklist. RedCrown's future installer work is not
complete until those materials are present and the packaged executable paths
are integration-tested.

## Media invariant

FFprobe is the source of truth for track indexes, codecs, language tags,
titles, dispositions, and duration. The renderer never infers tracks from a
filename. FFmpeg receives only indexes that were returned by that manifest.
Audio selected by the user is converted to AAC while compatible H.264 video is
stream-copied, avoiding needless video quality loss and CPU cost. HEVC is
decoded and converted to H.264 by the packaged media bridge so playback does
not depend on optional Windows codecs. PQ and HLG sources use the
capability-qualified libplacebo and Vulkan Video path when available, with the
deterministic CPU OpenH264 tone-map path retained as fallback. Subtitle tracks
are converted to WebVTT for Chromium's native text-track interface. Both
playback and subtitle inputs are rate-limited so track handling does not
eagerly consume the complete torrent.
