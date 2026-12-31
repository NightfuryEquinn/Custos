import { t } from "@/lib/i18n";
import { animate, type JSAnimation } from "animejs";
import { bindRevealMotion, playEntrance, staggerChildren } from "@/lib/animation";
import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { fadeOnRemove } from "@/frontend/lib/exit-motion";
import { openConfirm } from "@/frontend/lib/feedback";
import { holdScroll } from "@/frontend/lib/smooth-scroll";
import { MOTION, REDUCED_MOTION } from "@/lib/motion";

type ModalVariant = "sheet" | "center" | "picker";

type EnterOpts = {
  y?: number;
  duration?: number;
  delay?: number;
  preset?: NonNullable<Parameters<typeof playEntrance>[1]>["preset"];
  disabled?: boolean;
};

type StaggerOpts = {
  y?: number;
  duration?: number;
  staggerMs?: number;
  disabled?: boolean;
};

type FadeOpts = {
  duration?: number;
  disabled?: boolean;
  active?: boolean;
};

type ModalMotionOpts = {
  variant?: ModalVariant;
  disabled?: boolean;
  active?: boolean;
  /**
   * Opt in to shared dismissal: Escape and dismiss() close the topmost
   * managed modal. Pass `false` to lock it (e.g. while saving). Leave it
   * undefined for modals that must not close on Escape.
   */
  onDismiss?: (() => void) | false;
  /** Ask "Discard changes?" before dismissing. */
  dirty?: boolean;
};

/** One opening order controls layering, keyboard focus, and dismissal. */
const dialogStack: {
  panel: HTMLElement;
  scrim: HTMLElement;
  dismiss: () => void;
  returnFocus: (HTMLElement | null)[];
}[] = [];
let dialogTitleSequence = 0;

function layerDialogs() {
  dialogStack.forEach(({ panel, scrim }, index) => {
    scrim.style.zIndex = String(50 + index * 2);
    panel.inert = index !== dialogStack.length - 1;
    panel.setAttribute("aria-modal", String(!panel.inert));
  });
}

/** Open modals and pickers; the page behind stays locked until the last one closes. */
let openModalCount = 0;

/** Removes the scroll pin installed by the first open dialog. */
let releaseScrollPin: (() => void) | null = null;

/** Lock background scrolling while a modal is open; returns the matching unlock. */
function lockPageScroll() {
  openModalCount += 1;
  document.documentElement.classList.add("modal-open");

  if (openModalCount === 1) {
    const releaseScroll = holdScroll();
    const scroller = document.querySelector<HTMLElement>(".scroll");
    const lockedTop = scroller?.scrollTop ?? 0;
    const lockedWindowY = window.scrollY;

    /** Put the page scroller back if the keyboard or a touch moves it. */
    const pinScroll = () => {
      if (!scroller || scroller.scrollTop === lockedTop) return;

      scroller.scrollTop = lockedTop;
    };

    /** Put the window back if the keyboard pans the layout viewport. */
    const pinWindow = () => {
      if (window.scrollY !== lockedWindowY) window.scrollTo(0, lockedWindowY);
    };

    scroller?.addEventListener("scroll", pinScroll);
    window.addEventListener("scroll", pinWindow);
    window.visualViewport?.addEventListener("scroll", pinWindow);

    releaseScrollPin = () => {
      scroller?.removeEventListener("scroll", pinScroll);
      window.removeEventListener("scroll", pinWindow);
      window.visualViewport?.removeEventListener("scroll", pinWindow);
      releaseScroll();
      releaseScrollPin = null;
    };
  }

  return () => {
    openModalCount -= 1;
    if (openModalCount !== 0) return;

    releaseScrollPin?.();
    document.documentElement.classList.remove("modal-open");
  };
}

/** Escape closes only the topmost managed modal. */
function onEscape(event: KeyboardEvent) {
  if (event.key !== "Escape" || event.defaultPrevented) return;
  // Pickers, menus and the native navigation dialog handle their own Escape events.
  if (document.querySelector(".picker-scrim, .wallet-menu, .month-pick-menu, dialog[open]")) return;
  const top = dialogStack.at(-1);
  if (!top) return;
  event.preventDefault();
  event.stopPropagation();
  top.dismiss();
}

/** Return whether the user prefers reduced motion. */
function prefersReducedMotion() {
  return window.matchMedia(REDUCED_MOTION).matches;
}

/** Whether the main pointer is a finger, so focusing a text field opens the on-screen keyboard. */
export function touchScreen() {
  return window.matchMedia("(pointer: coarse)").matches;
}

