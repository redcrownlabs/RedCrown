import { createHash } from "node:crypto";
import { mkdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import { isIP } from "node:net";
import { join } from "node:path";

const MANIFEST_VERSION = 1;
const MANIFEST_FILE = "manifest.json";
const MAX_REDIRECTS = 5;
const KEY_PATTERN = /^[a-f0-9]{64}$/u;
const COMPRESSED_IMAGE_TYPES = new Set([
  "image/avif",
  "image/gif",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const DEFAULT_IMAGE_CACHE_POLICY = Object.freeze({
  maxEntries: 100,
  maxBytes: 256 * 1024 * 1024,
  maxImageBytes: 16 * 1024 * 1024,
  maxAgeMs: 30 * 24 * 60 * 60 * 1000,
});

export class ImageCache {
  constructor({ directory, fetchImage, policy = {}, now = Date.now }) {
    this.directory = directory;
    this.fetchImage = fetchImage;
    this.policy = { ...DEFAULT_IMAGE_CACHE_POLICY, ...policy };
    this.now = now;
    this.entries = new Map();
    this.inflight = new Map();
    this.initialization = undefined;
    this.manifestDirty = false;
    this.manifestWrite = undefined;
  }

  async initialize() {
    this.initialization ??= this.loadManifest();
    await this.initialization;
  }

  async get(source) {
    await this.initialize();
    const normalized = normalizeSourceUrl(source);
    const key = imageKey(normalized);
    const cached = await this.readCached(key);
    if (cached) {
      this.touch(cached.entry);
      if (this.now() - cached.entry.storedAtMs > this.policy.maxAgeMs) {
        void this.refresh(key, normalized).catch(() => undefined);
      }
      return { bytes: cached.bytes, contentType: cached.entry.contentType };
    }
    return this.refresh(key, normalized);
  }

  async flush() {
    await this.initialize();
    this.scheduleManifestWrite();
    await this.manifestWrite;
  }

  async loadManifest() {
    await mkdir(this.directory, { recursive: true });
    let parsed;
    try {
      parsed = JSON.parse(await readFile(join(this.directory, MANIFEST_FILE), "utf8"));
    } catch (error) {
      if (error?.code !== "ENOENT" && !(error instanceof SyntaxError)) throw error;
      parsed = { version: MANIFEST_VERSION, entries: [] };
    }
    if (parsed?.version !== MANIFEST_VERSION || !Array.isArray(parsed.entries)) return;
    for (const entry of parsed.entries) {
      if (!validEntry(entry)) continue;
      try {
        const details = await stat(this.filePath(entry.key));
        if (details.isFile() && details.size === entry.size) this.entries.set(entry.key, entry);
      } catch (error) {
        if (error?.code !== "ENOENT") throw error;
      }
    }
    await this.evictOverflow();
  }

  async readCached(key) {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    try {
      return { entry, bytes: await readFile(this.filePath(key)) };
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
      this.entries.delete(key);
      this.scheduleManifestWrite();
      return undefined;
    }
  }

  refresh(key, source) {
    const existing = this.inflight.get(key);
    if (existing) return existing;
    const operation = this.download(key, source).finally(() => this.inflight.delete(key));
    this.inflight.set(key, operation);
    return operation;
  }

  async download(key, source) {
    const response = await fetchValidatedImage(this.fetchImage, source);
    if (!response.ok) throw new Error(`Image request failed with HTTP ${response.status}`);
    const contentType = response.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase();
    if (!contentType || !COMPRESSED_IMAGE_TYPES.has(contentType)) {
      throw new Error("Image response did not use a supported compressed raster format");
    }
    const declaredLength = Number(response.headers.get("content-length"));
    if (Number.isFinite(declaredLength) && declaredLength > this.policy.maxImageBytes) {
      throw new Error("Image response exceeds the per-file cache limit");
    }
    const bytes = await readBoundedBody(response, this.policy.maxImageBytes);
    if (bytes.byteLength > this.policy.maxBytes) return { bytes, contentType };

    const temporary = join(this.directory, `${key}.${process.pid}.tmp`);
    await writeFile(temporary, bytes);
    await rename(temporary, this.filePath(key));
    this.entries.set(key, {
      key,
      contentType,
      size: bytes.byteLength,
      hits: 1,
      lastAccessMs: this.now(),
      storedAtMs: this.now(),
    });
    await this.evictOverflow();
    this.scheduleManifestWrite();
    return { bytes, contentType };
  }

  touch(entry) {
    entry.hits = Math.min(entry.hits + 1, Number.MAX_SAFE_INTEGER);
    entry.lastAccessMs = this.now();
    this.scheduleManifestWrite();
  }

  async evictOverflow() {
    let totalBytes = [...this.entries.values()].reduce((total, entry) => total + entry.size, 0);
    let changed = false;
    while (this.entries.size > this.policy.maxEntries || totalBytes > this.policy.maxBytes) {
      const victim = [...this.entries.values()].sort(compareEvictionPriority)[0];
      if (!victim) break;
      this.entries.delete(victim.key);
      totalBytes -= victim.size;
      changed = true;
      await unlink(this.filePath(victim.key)).catch((error) => {
        if (error?.code !== "ENOENT") throw error;
      });
    }
    if (changed) this.scheduleManifestWrite();
  }

  scheduleManifestWrite() {
    this.manifestDirty = true;
    if (this.manifestWrite) return;
    this.manifestWrite = Promise.resolve()
      .then(async () => {
        while (this.manifestDirty) {
          this.manifestDirty = false;
          const manifest = JSON.stringify({
            version: MANIFEST_VERSION,
            entries: [...this.entries.values()],
          });
          const temporary = join(this.directory, `${MANIFEST_FILE}.tmp`);
          await writeFile(temporary, manifest, "utf8");
          await rename(temporary, join(this.directory, MANIFEST_FILE));
        }
      })
      .finally(() => {
        this.manifestWrite = undefined;
        if (this.manifestDirty) this.scheduleManifestWrite();
      });
  }

  filePath(key) {
    if (!KEY_PATTERN.test(key)) throw new Error("Invalid image cache key");
    return join(this.directory, `${key}.bin`);
  }
}

/**
 * Fetches an image while validating every redirect target before it is
 * requested. Automatic redirect following would allow a public catalog image
 * URL to bypass the cache's explicit local/private-address policy.
 */
export async function fetchValidatedImage(fetchImage, source) {
  let current = normalizeSourceUrl(source);
  for (let redirects = 0; ; redirects += 1) {
    const response = await fetchImage(current, {
      cache: "default",
      credentials: "omit",
      redirect: "manual",
    });
    if (![301, 302, 303, 307, 308].includes(response.status)) return response;
    if (redirects >= MAX_REDIRECTS) throw new Error("Image request exceeded the redirect limit");
    const location = response.headers.get("location");
    if (!location) throw new Error("Image redirect did not include a destination");
    current = normalizeSourceUrl(new URL(location, current).href);
  }
}

export function decodeCachedImageRequest(requestUrl) {
  const request = new URL(requestUrl);
  if (request.protocol !== "redcrown-image:" || request.hostname !== "cache") {
    throw new Error("Invalid cached image request");
  }
  const encoded = request.pathname.slice(1);
  if (!encoded || encoded.includes("/")) throw new Error("Invalid cached image path");
  return normalizeSourceUrl(Buffer.from(encoded, "base64url").toString("utf8"));
}

function normalizeSourceUrl(source) {
  if (typeof source !== "string" || source.length > 4096) throw new Error("Invalid image URL");
  const url = new URL(source);
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new Error("Cached images require credential-free HTTPS URLs");
  }
  const hostname = url.hostname.toLowerCase();
  if (hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".local")) {
    throw new Error("Local image hosts are not cacheable");
  }
  if (isPrivateAddress(hostname)) throw new Error("Private image addresses are not cacheable");
  url.hash = "";
  return url.href;
}

function isPrivateAddress(hostname) {
  if (isIP(hostname) === 4) {
    const [a, b] = hostname.split(".").map(Number);
    return a === 10
      || a === 127
      || a === 0
      || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168);
  }
  if (isIP(hostname) === 6) {
    const normalized = hostname.toLowerCase();
    return normalized === "::1"
      || normalized === "::"
      || normalized.startsWith("fc")
      || normalized.startsWith("fd")
      || /^fe[89ab]/u.test(normalized);
  }
  return false;
}

async function readBoundedBody(response, maximumBytes) {
  if (!response.body) return new Uint8Array();
  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > maximumBytes) {
      await reader.cancel();
      throw new Error("Image response exceeds the per-file cache limit");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

function imageKey(source) {
  return createHash("sha256").update(source).digest("hex");
}

function validEntry(entry) {
  return entry
    && KEY_PATTERN.test(entry.key)
    && COMPRESSED_IMAGE_TYPES.has(entry.contentType)
    && Number.isSafeInteger(entry.size)
    && entry.size >= 0
    && Number.isSafeInteger(entry.hits)
    && entry.hits >= 1
    && Number.isFinite(entry.lastAccessMs)
    && Number.isFinite(entry.storedAtMs);
}

function compareEvictionPriority(left, right) {
  return left.hits - right.hits || left.lastAccessMs - right.lastAccessMs;
}
