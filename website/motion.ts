import { bindMegaMenu } from "../src/lib/mega-menu";
import { bindRevealMotion, playPageEntrance } from "../src/lib/animation";
import { MOTION } from "../src/lib/motion";
import { animate, createScope, type JSAnimation } from "animejs";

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

const opening = document.querySelector<HTMLElement>(".folio-opening");
if (opening) {
  const entries = [...opening.querySelectorAll<HTMLElement>(".folio-entry")];
  const chapters = [...opening.querySelectorAll<HTMLElement>("#a-day .folio-story")];
  const scope = createScope({
    root: opening,
    mediaQueries: {
      journal:
        "(min-width: 1024px) and (min-height: 640px) and (prefers-reduced-motion: no-preference)",
    },
  });
  scope.add((self) => {
    if (
      !self?.matches.journal ||
      !entries.length ||
      entries.length !== chapters.length ||
      typeof IntersectionObserver === "undefined"
    )
      return;
    opening.classList.add("has-motion");
    let active = -1;
    let highlight: JSAnimation | undefined;
    function settleHighlight() {
      highlight?.revert();
      highlight = undefined;
    }

    function focusEntry() {
      const midpoint = window.innerHeight / 2;
      let index = 0;
      chapters.forEach((chapter, i) => {
        if (chapter.getBoundingClientRect().top <= midpoint) index = i;
      });
      if (index === active) return;
      const changed = active !== -1;
      active = index;
      entries.forEach((entry, i) => entry.classList.toggle("is-current", i === index));
      if (changed) {
        settleHighlight();
        highlight = animate(entries[index]!, {
          translateX: [-4, 0],
          duration: MOTION.journalHighlight,
          ease: MOTION.enterEase,
        });
      }
    }
    let observer: IntersectionObserver | undefined;
    function observeMidpoint() {
      observer?.disconnect();
      const midpoint = Math.floor(window.innerHeight / 2);
      observer = new IntersectionObserver(focusEntry, {
        rootMargin: `-${midpoint}px 0px -${window.innerHeight - midpoint - 1}px 0px`,
      });
      chapters.forEach((chapter) => observer?.observe(chapter));
      focusEntry();
    }
    window.addEventListener("resize", observeMidpoint);
    window.addEventListener("hashchange", focusEntry);
    window.addEventListener("pageshow", focusEntry);
    window.addEventListener("pagehide", settleHighlight);
    observeMidpoint();
    return () => {
      observer?.disconnect();
      settleHighlight();
      window.removeEventListener("resize", observeMidpoint);
      window.removeEventListener("hashchange", focusEntry);
      window.removeEventListener("pageshow", focusEntry);
      window.removeEventListener("pagehide", settleHighlight);
      opening.classList.remove("has-motion");
      entries.forEach((entry) => entry.classList.remove("is-current"));
    };
  });
  window.addEventListener("pagehide", (event) => {
    if (!event.persisted) scope.revert();
  });
}

const menuTrigger = document.querySelector<HTMLButtonElement>("[data-public-menu]");
const menuDialog = document.querySelector<HTMLDialogElement>("#public-menu");
const fallback = document.querySelector<HTMLDetailsElement>(".mega-menu-fallback");
const menuLinks = fallback?.querySelector("nav");
const menuPanel = menuDialog?.querySelector(".mega-menu-panel");

if (menuTrigger && menuDialog?.showModal && fallback && menuLinks && menuPanel) {
  menuPanel.append(menuLinks);
  fallback.hidden = true;
  menuTrigger.hidden = false;

  bindMegaMenu(
    menuTrigger,
    menuDialog,
    (link) => {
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
    },
    { hover: true },
  );
}
