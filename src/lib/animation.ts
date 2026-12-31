import { animate, splitText, stagger as staggerBy, waapi } from "animejs";
import { createRevealObserver, MOTION, REDUCED_MOTION } from "./motion";

const presets = {
  "fade-in": {},
  "fade-up": { axis: "translateY", direction: 1 },
  "fade-down": { axis: "translateY", direction: -1 },
  "fade-left": { axis: "translateX", direction: 1 },
  "fade-right": { axis: "translateX", direction: -1 },
  "scale-in": { scale: [0.98, 1] },
} as const;

type Preset = keyof typeof presets;
type Surface = "app" | "public";

type EntranceOptions = {
  preset?: Preset;
  surface?: Surface;
  duration?: number;
  delay?: number;
  travel?: number;
  opacity?: number;
  ease?: "enter" | "exit";
  settled?: () => void;
};

export type StaggerOptions = EntranceOptions & { stagger?: number; limit?: number };

const active = new WeakMap<HTMLElement, () => void>();

/** Own an element's entrance until it settles, loses its owner, or receives focus. */
function play(
  element: HTMLElement,
  start: (complete: () => void) => { revert: () => void },
  restore?: () => void,
  settledCallback?: () => void,
) {
  active.get(element)?.();
  const media = window.matchMedia(REDUCED_MOTION);
  if (media.matches || element.contains(document.activeElement)) return;

  const originalStyle = element.getAttribute("style");
  const originalOpacity = element.style.opacity;
  let animation: { revert: () => void } | undefined;
  let settled = false;

  function stop() {
    if (settled) return;
    settled = true;
    media.removeEventListener("change", preference);
    element.removeEventListener("focusin", stop);
    window.removeEventListener("pagehide", stop);
    active.delete(element);
    /* The library answers each cancel event late by writing opacity 0 onto the element, which
       hid a field focused as its dialog opened. This listener runs after that one. */
    for (const running of element.getAnimations?.() ?? [])
      running.addEventListener("cancel", () => (element.style.opacity = originalOpacity), {
        once: true,
      });
    animation?.revert();
    restore?.();
    settledCallback?.();
  }

  function preference() {
    if (media.matches) stop();
  }

  try {
    animation = start(() => queueMicrotask(stop));
  } catch {
    stop();
    if (originalStyle === null) element.removeAttribute("style");
    else element.setAttribute("style", originalStyle);
    return;
  }
  active.set(element, stop);
  media.addEventListener("change", preference);
  element.addEventListener("focusin", stop);
  window.addEventListener("pagehide", stop, { once: true });
  return stop;
}

export function playEntrance(element: HTMLElement, options: EntranceOptions = {}) {
  const timing = MOTION[options.surface ?? "app"];
  const preset = presets[options.preset ?? "fade-up"];
  const travel = options.travel ?? timing.travel;
  const offset = "axis" in preset && travel ? preset.direction * travel : 0;
  const duration = options.duration ?? timing.duration;
  const delay = options.delay ?? 0;
  const opacity = [options.opacity ?? 0, 1];
  const leaving = options.ease === "exit";
  return play(
    element,
    (onComplete) => {
      if (typeof element.animate === "function") {
        const transform =
          "axis" in preset && offset
            ? [`${preset.axis}(${offset}px)`, `${preset.axis}(0px)`]
            : "scale" in preset
              ? preset.scale.map((value) => `scale(${value})`)
              : undefined;
        return waapi.animate(element, {
          opacity,
          ...(transform ? { transform: { to: transform, composition: "add" } } : {}),
          duration,
          delay,
          ease: leaving ? MOTION.exitCSS : MOTION.enterCSS,
          onComplete,
        });
      }
      return animate(element, {
        opacity,
        ...("axis" in preset && offset ? { [preset.axis]: [offset, 0] } : {}),
        ...("scale" in preset ? { scale: [...preset.scale] } : {}),
        duration,
        delay,
        ease: leaving ? MOTION.exitEase : MOTION.enterEase,
        onComplete,
      });
    },
    undefined,
    options.settled,
  );
}

export function staggerChildren(children: Iterable<HTMLElement>, options: StaggerOptions = {}) {
  const {
    stagger = MOTION[options.surface ?? "app"].stagger,
    limit = MOTION.staggerLimit,
    ...entrance
  } = options;
  const stops = Array.from(children)
    .slice(0, limit)
    .map((element, index) =>
      playEntrance(element, { ...entrance, delay: (options.delay ?? 0) + index * stagger }),
    );
  return () => stops.forEach((stop) => stop?.());
}

/** Bring a heading in word by word, then put its plain text back. */
function wordsEntrance(
  element: HTMLElement,
  { duration, delay, opacity }: { duration: number; delay: number; opacity: number },
  settled?: () => void,
) {
  let split: ReturnType<typeof splitText> | undefined;

  return play(
    element,
    (onComplete) => {
      split = splitText(element, { words: true });
      return animate(split.words, {
        opacity: [opacity, 1],
        translateY: ["0.45em", 0],
        duration,
        delay: staggerBy(MOTION.public.stagger, { start: delay }),
        ease: MOTION.enterEase,
        onComplete,
      });
    },
    () => split?.revert(),
    settled,
  );
}

