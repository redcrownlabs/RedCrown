/** @vitest-environment jsdom */

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { StartupIntro } from "./StartupIntro";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

describe("StartupIntro", () => {
  beforeEach(() => {
    Object.assign(window, {
      redcrown: {
        windowControls: {
          isMaximized: vi.fn().mockResolvedValue(false),
          onMaximized: vi.fn().mockReturnValue(() => undefined),
          minimize: vi.fn(),
          toggleMaximize: vi.fn().mockResolvedValue(false),
          close: vi.fn(),
        },
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it("shows only the branded stage and completes after its exit transition", () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    const onExited = vi.fn();

    act(() => root.render(<StartupIntro leaving onExited={onExited} />));

    expect(container.textContent).not.toContain("Loading");
    expect(container.textContent).not.toContain("Big Buck Bunny");
    const shell = container.querySelector(".startup-shell");
    void act(() => {
      shell?.dispatchEvent(new Event("animationend", { bubbles: true }));
      shell?.dispatchEvent(new Event("webkitAnimationEnd", { bubbles: true }));
    });
    expect(onExited).toHaveBeenCalledOnce();

    act(() => root.unmount());
  });

  it("keeps initialization failures visible", () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    act(() => root.render(
      <StartupIntro error="Catalog unavailable" leaving={false} onExited={vi.fn()} />,
    ));

    expect(container.querySelector('[role="alert"]')?.textContent).toBe("Catalog unavailable");
    act(() => root.unmount());
  });
});
