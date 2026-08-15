import { afterEach, describe, expect, it } from "vitest";

import { cachedImageUrl } from "./image-cache";

describe("cachedImageUrl", () => {
  afterEach(() => Reflect.deleteProperty(globalThis, "window"));

  it("routes credential-free HTTPS images through the desktop cache", () => {
    Object.assign(globalThis, { window: { redcrown: { imageCache: { enabled: true } } } });

    expect(cachedImageUrl("https://image.example/poster.webp#fragment"))
      .toMatch(/^redcrown-image:\/\/cache\/[A-Za-z0-9_-]+$/u);
  });

  it("leaves images unchanged outside Electron or for unsupported sources", () => {
    Object.assign(globalThis, { window: {} });
    expect(cachedImageUrl("https://image.example/poster.webp")).toBe(
      "https://image.example/poster.webp",
    );
    Object.assign(globalThis, { window: { redcrown: { imageCache: { enabled: true } } } });
    expect(cachedImageUrl("data:image/png;base64,AA==")).toBe("data:image/png;base64,AA==");
  });
});