/** Animate an aria-hidden visual value beside its equivalent static accessible text. */
export function counterAnimation(
  element: HTMLElement,
  end: number,
  format: (value: number) => string,
  duration: number,
  settled?: () => void,
) {
  const value = { current: 0 };
  const finalText = element.textContent;
  return play(
    element,
    (onComplete) =>
      animate(value, {
        current: end,
        duration,
        frameRate: 24,
        ease: MOTION.enterEase,
        onUpdate: () => {
          const label = format(value.current);
          if (element.textContent !== label) element.textContent = label;
        },
        onComplete,
      }),
    () => {
      element.textContent = finalText;
    },
    settled,
  );
}

function number(value: string | undefined, fallback: number, maximum = 3000) {
  if (!value?.trim()) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.min(maximum, Math.max(0, parsed)) : fallback;
}

function animateElement(
  target: HTMLElement,
  surface: Surface,
  order: number,
  alreadyVisible = false,
  settled?: () => void,
) {
  const settings = target.dataset;
  const timing = MOTION[surface];
  const duration = number(settings.animateDuration, timing.duration);
  if (settings.animate === "counter" && target.getAttribute("aria-hidden") === "true") {
    const end = Number(settings.animateValue);
    if (!Number.isFinite(end)) return;
    const format = new Intl.NumberFormat("en-MY", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return counterAnimation(
      target,
      end,
      (value) => `RM ${format.format(value)}`,
      duration,
      settled,
    );
  }
  const key = settings.animate ?? "fade-up";
  const preset = Object.hasOwn(presets, key) ? (key as Preset) : "fade-up";
  const stagger = number(settings.animateStagger, timing.stagger, 200);
  const delay = number(settings.animateDelay, 0, 500) + order * stagger;
  const opacity = settings.animateOn === "load" || surface === "app" || alreadyVisible ? 0.72 : 0;
  /* Chinese has no spaces, so split words would wrap at different places than the plain line. */
  if (key === "words" && !target.closest(":lang(zh)"))
    return wordsEntrance(target, { duration, delay, opacity }, settled);
  return playEntrance(target, {
    preset,
    surface,
    duration,
    delay,
    opacity,
    ease: settings.animateEasing === "exit" ? "exit" : "enter",
    settled,
  });
}

const revealSelector = "[data-animate]:not([data-animate-on='load'])";

/** Bind a scoped, declarative reveal pass. New React content is enrolled as it mounts. */
export function bindRevealMotion(
  scope: HTMLElement,
  {
    surface,
    root = null,
    dynamic = false,
  }: { surface: Surface; root?: Element | null; dynamic?: boolean },
) {
  const media = window.matchMedia(REDUCED_MOTION);
  const keys = new Set<string>();
  const initialScroll = window.scrollY;
  const visibility = createRevealObserver(root, media, (target, order, settled) => {
    const key = target.dataset.animateKey;
    if (key) {
      if (keys.has(key)) return;
      keys.add(key);
    }
    if (
      order >= MOTION.staggerLimit ||
      target.closest("[data-animate-skip]") ||
      document.documentElement.classList.contains("hushkeibo-route-transition") ||
      document.activeViewTransition
    )
      return;
    return animateElement(target, surface, order, window.scrollY === initialScroll, settled);
  });

  function visit(element: Element, visitTarget: (target: HTMLElement) => void) {
    if (element instanceof HTMLElement && element.matches(revealSelector)) visitTarget(element);
    element.querySelectorAll<HTMLElement>(revealSelector).forEach(visitTarget);
  }

  function enroll(target: HTMLElement) {
    visibility.observe(target, target.dataset.animateOnce !== "false");
  }

  function focus(event: FocusEvent) {
    if (!(event.target instanceof Element)) return;
    let target = event.target.closest<HTMLElement>(revealSelector);
    while (target && scope.contains(target)) {
      visibility.settle(target);
      target = target.parentElement?.closest<HTMLElement>(revealSelector) ?? null;
    }
  }

  const observer = dynamic
    ? new MutationObserver((records) => {
        for (const record of records) {
          for (const node of record.removedNodes)
            if (node instanceof Element && !scope.contains(node)) visit(node, visibility.forget);
          for (const node of record.addedNodes)
            if (node instanceof Element && scope.contains(node)) visit(node, enroll);
        }
      })
    : undefined;
  observer?.observe(scope, { childList: true, subtree: true });
  visit(scope, enroll);
  scope.addEventListener("focusin", focus);
  window.addEventListener("pagehide", visibility.finishRunning);
  return () => {
    observer?.disconnect();
    scope.removeEventListener("focusin", focus);
    window.removeEventListener("pagehide", visibility.finishRunning);
    visibility.dispose();
  };
}

/** The markup order supplies the stagger. Delays can tune individual hero beats. */
export function playPageEntrance(scope: HTMLElement) {
  const stops = Array.from(scope.querySelectorAll<HTMLElement>("[data-animate-on='load']")).map(
    (element, order) => animateElement(element, "public", Math.min(order, MOTION.staggerLimit - 1)),
  );
  return () => stops.forEach((stop) => stop?.());
}