/** Whether focusing this now would open a keyboard nobody asked for. */
function opensKeyboard(element: HTMLElement) {
  return (
    touchScreen() &&
    element.matches(
      'textarea, input:not([type="checkbox"], [type="radio"], [type="range"], [type="file"])',
    )
  );
}

/** Move focus to a dialog itself, not to anything in it. */
function focusPanel(panel: HTMLElement) {
  panel.tabIndex = -1;
  panel.focus();
}

/** Cancel a running anime.js instance. */
function cancelAnim(anim: JSAnimation | null | undefined) {
  anim?.cancel();
}

/** Run an entrance once per committed element, and a short fade when it is removed. */
export function useEnter(ref: RefObject<HTMLElement | null>, opts?: EnterOpts) {
  const { disabled, duration, delay, preset, y } = opts ?? {};
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || disabled) return;
    const parent = element.parentNode;
    const stop = playEntrance(element, { preset, duration, delay, travel: y, opacity: 0.72 });
    return () => {
      stop?.();
      fadeOnRemove(element, parent);
    };
  }, [ref, disabled, duration, delay, preset, y]);
}

/** Opacity-only entrance and exit for live text, menus and related feedback. */
export function useFadeIn(ref: RefObject<HTMLElement | null>, opts?: FadeOpts) {
  const { active, disabled, duration = MOTION.fade } = opts ?? {};
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || disabled || active === false) return;
    const parent = element.parentNode;
    const stop = playEntrance(element, { preset: "fade-in", duration, opacity: 0.72 });
    return () => {
      stop?.();
      fadeOnRemove(element, parent);
    };
  }, [ref, active, disabled, duration]);
}

/** Cascade a short group of elements that mount together. */
export function useStagger(
  containerRef: RefObject<HTMLElement | null>,
  childSelector: string,
  opts?: StaggerOpts,
) {
  const { disabled, duration, staggerMs, y } = opts ?? {};
  useLayoutEffect(() => {
    const elements = containerRef.current?.querySelectorAll<HTMLElement>(childSelector);
    if (!elements || disabled) return;
    return staggerChildren(elements, { duration, travel: y, stagger: staggerMs, opacity: 0.72 });
  }, [containerRef, childSelector, disabled, duration, staggerMs, y]);
}

/** Reveal marked sections and newly mounted content inside the current scroll surface. */
export function useRevealMotion(ref: RefObject<HTMLElement | null>, visit?: string) {
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    return bindRevealMotion(element, {
      surface: "app",
      root: element.closest(".scroll"),
      dynamic: true,
    });
  }, [ref, visit]);
}

function panelTravel(variant: ModalVariant) {
  if (variant === "sheet") return 8;
  return variant === "center" ? 4 : 0;
}

