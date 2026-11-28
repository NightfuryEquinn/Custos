import { animate } from "animejs";
import { staggerChildren } from "./animation";
import { MOTION, REDUCED_MOTION } from "./motion";

/** Enhance a native dialog with the shared journal menu motion and link behavior. */
export function bindMegaMenu(
  trigger: HTMLButtonElement,
  dialog: HTMLDialogElement,
  navigate: (link: HTMLAnchorElement) => void,
  { hover = false, onOpen }: { hover?: boolean; onOpen?: () => void } = {},
) {
  const panel = dialog.querySelector<HTMLElement>(".mega-menu-panel")!;
  const nav = panel.querySelector<HTMLElement>(".mega-menu-body")!;
  const closeButton = dialog.querySelector<HTMLButtonElement>("[data-mega-close]")!;
  const reducedMotion = window.matchMedia(REDUCED_MOTION);
  const desktopHover = window.matchMedia(
    "(min-width: 1024px) and (any-hover: hover) and (any-pointer: fine)",
  );
  const listeners = new AbortController();
  const options = { signal: listeners.signal };

  let motion: ReturnType<typeof animate> | undefined;
  let settleLinks: (() => void) | undefined;
  let closing = false;
  let hoverTimer: number | undefined;
  let mouse: PointerEvent | undefined;
  let needsPointerExit = false;

  function stopMotion() {
    motion?.cancel();
    motion = undefined;
    settleLinks?.();
    settleLinks = undefined;
  }

  function clearHover() {
    window.clearTimeout(hoverTimer);
    hoverTimer = undefined;
  }

  function overTrigger({ clientX, clientY }: PointerEvent) {
    const { top, right, bottom, left } = trigger.getBoundingClientRect();
    return clientX >= left && clientX < right && clientY >= top && clientY < bottom;
  }

  function resetDialog() {
    needsPointerExit = !!mouse && overTrigger(mouse);
    dialog.close();
    if (document.activeElement === document.body) trigger.focus({ preventScroll: true });
    trigger.setAttribute("aria-expanded", "false");
    closing = false;
  }

  function close() {
    if (!dialog.open || closing) return;
    closing = true;
    stopMotion();

    if (reducedMotion.matches) {
      resetDialog();
      return;
    }

    motion = animate(panel, {
      opacity: 0,
      duration: MOTION.megaMenu.close,
      ease: MOTION.exitEase,
      onComplete: resetDialog,
    });
  }

  function open(activation: "pointer" | "click") {
    clearHover();
    if (dialog.open) return;
    onOpen?.();
    stopMotion();
    panel.style.removeProperty("opacity");
    if (activation === "click") trigger.focus({ preventScroll: true });
    dialog.showModal();
    nav.scrollTop = 0;
    trigger.setAttribute("aria-expanded", "true");
    closeButton.focus({ preventScroll: true });

    if (reducedMotion.matches) return;
    motion = animate(panel, {
      opacity: [0.58, 1],
      duration: MOTION.megaMenu.open,
      ease: MOTION.enterEase,
    });
    const { bottom } = nav.getBoundingClientRect();
    const links = Array.from(nav.querySelectorAll<HTMLAnchorElement>("a[href]"));
    settleLinks = staggerChildren(
      links.filter((link) => link.getBoundingClientRect().top < bottom),
      {
        duration: MOTION.megaMenu.open,
        stagger: MOTION.megaMenu.stagger,
        travel: 6,
        opacity: 0.65,
      },
    );
  }

  trigger.addEventListener("click", () => open("click"), options);
  if (hover) {
    trigger.addEventListener(
      "pointerenter",
      (event) => {
        if (event.pointerType !== "mouse" || !desktopHover.matches) return;
        mouse = event;
        if (needsPointerExit || dialog.open) return;
        clearHover();
        hoverTimer = window.setTimeout(() => {
          if (desktopHover.matches) open("pointer");
        }, 150);
      },
      options,
    );
    trigger.addEventListener("pointerleave", clearHover, options);
    window.addEventListener("blur", clearHover, options);
    window.addEventListener(
      "pointermove",
      (event) => {
        if (event.pointerType !== "mouse") return;
        mouse = event;
        if (needsPointerExit && !overTrigger(event)) needsPointerExit = false;
      },
      options,
    );
  }

  dialog.addEventListener(
    "cancel",
    (event) => {
      event.preventDefault();
      close();
    },
    options,
  );

  closeButton.addEventListener("click", () => close(), options);

  dialog.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== "Tab") return;
      const links = panel.querySelectorAll<HTMLAnchorElement>("a[href]");
      const last = links.item(links.length - 1);
      if (event.shiftKey && document.activeElement === closeButton && last) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        closeButton.focus();
      }
    },
    options,
  );

  dialog.addEventListener(
    "click",
    (event) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        !(event.target instanceof Element)
      ) {
        return;
      }

      const link = event.target.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.target || link.hasAttribute("download")) return;
      event.preventDefault();
      if (closing) return;
      stopMotion();
      resetDialog();
      navigate(link);
    },
    options,
  );

  // Browser history takes precedence over the open menu.
  function onHistory() {
    clearHover();
    if (!dialog.open) return;
    stopMotion();
    resetDialog();
  }

  window.addEventListener("popstate", onHistory, options);
  window.addEventListener("hashchange", onHistory, options);
  window.addEventListener("pagehide", onHistory, options);
  reducedMotion.addEventListener(
    "change",
    () => {
      if (!reducedMotion.matches) return;
      stopMotion();
      panel.style.removeProperty("opacity");
      if (closing) resetDialog();
    },
    options,
  );

  return () => {
    listeners.abort();
    clearHover();
    stopMotion();
    if (dialog.open) dialog.close();
    trigger.setAttribute("aria-expanded", "false");
  };
}
