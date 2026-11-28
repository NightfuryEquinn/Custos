import { afterEach, expect, test } from "bun:test";
import * as motion from "../src/lib/motion";

const originalObserver = globalThis.IntersectionObserver;

afterEach(() => {
  globalThis.IntersectionObserver = originalObserver;
});

function viewport() {
  const target = {} as HTMLElement;
  const media = Object.assign(new EventTarget(), { matches: false }) as MediaQueryList;
  let report!: IntersectionObserverCallback;
  let observed = false;
  let disconnected = false;
  const observer = {
    observe() {
      observed = true;
    },
    unobserve() {
      observed = false;
    },
    disconnect() {
      disconnected = true;
    },
  } as unknown as IntersectionObserver;
  globalThis.IntersectionObserver = function (callback: IntersectionObserverCallback) {
    report = callback;
    return observer;
  } as unknown as typeof IntersectionObserver;
  const calls: string[] = [];
  const lifecycle = motion.createRevealObserver(null, media, () => {
    calls.push("enter");
    return () => calls.push("settle");
  });

  return {
    calls,
    lifecycle,
    target,
    get disconnected() {
      return disconnected;
    },
    get observed() {
      return observed;
    },
    report(ratio: number) {
      report(
        [
          {
            target,
            isIntersecting: ratio > 0,
            intersectionRatio: ratio,
            rootBounds: { height: 600 },
            boundingClientRect: { height: 100 },
          } as unknown as IntersectionObserverEntry,
        ],
        observer,
      );
    },
    reduce(matches: boolean) {
      Object.assign(media, { matches });
      media.dispatchEvent(new Event("change"));
    },
  };
}

test("reveals once after the target enters the viewport", () => {
  const view = viewport();
  try {
    view.lifecycle.observe(view.target);
    view.report(0.05);
    expect(view.calls).toEqual([]);
    view.report(0.2);
    expect(view.observed).toBe(false);
    view.report(0);
    view.report(0.2);
    expect(view.calls).toEqual(["enter"]);
  } finally {
    view.lifecycle.dispose();
  }
});

test("settles running reveals when reduced motion is enabled", () => {
  const view = viewport();
  try {
    view.lifecycle.observe(view.target);
    view.report(0.2);
    view.reduce(true);
    view.report(0.25);
    expect(view.calls).toEqual(["enter", "settle"]);
  } finally {
    view.lifecycle.dispose();
  }
});

test("ignores queued observer entries after disposal", () => {
  const view = viewport();
  view.lifecycle.observe(view.target);
  view.lifecycle.dispose();
  view.report(0.2);
  expect(view.calls).toEqual([]);
  expect(view.disconnected).toBe(true);
});

test("settling a cached page keeps unseen targets enrolled", () => {
  const view = viewport();
  try {
    view.lifecycle.observe(view.target);
    view.lifecycle.finishRunning();
    expect(view.observed).toBe(true);
    view.report(0.2);
    expect(view.calls).toEqual(["enter"]);
  } finally {
    view.lifecycle.dispose();
  }
});
