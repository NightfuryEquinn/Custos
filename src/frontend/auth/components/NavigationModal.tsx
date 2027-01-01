import { errorText } from "@/frontend/lib/error-text";
import { useT } from "@/frontend/lib/hooks/useT";
import { OptionPicker } from "@/frontend/components/OptionPicker";
import { Icon, IconButton } from "@/frontend/components/ui";
import { useModalMotion } from "@/frontend/lib/animate";
import { toast } from "@/frontend/lib/feedback";
import { NAV_GROUPS, NAV_ITEM_BY_ID, navLabel, resolveNav, type NavItem } from "@/frontend/lib/nav";
import type { ViewId } from "@/frontend/lib/types";
import { DEFAULT_TAB_IDS, TAB_SLOTS } from "@/lib/views";
import { resolveStartView } from "@/frontend/lib/journal-navigation";
import { Star } from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";

type NavigationModalProps = {
  /** Current group order, resolved (all views, defaults already applied). */
  sidebarItems: readonly NavItem[];
  /** Current favorites in menu order. */
  tabItems: readonly NavItem[];
  /** Saved start page; undefined until the account chooses one. */
  startView?: ViewId;
  onSave: (prefs: {
    navOrder: ViewId[];
    navTabs: ViewId[];
    startView?: ViewId;
  }) => Promise<unknown>;
  onClose: () => void;
};

/** Swap two ids in the flat order, so a move never crosses a group. */
function swap(list: ViewId[], a: ViewId, b: ViewId): ViewId[] {
  const next = [...list];
  const i = next.indexOf(a);
  const j = next.indexOf(b);
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
}

/** Choose the start page, four favorites, and the order within each group. */
export function NavigationModal({
  sidebarItems,
  tabItems,
  startView,
  onSave,
  onClose,
}: NavigationModalProps) {
  const t = useT();
  const [order, setOrder] = useState<ViewId[]>(() => sidebarItems.map(([id]) => id));
  const [tabs, setTabs] = useState<ViewId[]>(() => tabItems.map(([id]) => id));
  /* Show where Hushkeibo really opens: accounts that never chose land on their first favorite on
     phones and on Home elsewhere, so that is what is selected until they pick something. */
  const [start, setStart] = useState<ViewId>(
    () =>
      resolveStartView(
        "",
        startView,
        tabItems[0]![0],
        window.matchMedia("(max-width: 639px)").matches,
      ) ?? "overview",
  );
  /* Only a deliberate pick is saved, so accounts that never chose keep the older landing rule. */
  const [startTouched, setStartTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const scrimRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLFormElement>(null);
  const fields = JSON.stringify([order, tabs, startTouched && start]);
  const [baseline] = useState(fields);
  const { requestClose, dismiss } = useModalMotion(scrimRef, panelRef, {
    variant: "center",
    onDismiss: busy ? false : onClose,
    dirty: fields !== baseline,
  });

  const toggleTab = (id: ViewId) => {
    setTabs((prev) => {
      if (prev.includes(id)) return prev.filter((t) => t !== id);
      if (prev.length >= TAB_SLOTS) return prev;
      return [...prev, id];
    });
  };

  const resetDefaults = () => {
    setOrder(resolveNav().sidebarItems.map(([id]) => id));
    setTabs([...DEFAULT_TAB_IDS]);
    setError("");
  };

  const full = tabs.length === TAB_SLOTS;

  const save = async () => {
    if (!full || busy) return;
    setBusy(true);
    setError("");
    try {
      await onSave({
        navOrder: order,
        navTabs: tabs,
        ...(startTouched ? { startView: start } : {}),
      });
      toast(t("navPrefs.saved"));
      requestClose(onClose);
    } catch (e) {
      setError(errorText(e, t("error.saveOffline")));
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div
      ref={scrimRef}
      className="modal-scrim center"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <form
        ref={panelRef}
        className="modal sm modal--medium"
        role="dialog"
        aria-modal="true"
        aria-labelledby="nav-modal-title"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="modal-head">
          <h3 id="nav-modal-title">{t("navPrefs.title")}</h3>
          <button
            className="icon-btn"
            type="button"
            onClick={dismiss}
            aria-label={t("action.close")}
            disabled={busy}
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="modal-body modal-scroll nav-prefs">
          <div className="editor-field">
            <span className="fld-label">{t("navPrefs.start")}</span>
            <OptionPicker
              label={t("navPrefs.start")}
              value={start}
              onChange={(id) => {
                setStart(id as ViewId);
                setStartTouched(true);
              }}
              options={sidebarItems.map(([id]) => ({ id, label: navLabel(id) }))}
            />
          </div>

          <div className="nav-favorites">
            <span className="fld-label" role="status">
              {t("navPrefs.favorites", { count: tabs.length, max: TAB_SLOTS })}
            </span>
            <ol>
              {Array.from({ length: TAB_SLOTS }, (_, i) => {
                const id = tabs[i];

                return (
                  <li key={id ?? `empty-${i}`}>
                    {id ? <Icon name={NAV_ITEM_BY_ID.get(id)![1]} size={20} /> : null}
                    <span>{id ? navLabel(id) : t("navPrefs.empty")}</span>
                  </li>
                );
              })}
            </ol>
            <p className="fld-hint">
              {full ? t("navPrefs.full") : t("navPrefs.pick", { max: TAB_SLOTS })}
            </p>
          </div>

          {NAV_GROUPS.map(([groupId, groupIds]) => {
            const ids = order.filter((id) => groupIds.includes(id));

            return (
              <section key={groupId}>
                <h4 className="editor-section-title">{t(`nav.group.${groupId}`)}</h4>
                <ul className="nav-order-list">
                  {ids.map((id, i) => {
                    const name = navLabel(id);
                    const favorite = tabs.includes(id);

                    return (
                      <li key={id}>
                        <Icon name={NAV_ITEM_BY_ID.get(id)![1]} size={18} />
                        <span>{name}</span>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={t("navPrefs.favorite", { name })}
                          aria-pressed={favorite}
                          disabled={full && !favorite}
                          onClick={() => toggleTab(id)}
                        >
                          <Star size={18} weight={favorite ? "fill" : "regular"} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={t("navPrefs.moveUp", { name })}
                          disabled={i === 0}
                          onClick={() => setOrder((prev) => swap(prev, id, ids[i - 1]!))}
                        >
                          <Icon name="chevU" size={16} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={t("navPrefs.moveDown", { name })}
                          disabled={i === ids.length - 1}
                          onClick={() => setOrder((prev) => swap(prev, id, ids[i + 1]!))}
                        >
                          <Icon name="chevD" size={16} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}

          {error ? (
            <p className="auth-error auth-error--gap" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <div className="modal-foot">
          <button className="ghost-btn" type="button" disabled={busy} onClick={resetDefaults}>
            {t("navPrefs.reset")}
          </button>
          <div className="mf-right">
            <IconButton icon="close" label={t("action.cancel")} disabled={busy} onClick={dismiss} />
            <button className="primary-btn" type="submit" disabled={busy || !full}>
              {busy ? t("state.saving") : t("action.saveChanges")}
            </button>
          </div>
        </div>
      </form>
    </div>,
    document.body,
  );
}
