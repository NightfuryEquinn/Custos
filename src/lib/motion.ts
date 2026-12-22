import { cubicBezier } from "animejs";

const entranceCurve = [0.16, 1, 0.3, 1] as const;

export const MOTION = {
  /* Feedback stays within 150–220ms; only editorial reveals run longer. */
  app: { duration: 600, stagger: 45, travel: 8 },
  public: { duration: 900, stagger: 100, travel: 18, hero: 1000 },
  staggerLimit: 5,
  page: 220,
  hover: 180,
  hint: 150,
  fade: 200,
  dialog: { open: 220, close: 160 },
  picker: { open: 200, close: 150 },
  megaMenu: { open: 220, close: 160, stagger: 20 },
  journalHighlight: 420,
  enterEase: cubicBezier(...entranceCurve),
  enterCSS: `cubic-bezier(${entranceCurve.join(",")})`,
  exitCSS: "cubic-bezier(0.37,0,0.63,1)",
  exitEase: "inOutSine",
} as const;

export const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

const revealThreshold = 0.12;

/** Track viewport entrances without hiding offscreen content. */
export function createRevealObserver(
  root: Element | null,
  media: MediaQueryList,
  reveal: (target: HTMLElement, order: number, settled: () => void) => (() => void) | undefined,
) {
  const targets = new Map<HTMLElement, boolean>();
  const revealed = new WeakSet<HTMLElement>();
  const entered = new WeakSet<HTMLElement>();
  const running = new Map<HTMLElement, () => void>();
  const observer =
    typeof IntersectionObserver === "undefined"
      ? null
      : new IntersectionObserver(onIntersection, { root, threshold: [0, revealThreshold] });
  let disposed = false;

  function stop(target: HTMLElement) {
    running.get(target)?.();
    running.delete(target);
  }

  function settle(target: HTMLElement) {
    stop(target);
    observer?.unobserve(target);
    targets.delete(target);
    revealed.add(target);
  }

  function onIntersection(entries: IntersectionObserverEntry[]) {
    if (disposed || media.matches) return;
    const orderByGroup = new Map<Element | null, number>();
    for (const entry of entries) {
      const target = entry.target as HTMLElement;
      const once = targets.get(target);
      if (once === undefined) continue;
      if (!entry.isIntersecting) {
        entered.delete(target);
        stop(target);
        continue;
      }
      const tall = entry.rootBounds && entry.boundingClientRect.height > entry.rootBounds.height;
      if ((!tall && entry.intersectionRatio < revealThreshold) || entered.has(target)) continue;
      entered.add(target);
      if (once) settle(target);
      const group = target.parentElement;
      const order = orderByGroup.get(group) ?? 0;
      orderByGroup.set(group, order + 1);
      const end = reveal(target, order, () => running.delete(target));
      if (end) running.set(target, end);
    }
  }

  function finishRunning() {
    for (const target of running.keys()) stop(target);
  }

  function settleAll() {
    finishRunning();
    for (const target of targets.keys()) settle(target);
  }

  function onPreference() {
    if (media.matches) settleAll();
  }

  media.addEventListener("change", onPreference);

  return {
    observe(target: HTMLElement, once = true) {
      if (disposed || targets.has(target) || revealed.has(target)) return;
      if (media.matches) {
        revealed.add(target);
        return;
      }
      if (!observer) return;
      targets.set(target, once);
      observer.observe(target);
    },
    forget(target: HTMLElement) {
      stop(target);
      entered.delete(target);
      observer?.unobserve(target);
      targets.delete(target);
    },
    settle,
    finishRunning,
    dispose() {
      disposed = true;
      observer?.disconnect();
      media.removeEventListener("change", onPreference);
      settleAll();
    },
  };
}