/** Animate modal scrim + panel on mount; expose animated close. */
export function useModalMotion(
  scrimRef: RefObject<HTMLElement | null>,
  panelRef: RefObject<HTMLElement | null>,
  opts?: ModalMotionOpts,
) {
  const enterAnims = useRef<JSAnimation[]>([]);
  const exitAnims = useRef<JSAnimation[]>([]);
  const closingRef = useRef(false);
  /* The exit already played through requestClose, so removal must not play another. */
  const closed = useRef(false);
  const finishClose = useRef<(() => void) | null>(null);
  const settleFields = useRef<(() => void) | null>(null);
  const variant = opts?.variant ?? "center";
  const timing = variant === "picker" ? MOTION.picker : MOTION.dialog;
  const active = opts?.active !== false;
  // Capture before React commits an autofocus field, including newly mounted confirmations.
  const opener = useRef<HTMLElement | null>(document.activeElement as HTMLElement | null);
  const latest = useRef({ onDismiss: opts?.onDismiss, dirty: opts?.dirty });
  useEffect(() => {
    latest.current = { onDismiss: opts?.onDismiss, dirty: opts?.dirty };
  });

  useLayoutEffect(() => {
    if (active) return;
    const remember = () => {
      if (!panelRef.current?.contains(document.activeElement))
        opener.current = document.activeElement as HTMLElement | null;
    };
    remember();
    document.addEventListener("focusin", remember);
    return () => document.removeEventListener("focusin", remember);
  }, [active, panelRef]);

  useEffect(() => {
    if (!active || !scrimRef.current) return;

    return lockPageScroll();
  }, [active, scrimRef]);

  useEffect(() => {
    const viewport = window.visualViewport;
    const scrim = scrimRef.current;
    if (!active || !viewport || !scrim) return;
    /** Pin the scrim to the visible area so an on-screen keyboard can't push the modal away. */
    const resize = () => {
      scrim.style.setProperty("--visual-height", `${viewport.height}px`);
      scrim.style.setProperty("--visual-top", `${viewport.offsetTop}px`);
    };

    resize();
    viewport.addEventListener("resize", resize);
    viewport.addEventListener("scroll", resize);

    return () => {
      viewport.removeEventListener("resize", resize);
      viewport.removeEventListener("scroll", resize);
      scrim.style.removeProperty("--visual-height");
      scrim.style.removeProperty("--visual-top");
    };
  }, [active, scrimRef]);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    const scrim = scrimRef.current;
    if (!active || !panel || !scrim || panel.getAttribute("role") !== "dialog") return;
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && focused !== document.body && !panel.contains(focused)) {
      opener.current = focused;
    }
    const entry = {
      panel,
      scrim,
      dismiss: () => dismissRef.current(),
      // A discard/delete may close both dialogs in one commit. Keep the outer opener too.
      returnFocus: [opener.current, ...(dialogStack.at(-1)?.returnFocus ?? [])],
    };
    const previousZIndex = scrim.style.zIndex;
    dialogStack.push(entry);
    layerDialogs();
    if (dialogStack.length === 1) window.addEventListener("keydown", onEscape, true);
    if (!panel.hasAttribute("aria-labelledby") && !panel.hasAttribute("aria-label")) {
      const heading = panel.querySelector<HTMLElement>("h1, h2, h3");
      if (heading) {
        if (!heading.id) heading.id = `hushkeibo-dialog-title-${++dialogTitleSequence}`;
        panel.setAttribute("aria-labelledby", heading.id);
      }
    }
    const frame = requestAnimationFrame(() => {
      if (dialogStack.at(-1) !== entry) return;
      // Respect an autoFocus the modal already set; otherwise prefer a field,
      // then the safe footer action (Cancel), never the header close button.
      // On touch a field waits for a tap, so the keyboard stays closed.
      if (document.activeElement !== panel && panel.contains(document.activeElement)) return;
      const initial =
        panel.querySelector<HTMLElement>(
          '[data-autofocus], input:not([type="hidden"]):not(:disabled), textarea:not(:disabled)',
        ) ?? panel.querySelector<HTMLElement>(".modal-foot button:not(:disabled)");
      if (initial && !opensKeyboard(initial)) initial.focus();
      else focusPanel(panel);
    });
    const trap = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || dialogStack.at(-1) !== entry) return;
      const elements = [
        ...panel.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled):not([type="hidden"]), textarea:not(:disabled), select:not(:disabled), a[href], [tabindex="0"]',
        ),
      ].filter((el) => el.getClientRects().length > 0);
      const first = elements[0];
      const last = elements.at(-1);
      if (!first) {
        event.preventDefault();
        focusPanel(panel);
        return;
      }
      if (
        event.shiftKey &&
        (document.activeElement === first || !panel.contains(document.activeElement))
      ) {
        event.preventDefault();
        last?.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last || !panel.contains(document.activeElement))
      ) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", trap);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", trap);
      const wasTop = dialogStack.at(-1) === entry;
      dialogStack.splice(dialogStack.indexOf(entry), 1);
      panel.inert = false;
      panel.setAttribute("aria-modal", "true");
      scrim.style.zIndex = previousZIndex;
      layerDialogs();
      if (!dialogStack.length) window.removeEventListener("keydown", onEscape, true);
      if (wasTop) {
        const target = entry.returnFocus.find(
          (element) =>
            element?.isConnected && !panel.contains(element) && !element.closest("[inert]"),
        );
        if (!target) return;
        if (!opensKeyboard(target)) target.focus({ preventScroll: true });
        else {
          const around = target.closest<HTMLElement>('[role="dialog"]');
          if (around) focusPanel(around);
        }
      }
    };
  }, [active, panelRef, scrimRef]);

  /* Cancel any in-flight exit animation on unmount, and also whenever
     `active` flips — a picker/sheet's owner stays mounted across opens, and
     Escape or a view change can set `active` false directly (skipping
     requestClose) while its exit animation from a prior close is still
     running. Left alone, anime.js keeps ticking against the now-detached
     nodes, closingRef never resets, and the stale onDone later re-closes a
     menu the user has since reopened. */
  useLayoutEffect(() => {
    return () => {
      exitAnims.current.forEach(cancelAnim);
      exitAnims.current = [];
      closingRef.current = false;
      finishClose.current = null;
    };
  }, [active]);

  /* Save, Delete, Escape in a picker and view changes remove a dialog without requestClose. */
  useLayoutEffect(() => {
    const scrim = scrimRef.current;
    if (!active || !scrim) return;
    closed.current = false;
    return () => {
      if (!closed.current) fadeOnRemove(scrim, scrim.parentNode, timing.close);
    };
  }, [active, scrimRef, timing]);

  useLayoutEffect(() => {
    const scrim = scrimRef.current;
    const panel = panelRef.current;
    if (!scrim || !panel || opts?.disabled || !active) return;

    enterAnims.current.forEach(cancelAnim);
    enterAnims.current = [];

    const media = window.matchMedia(REDUCED_MOTION);

    function restoreEntrance() {
      enterAnims.current.forEach((animation) => animation.revert());
      enterAnims.current = [];
    }

    function settle() {
      settleFields.current?.();
      restoreEntrance();
      exitAnims.current.forEach(cancelAnim);
      finishClose.current?.();
    }

    function onPreference() {
      if (media.matches) settle();
    }

    media.addEventListener("change", onPreference);
    window.addEventListener("pagehide", settle);

    if (!media.matches) {
      const y = panelTravel(variant);
      const backdrop = animate(scrim, {
        opacity: [0, 1],
        duration: timing.open,
        ease: MOTION.enterEase,
      });
      const entrance = animate(panel, {
        opacity: [0.66, 1],
        ...(y ? { translateY: [y, 0] } : {}),
        ...(variant === "center" ? { scale: [0.98, 1] } : {}),
        duration: timing.open,
        ease: MOTION.enterEase,
        onComplete: () =>
          queueMicrotask(() => {
            if (enterAnims.current[1] === entrance) restoreEntrance();
          }),
      });
      enterAnims.current = [backdrop, entrance];

      if (variant !== "picker") {
        const body = panel.querySelector(".modal-body");
        settleFields.current = staggerChildren(
          body?.querySelectorAll<HTMLElement>(
            ":scope > :is(.fld, .fld-label, .fld-2col), .editor-fields > .editor-field",
          ) ?? [],
          { duration: timing.open, stagger: 30, travel: 6, opacity: 0.72 },
        );
      }
    }

    return () => {
      media.removeEventListener("change", onPreference);
      window.removeEventListener("pagehide", settle);
      settleFields.current?.();
      settleFields.current = null;
      restoreEntrance();
    };
  }, [active, opts?.disabled, panelRef, scrimRef, timing, variant]);

  /** Play exit motion, then call onDone (usually unmount). */
  const requestClose = useCallback(
    (onDone: () => void) => {
      if (closingRef.current) return;

      closingRef.current = true;
      enterAnims.current.forEach(cancelAnim);
      enterAnims.current = [];
      settleFields.current?.();
      const scrim = scrimRef.current;
      const panel = panelRef.current;

      if (!scrim || !panel || prefersReducedMotion() || opts?.disabled) {
        closingRef.current = false;
        onDone();
        return;
      }

      const y = panelTravel(variant);
      finishClose.current = () => {
        finishClose.current = null;
        closingRef.current = false;
        closed.current = true;
        onDone();
      };

      exitAnims.current = [
        animate(scrim, {
          opacity: 0,
          duration: timing.close,
          ease: MOTION.exitEase,
        }),
        animate(panel, {
          opacity: 0,
          ...(y ? { translateY: y } : {}),
          ...(variant === "center" ? { scale: 0.99 } : {}),
          duration: timing.close,
          ease: MOTION.exitEase,
          onComplete: () => finishClose.current?.(),
        }),
      ];
    },
    [opts?.disabled, panelRef, scrimRef, timing, variant],
  );

  /** Close via the shared path: honours lock and unsaved-changes guard. */
  const dismiss = useCallback(() => {
    const { onDismiss, dirty } = latest.current;
    if (!onDismiss) return;
    if (!dirty) return requestClose(onDismiss);
    openConfirm({
      title: t("discard.title"),
      message: t("discard.message"),
      confirmLabel: t("discard.confirm"),
      pendingLabel: t("discard.pending"),
      arm: false,
      onConfirm: () => requestClose(onDismiss),
    });
  }, [requestClose]);

  const dismissRef = useRef(dismiss);
  useLayoutEffect(() => {
    dismissRef.current = dismiss;
  }, [dismiss]);

  return { requestClose, dismiss };
}
