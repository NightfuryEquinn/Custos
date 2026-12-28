import { REDUCED_MOTION } from "@/lib/motion";
import Lenis from "lenis";

/** Eased wheel scrolling for the page area. Touch, keyboard and dialogs keep native scrolling. */
let page: Lenis | null = null;

/** Ref callback for the page's scroll area. */
export function smoothScroll(area: HTMLElement | null) {
  if (!area) return;
  const media = window.matchMedia(REDUCED_MOTION);
  const lenis = new Lenis({
    wrapper: area,
    content: area,
    autoRaf: true,
    smoothWheel: !media.matches,
    /* Lists and tables inside a page scroll on their own. */
    allowNestedScroll: true,
    /* The area holds several blocks that come and go, so its height is read as it scrolls. */
    naiveDimensions: true,
  });
  page = lenis;
  /** Follow the system setting while the app is open. */
  const onPreference = () => {
    lenis.options.smoothWheel = !media.matches;
    settleScroll();
  };
  media.addEventListener("change", onPreference);

  return () => {
    media.removeEventListener("change", onPreference);
    lenis.destroy();
    if (page === lenis) page = null;
  };
}

/** Hold the page still behind a dialog; returns the release. */
export function holdScroll() {
  const lenis = page;
  lenis?.stop();

  return () => lenis?.start();
}

/** End any easing where it is, so nothing keeps moving after a click. */
export function settleScroll() {
  if (!page || page.isStopped) return;
  page.stop();
  page.start();
}

/** Go to the top at once, for a new page. */
export function scrollToTop() {
  settleScroll();
  document.querySelector(".scroll")?.scrollTo(0, 0);
}
