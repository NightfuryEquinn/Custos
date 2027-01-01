import { useT } from "@/frontend/lib/hooks/useT";
import { createContext, useContext, useEffect, useRef } from "react";
import { toast } from "@/frontend/lib/feedback";
import type { SearchKind, SearchTarget } from "./model";

export const SearchRevealContext = createContext<{
  target: SearchTarget | null;
  handled: () => void;
}>({ target: null, handled: () => {} });

/** Consume a destination once its lazy view has mounted and can open the existing UI. */
export function useSearchReveal(kinds: SearchKind[], reveal: (target: SearchTarget) => boolean) {
  const t = useT();
  const { target, handled } = useContext(SearchRevealContext);
  const last = useRef<SearchTarget | null>(null);
  useEffect(() => {
    if (!target || last.current === target || !kinds.includes(target.kind)) return;
    last.current = target;
    if (!reveal(target)) toast(t("search.gone"));
    handled();
  }, [target, handled, kinds, reveal, t]);
}

/** Reveal an inline record after its parent selection has rendered, without activating it. */
export function focusSearchRecord(id: string) {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const element = document.querySelector<HTMLElement>(`[data-search-id="${CSS.escape(id)}"]`);
      if (!element) return;
      /* A row in a folded day cannot be scrolled to. */
      const fold = element.closest("details");
      if (fold) fold.open = true;
      element.scrollIntoView({ block: "center", behavior: "instant" });
      if (!element.matches("button, input, select, textarea, a[href], [tabindex]"))
        element.tabIndex = -1;
      element.focus({ preventScroll: true });
    }),
  );
}
