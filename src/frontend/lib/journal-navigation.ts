import { VIEW_IDS, type ViewId } from "@/lib/views";
import { REDUCED_MOTION } from "@/lib/motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

/** Resolve a URL hash to a known view, falling back to Home. */
export function viewFromHash(hash: string): ViewId {
  const id = hash.replace(/^#\/?/, "");
  return VIEW_IDS.includes(id as ViewId) ? (id as ViewId) : "overview";
}

/**
 * Page to open on first load, or null when the URL already names one — links
 * and Back/Forward always win. A saved start page applies on every width;
 * accounts that never chose one keep the older behavior (first favorite on
 * phones, Home elsewhere).
 */
export function resolveStartView(
  hash: string,
  startView: ViewId | undefined,
  firstFavorite: ViewId,
  isPhone: boolean,
): ViewId | null {
  if (hash.replace(/^#\/?/, "")) return null;
  /* A saved start page can name a retired view (e.g. 7.0.0 "suggestions"). */
  if (startView && VIEW_IDS.includes(startView)) return startView;
  return isPhone ? firstFavorite : "overview";
}

/** URL-backed destinations survive refresh and support browser Back/Forward. */
export function useJournalNavigation() {
  const [view, updateView] = useState<ViewId>(() => viewFromHash(window.location.hash));
  const loaded = useRef(new Set<ViewId>());
  const activeTransition = useRef<ViewTransition | null>(null);

  const noteLoaded = useCallback((id: ViewId) => {
    loaded.current.add(id);
  }, []);

  const skipTransition = useCallback(() => {
    const active = activeTransition.current;
    if (!active) return;
    activeTransition.current = null;
    active.skipTransition();
    document.documentElement.classList.remove("custos-route-transition");
  }, []);

  useEffect(() => {
    /** Sync the active view after browser history navigation. */
    function onHistory() {
      skipTransition();
      updateView(viewFromHash(window.location.hash));
    }
    const media = window.matchMedia(REDUCED_MOTION);
    function onPreference() {
      if (media.matches) skipTransition();
    }
    window.addEventListener("popstate", onHistory);
    window.addEventListener("hashchange", onHistory);
    window.addEventListener("pagehide", skipTransition);
    media.addEventListener("change", onPreference);

    return () => {
      window.removeEventListener("popstate", onHistory);
      window.removeEventListener("hashchange", onHistory);
      window.removeEventListener("pagehide", skipTransition);
      media.removeEventListener("change", onPreference);
      skipTransition();
    };
  }, [skipTransition]);

  const setView = useCallback(
    (id: ViewId, replace = false, allowSnapshot = true) => {
      if (viewFromHash(window.location.hash) === id) return;
      skipTransition();
      const hash = `#${id}`;
      window.history[replace ? "replaceState" : "pushState"](null, "", hash);
      if (
        replace ||
        !allowSnapshot ||
        !loaded.current.has(id) ||
        !document.startViewTransition ||
        window.matchMedia(REDUCED_MOTION).matches ||
        document.querySelector("dialog[open], .modal-scrim, .picker-scrim")
      ) {
        updateView(id);
        return;
      }
      const root = document.documentElement;
      root.classList.add("custos-route-transition");
      try {
        const transition = document.startViewTransition(() => {
          if (window.location.hash !== hash) return;
          flushSync(() => updateView(id));
          document.querySelector(".scroll")?.scrollTo(0, 0);
        });
        activeTransition.current = transition;
        const finish = () => {
          if (activeTransition.current !== transition) return;
          activeTransition.current = null;
          root.classList.remove("custos-route-transition");
        };
        void transition.ready.catch(() => {});
        void transition.finished.then(finish, finish);
      } catch {
        root.classList.remove("custos-route-transition");
        updateView(id);
      }
    },
    [skipTransition],
  );

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      document.querySelector<HTMLElement>(".page-title")?.focus({ preventScroll: true });
      document.querySelector(".scroll")?.scrollTo(0, 0);
    });

    return () => cancelAnimationFrame(frame);
  }, [view]);

  return { view, setView, noteLoaded };
}
