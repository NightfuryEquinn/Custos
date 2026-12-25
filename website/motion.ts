import { bindMegaMenu } from "../src/lib/mega-menu";
import { bindRevealMotion, playPageEntrance } from "../src/lib/animation";
import "./music";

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

  bindMegaMenu(menuTrigger, menuDialog, (link) => {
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

    if (destination.hash !== current.hash) window.location.hash = destination.hash;
    const section = document.getElementById(destination.hash.slice(1));
    if (section) {
      section.tabIndex = -1;
      section.focus({ preventScroll: true });
      section.scrollIntoView();
    }
  });
}
