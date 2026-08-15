import { useState } from "react";
import { cachedImageUrl } from "../image-cache";

export function PosterImage({
  src,
  fallback,
  loading,
  fetchPriority = "auto",
}: {
  src?: string;
  fallback: string;
  loading: "eager" | "lazy";
  fetchPriority?: "high" | "low" | "auto";
}) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const [cacheBypassSrc, setCacheBypassSrc] = useState<string>();
  if (!src || failedSrc === src) {
    return <span className="poster-fallback" aria-hidden="true">{fallback}</span>;
  }
  const resolvedSrc = cacheBypassSrc === src ? src : cachedImageUrl(src);
  return (
    <img
      src={resolvedSrc}
      alt=""
      width="360"
      height="540"
      loading={loading}
      fetchPriority={fetchPriority}
      decoding="async"
      onError={() => {
        if (resolvedSrc !== src) setCacheBypassSrc(src);
        else setFailedSrc(src);
      }}
    />
  );
}
