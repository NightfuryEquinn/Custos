import Lenis from "lenis";
import { bindMegaMenu } from "../src/lib/mega-menu";
import { bindRevealMotion, playPageEntrance } from "../src/lib/animation";
import { REDUCED_MOTION } from "../src/lib/motion";
import "./music";
import { bindScenes, playMenuScene } from "./scene";

const lenis = new Lenis({
  autoRaf: true,
  /* Lenis still eases for a few frames under reduced motion, so leave the wheel to the browser. */
  smoothWheel: !window.matchMedia(REDUCED_MOTION).matches,
  /* Otherwise a scroll key pressed while the wheel is still easing is lost. */
  smoothKeyboard: true,
  /* The open menu scrolls on its own. */
  prevent: (node) => node instanceof HTMLDialogElement,
});

const navigation = performance.getEntriesByType("navigation")[0] as
  PerformanceNavigationTiming | undefined;

if (!window.location.hash && navigation?.type !== "back_forward") {
  let initialized = false;
  function revealPage(event?: PageRevealEvent) {
    if (initialized) return;
    initialized = true;
    if (!event?.viewTransition && !document.activeViewTransition) playPageEntrance(document.body);
  }

  window.addEventListener("pagereveal", revealPage, { once: true });
  requestAnimationFrame(() => revealPage());
}

const disposeReveals = bindRevealMotion(document.body, { surface: "public" });
window.addEventListener("pagehide", (event) => {
  if (!event.persisted) disposeReveals();
});

bindScenes(document.querySelector<HTMLButtonElement>(".scene-toggle"));

/* Keep the reader at the same section when they switch language. */
for (const link of document.querySelectorAll<HTMLAnchorElement>(".langs a"))
  link.addEventListener("click", () => (link.hash = window.location.hash));

const menuTrigger = document.querySelector<HTMLButtonElement>("[data-public-menu]");
const menuDialog = document.querySelector<HTMLDialogElement>("#public-menu");
const fallback = document.querySelector<HTMLDetailsElement>(".mega-menu-fallback");
const menuLinks = fallback?.querySelector("nav");
const menuPanel = menuDialog?.querySelector(".mega-menu-panel");

if (menuTrigger && menuDialog?.showModal && fallback && menuLinks && menuPanel) {
  menuPanel.append(menuLinks);
  fallback.hidden = true;
  menuTrigger.hidden = false;

  const follow = (link: HTMLAnchorElement) => {
    const destination = new URL(link.href);
    const current = new URL(window.location.href);
    // The host can serve the journal at / as well as /index.html.
    const pagePath = (url: URL) => url.pathname.replace(/\/index\.html$/, "/");
    if (destination.origin !== current.origin || pagePath(destination) !== pagePath(current)) {
      window.location.assign(destination.href);
      return;
    }

    if (!destination.hash) {
      if (current.hash) window.location.assign(destination.href);
      return;
    }

    /* Setting location.hash would jump there before Lenis can scroll. */
    if (destination.hash !== current.hash) history.pushState(null, "", destination.hash);
    const section = document.getElementById(destination.hash.slice(1));
    if (section) {
      section.tabIndex = -1;
      section.focus({ preventScroll: true });
      lenis.scrollTo(section);
    }
  };

  bindMegaMenu(menuTrigger, menuDialog, follow, {
    onOpen: () => playMenuScene(menuDialog),
    links: { duration: 620, stagger: 45, travel: 28, opacity: 0, limit: 16 },
  });
}
