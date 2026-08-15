import { describe, expect, it } from "vitest";

import type { MediaEpisode, TorrentOption } from "../../shared/contract.generated";
import {
  availableQualities,
  qualityKey,
  resolveQuality,
  selectInitialEpisode,
  torrentsForQuality,
} from "./details-model";

const torrent = (quality: string, source = quality): TorrentOption => ({
  quality,
  source,
});

const episode = (season: number, number: number, watchable = true): MediaEpisode => ({
  season,
  episode: number,
  title: `S${season}E${number}`,
  synopsis: "",
  torrents: watchable ? [torrent("1080p")] : [],
});

describe("details selection", () => {
  it("restores the exact requested episode even when another episode sorts first", () => {
    expect(selectInitialEpisode(
      [episode(1, 1), episode(2, 3), episode(1, 2)],
      { season: 2, episode: 3 },
      { season: 1, episode: 1 },
    )).toMatchObject({ season: 2, episode: 3 });
  });

  it("falls back to the first watchable episode when the requested episode disappeared", () => {
    expect(selectInitialEpisode(
      [episode(1, 1, false), episode(1, 2)],
      { season: 4, episode: 1 },
    )).toMatchObject({ season: 1, episode: 2 });
  });

  it("selects the first playable episode after the watched frontier", () => {
    expect(selectInitialEpisode(
      [episode(2, 2), episode(1, 3), episode(2, 1), episode(1, 2)],
      undefined,
      { season: 1, episode: 3 },
    )).toMatchObject({ season: 2, episode: 1 });
  });

  it("skips unavailable episodes when advancing to the next season", () => {
    expect(selectInitialEpisode(
      [episode(1, 1), episode(2, 1, false), episode(2, 2)],
      undefined,
      { season: 1, episode: 1 },
    )).toMatchObject({ season: 2, episode: 2 });
  });

  it("keeps a caught-up series focused on its latest playable episode", () => {
    expect(selectInitialEpisode(
      [episode(1, 1), episode(2, 1), episode(1, 2)],
      undefined,
      { season: 2, episode: 1 },
    )).toMatchObject({ season: 2, episode: 1 });
  });
});

describe("quality selection", () => {
  it("exposes only qualities present in the current source set", () => {
    expect(availableQualities([
      torrent("720p", "a"),
      torrent("1080p", "b"),
      torrent("1080P WEB", "c"),
    ])).toEqual([
      { key: "1080p", label: "1080p" },
      { key: "720p", label: "720p" },
    ]);
  });

  it("uses a present requested quality before the preference", () => {
    const qualities = availableQualities([torrent("2160p"), torrent("1080p")]);

    expect(resolveQuality(qualities, "2160p", "1080p")).toBe("1080p");
  });

  it("uses a present preference and otherwise falls back to the best present quality", () => {
    const qualities = availableQualities([torrent("1080p"), torrent("480p")]);

    expect(resolveQuality(qualities, "1080p")).toBe("1080p");
    expect(resolveQuality(qualities, "720p")).toBe("1080p");
  });

  it("normalizes common 4K labels and filters the source rows", () => {
    const sources = [torrent("4K"), torrent("1080p")];

    expect(qualityKey("UHD 4K")).toBe("2160p");
    expect(torrentsForQuality(sources, "2160p")).toEqual([sources[0]]);
  });
});
