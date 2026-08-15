export function cachedImageUrl(source?: string) {
  if (!source || typeof window === "undefined" || !window.redcrown?.imageCache?.enabled) {
    return source;
  }
  try {
    const normalized = new URL(source);
    if (normalized.protocol !== "https:" || normalized.username || normalized.password) return source;
    normalized.hash = "";
    const encoded = btoa(normalized.href)
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replace(/=+$/u, "");
    return `redcrown-image://cache/${encoded}`;
  } catch {
    return source;
  }
}
