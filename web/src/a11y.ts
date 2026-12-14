/** Pure keyboard rules for the view tabs and the Guide dialog, kept apart from React so they can be tested without a DOM. */

/**
 * Where focus goes when an arrow, Home or End key is pressed on a tab. Tabs wrap at the ends.
 * Returns null for any other key, so the caller leaves the event alone.
 */
export function nextTabIndex(key: string, current: number, count: number): number | null {
  if (count <= 0) return null;
  const here = current < 0 ? 0 : Math.min(current, count - 1);
  switch (key) {
    case "ArrowRight":
    case "ArrowDown":
      return (here + 1) % count;
    case "ArrowLeft":
    case "ArrowUp":
      return (here - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}

/**
 * Where Tab or Shift+Tab should send focus inside a dialog, so it never reaches the page behind. `current` is the
 * index of the focused control among the dialog's controls, or -1 when the dialog itself has focus. Returns null
 * when the browser's own move stays inside the dialog.
 */
export function trapFocusIndex(current: number, count: number, shift: boolean): number | null {
  if (count <= 0) return null;
  if (shift) return current <= 0 ? count - 1 : null;
  return current === count - 1 ? 0 : null;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** The controls inside `root` a keyboard user can reach, in document order. */
export function focusableWithin(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => !el.hidden && el.getAttribute("aria-hidden") !== "true");
}
