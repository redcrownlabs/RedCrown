import type {
  LibraryEpisode,
  MediaEpisode,
  PreferredQuality,
  TorrentOption,
} from "../../shared/contract.generated";

export type AvailableQuality = {
  key: string;
  label: string;
};

/** Selects the requested episode, then the first watchable regular episode. */
export function selectInitialEpisode(
  episodes: MediaEpisode[],
  requested?: LibraryEpisode,
) {
  const exact = requested
    ? episodes.find((episode) =>
        episode.season === requested.season
        && episode.episode === requested.episode)
    : undefined;
  return exact
    ?? episodes.find((episode) => episode.torrents.length > 0)
    ?? episodes[0];
}

/** Returns only quality groups represented by the current torrent sources. */
export function availableQualities(torrents: TorrentOption[]): AvailableQuality[] {
  const qualities = new Map<string, string>();
  for (const torrent of torrents) {
    const key = qualityKey(torrent.quality);
    if (!qualities.has(key)) {
      qualities.set(
        key,
        qualityRank(key) > 0 ? key : torrent.quality.trim() || "Unknown",
      );
    }
  }
  return [...qualities]
    .map(([key, label]) => ({ key, label }))
    .sort((left, right) =>
      qualityRank(right.key) - qualityRank(left.key)
      || left.label.localeCompare(right.label));
}

/** Resolves an available quality without fabricating absent preference options. */
export function resolveQuality(
  available: AvailableQuality[],
  preferred: PreferredQuality,
  requested?: string,
) {
  const requestedKey = requested ? qualityKey(requested) : undefined;
  if (requestedKey && available.some((quality) => quality.key === requestedKey)) {
    return requestedKey;
  }
  if (preferred !== "auto" && available.some((quality) => quality.key === preferred)) {
    return preferred;
  }
  return available[0]?.key;
}

export function torrentsForQuality(torrents: TorrentOption[], quality?: string) {
  if (!quality) return [];
  return torrents.filter((torrent) => qualityKey(torrent.quality) === quality);
}

export function qualityKey(value: string) {
  const normalized = value.trim().toLocaleLowerCase("en-US");
  if (/(^|\D)4k(\D|$)/.test(normalized)) return "2160p";
  const resolution = normalized.match(/(^|\D)(2160|1080|720|480)(?:p|\D|$)/)?.[2];
  return resolution ? `${resolution}p` : normalized || "unknown";
}

function qualityRank(quality: string) {
  const resolution = quality.match(/^(\d{3,4})p$/)?.[1];
  return resolution ? Number.parseInt(resolution, 10) : 0;
}
