import { MOTION, REDUCED_MOTION } from "@/lib/motion";

/* Exits play on an element React has already removed: it goes back into the page for a moment,
   out of reach of clicks, focus and screen readers, then leaves for good. One place covers every
   way something can close (Save, Delete, Escape, a tap outside) without each keeping its own
   "closing" state. */

/** Inline content that shrinks away. Its entrance is in motion.css, or `data-animate`. */
const SHRINKS =
  "[data-animate], .auth-error, .fld-hint, .editor-field, .health-new-food, .health-exercise, .health-items li, .health-found li, .health-pair > *, .journal-data-notice";
/* More than this at once is a page or list changing, not items leaving. */
const MOST = 20;
const leaving = new WeakSet<Element>();

const still = () => window.matchMedia(REDUCED_MOTION).matches || document.hidden;

/** Animate a removed element that has been put back, then drop it. */
function leave(element: HTMLElement, frames: Keyframe[], duration: number) {
  leaving.add(element);
  element.inert = true;
  element.setAttribute("aria-hidden", "true");
  void element
    .animate(frames, { duration, easing: MOTION.exitCSS, fill: "forwards" })
    .finished.catch(() => {})
    .then(() => element.remove());
}

/**
 * Call from a layout-effect cleanup: if the element is being removed, it fades where it was.
 * `parent` is where it was when the effect ran. A menu closed by the component that owns it is
 * already out of the page by now, so it can only return if its own CSS positions it.
 */
export function fadeOnRemove(
  element: HTMLElement,
  parent: ParentNode | null,
  duration: number = MOTION.picker.close,
) {
  if (!parent || still()) return;
  const own = element.isConnected ? getComputedStyle(element).position : "absolute";
  const { offsetLeft: left, offsetTop: top, offsetWidth: width } = element;
  const scrolled = [
    ...element.querySelectorAll<HTMLElement>(".modal-scroll, .picker-timezone-list"),
  ]
    .filter((area) => area.scrollTop)
    .map((area) => [area, area.scrollTop] as const);

  queueMicrotask(() => {
    /* Still in the page: the effect re-ran, or something larger than this was removed. */
    if (element.parentNode || !parent.isConnected) return;
    if (own !== "fixed" && own !== "absolute")
      Object.assign(element.style, {
        position: "absolute",
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
        margin: "0",
      });
    parent.appendChild(element);
    if (!/fixed|absolute/.test(getComputedStyle(element).position)) return element.remove();
    for (const [area, y] of scrolled) area.scrollTop = y;
    leave(element, [{ opacity: 1 }, { opacity: 0 }], duration);
  });
}

/** Shrink rows, fields and messages away when they are removed without a replacement. */
export function bindExitMotion(scope: HTMLElement) {
  const observer = new MutationObserver((records) => {
    if (still()) return;
    const filled = new Set<Node>();
    const gone: { element: HTMLElement; parent: Node; next: Node | null }[] = [];
    for (const { target, addedNodes, removedNodes, nextSibling } of records) {
      for (const node of addedNodes) if (!leaving.has(node as Element)) filled.add(target);
      for (const node of removedNodes)
        if (node instanceof HTMLElement && !leaving.has(node) && node.matches(SHRINKS))
          gone.push({ element: node, parent: target, next: nextSibling });
    }
    const rows = gone.filter(
      ({ element, parent }) => !element.isConnected && parent.isConnected && !filled.has(parent),
    );
    if (rows.length > MOST) return;
    /* Last first, so a row's next sibling is back before the row itself. */
    for (const { element, parent, next } of rows.reverse())
      parent.insertBefore(element, next?.parentNode === parent ? next : null);
    const heights = rows.map(({ element }) => element.offsetHeight);
    rows.forEach(({ element }, i) => {
      element.style.overflow = "clip";
      element.style.minHeight = "0";
      leave(
        element,
        [
          { height: `${heights[i]}px`, opacity: 1 },
          { height: "0px", opacity: 0, paddingBlock: "0px", marginBlock: "0px" },
        ],
        MOTION.dialog.close,
      );
    });
  });
  observer.observe(scope, { childList: true, subtree: true });

  return () => observer.disconnect();
}
