import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { nextTabIndex, trapFocusIndex } from "./a11y";
import { VisualGuideModal } from "./components/VisualGuide";

describe("view tab keyboard", () => {
  it("moves with the arrow keys and wraps at both ends", () => {
    expect(nextTabIndex("ArrowRight", 0, 4)).toBe(1);
    expect(nextTabIndex("ArrowRight", 3, 4)).toBe(0);
    expect(nextTabIndex("ArrowLeft", 0, 4)).toBe(3);
    expect(nextTabIndex("ArrowLeft", 2, 4)).toBe(1);
  });

  it("jumps to the first and last tab with Home and End", () => {
    expect(nextTabIndex("Home", 2, 4)).toBe(0);
    expect(nextTabIndex("End", 1, 4)).toBe(3);
  });

  it("treats focus outside the tabs as the first tab and ignores other keys", () => {
    expect(nextTabIndex("ArrowRight", -1, 4)).toBe(1);
    expect(nextTabIndex("Enter", 1, 4)).toBeNull();
    expect(nextTabIndex("a", 1, 4)).toBeNull();
    expect(nextTabIndex("ArrowRight", 0, 0)).toBeNull();
  });
});

describe("dialog focus containment", () => {
  it("wraps Tab from the last control to the first and Shift+Tab from the first to the last", () => {
    expect(trapFocusIndex(2, 3, false)).toBe(0);
    expect(trapFocusIndex(0, 3, true)).toBe(2);
  });

  it("sends Shift+Tab from the dialog itself to the last control, and lets Tab go to the first", () => {
    expect(trapFocusIndex(-1, 3, true)).toBe(2);
    expect(trapFocusIndex(-1, 3, false)).toBeNull();
  });

  it("leaves moves inside the dialog to the browser", () => {
    expect(trapFocusIndex(0, 3, false)).toBeNull();
    expect(trapFocusIndex(1, 3, true)).toBeNull();
    expect(trapFocusIndex(1, 3, false)).toBeNull();
    expect(trapFocusIndex(0, 0, false)).toBeNull();
  });
});

describe("Guide dialog markup", () => {
  const render = (open: boolean) =>
    renderToStaticMarkup(createElement(VisualGuideModal, { open, onClose: () => undefined, onOpenResearch: () => undefined,
          onNavigate: () => undefined, mode: "mirror" }));

  it("renders nothing while closed", () => {
    expect(render(false)).toBe("");
  });

  it("is a named modal dialog that can take focus, with a Close control", () => {
    const html = render(true);
    expect(html).toMatch(/<div[^>]*class="modal-panel"[^>]*role="dialog"/);
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-labelledby="guide-title"');
    expect(html).toContain('id="guide-title"');
    expect(html).toContain('tabindex="-1"');
    expect(html).toContain(">Close</button>");
    expect(html).toContain('data-mode="mirror"');
  });

  it("lists Before site hits and Patterns, and mentions no scouting note to copy", () => {
    const html = render(true);
    expect(html).toContain(">Before site hits</button>");
    expect(html).toContain(">Patterns</button>");
    expect(html).not.toMatch(/scouting note|copy note/i);
  });
});
