import type { AvailableByteRange, MediaTrack } from "../../shared/contract.generated";

export type ProjectedAvailabilityRange = {
  startPercent: number;
  widthPercent: number;
};

export function formatPlaybackTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const totalSeconds = Math.floor(seconds);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const remainingSeconds = totalSeconds % 60;
  return hours > 0
    ? `${hours}:${minutes.toString().padStart(2, "0")}:${remainingSeconds.toString().padStart(2, "0")}`
    : `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
}

export function mediaPercent(value: number, total: number) {
  if (!Number.isFinite(value) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.min(100, Math.max(0, (value / total) * 100));
}

export function projectAvailabilityRanges(
  ranges: AvailableByteRange[],
  totalBytes: number,
): ProjectedAvailabilityRange[] {
  if (!Number.isFinite(totalBytes) || totalBytes <= 0) return [];
  return ranges.flatMap((range) => {
    if (
      !Number.isFinite(range.start)
      || !Number.isFinite(range.end)
      || range.end <= range.start
    ) return [];
    const startPercent = mediaPercent(range.start, totalBytes);
    const endPercent = mediaPercent(range.end, totalBytes);
    return endPercent > startPercent
      ? [{ startPercent, widthPercent: endPercent - startPercent }]
      : [];
  });
}

export function clampedSeekTime(current: number, offset: number, duration: number) {
  if (!Number.isFinite(duration) || duration <= 0) return Math.max(0, current + offset);
  return Math.min(duration, Math.max(0, current + offset));
}

export function playbackStreamUrl(baseUrl: string, audioTrack: number | undefined, start: number) {
  const url = new URL(baseUrl);
  if (audioTrack == null) url.searchParams.delete("audio");
  else url.searchParams.set("audio", String(audioTrack));
  if (Number.isFinite(start) && start > 0) url.searchParams.set("start", start.toFixed(3));
  else url.searchParams.delete("start");
  return url.toString();
}

export function subtitleStreamUrl(baseUrl: string, start: number) {
  const url = new URL(baseUrl);
  if (Number.isFinite(start) && start > 0) url.searchParams.set("start", start.toFixed(3));
  else url.searchParams.delete("start");
  return url.toString();
}

export function trackDisplayLabel(track: MediaTrack, fallback: string) {
  const title = track.title?.trim();
  if (title) return title;
  const language = track.language?.trim();
  return language ? language.toLocaleUpperCase() : fallback;
}

export function trackDisplayDetail(track: MediaTrack) {
  const channelLabel = track.channels === 6
    ? "5.1"
    : track.channels === 2
      ? "Stereo"
      : track.channels === 1
        ? "Mono"
        : track.channels != null
          ? `${track.channels} channels`
          : undefined;
  const codec = {
    ac3: "AC-3",
    eac3: "E-AC-3",
    subrip: "SRT",
  }[track.codec.toLocaleLowerCase()] ?? track.codec.toLocaleUpperCase();
  return [
    track.language?.trim().toLocaleUpperCase(),
    codec,
    channelLabel,
    track.is_default ? "Default" : undefined,
    track.is_forced ? "Forced" : undefined,
  ]
    .filter(Boolean)
    .join(" · ");
}
