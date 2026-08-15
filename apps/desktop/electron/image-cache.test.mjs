import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ImageCache,
  decodeCachedImageRequest,
  fetchValidatedImage,
} from "./image-cache.mjs";

const directories = [];

afterEach(async () => {
  await Promise.all(directories.splice(0).map((directory) => rm(directory, {
    force: true,
    recursive: true,
  })));
});

describe("ImageCache", () => {
  it("persists compressed bytes and serves repeated use without another request", async () => {
    const directory = await temporaryDirectory();
    const fetchImage = vi.fn().mockResolvedValue(imageResponse("poster"));
    const cache = new ImageCache({ directory, fetchImage });

    const first = await cache.get("https://image.example/poster.webp");
    const second = await cache.get("https://image.example/poster.webp");

    expect(new TextDecoder().decode(first.bytes)).toBe("poster");
    expect(second.contentType).toBe("image/webp");
    expect(fetchImage).toHaveBeenCalledOnce();
    await cache.flush();

    const reopenedFetch = vi.fn();
    const reopened = new ImageCache({ directory, fetchImage: reopenedFetch });
    const persisted = await reopened.get("https://image.example/poster.webp");
    expect(new TextDecoder().decode(persisted.bytes)).toBe("poster");
    expect(reopenedFetch).not.toHaveBeenCalled();
    await reopened.flush();
  });

  it("evicts the least-used image and uses recency to break ties", async () => {
    const directory = await temporaryDirectory();
    let now = 1;
    const fetchImage = vi.fn(async (url) => imageResponse(new URL(url).pathname));
    const cache = new ImageCache({
      directory,
      fetchImage,
      now: () => now++,
      policy: { maxEntries: 2, maxBytes: 1024 },
    });

    await cache.get("https://image.example/a.webp");
    await cache.get("https://image.example/b.webp");
    await cache.get("https://image.example/a.webp");
    await cache.get("https://image.example/c.webp");
    await cache.get("https://image.example/b.webp");

    expect(fetchImage).toHaveBeenCalledTimes(4);
    await cache.flush();
  });

  it("rejects oversized and non-raster responses", async () => {
    const directory = await temporaryDirectory();
    const oversized = new ImageCache({
      directory,
      fetchImage: vi.fn().mockResolvedValue(imageResponse("too large")),
      policy: { maxImageBytes: 3 },
    });
    await expect(oversized.get("https://image.example/poster.webp")).rejects.toThrow(
      "per-file cache limit",
    );

    const vector = new ImageCache({
      directory: await temporaryDirectory(),
      fetchImage: vi.fn().mockResolvedValue(new Response("svg", {
        headers: { "content-type": "image/svg+xml" },
      })),
    });
    await expect(vector.get("https://image.example/poster.svg")).rejects.toThrow(
      "compressed raster format",
    );
  });
});

describe("decodeCachedImageRequest", () => {
  it("decodes a credential-free HTTPS source and rejects local addresses", () => {
    const source = "https://image.example/poster.webp?size=large";
    const encoded = Buffer.from(source).toString("base64url");
    expect(decodeCachedImageRequest(`redcrown-image://cache/${encoded}`)).toBe(source);
    const local = Buffer.from("https://127.0.0.1/private.png").toString("base64url");
    expect(() => decodeCachedImageRequest(`redcrown-image://cache/${local}`)).toThrow(
      "Private image addresses",
    );
  });
});

describe("fetchValidatedImage", () => {
  it("follows a bounded public redirect after validating its destination", async () => {
    const fetchImage = vi.fn()
      .mockResolvedValueOnce(new Response(null, {
        status: 302,
        headers: { location: "/poster.webp" },
      }))
      .mockResolvedValueOnce(imageResponse("poster"));

    const response = await fetchValidatedImage(fetchImage, "https://image.example/start");

    expect(await response.text()).toBe("poster");
    expect(fetchImage).toHaveBeenNthCalledWith(
      2,
      "https://image.example/poster.webp",
      expect.objectContaining({ redirect: "manual" }),
    );
  });

  it("rejects a redirect to a private address before requesting it", async () => {
    const fetchImage = vi.fn().mockResolvedValue(new Response(null, {
      status: 302,
      headers: { location: "https://127.0.0.1/private.png" },
    }));

    await expect(fetchValidatedImage(fetchImage, "https://image.example/start"))
      .rejects.toThrow("Private image addresses");
    expect(fetchImage).toHaveBeenCalledOnce();
  });

  it("rejects redirect loops after five hops", async () => {
    const fetchImage = vi.fn().mockResolvedValue(new Response(null, {
      status: 302,
      headers: { location: "/again" },
    }));

    await expect(fetchValidatedImage(fetchImage, "https://image.example/start"))
      .rejects.toThrow("redirect limit");
    expect(fetchImage).toHaveBeenCalledTimes(6);
  });
});

async function temporaryDirectory() {
  const directory = await mkdtemp(join(tmpdir(), "redcrown-image-cache-"));
  directories.push(directory);
  return directory;
}

function imageResponse(body) {
  return new Response(body, { headers: { "content-type": "image/webp" } });
}
