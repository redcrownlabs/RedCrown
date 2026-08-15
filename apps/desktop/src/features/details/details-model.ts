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

/**
 * Selects the episode that should be focused when a series detail page opens.
 * An explicit navigation target wins. Otherwise selection advances beyond the
 * watched frontier; a caught-up series remains focused on its latest episode.
 */
export function selectInitialEpisode(
  episodes: MediaEpisode[],
  requested?: LibraryEpisode,
  watchedFrontier?: LibraryEpisode,
) {
  const exact = requested
    ? episodes.find((episode) =>
        episode.season === requested.season
        && episode.episode === requested.episode)
    : undefined;
  if (exact) return exact;

  const playableRegularEpisodes = episodes
    .filter((episode) =>
      episode.season > 0
      && episode.episode > 0
      && episode.torrents.length > 0)
    .sort(compareEpisodes);
  if (watchedFrontier) {
    const next = playableRegularEpisodes.find((episode) =>
      compareEpisodes(episode, watchedFrontier) > 0,
    );
    return next ?? playableRegularEpisodes.at(-1) ?? orderedEpisodes(episodes)[0];
  }

  return playableRegularEpisodes[0] ?? orderedEpisodes(episodes)[0];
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

function orderedEpisodes(episodes: MediaEpisode[]) {
  return [...episodes].sort(compareEpisodes);
}

function compareEpisodes(
  left: Pick<MediaEpisode | LibraryEpisode, "season" | "episode">,
  right: Pick<MediaEpisode | LibraryEpisode, "season" | "episode">,
) {
  return left.season - right.season || left.episode - right.episode;
}
